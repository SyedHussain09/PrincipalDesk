-- Forward-only corrections found by linting the linked production schema.

create or replace function public.recalculate_attendance_day(
  p_tenant_id uuid,
  p_staff_id uuid,
  p_local_date date
)
returns public.attendance_days
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  tenant_timezone text;
  staff_row public.staff;
  shift_row public.shift_templates;
  policy_row public.policy_versions;
  leave_row public.leave_requests;
  calendar_kind text;
  scheduled_start_value timestamptz;
  scheduled_end_value timestamptz;
  first_check_in_value timestamptz;
  last_check_out_value timestamptz;
  check_in_count integer;
  check_out_count integer;
  late_minutes_value integer := 0;
  worked_minutes_value integer := 0;
  grace_minutes integer := 10;
  status_value public.attendance_day_status;
  result public.attendance_days;
begin
  if not (
    auth.role() = 'service_role'
    or
    app_private.has_any_capability(
      p_tenant_id,
      array['attendance.capture', 'attendance.correct', 'leave.review']
    )
    or p_staff_id = app_private.current_staff_id(p_tenant_id)
  ) then
    raise exception 'not authorized to recalculate attendance' using errcode = '42501';
  end if;

  select *
  into strict staff_row
  from public.staff
  where id = p_staff_id
    and tenant_id = p_tenant_id
    and archived_at is null;

  select timezone
  into strict tenant_timezone
  from public.tenants
  where id = p_tenant_id;

  select shifts.*
  into shift_row
  from public.staff_shift_assignments assignment
  join public.shift_templates shifts on shifts.id = assignment.shift_template_id
  where assignment.tenant_id = p_tenant_id
    and assignment.staff_id = p_staff_id
    and assignment.effective_from <= p_local_date
    and (assignment.effective_to is null or assignment.effective_to >= p_local_date)
    and assignment.archived_at is null
  order by assignment.effective_from desc
  limit 1;

  select *
  into policy_row
  from public.policy_versions policy
  where policy.tenant_id = p_tenant_id
    and policy.state = 'active'
    and policy.effective_from <= p_local_date
    and (policy.effective_to is null or policy.effective_to >= p_local_date)
  order by policy.effective_from desc
  limit 1;

  grace_minutes := coalesce((policy_row.attendance_rules ->> 'graceMinutes')::integer, 10);

  select request.*
  into leave_row
  from public.leave_requests request
  where request.tenant_id = p_tenant_id
    and request.staff_id = p_staff_id
    and request.state = 'approved'
    and p_local_date between request.starts_on and request.ends_on
  order by request.decided_at desc nulls last
  limit 1;

  select day.day_kind
  into calendar_kind
  from public.calendar_days day
  join public.holiday_calendars calendar on calendar.id = day.holiday_calendar_id
  where day.tenant_id = p_tenant_id
    and day.local_date = p_local_date
    and (calendar.branch_id is null or calendar.branch_id = staff_row.branch_id)
    and day.archived_at is null
  order by calendar.branch_id nulls last
  limit 1;

  if shift_row.id is not null then
    scheduled_start_value := (p_local_date + shift_row.starts_at) at time zone tenant_timezone;
    scheduled_end_value := (
      p_local_date
      + shift_row.ends_at
      + case
          when shift_row.crosses_midnight then interval '1 day'
          else interval '0 day'
        end
    ) at time zone tenant_timezone;
  end if;

  select
    min(occurred_at) filter (where event_type = 'check_in'),
    max(occurred_at) filter (where event_type = 'check_out'),
    count(*) filter (where event_type = 'check_in'),
    count(*) filter (where event_type = 'check_out')
  into
    first_check_in_value,
    last_check_out_value,
    check_in_count,
    check_out_count
  from public.attendance_events
  where tenant_id = p_tenant_id
    and staff_id = p_staff_id
    and local_date = p_local_date
    and verification_status <> 'rejected';

  if leave_row.id is not null then
    status_value := 'on_leave';
  elsif calendar_kind = 'holiday' then
    status_value := 'holiday';
  elsif calendar_kind = 'weekly_off'
    or (
      shift_row.id is not null
      and not (
        extract(isodow from p_local_date)::smallint = any(shift_row.working_weekdays)
      )
    ) then
    status_value := 'weekly_off';
  elsif first_check_in_value is null then
    status_value := (
      case
        when p_local_date < (now() at time zone tenant_timezone)::date then 'absent'
        else 'missing_check_in'
      end
    )::public.attendance_day_status;
  elsif exists (
    select 1
    from public.attendance_events
    where tenant_id = p_tenant_id
      and staff_id = p_staff_id
      and local_date = p_local_date
      and verification_status = 'pending'
  ) then
    status_value := 'pending_verification';
  elsif last_check_out_value is null
    and p_local_date < (now() at time zone tenant_timezone)::date then
    status_value := 'missing_check_out';
  else
    late_minutes_value := greatest(
      0,
      floor(extract(epoch from (first_check_in_value - scheduled_start_value)) / 60)::integer
    );
    status_value := (
      case
        when scheduled_start_value is null or late_minutes_value = 0 then 'present'
        when late_minutes_value <= grace_minutes then 'late_within_grace'
        else 'late_beyond_grace'
      end
    )::public.attendance_day_status;
  end if;

  if first_check_in_value is not null
    and last_check_out_value is not null
    and last_check_out_value >= first_check_in_value then
    worked_minutes_value := greatest(
      0,
      floor(extract(epoch from (last_check_out_value - first_check_in_value)) / 60)::integer
        - coalesce(shift_row.unpaid_break_minutes, 0)
    );
  end if;

  insert into public.attendance_days (
    tenant_id,
    branch_id,
    staff_id,
    local_date,
    status,
    scheduled_start,
    scheduled_end,
    first_check_in,
    last_check_out,
    worked_minutes,
    late_minutes,
    leave_request_id,
    policy_version_id,
    calculation_version,
    calculation_metadata,
    calculated_at,
    created_by,
    updated_by
  )
  values (
    p_tenant_id,
    staff_row.branch_id,
    p_staff_id,
    p_local_date,
    status_value,
    scheduled_start_value,
    scheduled_end_value,
    first_check_in_value,
    last_check_out_value,
    worked_minutes_value,
    late_minutes_value,
    leave_row.id,
    policy_row.id,
    coalesce(policy_row.calculation_version, '1.0.0'),
    jsonb_build_object(
      'eventCount', check_in_count + check_out_count,
      'checkInCount', check_in_count,
      'checkOutCount', check_out_count,
      'graceMinutes', grace_minutes,
      'calendarKind', calendar_kind,
      'recalculatedAt', now()
    ),
    now(),
    auth.uid(),
    auth.uid()
  )
  on conflict (tenant_id, staff_id, local_date) do update
  set
    branch_id = excluded.branch_id,
    status = excluded.status,
    scheduled_start = excluded.scheduled_start,
    scheduled_end = excluded.scheduled_end,
    first_check_in = excluded.first_check_in,
    last_check_out = excluded.last_check_out,
    worked_minutes = excluded.worked_minutes,
    late_minutes = excluded.late_minutes,
    leave_request_id = excluded.leave_request_id,
    policy_version_id = excluded.policy_version_id,
    calculation_version = excluded.calculation_version,
    calculation_metadata = excluded.calculation_metadata,
    calculated_at = now(),
    updated_by = auth.uid()
  returning * into result;

  if status_value in (
    'missing_check_in',
    'missing_check_out',
    'absent',
    'pending_verification'
  ) then
    insert into public.attendance_exceptions (
      tenant_id,
      branch_id,
      staff_id,
      attendance_day_id,
      kind,
      title,
      explanation,
      local_date,
      state,
      severity,
      payroll_impacting,
      created_by,
      updated_by
    )
    values (
      p_tenant_id,
      staff_row.branch_id,
      p_staff_id,
      result.id,
      status_value::text,
      case status_value
        when 'missing_check_in' then 'Missing check-in'
        when 'missing_check_out' then 'Missing checkout'
        when 'absent' then 'Unresolved absence'
        else 'Attendance requires verification'
      end,
      'The derived attendance record needs a documented decision before payroll can be finalized.',
      p_local_date,
      'open',
      case
        when status_value in ('absent', 'missing_check_in') then 'critical'
        else 'warning'
      end,
      status_value in ('absent', 'missing_check_in', 'missing_check_out'),
      auth.uid(),
      auth.uid()
    )
    on conflict (tenant_id, attendance_day_id, kind, state) do update
    set
      explanation = excluded.explanation,
      updated_by = auth.uid();
  else
    update public.attendance_exceptions
    set
      state = 'resolved',
      resolution_code = 'automatic_recalculation',
      resolved_at = now(),
      resolved_by = auth.uid(),
      updated_by = auth.uid()
    where tenant_id = p_tenant_id
      and attendance_day_id = result.id
      and state <> 'resolved';
  end if;

  update public.payroll_runs run
  set
    is_stale = true,
    stale_reason = 'Attendance changed after payroll calculation',
    updated_by = auth.uid()
  from public.payroll_periods period
  where run.payroll_period_id = period.id
    and run.tenant_id = p_tenant_id
    and p_local_date between period.starts_on and period.ends_on
    and run.state in ('draft', 'review', 'approved');

  return result;
