-- Production action hardening: auditable platform state, durable workspace
-- settings, self-service leave, complete payroll evidence, and real exports.

-- Platform lifecycle changes must carry an actor, an expected state, and a
-- reason. Tenants do not have a tenant_id column, so their audit trigger uses
-- the row id as the audit tenant boundary.
create or replace function app_private.audit_tenant_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  previous jsonb;
  current jsonb;
  target_id uuid;
  actor_id uuid;
begin
  previous := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  current := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  target_id := coalesce((current ->> 'id')::uuid, (previous ->> 'id')::uuid);
  actor_id := coalesce(
    auth.uid(),
    (current ->> 'updated_by')::uuid,
    (current ->> 'created_by')::uuid,
    (previous ->> 'updated_by')::uuid
  );
  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_table, entity_id,
    before_data, after_data, request_id
  ) values (
    target_id, actor_id, lower(tg_op), 'tenants', target_id,
    case when tg_op = 'UPDATE' then previous else null end,
    case when tg_op <> 'DELETE' then current else null end,
    coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
      ->> 'x-request-id'
  );
  return coalesce(new, old);
exception
  when others then
    raise warning 'tenant audit failure: %', sqlerrm;
    return coalesce(new, old);
end;
$$;

revoke all on function app_private.audit_tenant_change() from public, anon, authenticated;

drop trigger if exists tenants_audit on public.tenants;
create trigger tenants_audit
after insert or update or delete on public.tenants
for each row execute function app_private.audit_tenant_change();

drop trigger if exists tenant_settings_audit on public.tenant_settings;
create trigger tenant_settings_audit
after insert or update or delete on public.tenant_settings
for each row execute function app_private.audit_row_change();

drop trigger if exists export_jobs_audit on public.export_jobs;
create trigger export_jobs_audit
after insert or update or delete on public.export_jobs
for each row execute function app_private.audit_row_change();

-- Tenant-wide mutations require a role that is unscoped or covers every
-- active branch. The legacy capability helper intentionally remains available
-- to branch-local workflows.
create or replace function app_private.has_tenant_wide_capability(
  target_tenant_id uuid,
  required_capability text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select
    app_private.is_platform_admin()
    or exists (
      select 1
      from public.tenant_memberships membership
      join public.membership_roles membership_role
        on membership_role.membership_id = membership.id
       and membership_role.tenant_id = membership.tenant_id
      join public.roles role
        on role.id = membership_role.role_id
       and role.archived_at is null
      join public.role_permissions role_permission
        on role_permission.role_id = membership_role.role_id
       and (role_permission.tenant_id is null or role_permission.tenant_id = membership.tenant_id)
      join public.permissions permission on permission.id = role_permission.permission_id
      where membership.tenant_id = target_tenant_id
        and membership.user_id = auth.uid()
        and membership.status = 'active'
        and membership.archived_at is null
        and (
          cardinality(membership_role.branch_ids) = 0
          or not exists (
            select 1 from public.branches branch
            where branch.tenant_id = target_tenant_id
              and branch.is_active
              and branch.archived_at is null
              and not (branch.id = any(membership_role.branch_ids))
          )
        )
        and permission.capability = required_capability
    )
    or exists (
      select 1
      from public.platform_support_sessions support
      where support.tenant_id = target_tenant_id
        and support.requested_by = auth.uid()
        and support.state = 'active'
        and support.starts_at <= now()
        and support.expires_at > now()
        and support.revoked_at is null
        and required_capability = any(support.allowed_capabilities)
    );
$$;

revoke all on function app_private.has_tenant_wide_capability(uuid, text)
from public, anon, authenticated;
grant execute on function app_private.has_tenant_wide_capability(uuid, text)
to authenticated;

-- Resolve staff-scoped capabilities inside a security-definer helper so RLS
-- policies cannot be bypassed by supplying a row from another branch.
create or replace function app_private.has_staff_capability(
  target_tenant_id uuid,
  target_staff_id uuid,
  required_capability text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.staff staff
    where staff.tenant_id = target_tenant_id
      and staff.id = target_staff_id
      and staff.archived_at is null
      and app_private.has_branch_capability(
        target_tenant_id,
        staff.branch_id,
        required_capability
      )
  );
$$;

revoke all on function app_private.has_staff_capability(uuid, uuid, text)
from public, anon;
grant execute on function app_private.has_staff_capability(uuid, uuid, text)
to authenticated;

-- Replace legacy tenant-wide read policies with branch-aware policies. A
-- staff member retains access to their own records, while tenant-wide payroll
-- headers remain available only to a role covering every active branch.
drop policy if exists leave_balances_select on public.leave_balances;
create policy leave_balances_select on public.leave_balances for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'leave.review')
);

drop policy if exists leave_requests_select on public.leave_requests;
create policy leave_requests_select on public.leave_requests for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'leave.review')
);

drop policy if exists leave_events_select on public.leave_request_events;
create policy leave_events_select on public.leave_request_events for select to authenticated
using (
  exists (
    select 1
    from public.leave_requests request
    where request.id = leave_request_id
      and request.tenant_id = leave_request_events.tenant_id
      and (
        request.staff_id = app_private.current_staff_id(request.tenant_id)
        or app_private.has_staff_capability(
          request.tenant_id,
          request.staff_id,
          'leave.review'
        )
      )
  )
);

drop policy if exists leave_submit_own on public.leave_requests;
create policy leave_submit_own on public.leave_requests for insert to authenticated
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'leave.review')
);

drop policy if exists leave_update_own_draft on public.leave_requests;
create policy leave_update_own_draft on public.leave_requests for update to authenticated
using (
  (
    staff_id = app_private.current_staff_id(tenant_id)
    and state in ('draft', 'submitted', 'needs_information')
  )
  or app_private.has_staff_capability(tenant_id, staff_id, 'leave.review')
)
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'leave.review')
);

drop policy if exists attendance_events_select on public.attendance_events;
create policy attendance_events_select on public.attendance_events for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_branch_capability(tenant_id, branch_id, 'attendance.read')
  or app_private.has_branch_capability(tenant_id, branch_id, 'attendance.correct')
);

drop policy if exists attendance_days_select on public.attendance_days;
create policy attendance_days_select on public.attendance_days for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_branch_capability(tenant_id, branch_id, 'attendance.read')
  or app_private.has_branch_capability(tenant_id, branch_id, 'attendance.correct')
);

