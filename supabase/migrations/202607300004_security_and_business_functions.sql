-- Tenant isolation, capability authorization, storage rules, and deterministic workflows.
create or replace function app_private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'platform_role', '') = 'admin';
$$;

create or replace function app_private.can_access_tenant(target_tenant_id uuid)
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
      where membership.tenant_id = target_tenant_id
        and membership.user_id = auth.uid()
        and membership.status = 'active'
        and membership.archived_at is null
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
    );
$$;

create or replace function app_private.has_capability(target_tenant_id uuid, required_capability text)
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
      join public.role_permissions role_permission
        on role_permission.role_id = membership_role.role_id
       and (role_permission.tenant_id is null or role_permission.tenant_id = membership.tenant_id)
      join public.permissions permission on permission.id = role_permission.permission_id
      where membership.tenant_id = target_tenant_id
        and membership.user_id = auth.uid()
        and membership.status = 'active'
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

create or replace function app_private.has_any_capability(target_tenant_id uuid, required_capabilities text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from unnest(required_capabilities) capability
    where app_private.has_capability(target_tenant_id, capability)
  );
$$;

create or replace function app_private.current_staff_id(target_tenant_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select staff.id
  from public.staff
  where staff.tenant_id = target_tenant_id
    and staff.profile_id = auth.uid()
    and staff.archived_at is null
  limit 1;
$$;

create or replace function app_private.profile_visible(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select
    target_profile_id = auth.uid()
    or app_private.is_platform_admin()
    or exists (
      select 1
      from public.tenant_memberships viewer
      join public.tenant_memberships subject on subject.tenant_id = viewer.tenant_id
      where viewer.user_id = auth.uid()
        and viewer.status = 'active'
        and subject.user_id = target_profile_id
        and subject.status = 'active'
    );
$$;

grant usage on schema app_private to authenticated;
grant execute on function app_private.is_platform_admin() to authenticated;
grant execute on function app_private.can_access_tenant(uuid) to authenticated;
grant execute on function app_private.has_capability(uuid, text) to authenticated;
grant execute on function app_private.has_any_capability(uuid, text[]) to authenticated;
grant execute on function app_private.current_staff_id(uuid) to authenticated;
grant execute on function app_private.profile_visible(uuid) to authenticated;

create or replace view public.my_memberships
with (security_invoker = true)
as
select
  membership.id,
  membership.tenant_id,
  tenant.display_name as tenant_name,
  coalesce(
    array_agg(distinct branch_id) filter (where branch_id is not null),
    '{}'::uuid[]
  ) as branch_ids,
  coalesce(
    array_agg(distinct role.name) filter (where role.id is not null),
    '{}'::text[]
  ) as role_names,
  coalesce(
    array_agg(distinct permission.capability) filter (where permission.id is not null),
    '{}'::text[]
  ) as capabilities
from public.tenant_memberships membership
join public.tenants tenant on tenant.id = membership.tenant_id
left join public.membership_roles membership_role
  on membership_role.membership_id = membership.id
 and membership_role.tenant_id = membership.tenant_id
left join lateral unnest(membership_role.branch_ids) branch_id on true
left join public.roles role on role.id = membership_role.role_id
left join public.role_permissions role_permission on role_permission.role_id = role.id
left join public.permissions permission on permission.id = role_permission.permission_id
where membership.user_id = auth.uid()
  and membership.status = 'active'
  and membership.archived_at is null
group by membership.id, membership.tenant_id, tenant.display_name;

grant select on public.my_memberships to authenticated;

alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.plan_entitlements enable row level security;
alter table public.permissions enable row level security;

create policy tenants_select on public.tenants for select to authenticated
using (app_private.can_access_tenant(id));
create policy tenants_platform_manage on public.tenants for all to authenticated
using (app_private.is_platform_admin()) with check (app_private.is_platform_admin());
create policy profiles_select on public.profiles for select to authenticated
using (app_private.profile_visible(id));
create policy profiles_update_own on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());
create policy plans_public_read on public.plans for select to anon, authenticated
using (is_public and is_active or app_private.is_platform_admin());
create policy plans_platform_manage on public.plans for all to authenticated
using (app_private.is_platform_admin()) with check (app_private.is_platform_admin());
create policy plan_entitlements_public_read on public.plan_entitlements for select to anon, authenticated
using (
  exists (select 1 from public.plans where plans.id = plan_id and plans.is_public and plans.is_active)
  or app_private.is_platform_admin()
);
create policy plan_entitlements_platform_manage on public.plan_entitlements for all to authenticated
using (app_private.is_platform_admin()) with check (app_private.is_platform_admin());
create policy permissions_authenticated_read on public.permissions for select to authenticated using (true);
create policy permissions_platform_manage on public.permissions for all to authenticated
using (app_private.is_platform_admin()) with check (app_private.is_platform_admin());

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'tenant_settings','branches','subscriptions','tenant_entitlements','feature_flags',
    'roles','role_permissions','membership_roles','registered_devices','departments','designations',
    'shift_templates','staff_shift_assignments','holiday_calendars','calendar_days','policy_versions',
    'leave_types','kiosk_devices','external_device_connections','device_sync_runs','import_jobs',
    'import_job_rows'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format(
      'create policy tenant_read on public.%I for select to authenticated using (app_private.can_access_tenant(tenant_id))',
      table_name
    );
  end loop;
end;
$$;

-- Sensitive records have explicit read rules so a staff membership is not a directory-wide grant.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'tenant_memberships','platform_support_sessions','staff','staff_documents',
    'employment_contracts','salary_components','staff_payment_methods','leave_balances',
    'leave_requests','leave_request_events','attendance_events','attendance_days',
    'attendance_corrections','attendance_exceptions','attendance_exception_events',
    'payroll_periods','payroll_runs','payroll_items','payroll_item_components',
    'payroll_adjustments','payroll_approvals','payment_records','payslips',
    'payroll_disputes','payroll_dispute_events','notifications','notification_deliveries',
    'job_runs','job_failures','audit_logs','export_jobs'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end;
$$;

create policy memberships_select on public.tenant_memberships for select to authenticated
using (
  user_id = auth.uid()
  or app_private.has_capability(tenant_id, 'tenant.settings.manage')
  or app_private.is_platform_admin()
);
create policy support_sessions_select on public.platform_support_sessions for select to authenticated
using (
  requested_by = auth.uid()
  or app_private.has_capability(tenant_id, 'tenant.settings.manage')
  or app_private.is_platform_admin()
);
create policy roles_system_read on public.roles for select to authenticated
using (tenant_id is null);
create policy role_permissions_system_read on public.role_permissions for select to authenticated
using (tenant_id is null);

create policy staff_select on public.staff for select to authenticated
using (
  app_private.has_any_capability(tenant_id, array['staff.read','staff.manage'])
  or id = app_private.current_staff_id(tenant_id)
);
create policy staff_documents_select on public.staff_documents for select to authenticated
using (
  app_private.has_any_capability(tenant_id, array['contracts.read','contracts.manage'])
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy contracts_select on public.employment_contracts for select to authenticated
using (
  app_private.has_any_capability(tenant_id, array['contracts.read','contracts.manage'])
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy salary_components_select on public.salary_components for select to authenticated
using (
  app_private.has_any_capability(tenant_id, array['contracts.read','contracts.manage'])
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy payment_methods_select on public.staff_payment_methods for select to authenticated
using (
  app_private.has_capability(tenant_id, 'contracts.manage')
  or staff_id = app_private.current_staff_id(tenant_id)
);

create policy leave_balances_select on public.leave_balances for select to authenticated
using (
  app_private.has_capability(tenant_id, 'leave.review')
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy leave_requests_select on public.leave_requests for select to authenticated
using (
  app_private.has_capability(tenant_id, 'leave.review')
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy leave_events_select on public.leave_request_events for select to authenticated
using (
  app_private.has_capability(tenant_id, 'leave.review')
  or exists (
    select 1 from public.leave_requests request
    where request.id = leave_request_id
      and request.staff_id = app_private.current_staff_id(request.tenant_id)
  )
);

create policy attendance_events_select on public.attendance_events for select to authenticated
using (
  app_private.has_any_capability(tenant_id, array['attendance.read','attendance.correct'])
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy attendance_days_select on public.attendance_days for select to authenticated
using (
  app_private.has_any_capability(tenant_id, array['attendance.read','attendance.correct'])
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy attendance_corrections_select on public.attendance_corrections for select to authenticated
using (
  app_private.has_capability(tenant_id, 'attendance.correct')
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy attendance_exceptions_select on public.attendance_exceptions for select to authenticated
using (
  app_private.has_any_capability(tenant_id, array['attendance.read','attendance.correct'])
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy attendance_exception_events_select on public.attendance_exception_events for select to authenticated
using (
  app_private.has_capability(tenant_id, 'attendance.correct')
  or exists (
    select 1 from public.attendance_exceptions exception
    where exception.id = attendance_exception_id
      and exception.staff_id = app_private.current_staff_id(exception.tenant_id)
  )
);

create policy payroll_periods_select on public.payroll_periods for select to authenticated
using (app_private.has_capability(tenant_id, 'payroll.read'));
create policy payroll_runs_select on public.payroll_runs for select to authenticated
using (app_private.has_capability(tenant_id, 'payroll.read'));
create policy payroll_items_select on public.payroll_items for select to authenticated
using (
  app_private.has_capability(tenant_id, 'payroll.read')
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy payroll_components_select on public.payroll_item_components for select to authenticated
using (
  app_private.has_capability(tenant_id, 'payroll.read')
  or exists (
    select 1 from public.payroll_items item
    where item.id = payroll_item_id and item.staff_id = app_private.current_staff_id(item.tenant_id)
  )
);
create policy payroll_adjustments_select on public.payroll_adjustments for select to authenticated
using (
  app_private.has_capability(tenant_id, 'payroll.read')
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy payroll_approvals_select on public.payroll_approvals for select to authenticated
using (app_private.has_capability(tenant_id, 'payroll.read'));
create policy payment_records_select on public.payment_records for select to authenticated
using (
  app_private.has_capability(tenant_id, 'payroll.read')
  or exists (
    select 1 from public.payroll_items item
    where item.id = payroll_item_id and item.staff_id = app_private.current_staff_id(item.tenant_id)
  )
);
create policy payslips_select on public.payslips for select to authenticated
using (
  app_private.has_capability(tenant_id, 'payroll.read')
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy payroll_disputes_select on public.payroll_disputes for select to authenticated
using (
  app_private.has_capability(tenant_id, 'payroll.read')
  or staff_id = app_private.current_staff_id(tenant_id)
);
create policy payroll_dispute_events_select on public.payroll_dispute_events for select to authenticated
using (
  app_private.has_capability(tenant_id, 'payroll.read')
  or exists (
    select 1 from public.payroll_disputes dispute
    where dispute.id = payroll_dispute_id and dispute.staff_id = app_private.current_staff_id(dispute.tenant_id)
  )
);

create policy notifications_select on public.notifications for select to authenticated
using (user_id = auth.uid());
create policy notification_deliveries_select on public.notification_deliveries for select to authenticated
using (
  exists (
    select 1 from public.notifications notification
    where notification.id = notification_id and notification.user_id = auth.uid()
  )
  or app_private.has_capability(tenant_id, 'tenant.settings.manage')
);
create policy job_runs_select on public.job_runs for select to authenticated
using (
  tenant_id is not null
  and app_private.has_capability(tenant_id, 'tenant.settings.manage')
  or app_private.is_platform_admin()
);
create policy job_failures_select on public.job_failures for select to authenticated
using (
  tenant_id is not null
  and app_private.has_capability(tenant_id, 'tenant.settings.manage')
  or app_private.is_platform_admin()
);
create policy audit_logs_select on public.audit_logs for select to authenticated
using (
  tenant_id is not null and app_private.has_capability(tenant_id, 'audit.read')
  or app_private.is_platform_admin()
);
create policy export_jobs_select on public.export_jobs for select to authenticated
using (
  requested_by = auth.uid()
  or app_private.has_capability(tenant_id, 'reports.export')
);

create or replace view public.current_staff_status
with (security_invoker = true)
as
select
  staff.tenant_id,
  staff.branch_id,
  staff.id as staff_id,
  staff.full_name,
  staff.staff_code::text,
  coalesce(designation.name, department.name, 'Team member') as role_label,
  coalesce(day.status, 'expected'::public.attendance_day_status)::text as attendance_status,
  day.first_check_in,
  day.last_check_out,
  count(exception.id) filter (where exception.state <> 'resolved')::integer as exception_count,
  case when bool_or(exception.payroll_impacting and exception.state <> 'resolved')
    then 'blocking' else 'clear' end as payroll_impact_state
from public.staff
join public.tenants tenant on tenant.id = staff.tenant_id
left join public.designations designation on designation.id = staff.designation_id
left join public.departments department on department.id = staff.department_id
left join public.attendance_days day
  on day.tenant_id = staff.tenant_id
 and day.staff_id = staff.id
 and day.local_date = (now() at time zone tenant.timezone)::date
left join public.attendance_exceptions exception
  on exception.attendance_day_id = day.id
where staff.archived_at is null and staff.employment_status in ('active', 'on_leave')
group by staff.tenant_id, staff.branch_id, staff.id, staff.full_name, staff.staff_code,
  designation.name, department.name, day.status, day.first_check_in, day.last_check_out;

create or replace view public.today_summaries
with (security_invoker = true)
as
select
  staff.tenant_id,
  staff.branch_id,
  (now() at time zone tenant.timezone)::date as local_date,
  count(*)::integer as expected_count,
  count(*) filter (where day.status in ('present','late_within_grace','late_beyond_grace'))::integer as present_count,
  count(*) filter (where day.status in ('late_within_grace','late_beyond_grace'))::integer as late_count,
  count(*) filter (where day.status in ('absent','missing_check_in'))::integer as absent_count,
  count(*) filter (where day.status = 'on_leave')::integer as leave_count,
  count(*) filter (where day.status = 'missing_check_in')::integer as missing_check_in_count,
  count(*) filter (where day.status = 'missing_check_out')::integer as missing_check_out_count,
  (
    select count(*) from public.leave_requests request
    where request.tenant_id = staff.tenant_id and request.state = 'submitted'
      and request.starts_on <= (now() at time zone tenant.timezone)::date
  )::integer as pending_leave_count,
  (
    select count(*) from public.attendance_corrections correction
    where correction.tenant_id = staff.tenant_id and correction.state in ('submitted','needs_information')
  )::integer as open_correction_count,
  (
    select count(*) from public.attendance_events event
    where event.tenant_id = staff.tenant_id and event.branch_id = staff.branch_id
      and event.verification_status = 'pending'
  )::integer as offline_pending_count,
  (
    select count(*) from public.attendance_exceptions exception
    where exception.tenant_id = staff.tenant_id and exception.branch_id = staff.branch_id
      and exception.state <> 'resolved' and exception.payroll_impacting
  )::integer as payroll_blocking_count,
  greatest(coalesce(max(day.updated_at), now()), coalesce(max(staff.updated_at), now())) as refreshed_at
from public.staff
join public.tenants tenant on tenant.id = staff.tenant_id
left join public.attendance_days day
  on day.tenant_id = staff.tenant_id and day.staff_id = staff.id
 and day.local_date = (now() at time zone tenant.timezone)::date
where staff.archived_at is null and staff.employment_status in ('active','on_leave')
group by staff.tenant_id, staff.branch_id, tenant.timezone;

create or replace view public.attention_inbox
with (security_invoker = true)
as
select
  exception.tenant_id,
  exception.branch_id,
  exception.id,
  case
    when exception.payroll_impacting then 'payroll_blocking'
    when exception.kind = 'missing_check_in' then 'missing_check_in'
    when exception.kind = 'missing_check_out' then 'missing_check_out'
    when exception.kind = 'device_import_failure' then 'device_import_failure'
    else 'informational'
  end as priority_kind,
  exception.title,
  exception.explanation as priority_explanation,
  staff.full_name as staff_name,
  exception.local_date,
  case exception.state
    when 'awaiting_staff' then 'awaiting_staff'
    when 'awaiting_manager' then 'awaiting_manager'
    when 'resolved' then 'resolved'
    else 'open'
  end as state,
  exception.payroll_impacting,
  exception.created_at
from public.attendance_exceptions exception
left join public.staff on staff.id = exception.staff_id
where exception.archived_at is null
union all
select
  request.tenant_id,
  staff.branch_id,
  request.id,
  'leave_begins_today',
  'Leave begins soon',
  'A submitted leave request begins today or tomorrow and needs a timely decision.',
  staff.full_name,
  request.starts_on,
  'awaiting_manager',
  false,
  request.created_at
from public.leave_requests request
join public.staff on staff.id = request.staff_id
join public.tenants tenant on tenant.id = request.tenant_id
where request.state = 'submitted'
  and request.starts_on <= (now() at time zone tenant.timezone)::date + 1
union all
select
  correction.tenant_id,
  staff.branch_id,
  correction.id,
  'correction_request',
  'Attendance correction requested',
  correction.reason,
  staff.full_name,
  day.local_date,
  'awaiting_manager',
  true,
  correction.created_at
from public.attendance_corrections correction
join public.attendance_days day on day.id = correction.attendance_day_id
join public.staff on staff.id = correction.staff_id
where correction.state in ('submitted','needs_information');

create or replace view public.payroll_readiness
with (security_invoker = true)
as
select
  run.tenant_id,
  staff.branch_id,
  period.id as period_id,
  period.label,
  period.starts_on as period_start,
  case run.state when 'partially_paid' then 'locked' else run.state::text end as state,
  count(day.id) filter (
    where day.status not in ('missing_check_in','missing_check_out','pending_verification','expected')
  )::integer as resolved_days,
  count(day.id)::integer as total_days,
  count(distinct exception.id) filter (
    where exception.state <> 'resolved' and exception.payroll_impacting
  )::integer as blocking_cases,
  run.is_stale
from public.payroll_runs run
join public.payroll_periods period on period.id = run.payroll_period_id
join public.payroll_items item on item.payroll_run_id = run.id
join public.staff on staff.id = item.staff_id
left join public.attendance_days day
  on day.staff_id = staff.id and day.local_date between period.starts_on and period.ends_on
left join public.attendance_exceptions exception on exception.attendance_day_id = day.id
where run.archived_at is null
group by run.tenant_id, staff.branch_id, period.id, period.label, period.starts_on, run.state, run.is_stale;

grant select on public.current_staff_status, public.today_summaries,
  public.attention_inbox, public.payroll_readiness to authenticated;

-- Self-service rows remain narrower than general tenant access when no management capability exists.
create policy staff_manage_insert on public.staff for insert to authenticated
with check (app_private.has_capability(tenant_id, 'staff.manage'));
create policy staff_manage_update on public.staff for update to authenticated
using (app_private.has_capability(tenant_id, 'staff.manage'))
with check (app_private.has_capability(tenant_id, 'staff.manage'));
create policy people_manage_insert on public.departments for insert to authenticated
with check (app_private.has_capability(tenant_id, 'staff.manage'));
create policy people_manage_update on public.departments for update to authenticated
using (app_private.has_capability(tenant_id, 'staff.manage'))
with check (app_private.has_capability(tenant_id, 'staff.manage'));
create policy designations_manage_insert on public.designations for insert to authenticated
with check (app_private.has_capability(tenant_id, 'staff.manage'));
create policy designations_manage_update on public.designations for update to authenticated
using (app_private.has_capability(tenant_id, 'staff.manage'))
with check (app_private.has_capability(tenant_id, 'staff.manage'));

create policy contracts_manage_all on public.employment_contracts for all to authenticated
using (app_private.has_capability(tenant_id, 'contracts.manage'))
with check (app_private.has_capability(tenant_id, 'contracts.manage'));
create policy salary_components_manage_all on public.salary_components for all to authenticated
using (app_private.has_capability(tenant_id, 'contracts.manage'))
with check (app_private.has_capability(tenant_id, 'contracts.manage'));
create policy payment_methods_manage_all on public.staff_payment_methods for all to authenticated
using (app_private.has_capability(tenant_id, 'contracts.manage'))
with check (app_private.has_capability(tenant_id, 'contracts.manage'));

create policy branches_manage_all on public.branches for all to authenticated
using (app_private.has_capability(tenant_id, 'branches.manage'))
with check (app_private.has_capability(tenant_id, 'branches.manage'));
create policy tenant_settings_manage_all on public.tenant_settings for all to authenticated
using (app_private.has_capability(tenant_id, 'tenant.settings.manage'))
with check (app_private.has_capability(tenant_id, 'tenant.settings.manage'));
create policy role_manage_all on public.roles for all to authenticated
using (tenant_id is not null and app_private.has_capability(tenant_id, 'tenant.settings.manage'))
with check (tenant_id is not null and app_private.has_capability(tenant_id, 'tenant.settings.manage'));
create policy role_permissions_manage_all on public.role_permissions for all to authenticated
using (tenant_id is not null and app_private.has_capability(tenant_id, 'tenant.settings.manage'))
with check (tenant_id is not null and app_private.has_capability(tenant_id, 'tenant.settings.manage'));
create policy membership_roles_manage_all on public.membership_roles for all to authenticated
using (app_private.has_capability(tenant_id, 'tenant.settings.manage'))
with check (app_private.has_capability(tenant_id, 'tenant.settings.manage'));

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'shift_templates','staff_shift_assignments','holiday_calendars','calendar_days',
    'policy_versions','leave_types'
  ] loop
    execute format(
      'create policy policy_manage on public.%I for all to authenticated using (app_private.has_capability(tenant_id, ''policy.manage'')) with check (app_private.has_capability(tenant_id, ''policy.manage''))',
      table_name
    );
  end loop;
end;
$$;

create policy leave_submit_own on public.leave_requests for insert to authenticated
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_capability(tenant_id, 'leave.review')
);
create policy leave_update_own_draft on public.leave_requests for update to authenticated
using (
  (staff_id = app_private.current_staff_id(tenant_id) and state in ('draft', 'submitted', 'needs_information'))
  or app_private.has_capability(tenant_id, 'leave.review')
)
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_capability(tenant_id, 'leave.review')
);

create policy attendance_correction_submit on public.attendance_corrections for insert to authenticated
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_capability(tenant_id, 'attendance.correct')
);
create policy attendance_correction_review on public.attendance_corrections for update to authenticated
using (app_private.has_capability(tenant_id, 'attendance.correct'))
with check (app_private.has_capability(tenant_id, 'attendance.correct'));
create policy attendance_exception_review on public.attendance_exceptions for update to authenticated
using (app_private.has_capability(tenant_id, 'attendance.correct'))
with check (app_private.has_capability(tenant_id, 'attendance.correct'));

create policy payroll_dispute_submit on public.payroll_disputes for insert to authenticated
with check (
  staff_id = app_private.current_staff_id(tenant_id)
  or app_private.has_capability(tenant_id, 'payroll.prepare')
);
create policy payroll_dispute_review on public.payroll_disputes for update to authenticated
using (app_private.has_capability(tenant_id, 'payroll.prepare'))
with check (app_private.has_capability(tenant_id, 'payroll.prepare'));

create policy notification_update_own on public.notifications for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy registered_device_own on public.registered_devices for insert to authenticated
with check (user_id = auth.uid() and app_private.can_access_tenant(tenant_id));
create policy registered_device_update_own on public.registered_devices for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy exports_create on public.export_jobs for insert to authenticated
with check (requested_by = auth.uid() and app_private.has_capability(tenant_id, 'reports.export'));
create policy support_platform_create on public.platform_support_sessions for insert to authenticated
with check (requested_by = auth.uid() and app_private.is_platform_admin());
create policy support_tenant_approve on public.platform_support_sessions for update to authenticated
using (
  app_private.is_platform_admin()
  or app_private.has_capability(tenant_id, 'tenant.settings.manage')
)
with check (
  app_private.is_platform_admin()
  or app_private.has_capability(tenant_id, 'tenant.settings.manage')
);

create or replace function public.submit_attendance_event(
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
set search_path = public, pg_catalog
as $$
declare
  tenant_timezone text;
  business_date date;
  result public.attendance_events;
begin
  if not (
    auth.role() = 'service_role'
    or
    app_private.has_capability(p_tenant_id, 'attendance.capture')
    or app_private.has_capability(p_tenant_id, 'attendance.correct')
    or p_staff_id = app_private.current_staff_id(p_tenant_id)
  ) then
    raise exception 'not authorized to capture attendance' using errcode = '42501';
  end if;
  if length(p_idempotency_key) not between 16 and 160 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;
  if p_occurred_at > now() + interval '5 minutes' then
    raise exception 'attendance event is in the future' using errcode = '22023';
  end if;

  select timezone into strict tenant_timezone from public.tenants where id = p_tenant_id and archived_at is null;
  perform 1 from public.staff
   where id = p_staff_id and tenant_id = p_tenant_id and branch_id = p_branch_id and archived_at is null;
  if not found then
    raise exception 'staff and branch do not belong to tenant' using errcode = '23503';
  end if;
  business_date := (p_occurred_at at time zone tenant_timezone)::date;

  insert into public.attendance_events (
    tenant_id, branch_id, staff_id, event_type, occurred_at, local_date, source,
    source_reference, device_id, idempotency_key, offline_created_at, latitude,
    longitude, accuracy_meters, verification_status, metadata, created_by
  ) values (
    p_tenant_id, p_branch_id, p_staff_id, p_event_type, p_occurred_at, business_date, p_source,
    p_source_reference, p_device_id, p_idempotency_key, p_offline_created_at, p_latitude,
    p_longitude, p_accuracy_meters,
    case
      when p_source = 'offline_sync' and p_occurred_at < now() - interval '12 hours' then 'pending'::public.verification_state
      else 'not_required'::public.verification_state
    end,
    p_metadata, auth.uid()
  )
  on conflict (tenant_id, idempotency_key) do update
    set idempotency_key = excluded.idempotency_key
  returning * into result;

  perform public.recalculate_attendance_day(p_tenant_id, p_staff_id, business_date);
  return result;
end;
$$;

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
    app_private.has_any_capability(p_tenant_id, array['attendance.capture','attendance.correct','leave.review'])
    or p_staff_id = app_private.current_staff_id(p_tenant_id)
  ) then
    raise exception 'not authorized to recalculate attendance' using errcode = '42501';
  end if;

  select * into strict staff_row from public.staff
   where id = p_staff_id and tenant_id = p_tenant_id and archived_at is null;
  select timezone into strict tenant_timezone from public.tenants where id = p_tenant_id;

  select shifts.* into shift_row
  from public.staff_shift_assignments assignment
  join public.shift_templates shifts on shifts.id = assignment.shift_template_id
  where assignment.tenant_id = p_tenant_id
    and assignment.staff_id = p_staff_id
    and assignment.effective_from <= p_local_date
    and (assignment.effective_to is null or assignment.effective_to >= p_local_date)
    and assignment.archived_at is null
  order by assignment.effective_from desc limit 1;

  select * into policy_row
  from public.policy_versions policy
  where policy.tenant_id = p_tenant_id
    and policy.state = 'active'
    and policy.effective_from <= p_local_date
    and (policy.effective_to is null or policy.effective_to >= p_local_date)
  order by policy.effective_from desc limit 1;
  grace_minutes := coalesce((policy_row.attendance_rules ->> 'graceMinutes')::integer, 10);

  select request.* into leave_row
  from public.leave_requests request
  where request.tenant_id = p_tenant_id
    and request.staff_id = p_staff_id
    and request.state = 'approved'
    and p_local_date between request.starts_on and request.ends_on
  order by request.decided_at desc nulls last limit 1;

  select day.day_kind into calendar_kind
  from public.calendar_days day
  join public.holiday_calendars calendar on calendar.id = day.holiday_calendar_id
  where day.tenant_id = p_tenant_id
    and day.local_date = p_local_date
    and (calendar.branch_id is null or calendar.branch_id = staff_row.branch_id)
    and day.archived_at is null
  order by calendar.branch_id nulls last limit 1;

  if shift_row.id is not null then
    scheduled_start_value := (p_local_date + shift_row.starts_at) at time zone tenant_timezone;
    scheduled_end_value := (
      p_local_date + shift_row.ends_at +
      case when shift_row.crosses_midnight then interval '1 day' else interval '0 day' end
    ) at time zone tenant_timezone;
  end if;

  select
    min(occurred_at) filter (where event_type = 'check_in'),
    max(occurred_at) filter (where event_type = 'check_out'),
    count(*) filter (where event_type = 'check_in'),
    count(*) filter (where event_type = 'check_out')
  into first_check_in_value, last_check_out_value, check_in_count, check_out_count
  from public.attendance_events
  where tenant_id = p_tenant_id and staff_id = p_staff_id and local_date = p_local_date
    and verification_status <> 'rejected';

  if leave_row.id is not null then
    status_value := 'on_leave';
  elsif calendar_kind = 'holiday' then
    status_value := 'holiday';
  elsif calendar_kind = 'weekly_off'
     or (shift_row.id is not null and not (extract(isodow from p_local_date)::smallint = any(shift_row.working_weekdays))) then
    status_value := 'weekly_off';
  elsif first_check_in_value is null then
    status_value := case when p_local_date < (now() at time zone tenant_timezone)::date then 'absent' else 'missing_check_in' end;
  elsif exists (
    select 1 from public.attendance_events
    where tenant_id = p_tenant_id and staff_id = p_staff_id and local_date = p_local_date
      and verification_status = 'pending'
  ) then
    status_value := 'pending_verification';
  elsif last_check_out_value is null and p_local_date < (now() at time zone tenant_timezone)::date then
    status_value := 'missing_check_out';
  else
    late_minutes_value := greatest(0, floor(extract(epoch from (first_check_in_value - scheduled_start_value)) / 60)::integer);
    status_value := case
      when scheduled_start_value is null or late_minutes_value = 0 then 'present'
      when late_minutes_value <= grace_minutes then 'late_within_grace'
      else 'late_beyond_grace'
    end;
  end if;

  if first_check_in_value is not null and last_check_out_value is not null and last_check_out_value >= first_check_in_value then
    worked_minutes_value := greatest(
      0,
      floor(extract(epoch from (last_check_out_value - first_check_in_value)) / 60)::integer
        - coalesce(shift_row.unpaid_break_minutes, 0)
    );
  end if;

  insert into public.attendance_days (
    tenant_id, branch_id, staff_id, local_date, status, scheduled_start, scheduled_end,
    first_check_in, last_check_out, worked_minutes, late_minutes, leave_request_id,
    policy_version_id, calculation_version, calculation_metadata, calculated_at, created_by, updated_by
  ) values (
    p_tenant_id, staff_row.branch_id, p_staff_id, p_local_date, status_value,
    scheduled_start_value, scheduled_end_value, first_check_in_value, last_check_out_value,
    worked_minutes_value, late_minutes_value, leave_row.id, policy_row.id,
    coalesce(policy_row.calculation_version, '1.0.0'),
    jsonb_build_object(
      'eventCount', check_in_count + check_out_count,
      'checkInCount', check_in_count,
      'checkOutCount', check_out_count,
      'graceMinutes', grace_minutes,
      'calendarKind', calendar_kind,
      'recalculatedAt', now()
    ),
    now(), auth.uid(), auth.uid()
  )
  on conflict (tenant_id, staff_id, local_date) do update set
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

  if status_value in ('missing_check_in', 'missing_check_out', 'absent', 'pending_verification') then
    insert into public.attendance_exceptions (
      tenant_id, branch_id, staff_id, attendance_day_id, kind, title, explanation,
      local_date, state, severity, payroll_impacting, created_by, updated_by
    ) values (
      p_tenant_id, staff_row.branch_id, p_staff_id, result.id, status_value::text,
      case status_value
        when 'missing_check_in' then 'Missing check-in'
        when 'missing_check_out' then 'Missing checkout'
        when 'absent' then 'Unresolved absence'
        else 'Attendance requires verification'
      end,
      'The derived attendance record needs a documented decision before payroll can be finalized.',
      p_local_date, 'open',
      case when status_value in ('absent', 'missing_check_in') then 'critical' else 'warning' end,
      status_value in ('absent', 'missing_check_in', 'missing_check_out'), auth.uid(), auth.uid()
    )
    on conflict (tenant_id, attendance_day_id, kind, state) do update set
      explanation = excluded.explanation, updated_by = auth.uid();
  else
    update public.attendance_exceptions
       set state = 'resolved', resolution_code = 'automatic_recalculation',
           resolved_at = now(), resolved_by = auth.uid(), updated_by = auth.uid()
     where tenant_id = p_tenant_id
       and attendance_day_id = result.id
       and state <> 'resolved';
  end if;

  update public.payroll_runs run
     set is_stale = true,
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

create or replace function public.review_attendance_correction(
  p_correction_id uuid,
  p_decision text,
  p_note text
)
returns public.attendance_corrections
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare correction public.attendance_corrections;
declare day_row public.attendance_days;
declare event_kind public.attendance_event_type;
declare event_time timestamptz;
begin
  select * into strict correction from public.attendance_corrections where id = p_correction_id for update;
  if not app_private.has_capability(correction.tenant_id, 'attendance.correct') then
    raise exception 'not authorized to review correction' using errcode = '42501';
  end if;
  if correction.state not in ('submitted', 'needs_information') then
    raise exception 'correction is not reviewable' using errcode = '55000';
  end if;
  if p_decision not in ('approved', 'rejected', 'needs_information') then
    raise exception 'invalid correction decision' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'review note is required' using errcode = '22023';
  end if;

  update public.attendance_corrections
     set state = p_decision, reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = p_note, updated_by = auth.uid()
   where id = p_correction_id
   returning * into correction;

  if p_decision = 'approved' then
    select * into strict day_row from public.attendance_days where id = correction.attendance_day_id;
    event_kind := case correction.correction_kind
      when 'add_check_in' then 'check_in'::public.attendance_event_type
      when 'add_check_out' then 'check_out'::public.attendance_event_type
      else null
    end;
    event_time := (correction.requested_value ->> 'occurredAt')::timestamptz;
    if event_kind is null or event_time is null then
      raise exception 'approved correction payload is invalid' using errcode = '22023';
    end if;
    perform public.submit_attendance_event(
      correction.tenant_id, day_row.branch_id, correction.staff_id, event_kind, event_time,
      'manual', 'correction:' || correction.id::text || ':v' || correction.version::text,
      null, null, null, null, null, correction.id::text,
      jsonb_build_object('correctionId', correction.id, 'approvedBy', auth.uid())
    );
  end if;
  return correction;
end;
$$;

create or replace function public.review_leave_request(
  p_leave_request_id uuid,
  p_decision text,
  p_note text
)
returns public.leave_requests
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare request_row public.leave_requests;
declare previous_state public.leave_request_state;
declare affected_date date;
begin
  select * into strict request_row from public.leave_requests where id = p_leave_request_id for update;
  if not app_private.has_capability(request_row.tenant_id, 'leave.review') then
    raise exception 'not authorized to review leave' using errcode = '42501';
  end if;
  if request_row.state not in ('submitted', 'needs_information') then
    raise exception 'leave request is not reviewable' using errcode = '55000';
  end if;
  if p_decision not in ('approved', 'rejected', 'needs_information') then
    raise exception 'invalid leave decision' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'decision note is required' using errcode = '22023';
  end if;
  previous_state := request_row.state;
  update public.leave_requests
     set state = p_decision::public.leave_request_state,
         decided_at = case when p_decision in ('approved','rejected') then now() else null end,
         decided_by = case when p_decision in ('approved','rejected') then auth.uid() else null end,
         decision_note = p_note,
         updated_by = auth.uid()
   where id = p_leave_request_id
   returning * into request_row;
  insert into public.leave_request_events (
    tenant_id, leave_request_id, event_kind, from_state, to_state, note, actor_id
  ) values (
    request_row.tenant_id, request_row.id, 'management_decision', previous_state,
    request_row.state, p_note, auth.uid()
  );
  if p_decision = 'approved' then
    affected_date := request_row.starts_on;
    while affected_date <= request_row.ends_on loop
      perform public.recalculate_attendance_day(request_row.tenant_id, request_row.staff_id, affected_date);
      affected_date := affected_date + 1;
    end loop;
  end if;
  return request_row;
end;
$$;

create or replace function public.generate_payroll_draft(
  p_tenant_id uuid,
  p_period_id uuid
)
returns public.payroll_runs
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  period_row public.payroll_periods;
  run_row public.payroll_runs;
  staff_record record;
  component_record record;
  calendar_divisor integer;
  absence_days integer;
  daily_rate_paisa bigint;
  gross_value bigint;
  proposed_deduction bigint;
  fingerprint text;
begin
  if not app_private.has_capability(p_tenant_id, 'payroll.prepare') then
    raise exception 'not authorized to prepare payroll' using errcode = '42501';
  end if;
  select * into strict period_row from public.payroll_periods
   where id = p_period_id and tenant_id = p_tenant_id and state = 'open' for update;

  select encode(extensions.digest(
    concat_ws('|', p_tenant_id::text, period_row.starts_on::text, period_row.ends_on::text,
      coalesce(max(day.updated_at)::text, ''), coalesce(max(contract.updated_at)::text, '')),
    'sha256'
  ), 'hex')
  into fingerprint
  from public.staff
  left join public.attendance_days day
    on day.staff_id = staff.id and day.local_date between period_row.starts_on and period_row.ends_on
  left join public.employment_contracts contract
    on contract.staff_id = staff.id and contract.starts_on <= period_row.ends_on
    and (contract.ends_on is null or contract.ends_on >= period_row.starts_on)
  where staff.tenant_id = p_tenant_id;

  insert into public.payroll_runs (
    tenant_id, payroll_period_id, run_number, state, source_fingerprint, created_by, updated_by
  ) values (
    p_tenant_id, p_period_id,
    coalesce((select max(run_number) + 1 from public.payroll_runs where tenant_id = p_tenant_id and payroll_period_id = p_period_id), 1),
    'draft', fingerprint, auth.uid(), auth.uid()
  ) returning * into run_row;

  for staff_record in
    select staff.id as staff_id, contract.id as contract_id, contract.base_salary_paisa,
           contract.payroll_divisor, contract.fixed_divisor
    from public.staff
    join lateral (
      select active_contract.*
      from public.employment_contracts active_contract
      where active_contract.tenant_id = p_tenant_id
        and active_contract.staff_id = staff.id
        and active_contract.starts_on <= period_row.ends_on
        and (active_contract.ends_on is null or active_contract.ends_on >= period_row.starts_on)
        and active_contract.archived_at is null
      order by active_contract.starts_on desc limit 1
    ) contract on true
    where staff.tenant_id = p_tenant_id
      and staff.joined_on <= period_row.ends_on
      and (staff.exited_on is null or staff.exited_on >= period_row.starts_on)
      and staff.archived_at is null
  loop
    select count(*) into calendar_divisor
    from generate_series(period_row.starts_on, period_row.ends_on, interval '1 day') day
    where case staff_record.payroll_divisor
      when 'calendar_days' then true
      when 'working_days' then extract(isodow from day) between 1 and 6
      else false
    end;
    if staff_record.payroll_divisor = 'fixed' then
      calendar_divisor := staff_record.fixed_divisor;
    end if;
    calendar_divisor := greatest(coalesce(calendar_divisor, 1), 1);
    daily_rate_paisa := round(staff_record.base_salary_paisa::numeric / calendar_divisor)::bigint;

    select count(*) into absence_days
    from public.attendance_days
    where tenant_id = p_tenant_id and staff_id = staff_record.staff_id
      and local_date between period_row.starts_on and period_row.ends_on
      and status = 'absent';
    proposed_deduction := daily_rate_paisa * absence_days;

    select staff_record.base_salary_paisa + coalesce(sum(
      case
        when component.kind = 'earning' and component.calculation_method = 'fixed' then component.amount_paisa
        when component.kind = 'earning' and component.calculation_method = 'percentage_base'
          then round(staff_record.base_salary_paisa::numeric * component.rate_basis_points / 10000)::bigint
        else 0
      end
    ), 0)
    into gross_value
    from public.salary_components component
    where component.tenant_id = p_tenant_id and component.staff_id = staff_record.staff_id
      and component.starts_on <= period_row.ends_on
      and (component.ends_on is null or component.ends_on >= period_row.starts_on)
      and component.archived_at is null;

    insert into public.payroll_items (
      tenant_id, payroll_run_id, staff_id, contract_id, base_salary_paisa,
      gross_paisa, deductions_paisa, net_paisa, attendance_snapshot, calculation_snapshot,
      warning_count, created_by, updated_by
    ) values (
      p_tenant_id, run_row.id, staff_record.staff_id, staff_record.contract_id,
      staff_record.base_salary_paisa, gross_value, 0, gross_value,
      jsonb_build_object('absenceDays', absence_days, 'periodStart', period_row.starts_on, 'periodEnd', period_row.ends_on),
      jsonb_build_object('divisorMethod', staff_record.payroll_divisor, 'divisor', calendar_divisor,
                         'dailyRatePaisa', daily_rate_paisa, 'currency', 'PKR'),
      case when absence_days > 0 then 1 else 0 end, auth.uid(), auth.uid()
    );

    for component_record in
      select * from public.salary_components component
      where component.tenant_id = p_tenant_id and component.staff_id = staff_record.staff_id
        and component.starts_on <= period_row.ends_on
        and (component.ends_on is null or component.ends_on >= period_row.starts_on)
        and component.archived_at is null
    loop
      insert into public.payroll_item_components (
        tenant_id, payroll_item_id, source_component_id, code, label, kind, amount_paisa, evidence, created_by
      )
      select p_tenant_id, item.id, component_record.id, component_record.code, component_record.name,
        component_record.kind,
        case when component_record.calculation_method = 'percentage_base'
          then round(staff_record.base_salary_paisa::numeric * component_record.rate_basis_points / 10000)::bigint
          else component_record.amount_paisa end,
        jsonb_build_object('method', component_record.calculation_method, 'effectiveFrom', component_record.starts_on),
        auth.uid()
      from public.payroll_items item
      where item.payroll_run_id = run_row.id and item.staff_id = staff_record.staff_id;
    end loop;

    if proposed_deduction > 0 then
      insert into public.payroll_adjustments (
        tenant_id, payroll_run_id, payroll_item_id, staff_id, kind, code, label,
        amount_paisa, state, explanation, source_type, evidence, created_by, updated_by
      )
      select p_tenant_id, run_row.id, item.id, staff_record.staff_id, 'deduction', 'UNPAID_ABSENCE',
        'Unpaid absence proposal', proposed_deduction, 'proposed',
        format('%s unresolved absence day(s) at PKR %s per day; approval required.', absence_days, daily_rate_paisa / 100.0),
        'attendance_days',
        jsonb_build_object('absenceDays', absence_days, 'dailyRatePaisa', daily_rate_paisa, 'divisor', calendar_divisor),
        auth.uid(), auth.uid()
      from public.payroll_items item
      where item.payroll_run_id = run_row.id and item.staff_id = staff_record.staff_id;
    end if;
  end loop;

  update public.payroll_runs
     set totals = (
       select jsonb_build_object(
         'grossPaisa', coalesce(sum(gross_paisa), 0),
         'deductionsPaisa', coalesce(sum(deductions_paisa), 0),
         'netPaisa', coalesce(sum(net_paisa), 0),
         'staffCount', count(*)
       ) from public.payroll_items where payroll_run_id = run_row.id
     )
   where id = run_row.id
   returning * into run_row;
  return run_row;
end;
$$;

create or replace function public.decide_payroll_adjustment(
  p_adjustment_id uuid,
  p_decision public.adjustment_state,
  p_note text
)
returns public.payroll_adjustments
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare adjustment public.payroll_adjustments;
begin
  select * into strict adjustment from public.payroll_adjustments where id = p_adjustment_id for update;
  if not app_private.has_capability(adjustment.tenant_id, 'payroll.approve') then
    raise exception 'not authorized to decide adjustments' using errcode = '42501';
  end if;
  if adjustment.state <> 'proposed' or p_decision not in ('approved', 'rejected') then
    raise exception 'invalid adjustment transition' using errcode = '55000';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'decision note is required' using errcode = '22023';
  end if;

  update public.payroll_adjustments set
    state = p_decision,
    approved_at = case when p_decision = 'approved' then now() else null end,
    approved_by = case when p_decision = 'approved' then auth.uid() else null end,
    rejected_at = case when p_decision = 'rejected' then now() else null end,
    rejected_by = case when p_decision = 'rejected' then auth.uid() else null end,
    decision_note = p_note, updated_by = auth.uid()
  where id = p_adjustment_id returning * into adjustment;
  return adjustment;
end;
$$;

create or replace function public.transition_payroll_run(
  p_run_id uuid,
  p_target_state public.payroll_run_state,
  p_note text
)
returns public.payroll_runs
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare run_row public.payroll_runs;
declare required_capability text;
declare unresolved_count integer;
declare previous_state public.payroll_run_state;
begin
  select * into strict run_row from public.payroll_runs where id = p_run_id for update;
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
  if not app_private.has_capability(run_row.tenant_id, required_capability) then
    raise exception 'not authorized for payroll transition' using errcode = '42501';
  end if;
  if not (
    (run_row.state = 'draft' and p_target_state = 'review') or
    (run_row.state = 'review' and p_target_state in ('draft', 'approved')) or
    (run_row.state = 'approved' and p_target_state in ('review', 'locked')) or
    (run_row.state = 'locked' and p_target_state in ('partially_paid', 'paid', 'reversed')) or
    (run_row.state = 'partially_paid' and p_target_state in ('paid', 'reversed')) or
    (run_row.state = 'paid' and p_target_state = 'reversed')
  ) then
    raise exception 'invalid payroll state transition from % to %', run_row.state, p_target_state using errcode = '55000';
  end if;
  if run_row.is_stale and p_target_state in ('approved', 'locked') then
    raise exception 'stale payroll must be recalculated' using errcode = '55000';
  end if;
  if p_target_state in ('approved', 'locked') then
    select count(*) into unresolved_count from public.payroll_adjustments
      where payroll_run_id = p_run_id and state = 'proposed';
    if unresolved_count > 0 then
      raise exception 'all proposed adjustments require a decision' using errcode = '55000';
    end if;
  end if;

  update public.payroll_runs set
    state = p_target_state,
    approved_at = case when p_target_state = 'approved' then now() else approved_at end,
    approved_by = case when p_target_state = 'approved' then auth.uid() else approved_by end,
    locked_at = case when p_target_state = 'locked' then now() else locked_at end,
    locked_by = case when p_target_state = 'locked' then auth.uid() else locked_by end,
    reversed_at = case when p_target_state = 'reversed' then now() else reversed_at end,
    reversed_by = case when p_target_state = 'reversed' then auth.uid() else reversed_by end,
    reversal_reason = case when p_target_state = 'reversed' then p_note else reversal_reason end,
    updated_by = auth.uid()
  where id = p_run_id returning * into run_row;

  insert into public.payroll_approvals (
    tenant_id, payroll_run_id, action, from_state, to_state, note, actor_id
  ) values (
    run_row.tenant_id, run_row.id,
    case p_target_state when 'review' then 'submitted' when 'approved' then 'approved'
      when 'locked' then 'locked' when 'reversed' then 'reversed' else 'reopened' end,
    previous_state,
    p_target_state, p_note, auth.uid()
  );
  return run_row;
end;
$$;

grant execute on function public.submit_attendance_event(
  uuid, uuid, uuid, public.attendance_event_type, timestamptz, public.attendance_source,
  text, uuid, timestamptz, numeric, numeric, numeric, text, jsonb
) to authenticated;
grant execute on function public.recalculate_attendance_day(uuid, uuid, date) to authenticated;
grant execute on function public.review_attendance_correction(uuid, text, text) to authenticated;
grant execute on function public.review_leave_request(uuid, text, text) to authenticated;
grant execute on function public.generate_payroll_draft(uuid, uuid) to authenticated;
grant execute on function public.decide_payroll_adjustment(uuid, public.adjustment_state, text) to authenticated;
grant execute on function public.transition_payroll_run(uuid, public.payroll_run_state, text) to authenticated;
revoke execute on function public.submit_attendance_event(
  uuid, uuid, uuid, public.attendance_event_type, timestamptz, public.attendance_source,
  text, uuid, timestamptz, numeric, numeric, numeric, text, jsonb
) from public, anon;
revoke execute on function public.recalculate_attendance_day(uuid, uuid, date) from public, anon;
revoke execute on function public.review_attendance_correction(uuid, text, text) from public, anon;
revoke execute on function public.review_leave_request(uuid, text, text) from public, anon;
revoke execute on function public.generate_payroll_draft(uuid, uuid) from public, anon;
revoke execute on function public.decide_payroll_adjustment(uuid, public.adjustment_state, text) from public, anon;
revoke execute on function public.transition_payroll_run(uuid, public.payroll_run_state, text) from public, anon;

create or replace function app_private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare previous jsonb;
declare current jsonb;
declare target_tenant uuid;
declare target_id uuid;
begin
  previous := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  current := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  target_tenant := coalesce((current ->> 'tenant_id')::uuid, (previous ->> 'tenant_id')::uuid);
  target_id := coalesce((current ->> 'id')::uuid, (previous ->> 'id')::uuid);
  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_table, entity_id, before_data, after_data, request_id
  ) values (
    target_tenant, auth.uid(), lower(tg_op), tg_table_name, target_id,
    case when tg_op = 'UPDATE' then previous else null end,
    case when tg_op <> 'DELETE' then current else null end,
    coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-request-id'
  );
  return coalesce(new, old);
exception
  when others then
    raise warning 'audit failure for %.%: %', tg_table_schema, tg_table_name, sqlerrm;
    return coalesce(new, old);
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'staff','employment_contracts','salary_components','policy_versions','leave_requests',
    'attendance_corrections','attendance_exceptions','payroll_runs','payroll_adjustments',
    'payment_records','payroll_disputes','platform_support_sessions','subscriptions'
  ] loop
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I for each row execute function app_private.audit_row_change()',
      table_name, table_name
    );
  end loop;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('staff-private', 'staff-private', false, 20971520, array['application/pdf','image/jpeg','image/png']),
  ('payroll-private', 'payroll-private', false, 10485760, array['application/pdf']),
  ('import-private', 'import-private', false, 20971520, array[
    'text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ])
on conflict (id) do update set public = false;

create policy tenant_private_object_read on storage.objects for select to authenticated
using (
  bucket_id in ('staff-private', 'payroll-private', 'import-private')
  and app_private.can_access_tenant((storage.foldername(name))[1]::uuid)
  and (
    (bucket_id = 'staff-private' and app_private.has_any_capability((storage.foldername(name))[1]::uuid, array['contracts.read','contracts.manage'])) or
    (bucket_id = 'payroll-private' and app_private.has_any_capability((storage.foldername(name))[1]::uuid, array['payroll.read','payroll.prepare'])) or
    (bucket_id = 'import-private' and app_private.has_any_capability((storage.foldername(name))[1]::uuid, array['staff.manage','attendance.correct','payroll.prepare']))
  )
);
create policy tenant_private_object_write on storage.objects for insert to authenticated
with check (
  bucket_id in ('staff-private', 'payroll-private', 'import-private')
  and app_private.can_access_tenant((storage.foldername(name))[1]::uuid)
  and owner_id = auth.uid()::text
  and (
    (bucket_id = 'staff-private' and app_private.has_capability((storage.foldername(name))[1]::uuid, 'contracts.manage')) or
    (bucket_id = 'payroll-private' and app_private.has_capability((storage.foldername(name))[1]::uuid, 'payroll.prepare')) or
    (bucket_id = 'import-private' and app_private.has_any_capability((storage.foldername(name))[1]::uuid, array['staff.manage','attendance.correct','payroll.prepare']))
  )
);

alter publication supabase_realtime add table public.attendance_days;
alter publication supabase_realtime add table public.attendance_exceptions;
alter publication supabase_realtime add table public.leave_requests;
alter publication supabase_realtime add table public.payroll_runs;
alter publication supabase_realtime add table public.notifications;

create or replace function app_private.expire_support_sessions()
returns void language sql security definer set search_path = public, pg_catalog as $$
  update public.platform_support_sessions
     set state = 'expired', updated_at = now()
   where state = 'active' and expires_at <= now();
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'principaldesk-expire-support-sessions',
      '*/5 * * * *',
      'select app_private.expire_support_sessions()'
    );
  end if;
exception
  when undefined_table or undefined_function then
    raise notice 'pg_cron is not available locally; schedule on the hosted project.';
end;
$$;