end;
$$;

create or replace function public.attach_invited_tenant_owner(
  p_tenant_id uuid,
  p_user_id uuid,
  p_full_name text,
  p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  new_membership_id uuid;
  owner_role_id uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception using errcode = '42501', message = 'service_role_required';
  end if;

  if length(trim(p_full_name)) < 2 then
    raise exception using errcode = '22023', message = 'owner_name_required';
  end if;

  perform 1
  from public.tenants tenant
  where tenant.id = p_tenant_id
    and tenant.archived_at is null;

  if not found then
    raise exception using errcode = 'P0002', message = 'tenant_not_found';
  end if;

  select role.id
  into owner_role_id
  from public.roles role
  where role.tenant_id is null
    and role.code = 'TENANT_OWNER'
    and role.is_system
    and role.archived_at is null;

  if owner_role_id is null then
    raise exception using errcode = 'P0002', message = 'tenant_owner_role_not_found';
  end if;

  insert into public.profiles (id, full_name, display_name)
  values (p_user_id, trim(p_full_name), trim(p_full_name))
  on conflict (id) do update
  set
    full_name = excluded.full_name,
    display_name = excluded.display_name;

  insert into public.tenant_memberships (
    tenant_id,
    user_id,
    status,
    created_by,
    updated_by
  )
  values (
    p_tenant_id,
    p_user_id,
    'active',
    p_actor_id,
    p_actor_id
  )
  on conflict (tenant_id, user_id) do update
  set
    status = 'active',
    archived_at = null,
    archived_by = null,
    updated_by = excluded.updated_by
  returning id into new_membership_id;

  insert into public.membership_roles (
    tenant_id,
    membership_id,
    role_id,
    created_by
  )
  values (
    p_tenant_id,
    new_membership_id,
    owner_role_id,
    p_actor_id
  )
  on conflict (membership_id, role_id) do nothing;

  update public.tenants
  set
    onboarding_state = onboarding_state || '{"ownerInvited":true}'::jsonb,
    updated_by = p_actor_id
  where id = p_tenant_id;

  return new_membership_id;
end;
$$;

revoke all on function public.recalculate_attendance_day(uuid, uuid, date)
from public, anon;

grant execute on function public.recalculate_attendance_day(uuid, uuid, date)
to authenticated, service_role;

revoke all on function public.attach_invited_tenant_owner(uuid, uuid, text, uuid)
from public, anon, authenticated;

grant execute on function public.attach_invited_tenant_owner(uuid, uuid, text, uuid)
to service_role;