drop policy if exists attendance_corrections_select on public.attendance_corrections;
create policy attendance_corrections_select on public.attendance_corrections for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'attendance.correct')
);

drop policy if exists attendance_exceptions_select on public.attendance_exceptions;
create policy attendance_exceptions_select on public.attendance_exceptions for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_branch_capability(tenant_id, branch_id, 'attendance.read')
  or app_private.has_branch_capability(tenant_id, branch_id, 'attendance.correct')
);

drop policy if exists attendance_exception_events_select on public.attendance_exception_events;
create policy attendance_exception_events_select on public.attendance_exception_events
for select to authenticated
using (
  exists (
    select 1
    from public.attendance_exceptions exception
    where exception.id = attendance_exception_id
      and exception.tenant_id = attendance_exception_events.tenant_id
      and (
        exception.staff_id = app_private.current_staff_id(exception.tenant_id)
        or app_private.has_branch_capability(
          exception.tenant_id,
          exception.branch_id,
          'attendance.correct'
        )
      )
  )
);

drop policy if exists attendance_correction_submit on public.attendance_corrections;
create policy attendance_correction_submit on public.attendance_corrections
for insert to authenticated
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'attendance.correct')
);

drop policy if exists attendance_correction_review on public.attendance_corrections;
create policy attendance_correction_review on public.attendance_corrections
for update to authenticated
using (app_private.has_staff_capability(tenant_id, staff_id, 'attendance.correct'))
with check (app_private.has_staff_capability(tenant_id, staff_id, 'attendance.correct'));

drop policy if exists attendance_exception_review on public.attendance_exceptions;
create policy attendance_exception_review on public.attendance_exceptions
for update to authenticated
using (app_private.has_branch_capability(tenant_id, branch_id, 'attendance.correct'))
with check (app_private.has_branch_capability(tenant_id, branch_id, 'attendance.correct'));

drop policy if exists payroll_periods_select on public.payroll_periods;
create policy payroll_periods_select on public.payroll_periods for select to authenticated
using (app_private.has_tenant_wide_capability(tenant_id, 'payroll.read'));

drop policy if exists payroll_runs_select on public.payroll_runs;
create policy payroll_runs_select on public.payroll_runs for select to authenticated
using (app_private.has_tenant_wide_capability(tenant_id, 'payroll.read'));

drop policy if exists payroll_items_select on public.payroll_items;
create policy payroll_items_select on public.payroll_items for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'payroll.read')
);

drop policy if exists payroll_components_select on public.payroll_item_components;
create policy payroll_components_select on public.payroll_item_components
for select to authenticated
using (
  exists (
    select 1
    from public.payroll_items item
    where item.id = payroll_item_id
      and item.tenant_id = payroll_item_components.tenant_id
      and (
        item.staff_id = app_private.current_staff_id(item.tenant_id)
        or app_private.has_staff_capability(item.tenant_id, item.staff_id, 'payroll.read')
      )
  )
);

drop policy if exists payroll_adjustments_select on public.payroll_adjustments;
create policy payroll_adjustments_select on public.payroll_adjustments for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'payroll.read')
);

drop policy if exists payroll_approvals_select on public.payroll_approvals;
create policy payroll_approvals_select on public.payroll_approvals for select to authenticated
using (app_private.has_tenant_wide_capability(tenant_id, 'payroll.read'));

drop policy if exists payment_records_select on public.payment_records;
create policy payment_records_select on public.payment_records for select to authenticated
using (
  exists (
    select 1
    from public.payroll_items item
    where item.id = payroll_item_id
      and item.tenant_id = payment_records.tenant_id
      and (
        item.staff_id = app_private.current_staff_id(item.tenant_id)
        or app_private.has_staff_capability(item.tenant_id, item.staff_id, 'payroll.read')
      )
  )
);

drop policy if exists payslips_select on public.payslips;
create policy payslips_select on public.payslips for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'payroll.read')
);

drop policy if exists payroll_disputes_select on public.payroll_disputes;
create policy payroll_disputes_select on public.payroll_disputes for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'payroll.read')
);

drop policy if exists payroll_dispute_events_select on public.payroll_dispute_events;
create policy payroll_dispute_events_select on public.payroll_dispute_events
for select to authenticated
using (
  exists (
    select 1
    from public.payroll_disputes dispute
    where dispute.id = payroll_dispute_id
      and dispute.tenant_id = payroll_dispute_events.tenant_id
      and (
        dispute.staff_id = app_private.current_staff_id(dispute.tenant_id)
        or app_private.has_staff_capability(
          dispute.tenant_id,
          dispute.staff_id,
          'payroll.read'
        )
      )
  )
);

drop policy if exists payroll_dispute_submit on public.payroll_disputes;
create policy payroll_dispute_submit on public.payroll_disputes for insert to authenticated
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_staff_capability(tenant_id, staff_id, 'payroll.prepare')
);

drop policy if exists payroll_dispute_review on public.payroll_disputes;
create policy payroll_dispute_review on public.payroll_disputes for update to authenticated
using (app_private.has_staff_capability(tenant_id, staff_id, 'payroll.prepare'))
with check (app_private.has_staff_capability(tenant_id, staff_id, 'payroll.prepare'));

drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
using (
  tenant_id is not null
  and app_private.has_tenant_wide_capability(tenant_id, 'audit.read')
  or app_private.is_platform_admin()
);

drop policy if exists export_jobs_select on public.export_jobs;
create policy export_jobs_select on public.export_jobs for select to authenticated
using (
  requested_by = auth.uid()
  or app_private.has_tenant_wide_capability(tenant_id, 'reports.export')
);

-- Keep the proven calculation bodies from the earlier migration, but place a
-- branch-aware authorization boundary in front of every callable
-- security-definer workflow. The renamed implementations are not executable
-- by API roles.
alter function public.recalculate_attendance_day(uuid, uuid, date)
set schema app_private;
alter function app_private.recalculate_attendance_day(uuid, uuid, date)
rename to recalculate_attendance_day_unscoped_legacy;
revoke all on function app_private.recalculate_attendance_day_unscoped_legacy(uuid, uuid, date)
from public, anon, authenticated;

create function public.recalculate_attendance_day(
  p_tenant_id uuid,
  p_staff_id uuid,
  p_local_date date
)
returns public.attendance_days
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_branch_id uuid;
begin
  select staff.branch_id into target_branch_id
  from public.staff staff
  where staff.tenant_id = p_tenant_id
    and staff.id = p_staff_id
    and staff.archived_at is null;
  if target_branch_id is null then
    raise exception using errcode = '23503', message = 'attendance_staff_not_found';
  end if;
  if not (
    auth.role() = 'service_role'
    or p_staff_id = app_private.current_staff_id(p_tenant_id)
    or app_private.has_branch_capability(
      p_tenant_id, target_branch_id, 'attendance.capture'
    )
    or app_private.has_branch_capability(
      p_tenant_id, target_branch_id, 'attendance.correct'
    )
    or app_private.has_branch_capability(
      p_tenant_id, target_branch_id, 'leave.review'
    )
  ) then
    raise exception using errcode = '42501', message = 'attendance_branch_not_authorized';
  end if;
  return app_private.recalculate_attendance_day_unscoped_legacy(
    p_tenant_id, p_staff_id, p_local_date
  );
end;
$$;

revoke all on function public.recalculate_attendance_day(uuid, uuid, date)
from public, anon;
grant execute on function public.recalculate_attendance_day(uuid, uuid, date)
to authenticated, service_role;

alter function public.submit_attendance_event(
  uuid, uuid, uuid, public.attendance_event_type, timestamptz,
  public.attendance_source, text, uuid, timestamptz, numeric, numeric,
  numeric, text, jsonb
)
set schema app_private;
alter function app_private.submit_attendance_event(
  uuid, uuid, uuid, public.attendance_event_type, timestamptz,
  public.attendance_source, text, uuid, timestamptz, numeric, numeric,
  numeric, text, jsonb
)
rename to submit_attendance_event_unscoped_legacy;
revoke all on function app_private.submit_attendance_event_unscoped_legacy(
  uuid, uuid, uuid, public.attendance_event_type, timestamptz,
  public.attendance_source, text, uuid, timestamptz, numeric, numeric,
  numeric, text, jsonb
) from public, anon, authenticated;

create function public.submit_attendance_event(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_staff_id uuid,
  p_event_type public.attendance_event_type,
  p_occurred_at timestamptz,
  p_source public.attendance_source,
  p_idempotency_key text,
  p_device_id uuid default null,
  p_offline_created_at timestamptz default null,
  p_latitude numeric default null,
  p_longitude numeric default null,
  p_accuracy_meters numeric default null,
  p_source_reference text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns public.attendance_events
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if not (
    auth.role() = 'service_role'
    or (
      p_staff_id = app_private.current_staff_id(p_tenant_id)
      and exists (
        select 1 from public.staff staff
        where staff.tenant_id = p_tenant_id
          and staff.id = p_staff_id
          and staff.branch_id = p_branch_id
          and staff.archived_at is null
      )
    )
    or app_private.has_branch_capability(
      p_tenant_id, p_branch_id, 'attendance.capture'
    )
    or app_private.has_branch_capability(
      p_tenant_id, p_branch_id, 'attendance.correct'
    )
  ) then
    raise exception using errcode = '42501', message = 'attendance_branch_not_authorized';
  end if;
  return app_private.submit_attendance_event_unscoped_legacy(
    p_tenant_id, p_branch_id, p_staff_id, p_event_type, p_occurred_at,
    p_source, p_idempotency_key, p_device_id, p_offline_created_at,
    p_latitude, p_longitude, p_accuracy_meters, p_source_reference, p_metadata
  );
end;
$$;

revoke all on function public.submit_attendance_event(
  uuid, uuid, uuid, public.attendance_event_type, timestamptz,
  public.attendance_source, text, uuid, timestamptz, numeric, numeric,
  numeric, text, jsonb
) from public, anon;
grant execute on function public.submit_attendance_event(
  uuid, uuid, uuid, public.attendance_event_type, timestamptz,
  public.attendance_source, text, uuid, timestamptz, numeric, numeric,
  numeric, text, jsonb
) to authenticated, service_role;

alter function public.review_attendance_correction(uuid, text, text)
set schema app_private;
alter function app_private.review_attendance_correction(uuid, text, text)
rename to review_attendance_correction_unscoped_legacy;
revoke all on function app_private.review_attendance_correction_unscoped_legacy(uuid, text, text)
from public, anon, authenticated;

create function public.review_attendance_correction(
  p_correction_id uuid,
  p_decision text,
  p_note text
)
returns public.attendance_corrections
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_tenant_id uuid;
  target_staff_id uuid;
begin
  select correction.tenant_id, correction.staff_id
  into target_tenant_id, target_staff_id
  from public.attendance_corrections correction
  where correction.id = p_correction_id;
  if target_tenant_id is null then
    raise exception using errcode = 'P0002', message = 'attendance_correction_not_found';
  end if;
  if not (
    auth.role() = 'service_role'
    or app_private.has_staff_capability(
      target_tenant_id, target_staff_id, 'attendance.correct'
    )
  ) then
    raise exception using errcode = '42501', message = 'attendance_branch_not_authorized';
  end if;
  return app_private.review_attendance_correction_unscoped_legacy(
    p_correction_id, p_decision, p_note
  );
end;
$$;

revoke all on function public.review_attendance_correction(uuid, text, text)
from public, anon;
grant execute on function public.review_attendance_correction(uuid, text, text)
to authenticated, service_role;

alter function public.review_leave_request(uuid, text, text)
set schema app_private;
alter function app_private.review_leave_request(uuid, text, text)
rename to review_leave_request_unscoped_legacy;
revoke all on function app_private.review_leave_request_unscoped_legacy(uuid, text, text)
from public, anon, authenticated;

create function public.review_leave_request(
  p_leave_request_id uuid,
  p_decision text,
  p_note text
)
returns public.leave_requests
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_tenant_id uuid;
  target_staff_id uuid;
begin
  select request.tenant_id, request.staff_id
  into target_tenant_id, target_staff_id
  from public.leave_requests request
  where request.id = p_leave_request_id;
  if target_tenant_id is null then
    raise exception using errcode = 'P0002', message = 'leave_request_not_found';
  end if;
  if not (
    auth.role() = 'service_role'
    or app_private.has_staff_capability(
      target_tenant_id, target_staff_id, 'leave.review'
    )
  ) then
    raise exception using errcode = '42501', message = 'leave_branch_not_authorized';
  end if;
  return app_private.review_leave_request_unscoped_legacy(
    p_leave_request_id, p_decision, p_note
  );
end;
$$;

revoke all on function public.review_leave_request(uuid, text, text)
from public, anon;
grant execute on function public.review_leave_request(uuid, text, text)
to authenticated, service_role;

alter function public.generate_payroll_draft(uuid, uuid)
set schema app_private;
alter function app_private.generate_payroll_draft(uuid, uuid)
rename to generate_payroll_draft_unscoped_legacy;
revoke all on function app_private.generate_payroll_draft_unscoped_legacy(uuid, uuid)
from public, anon, authenticated;

create function public.generate_payroll_draft(
  p_tenant_id uuid,
  p_period_id uuid
)
returns public.payroll_runs
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if not (
    auth.role() = 'service_role'
    or app_private.has_tenant_wide_capability(p_tenant_id, 'payroll.prepare')
  ) then
    raise exception using errcode = '42501', message = 'tenant_wide_payroll_required';
  end if;
  return app_private.generate_payroll_draft_unscoped_legacy(p_tenant_id, p_period_id);
end;
$$;

revoke all on function public.generate_payroll_draft(uuid, uuid)
from public, anon;
grant execute on function public.generate_payroll_draft(uuid, uuid)
to authenticated, service_role;

create or replace function public.update_platform_tenant_status(
  p_tenant_id uuid,
  p_expected_status text,
  p_next_status text,
  p_reason text
)
returns public.tenants
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  current_tenant public.tenants;
begin
  if not app_private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'platform_admin_required';
  end if;
  if p_expected_status is null
    or p_expected_status not in ('onboarding', 'active', 'restricted', 'suspended', 'archived') then
    raise exception using errcode = '22023', message = 'invalid_expected_tenant_status';
  end if;
  if p_next_status is null
    or p_next_status not in ('onboarding', 'active', 'restricted', 'suspended', 'archived') then
    raise exception using errcode = '22023', message = 'invalid_tenant_status';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 4 then
    raise exception using errcode = '22023', message = 'tenant_status_reason_required';
  end if;

  select tenant.* into current_tenant
  from public.tenants tenant
  where tenant.id = p_tenant_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'tenant_not_found';
  end if;
  if current_tenant.status is distinct from p_expected_status then
    raise exception using errcode = '40001', message = 'tenant_status_changed';
  end if;
  if current_tenant.status = p_next_status then
    return current_tenant;
  end if;

  update public.tenants tenant
  set status = p_next_status,
      onboarding_state = tenant.onboarding_state || jsonb_build_object(
        'lastStatusReason', trim(p_reason),
        'lastStatusChangedAt', now(),
        'lastStatusChangedBy', auth.uid()
      ),
      archived_at = case when p_next_status = 'archived' then now() else null end,
      archived_by = case when p_next_status = 'archived' then auth.uid() else null end,
      updated_by = auth.uid()
  where tenant.id = p_tenant_id
  returning tenant.* into current_tenant;

  return current_tenant;
end;
$$;

revoke all on function public.update_platform_tenant_status(uuid, text, text, text)
from public, anon;
grant execute on function public.update_platform_tenant_status(uuid, text, text, text)
to authenticated;
revoke update on public.tenants from authenticated;

-- A single guarded settings transition preserves optimistic concurrency and
-- keeps notification choices inside the existing JSON settings envelope.
create or replace function public.update_tenant_workspace_settings(
  p_tenant_id uuid,
  p_expected_version integer,
  p_timezone text,
  p_locale text,
  p_attendance_day_close_time time,
  p_payroll_day smallint,
  p_enabled_locales text[],
  p_date_format text,
  p_support_email text,
  p_notification_preferences jsonb,
  p_reason text
)
returns public.tenant_settings
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  result public.tenant_settings;
begin
  if not app_private.has_tenant_wide_capability(p_tenant_id, 'tenant.settings.manage') then
    raise exception using errcode = '42501', message = 'tenant_settings_not_authorized';
  end if;
  if p_expected_version is null or p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'settings_version_required';
  end if;
  perform 1 from pg_catalog.pg_timezone_names zone where zone.name = p_timezone;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_tenant_timezone';
  end if;
  if p_locale is null or p_locale !~ '^[a-z]{2}(-[A-Z]{2})?$' then
    raise exception using errcode = '22023', message = 'invalid_tenant_locale';
  end if;
  if p_attendance_day_close_time is null then
    raise exception using errcode = '22023', message = 'attendance_close_time_required';
  end if;
  if p_payroll_day is null or p_payroll_day not between 1 and 28 then
    raise exception using errcode = '22023', message = 'invalid_payroll_day';
  end if;
  if coalesce(cardinality(p_enabled_locales), 0) = 0
    or exists (
      select 1 from unnest(p_enabled_locales) locale
      where locale is null or locale !~ '^[a-z]{2}(-[A-Z]{2})?$'
    ) then
    raise exception using errcode = '22023', message = 'invalid_enabled_locales';
  end if;
  if p_date_format is null or p_date_format not in ('dd MMM yyyy', 'dd-MM-yyyy', 'yyyy-MM-dd') then
    raise exception using errcode = '22023', message = 'invalid_date_format';
  end if;
  if nullif(trim(coalesce(p_support_email, '')), '') is not null
    and lower(trim(p_support_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using errcode = '22023', message = 'invalid_support_email';
  end if;
  if p_notification_preferences is null
    or jsonb_typeof(p_notification_preferences) <> 'object'
    or exists (
      select 1
      from jsonb_each(p_notification_preferences) preference
      where preference.key not in ('attendance', 'leave', 'payroll')
        or jsonb_typeof(preference.value) <> 'boolean'
    ) then
    raise exception using errcode = '22023', message = 'invalid_notification_preferences';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 4 then
    raise exception using errcode = '22023', message = 'settings_change_reason_required';
  end if;

  select settings.* into result
  from public.tenant_settings settings
  where settings.tenant_id = p_tenant_id
    and settings.archived_at is null
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'tenant_settings_not_found';
  end if;
  if result.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'tenant_settings_changed';
  end if;

  update public.tenants tenant
  set timezone = p_timezone,
      locale = p_locale,
      onboarding_state = tenant.onboarding_state || jsonb_build_object(
        'lastSettingsReason', trim(p_reason),
        'lastSettingsChangedAt', now(),
        'lastSettingsChangedBy', auth.uid()
      ),
      updated_by = auth.uid()
  where tenant.id = p_tenant_id;

  update public.tenant_settings settings
  set attendance_day_close_time = p_attendance_day_close_time,
      payroll_day = p_payroll_day,
      enabled_locales = array(
        select distinct locale from unnest(p_enabled_locales) locale order by locale
      ),
      date_format = p_date_format,
      support_email = nullif(lower(trim(p_support_email)), ''),
      settings = settings.settings || jsonb_build_object(
        'notificationPreferences', p_notification_preferences,
        'lastChangeReason', trim(p_reason)
      ),
      updated_by = auth.uid()
  where settings.id = result.id
  returning settings.* into result;

  return result;
end;
$$;

revoke all on function public.update_tenant_workspace_settings(
  uuid, integer, text, text, time, smallint, text[], text, text, jsonb, text
) from public, anon;
grant execute on function public.update_tenant_workspace_settings(
  uuid, integer, text, text, time, smallint, text[], text, text, jsonb, text
) to authenticated;
revoke insert, update, delete on public.tenant_settings from authenticated;

-- Self-service identity is returned by the database so the UI never needs to
-- guess the signed-in employee or display demo profile data in production.
create or replace function public.get_self_service_profile(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_staff_id uuid;
  result jsonb;
begin
  target_staff_id := app_private.current_staff_id(p_tenant_id);
  if target_staff_id is null then
    raise exception using errcode = '42501', message = 'self_service_profile_required';
  end if;

  select jsonb_build_object(
    'staffId', staff.id,
    'fullName', staff.full_name,
    'staffCode', staff.staff_code::text,
    'workEmail', staff.work_email,
    'phone', staff.phone,
    'employmentStatus', staff.employment_status,
    'joinedOn', staff.joined_on,
    'branchId', branch.id,
    'branchName', branch.name,
    'designation', coalesce(designation.name, 'Team member'),
    'tenantId', tenant.id,
    'tenantName', tenant.display_name,
    'locale', tenant.locale,
    'timezone', tenant.timezone
  ) into result
  from public.staff staff
  join public.branches branch
    on branch.id = staff.branch_id and branch.tenant_id = staff.tenant_id
  join public.tenants tenant on tenant.id = staff.tenant_id
  left join public.designations designation on designation.id = staff.designation_id
  where staff.id = target_staff_id
    and staff.tenant_id = p_tenant_id
    and staff.archived_at is null;

  if result is null then
    raise exception using errcode = 'P0002', message = 'self_service_profile_not_found';
  end if;
  return result;
end;
$$;

revoke all on function public.get_self_service_profile(uuid) from public, anon;
grant execute on function public.get_self_service_profile(uuid) to authenticated;

create or replace function public.submit_leave_request(
  p_tenant_id uuid,
  p_leave_type_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_day_fraction numeric,
  p_reason text
)
returns public.leave_requests
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_staff_id uuid;
  target_branch_id uuid;
  tenant_timezone text;
  business_date date;
  leave_type public.leave_types;
  balance public.leave_balances;
  requested_days_value numeric(6,2);
  pending_days numeric(6,2);
  approved_days numeric(6,2);
  entitlement_days numeric(6,2);
  result public.leave_requests;
begin
  target_staff_id := app_private.current_staff_id(p_tenant_id);
  if target_staff_id is null then
    raise exception using errcode = '42501', message = 'self_service_profile_required';
  end if;
  select tenant.timezone into strict tenant_timezone
  from public.tenants tenant
  where tenant.id = p_tenant_id
    and tenant.archived_at is null;
  business_date := pg_catalog.timezone(tenant_timezone, now())::date;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception using errcode = '22023', message = 'invalid_leave_dates';
  end if;
  if extract(year from p_starts_on) <> extract(year from p_ends_on) then
    raise exception using errcode = '22023', message = 'leave_must_remain_in_calendar_year';
  end if;
  if p_starts_on < business_date then
    raise exception using errcode = '22023', message = 'leave_cannot_start_in_past';
  end if;
  if p_day_fraction not in (0.5, 1) or (p_day_fraction = 0.5 and p_starts_on <> p_ends_on) then
    raise exception using errcode = '22023', message = 'invalid_leave_day_fraction';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 4 or length(trim(p_reason)) > 1000 then
    raise exception using errcode = '22023', message = 'leave_reason_required';
  end if;

  select kind.* into leave_type
  from public.leave_types kind
  where kind.id = p_leave_type_id
    and kind.tenant_id = p_tenant_id
    and kind.archived_at is null;
  if not found then
    raise exception using errcode = '23503', message = 'leave_type_not_found';
  end if;
  if p_day_fraction = 0.5 and not leave_type.allows_half_day then
    raise exception using errcode = '22023', message = 'leave_type_disallows_half_day';
  end if;
  if leave_type.requires_attachment then
    raise exception using errcode = '22023', message = 'leave_attachment_required';
  end if;

  select staff.branch_id into strict target_branch_id
  from public.staff staff
  where staff.id = target_staff_id and staff.tenant_id = p_tenant_id;

  -- Serialize all submissions for one employee so overlap and balance checks
  -- cannot be raced by concurrent browser tabs.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_tenant_id::text || ':' || target_staff_id::text, 0)
  );

  select count(*)::numeric * p_day_fraction into requested_days_value
  from generate_series(p_starts_on, p_ends_on, interval '1 day') day
  left join lateral (
    select shift.working_weekdays
    from public.staff_shift_assignments assignment
    join public.shift_templates shift
      on shift.id = assignment.shift_template_id
     and shift.tenant_id = assignment.tenant_id
    where assignment.tenant_id = p_tenant_id
      and assignment.staff_id = target_staff_id
      and assignment.archived_at is null
      and assignment.effective_from <= day::date
      and (assignment.effective_to is null or assignment.effective_to >= day::date)
      and shift.archived_at is null
    order by assignment.effective_from desc
    limit 1
  ) schedule on true
  left join lateral (
    select calendar_day.day_kind
    from public.calendar_days calendar_day
    join public.holiday_calendars calendar
      on calendar.id = calendar_day.holiday_calendar_id
     and calendar.tenant_id = calendar_day.tenant_id
    where calendar_day.tenant_id = p_tenant_id
      and calendar_day.local_date = day::date
      and calendar_day.archived_at is null
      and calendar.archived_at is null
      and (calendar.branch_id is null or calendar.branch_id = target_branch_id)
    order by (calendar.branch_id = target_branch_id) desc
    limit 1
  ) calendar_override on true
  where coalesce(
    calendar_override.day_kind,
    case
      when extract(isodow from day)::smallint = any(
        coalesce(schedule.working_weekdays, array[1,2,3,4,5,6]::smallint[])
      ) then 'working_day'
      else 'weekly_off'
    end
  ) in ('working_day', 'special_working_day');
  if requested_days_value <= 0 then
    raise exception using errcode = '22023', message = 'leave_requires_working_day';
  end if;

  perform 1
  from public.leave_requests request
  where request.tenant_id = p_tenant_id
    and request.staff_id = target_staff_id
    and request.state in ('submitted', 'needs_information', 'approved')
    and request.archived_at is null
    and daterange(request.starts_on, request.ends_on, '[]')
      && daterange(p_starts_on, p_ends_on, '[]');
  if found then
    raise exception using errcode = '23P01', message = 'overlapping_leave_request';
  end if;

  if leave_type.is_paid then
    select leave_balance.* into balance
    from public.leave_balances leave_balance
    where leave_balance.tenant_id = p_tenant_id
      and leave_balance.staff_id = target_staff_id
      and leave_balance.leave_type_id = p_leave_type_id
      and leave_balance.year = extract(year from p_starts_on)::integer
    for update;

    entitlement_days := case
      when balance.id is null then leave_type.annual_allowance_days
      else balance.opening_days + balance.accrued_days + balance.adjustment_days
    end;
    select
      coalesce(sum(request.requested_days) filter (
        where request.state in ('submitted', 'needs_information')
      ), 0),
      coalesce(sum(request.requested_days) filter (
        where request.state = 'approved'
      ), 0)
    into pending_days, approved_days
    from public.leave_requests request
    where request.tenant_id = p_tenant_id
      and request.staff_id = target_staff_id
      and request.leave_type_id = p_leave_type_id
      and extract(year from request.starts_on) = extract(year from p_starts_on)
      and request.archived_at is null;

    approved_days := greatest(approved_days, coalesce(balance.used_days, 0));
    if pending_days + approved_days + requested_days_value > entitlement_days then
      raise exception using errcode = '22023', message = 'insufficient_leave_balance';
    end if;
  end if;

  insert into public.leave_requests (
    tenant_id, staff_id, leave_type_id, starts_on, ends_on, day_fraction,
    requested_days, reason, state, submitted_at, created_by, updated_by
  ) values (
    p_tenant_id, target_staff_id, p_leave_type_id, p_starts_on, p_ends_on,
    p_day_fraction, requested_days_value, trim(p_reason), 'submitted', now(),
    auth.uid(), auth.uid()
  ) returning * into result;

  insert into public.leave_request_events (
    tenant_id, leave_request_id, event_kind, from_state, to_state, note, actor_id
  ) values (
    p_tenant_id, result.id, 'submitted', null, 'submitted', trim(p_reason), auth.uid()
  );

  return result;
end;
$$;

revoke all on function public.submit_leave_request(uuid, uuid, date, date, numeric, text)
from public, anon;
grant execute on function public.submit_leave_request(uuid, uuid, date, date, numeric, text)
to authenticated;
revoke insert, update, delete on public.leave_requests from authenticated;

-- Applying an approved adjustment must update the item and run totals exactly
-- once. The proposed row remains the immutable explanation of the decision.
create or replace function public.decide_payroll_adjustment(
  p_adjustment_id uuid,
  p_decision public.adjustment_state,
  p_note text
)
returns public.payroll_adjustments
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  adjustment public.payroll_adjustments;
  item public.payroll_items;
begin
  select candidate.* into strict adjustment
  from public.payroll_adjustments candidate
  where candidate.id = p_adjustment_id
  for update;
  if not app_private.has_tenant_wide_capability(adjustment.tenant_id, 'payroll.approve') then
    raise exception using errcode = '42501', message = 'payroll_adjustment_not_authorized';
  end if;
  if adjustment.state <> 'proposed' or p_decision not in ('approved', 'rejected') then
    raise exception using errcode = '55000', message = 'invalid_adjustment_transition';
  end if;
  perform 1
  from public.payroll_runs run
  where run.id = adjustment.payroll_run_id
    and run.tenant_id = adjustment.tenant_id
    and run.state = 'review'
  for update;
  if not found then
    raise exception using errcode = '55000', message = 'payroll_run_not_in_review';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception using errcode = '22023', message = 'decision_note_required';
  end if;

  if p_decision = 'approved' then
    select payroll_item.* into strict item
    from public.payroll_items payroll_item
    where payroll_item.id = adjustment.payroll_item_id
      and payroll_item.tenant_id = adjustment.tenant_id
    for update;

    if adjustment.kind = 'deduction' and adjustment.amount_paisa > item.net_paisa then
      raise exception using errcode = '22023', message = 'adjustment_exceeds_net_pay';
    end if;

    update public.payroll_items payroll_item
    set gross_paisa = payroll_item.gross_paisa
          + case when adjustment.kind = 'earning' then adjustment.amount_paisa else 0 end,
        deductions_paisa = payroll_item.deductions_paisa
          + case when adjustment.kind = 'deduction' then adjustment.amount_paisa else 0 end,
        net_paisa = payroll_item.net_paisa
          + case when adjustment.kind = 'earning' then adjustment.amount_paisa
                 else -adjustment.amount_paisa end,
        updated_by = auth.uid()
    where payroll_item.id = item.id;
  end if;

  update public.payroll_adjustments candidate
  set state = p_decision,
      approved_at = case when p_decision = 'approved' then now() else null end,
      approved_by = case when p_decision = 'approved' then auth.uid() else null end,
      rejected_at = case when p_decision = 'rejected' then now() else null end,
      rejected_by = case when p_decision = 'rejected' then auth.uid() else null end,
      decision_note = trim(p_note),
      updated_by = auth.uid()
  where candidate.id = p_adjustment_id
  returning candidate.* into adjustment;

  update public.payroll_runs run
  set totals = (
    select jsonb_build_object(
      'grossPaisa', coalesce(sum(payroll_item.gross_paisa), 0),
      'deductionsPaisa', coalesce(sum(payroll_item.deductions_paisa), 0),
      'netPaisa', coalesce(sum(payroll_item.net_paisa), 0),
      'staffCount', count(*)
    )
    from public.payroll_items payroll_item
    where payroll_item.payroll_run_id = adjustment.payroll_run_id
  ),
  updated_by = auth.uid()
  where run.id = adjustment.payroll_run_id;

  return adjustment;
end;
$$;

alter table public.payroll_approvals
drop constraint if exists payroll_approvals_action_check;
alter table public.payroll_approvals
add constraint payroll_approvals_action_check
check (action in ('submitted', 'approved', 'locked', 'reopened', 'reversed', 'payment_recorded'));

alter table public.payment_records
add column if not exists notes text;
alter table public.payment_records
drop constraint if exists payment_records_tenant_id_payment_reference_key;
create unique index if not exists payment_records_item_reference_unique
on public.payment_records (tenant_id, payroll_item_id, payment_reference)
where state <> 'reversed';

create or replace function public.transition_payroll_run(
  p_run_id uuid,
  p_target_state public.payroll_run_state,
  p_note text
)
returns public.payroll_runs
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  run_row public.payroll_runs;
  required_capability text;
  unresolved_count integer;
  unpaid_count integer;
  paid_item_count integer;
  item_count integer;
  previous_state public.payroll_run_state;
begin
  select run.* into strict run_row
  from public.payroll_runs run where run.id = p_run_id for update;
  previous_state := run_row.state;
  required_capability := case p_target_state
    when 'review' then 'payroll.prepare'
    when 'approved' then 'payroll.approve'
    when 'locked' then 'payroll.lock'
    when 'partially_paid' then 'payroll.mark_paid'
    when 'paid' then 'payroll.mark_paid'
    when 'reversed' then 'payroll.lock'
    else 'payroll.prepare'
  end;
  if not app_private.has_tenant_wide_capability(run_row.tenant_id, required_capability) then
    raise exception using errcode = '42501', message = 'payroll_transition_not_authorized';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception using errcode = '22023', message = 'payroll_transition_note_required';
  end if;
  if not (
    (run_row.state = 'draft' and p_target_state = 'review') or
    (run_row.state = 'review' and p_target_state in ('draft', 'approved')) or
    (run_row.state = 'approved' and p_target_state in ('review', 'locked')) or
    (run_row.state = 'locked' and p_target_state in ('partially_paid', 'paid', 'reversed')) or
    (run_row.state = 'partially_paid' and p_target_state in ('paid', 'reversed')) or
    (run_row.state = 'paid' and p_target_state = 'reversed')
  ) then
    raise exception using errcode = '55000', message = 'invalid_payroll_state_transition';
  end if;
  if run_row.is_stale and p_target_state in ('approved', 'locked') then
    raise exception using errcode = '55000', message = 'stale_payroll_requires_recalculation';
  end if;
  if p_target_state in ('approved', 'locked') then
    select count(*) into unresolved_count
    from public.payroll_adjustments adjustment
    where adjustment.payroll_run_id = p_run_id and adjustment.state = 'proposed';
    if unresolved_count > 0 then
      raise exception using errcode = '55000', message = 'payroll_adjustments_require_decision';
    end if;
  end if;
  if p_target_state in ('partially_paid', 'paid') then
    select
      count(*) filter (where coalesce(payment.paid_paisa, 0) < item.net_paisa),
      count(*) filter (where coalesce(payment.paid_paisa, 0) > 0),
      count(*)
    into unpaid_count, paid_item_count, item_count
    from public.payroll_items item
    left join lateral (
      select sum(record.amount_paisa) as paid_paisa
      from public.payment_records record
      where record.payroll_item_id = item.id
        and record.state in ('recorded', 'verified')
    ) payment on true
    where item.payroll_run_id = p_run_id;

    if item_count = 0 then
      raise exception using errcode = '55000', message = 'payroll_run_has_no_items';
    end if;
    if p_target_state = 'paid' and unpaid_count > 0 then
      raise exception using errcode = '55000', message = 'payment_evidence_incomplete';
    end if;
    if p_target_state = 'partially_paid' and (paid_item_count = 0 or unpaid_count = 0) then
      raise exception using errcode = '55000', message = 'partial_payment_state_mismatch';
    end if;
  end if;

  update public.payroll_runs run
  set state = p_target_state,
      approved_at = case when p_target_state = 'approved' then now() else run.approved_at end,
      approved_by = case when p_target_state = 'approved' then auth.uid() else run.approved_by end,
      locked_at = case when p_target_state = 'locked' then now() else run.locked_at end,
      locked_by = case when p_target_state = 'locked' then auth.uid() else run.locked_by end,
      reversed_at = case when p_target_state = 'reversed' then now() else run.reversed_at end,
      reversed_by = case when p_target_state = 'reversed' then auth.uid() else run.reversed_by end,
      reversal_reason = case when p_target_state = 'reversed' then trim(p_note) else run.reversal_reason end,
      updated_by = auth.uid()
  where run.id = p_run_id
  returning run.* into run_row;

  insert into public.payroll_approvals (
    tenant_id, payroll_run_id, action, from_state, to_state, note, actor_id
  ) values (
    run_row.tenant_id,
    run_row.id,
    case p_target_state
      when 'review' then 'submitted'
      when 'approved' then 'approved'
      when 'locked' then 'locked'
      when 'reversed' then 'reversed'
      when 'partially_paid' then 'payment_recorded'
      when 'paid' then 'payment_recorded'
      else 'reopened'
    end,
    previous_state,
    p_target_state,
    trim(p_note),
    auth.uid()
  );
  return run_row;
end;
$$;

create or replace function public.record_payroll_payment(
  p_run_id uuid,
  p_payment_reference text,
  p_paid_at timestamptz,
  p_method text,
  p_note text
)
returns public.payroll_runs
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  run_row public.payroll_runs;
  item record;
  outstanding_paisa bigint;
  inserted_count integer := 0;
begin
  select run.* into strict run_row
  from public.payroll_runs run where run.id = p_run_id for update;
  if not app_private.has_tenant_wide_capability(run_row.tenant_id, 'payroll.mark_paid') then
    raise exception using errcode = '42501', message = 'payroll_payment_not_authorized';
  end if;
  if run_row.state not in ('locked', 'partially_paid', 'paid') then
    raise exception using errcode = '55000', message = 'payroll_must_be_locked_before_payment';
  end if;
  if length(trim(coalesce(p_payment_reference, ''))) not between 2 and 100 then
    raise exception using errcode = '22023', message = 'payment_reference_required';
  end if;
  if p_paid_at is null or p_paid_at > now() + interval '5 minutes' then
    raise exception using errcode = '22023', message = 'invalid_payment_time';
  end if;
  if p_method not in ('bank_transfer', 'cash', 'cheque', 'wallet') then
    raise exception using errcode = '22023', message = 'invalid_payment_method';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception using errcode = '22023', message = 'payment_note_required';
  end if;

  for item in
    select payroll_item.id, payroll_item.net_paisa
    from public.payroll_items payroll_item
    where payroll_item.payroll_run_id = p_run_id
      and payroll_item.tenant_id = run_row.tenant_id
    order by payroll_item.id
    for update
  loop
    select item.net_paisa - coalesce(sum(record.amount_paisa), 0)
    into outstanding_paisa
    from public.payment_records record
    where record.payroll_item_id = item.id
      and record.state in ('recorded', 'verified');

    if outstanding_paisa > 0 then
      insert into public.payment_records (
        tenant_id, payroll_run_id, payroll_item_id, amount_paisa, currency_code,
        method, payment_reference, paid_at, state, notes, created_by, updated_by
      ) values (
        run_row.tenant_id, p_run_id, item.id, outstanding_paisa, 'PKR', p_method,
        trim(p_payment_reference), p_paid_at, 'recorded', trim(p_note), auth.uid(), auth.uid()
      )
      on conflict (tenant_id, payroll_item_id, payment_reference)
        where state <> 'reversed'
      do nothing;
      if found then inserted_count := inserted_count + 1; end if;
    end if;
  end loop;

  if not exists (select 1 from public.payroll_items where payroll_run_id = p_run_id) then
    raise exception using errcode = '55000', message = 'payroll_run_has_no_items';
  end if;
  if run_row.state = 'paid' and inserted_count = 0 then
    return run_row;
  end if;

  return public.transition_payroll_run(
    p_run_id,
    'paid'::public.payroll_run_state,
    trim(p_note)
  );
end;
$$;

revoke all on function public.record_payroll_payment(uuid, text, timestamptz, text, text)
from public, anon;
grant execute on function public.record_payroll_payment(uuid, text, timestamptz, text, text)
to authenticated;
revoke insert, update, delete on public.payment_records from authenticated;

-- Reinviting an existing identity is idempotent. Existing global profile names
-- are never overwritten merely because another tenant grants that user access.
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
  if length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception using errcode = '22023', message = 'owner_name_required';
  end if;
  perform 1 from public.tenants tenant
  where tenant.id = p_tenant_id and tenant.archived_at is null;
  if not found then
    raise exception using errcode = 'P0002', message = 'tenant_not_found';
  end if;

  select role.id into owner_role_id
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
  set full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name),
      display_name = coalesce(nullif(public.profiles.display_name, ''), excluded.display_name);

  insert into public.tenant_memberships (
    tenant_id, user_id, status, created_by, updated_by
  ) values (
    p_tenant_id, p_user_id, 'active', p_actor_id, p_actor_id
  )
  on conflict (tenant_id, user_id) do update
  set status = 'active',
      archived_at = null,
      archived_by = null,
      updated_by = excluded.updated_by
  returning id into new_membership_id;

  insert into public.membership_roles (
    tenant_id, membership_id, role_id, created_by
  ) values (
    p_tenant_id, new_membership_id, owner_role_id, p_actor_id
  )
  on conflict (membership_id, role_id) do nothing;

  update public.tenants tenant
  set onboarding_state = tenant.onboarding_state || jsonb_build_object(
        'ownerInvited', true,
        'ownerInvitationUpdatedAt', now()
      ),
      updated_by = p_actor_id
  where tenant.id = p_tenant_id;

  return new_membership_id;
end;
$$;

revoke all on function public.attach_invited_tenant_owner(uuid, uuid, text, uuid)
from public, anon, authenticated;
grant execute on function public.attach_invited_tenant_owner(uuid, uuid, text, uuid)
to service_role;

-- Report jobs are created only through a capability-aware RPC. The Edge
-- Function finishes each job, stores a private file, and returns a signed URL.
create or replace function public.create_report_export_job(
  p_tenant_id uuid,
  p_report_key text,
  p_format text,
  p_filters jsonb default '{}'::jsonb
)
returns public.export_jobs
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  required_capability text;
  requested_branch_id uuid;
  result public.export_jobs;
begin
  required_capability := case
    when p_report_key in (
      'daily_attendance', 'monthly_attendance', 'late_departure', 'absence', 'missing_punch'
    ) then 'attendance.read'
    when p_report_key = 'leave' then 'leave.review'
    when p_report_key in (
      'payroll_summary', 'payroll_detail', 'adjustment_ledger', 'payment_status'
    ) then 'payroll.read'
    when p_report_key = 'contract_history' then 'contracts.read'
    when p_report_key = 'audit' then 'audit.read'
    else null
  end;
  if required_capability is null then
    raise exception using errcode = '22023', message = 'unsupported_report_key';
  end if;
  if p_format <> 'csv' then
    raise exception using errcode = '22023', message = 'unsupported_export_format';
  end if;
  if p_filters is null or jsonb_typeof(p_filters) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_report_filters';
  end if;

  if nullif(p_filters ->> 'branchId', '') is null then
    if not (
      app_private.has_tenant_wide_capability(p_tenant_id, 'reports.export')
      and app_private.has_tenant_wide_capability(p_tenant_id, required_capability)
    ) then
      raise exception using errcode = '42501', message = 'branch_filter_required';
    end if;
  else
    begin
      requested_branch_id := (p_filters ->> 'branchId')::uuid;
    exception when invalid_text_representation then
      raise exception using errcode = '22023', message = 'invalid_report_branch';
    end;
    if p_report_key in ('payroll_summary', 'audit') then
      raise exception using errcode = '22023', message = 'report_does_not_support_branch_filter';
    end if;
    perform 1 from public.branches branch
    where branch.id = requested_branch_id
      and branch.tenant_id = p_tenant_id
      and branch.archived_at is null;
    if not found then
      raise exception using errcode = '23503', message = 'report_branch_not_found';
    end if;
    if not (
      app_private.has_branch_capability(p_tenant_id, requested_branch_id, 'reports.export')
      and app_private.has_branch_capability(p_tenant_id, requested_branch_id, required_capability)
    ) then
      raise exception using errcode = '42501', message = 'report_branch_not_authorized';
    end if;
  end if;

  insert into public.export_jobs (
    tenant_id, requested_by, report_key, format, filters, state
  ) values (
    p_tenant_id, auth.uid(), p_report_key, p_format, p_filters, 'running'
  ) returning * into result;
  return result;
end;
$$;

revoke all on function public.create_report_export_job(uuid, text, text, jsonb)
from public, anon;
grant execute on function public.create_report_export_job(uuid, text, text, jsonb)
to authenticated;
revoke insert, update, delete on public.export_jobs from authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-private', 'report-private', false, 10485760, array['text/csv'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
