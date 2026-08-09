-- Principal-first people management: branch-safe onboarding, profile updates,
-- effective-dated salary changes, and reversible offboarding without deleting history.

-- Tenant-scoped reference integrity prevents a client from attaching a staff row
-- to another tenant's branch, department, designation, or shift template.
alter table public.departments
  add constraint departments_tenant_id_id_key unique (tenant_id, id);
alter table public.designations
  add constraint designations_tenant_id_id_key unique (tenant_id, id);
alter table public.shift_templates
  add constraint shift_templates_tenant_id_id_key unique (tenant_id, id);

alter table public.staff
  add constraint staff_tenant_branch_fk
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id);
alter table public.staff
  add constraint staff_tenant_department_fk
  foreign key (tenant_id, department_id) references public.departments (tenant_id, id);
alter table public.staff
  add constraint staff_tenant_designation_fk
  foreign key (tenant_id, designation_id) references public.designations (tenant_id, id);
alter table public.staff_shift_assignments
  add constraint staff_shift_tenant_template_fk
  foreign key (tenant_id, shift_template_id)
  references public.shift_templates (tenant_id, id);

alter table public.staff_shift_assignments
  drop constraint if exists staff_shift_assignments_tenant_id_staff_id_effective_from_key;
create unique index staff_shift_assignments_active_start_unique
  on public.staff_shift_assignments (tenant_id, staff_id, effective_from)
  where archived_at is null;

alter table public.staff
  add constraint staff_exit_state_consistent check (
    (employment_status = 'exited' and exited_on is not null)
    or (employment_status in ('invited', 'active', 'on_leave') and exited_on is null)
    or employment_status = 'archived'
  );

create unique index staff_tenant_work_email_active_unique
  on public.staff (tenant_id, lower(work_email))
  where work_email is not null
    and archived_at is null
    and employment_status <> 'archived';

create or replace function app_private.has_branch_capability(
  target_tenant_id uuid,
  target_branch_id uuid,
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
        and permission.capability = required_capability
        and (
          cardinality(membership_role.branch_ids) = 0
          or target_branch_id = any(membership_role.branch_ids)
        )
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

-- A departed or suspended employee must not retain self-service access merely
-- because their authentication profile is still linked to the historical row.
create or replace function app_private.current_staff_id(target_tenant_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select coalesce(
    (
      select staff.id
      from public.staff staff
      join public.tenant_memberships membership
        on membership.tenant_id = staff.tenant_id
       and membership.user_id = staff.profile_id
       and membership.status = 'active'
       and membership.archived_at is null
      where staff.tenant_id = target_tenant_id
        and staff.profile_id = auth.uid()
        and staff.employment_status in ('invited', 'active', 'on_leave')
        and staff.archived_at is null
      limit 1
    ),
    '00000000-0000-0000-0000-000000000000'::uuid
  );
$$;

revoke all on function app_private.has_branch_capability(uuid, uuid, text)
from public, anon;
grant execute on function app_private.has_branch_capability(uuid, uuid, text)
to authenticated;

create or replace function app_private.assert_people_change_not_locked(
  target_tenant_id uuid,
  target_staff_id uuid,
  changed_on date
)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if exists (
    select 1
    from public.payroll_runs run
    join public.payroll_periods period on period.id = run.payroll_period_id
    join public.payroll_items item on item.payroll_run_id = run.id
    where run.tenant_id = target_tenant_id
      and item.staff_id = target_staff_id
      and run.archived_at is null
      and run.state in ('locked', 'partially_paid', 'paid')
      and period.ends_on >= changed_on
  ) then
    raise exception using
      errcode = '55000',
      message = 'locked_payroll_requires_adjustment';
  end if;
end;
$$;

create or replace function app_private.mark_people_payroll_stale(
  target_tenant_id uuid,
  target_staff_id uuid,
  changed_on date,
  reason text
)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  update public.payroll_runs run
  set is_stale = true,
      stale_reason = reason,
      updated_by = auth.uid()
  from public.payroll_periods period
  where run.payroll_period_id = period.id
    and run.tenant_id = target_tenant_id
    and run.archived_at is null
    and run.state in ('draft', 'review', 'approved')
    and period.ends_on >= changed_on
    and exists (
      select 1
      from public.payroll_items item
      where item.payroll_run_id = run.id
        and item.staff_id = target_staff_id
    );
end;
$$;

revoke all on function app_private.assert_people_change_not_locked(uuid, uuid, date)
from public, anon, authenticated;
revoke all on function app_private.mark_people_payroll_stale(uuid, uuid, date, text)
from public, anon, authenticated;

drop policy if exists staff_select on public.staff;
drop policy if exists staff_manage_insert on public.staff;
drop policy if exists staff_manage_update on public.staff;

create policy staff_select on public.staff for select to authenticated
using (
  app_private.has_branch_capability(tenant_id, branch_id, 'staff.read')
  or app_private.has_branch_capability(tenant_id, branch_id, 'staff.manage')
  or id = app_private.current_staff_id(tenant_id)
);
create policy staff_manage_insert on public.staff for insert to authenticated
with check (app_private.has_branch_capability(tenant_id, branch_id, 'staff.manage'));
create policy staff_manage_update on public.staff for update to authenticated
using (app_private.has_branch_capability(tenant_id, branch_id, 'staff.manage'))
with check (app_private.has_branch_capability(tenant_id, branch_id, 'staff.manage'));

drop policy if exists tenant_read on public.shift_templates;
drop policy if exists tenant_read on public.staff_shift_assignments;
drop policy if exists policy_manage on public.shift_templates;
drop policy if exists policy_manage on public.staff_shift_assignments;
create policy shift_templates_branch_read on public.shift_templates for select to authenticated
using (
  (branch_id is null and app_private.has_any_capability(
    tenant_id, array['staff.read','staff.manage','policy.manage']
  ))
  or (branch_id is not null and (
    app_private.has_branch_capability(tenant_id, branch_id, 'staff.read')
    or app_private.has_branch_capability(tenant_id, branch_id, 'staff.manage')
    or app_private.has_branch_capability(tenant_id, branch_id, 'policy.manage')
  ))
);
create policy shift_templates_branch_manage on public.shift_templates
for all to authenticated
using (
  (branch_id is null and (
    app_private.is_platform_admin()
    or app_private.has_capability(tenant_id, 'tenant.settings.manage')
  ))
  or (branch_id is not null and
    app_private.has_branch_capability(tenant_id, branch_id, 'policy.manage')
  )
)
with check (
  (branch_id is null and (
    app_private.is_platform_admin()
    or app_private.has_capability(tenant_id, 'tenant.settings.manage')
  ))
  or (branch_id is not null and
    app_private.has_branch_capability(tenant_id, branch_id, 'policy.manage')
  )
);
create policy staff_shift_assignments_branch_read
on public.staff_shift_assignments for select to authenticated
using (
  exists (
    select 1
    from public.staff staff_row
    where staff_row.id = staff_shift_assignments.staff_id
      and staff_row.tenant_id = staff_shift_assignments.tenant_id
      and (
        app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'staff.read')
        or app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'staff.manage')
      )
  )
);

drop policy if exists contracts_select on public.employment_contracts;
drop policy if exists contracts_manage_all on public.employment_contracts;
drop policy if exists salary_components_select on public.salary_components;
drop policy if exists salary_components_manage_all on public.salary_components;
drop policy if exists payment_methods_select on public.staff_payment_methods;
drop policy if exists payment_methods_manage_all on public.staff_payment_methods;
drop policy if exists staff_documents_select on public.staff_documents;

create policy staff_documents_select on public.staff_documents for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or exists (
    select 1
    from public.staff staff_row
    where staff_row.id = staff_documents.staff_id
      and staff_row.tenant_id = staff_documents.tenant_id
      and (
        app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.read')
        or app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
      )
  )
);

create policy contracts_select on public.employment_contracts for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or exists (
    select 1 from public.staff staff_row
    where staff_row.id = employment_contracts.staff_id
      and staff_row.tenant_id = employment_contracts.tenant_id
      and (
        app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.read')
        or app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
      )
  )
);
create policy contracts_manage_all on public.employment_contracts for all to authenticated
using (
  exists (
    select 1 from public.staff staff_row
    where staff_row.id = employment_contracts.staff_id
      and staff_row.tenant_id = employment_contracts.tenant_id
      and app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
  )
)
with check (
  exists (
    select 1 from public.staff staff_row
    where staff_row.id = employment_contracts.staff_id
      and staff_row.tenant_id = employment_contracts.tenant_id
      and app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
  )
);

create policy salary_components_select on public.salary_components for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or exists (
    select 1 from public.staff staff_row
    where staff_row.id = salary_components.staff_id
      and staff_row.tenant_id = salary_components.tenant_id
      and (
        app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.read')
        or app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
      )
  )
);
create policy salary_components_manage_all on public.salary_components for all to authenticated
using (
  exists (
    select 1 from public.staff staff_row
    where staff_row.id = salary_components.staff_id
      and staff_row.tenant_id = salary_components.tenant_id
      and app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
  )
)
with check (
  exists (
    select 1 from public.staff staff_row
    where staff_row.id = salary_components.staff_id
      and staff_row.tenant_id = salary_components.tenant_id
      and app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
  )
);

create policy payment_methods_select on public.staff_payment_methods for select to authenticated
using (
  staff_id = app_private.current_staff_id(tenant_id)
  or exists (
    select 1 from public.staff staff_row
    where staff_row.id = staff_payment_methods.staff_id
      and staff_row.tenant_id = staff_payment_methods.tenant_id
      and app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
  )
);
create policy payment_methods_manage_all on public.staff_payment_methods for all to authenticated
using (
  exists (
    select 1 from public.staff staff_row
    where staff_row.id = staff_payment_methods.staff_id
      and staff_row.tenant_id = staff_payment_methods.tenant_id
      and app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
  )
)
with check (
  exists (
    select 1 from public.staff staff_row
    where staff_row.id = staff_payment_methods.staff_id
      and staff_row.tenant_id = staff_payment_methods.tenant_id
      and app_private.has_branch_capability(tenant_id, staff_row.branch_id, 'contracts.manage')
  )
);

create or replace view public.current_staff_contracts
with (security_invoker = true)
as
select distinct on (contract.tenant_id, contract.staff_id)
  contract.id,
  contract.tenant_id,
  contract.staff_id,
  contract.employment_type,
  contract.base_salary_paisa,
  contract.starts_on,
  contract.ends_on,
  contract.created_at
from public.employment_contracts contract
where contract.archived_at is null
  and contract.starts_on <= current_date
  and (contract.ends_on is null or contract.ends_on >= current_date)
order by contract.tenant_id, contract.staff_id, contract.starts_on desc, contract.created_at desc;

grant select on public.current_staff_contracts to authenticated;

create or replace view public.current_staff_shifts
with (security_invoker = true)
as
select distinct on (assignment.tenant_id, assignment.staff_id)
  assignment.id,
  assignment.tenant_id,
  assignment.staff_id,
  assignment.shift_template_id,
  shift.name as shift_name,
  shift.branch_id as shift_branch_id,
  assignment.effective_from,
  assignment.effective_to
from public.staff_shift_assignments assignment
join public.shift_templates shift
  on shift.id = assignment.shift_template_id
 and shift.tenant_id = assignment.tenant_id
where assignment.archived_at is null
  and shift.archived_at is null
  and assignment.effective_from <= current_date
  and (assignment.effective_to is null or assignment.effective_to >= current_date)
order by
  assignment.tenant_id,
  assignment.staff_id,
  assignment.effective_from desc,
  assignment.created_at desc;

grant select on public.current_staff_shifts to authenticated;

-- Principals are the people administrators for their permitted campuses.
insert into public.role_permissions (tenant_id, role_id, permission_id)
select null, role.id, permission.id
from public.roles role
join public.permissions permission on permission.capability = 'contracts.manage'
where role.tenant_id is null
  and role.code = 'PRINCIPAL'
  and role.is_system
  and role.archived_at is null
on conflict (role_id, permission_id) do nothing;

create or replace function public.onboard_staff_member_v2(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_full_name text,
  p_role_label text,
  p_staff_type text,
  p_joined_on date,
  p_base_salary_paisa bigint,
  p_staff_code text default null,
  p_work_email text default null,
  p_phone text default null,
  p_shift_template_id uuid default null
)
returns public.staff
language plpgsql
security definer
set search_path = public, app_private, extensions, pg_catalog
as $$
declare
  result public.staff;
  branch_code text;
  next_number integer;
  resolved_code text;
begin
  if not (
    app_private.has_branch_capability(p_tenant_id, p_branch_id, 'staff.manage')
    and app_private.has_branch_capability(p_tenant_id, p_branch_id, 'contracts.manage')
  ) then
    raise exception using errcode = '42501', message = 'staff_onboarding_not_authorized';
  end if;

  if p_staff_type is null
    or p_staff_type not in ('teacher', 'management', 'administration', 'finance', 'support', 'other') then
    raise exception using errcode = '22023', message = 'invalid_staff_type';
  end if;
  if length(trim(coalesce(p_full_name, ''))) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'invalid_staff_name';
  end if;
  if length(trim(coalesce(p_role_label, ''))) not between 2 and 80
    or trim(p_role_label) !~ '[[:alnum:]]' then
    raise exception using errcode = '22023', message = 'invalid_role_label';
  end if;
  if nullif(trim(coalesce(p_work_email, '')), '') is not null
    and lower(trim(p_work_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using errcode = '22023', message = 'invalid_work_email';
  end if;
  if length(trim(coalesce(p_phone, ''))) > 32 then
    raise exception using errcode = '22023', message = 'invalid_phone';
  end if;

  perform 1
  from public.shift_templates shift
  where shift.tenant_id = p_tenant_id
    and (shift.branch_id is null or shift.branch_id = p_branch_id)
    and (p_shift_template_id is null or shift.id = p_shift_template_id)
    and shift.archived_at is null;
  if not found then
    raise exception using errcode = '23503', message = 'campus_schedule_required';
  end if;

  select upper(branch.code::text)
  into branch_code
  from public.branches branch
  where branch.id = p_branch_id
    and branch.tenant_id = p_tenant_id
    and branch.is_active
    and branch.archived_at is null
  for update;
  if branch_code is null then
    raise exception using errcode = '23503', message = 'active_branch_required';
  end if;

  resolved_code := upper(trim(coalesce(p_staff_code, '')));
  if resolved_code = '' then
    select coalesce(max(substring(staff.staff_code::text from '([0-9]+)$')::integer), 0) + 1
    into next_number
    from public.staff staff
    where staff.tenant_id = p_tenant_id
      and staff.staff_code::text ~ '[0-9]+$';
    resolved_code := left(regexp_replace(branch_code, '[^A-Z0-9]+', '-', 'g'), 12)
      || '-' || lpad(next_number::text, 3, '0');
  end if;
  if resolved_code !~ '^[A-Z0-9-]{2,32}$' then
    raise exception using errcode = '22023', message = 'invalid_staff_code';
  end if;

  result := public.onboard_staff_member(
    p_tenant_id,
    p_branch_id,
    resolved_code,
    trim(p_full_name),
    trim(p_role_label),
    p_joined_on,
    p_base_salary_paisa,
    nullif(lower(trim(p_work_email)), ''),
    nullif(trim(p_phone), '')
  );

  if p_shift_template_id is not null then
    update public.staff_shift_assignments assignment
    set shift_template_id = p_shift_template_id,
        updated_by = auth.uid()
    where assignment.tenant_id = p_tenant_id
      and assignment.staff_id = result.id
      and assignment.effective_from = p_joined_on
      and assignment.archived_at is null;
  end if;

  update public.staff staff
  set metadata = staff.metadata || jsonb_build_object('staff_type', p_staff_type),
      updated_by = auth.uid()
  where staff.id = result.id
    and staff.tenant_id = p_tenant_id
  returning staff.* into result;

  return result;
end;
$$;

create or replace function public.update_staff_member(
  p_tenant_id uuid,
  p_staff_id uuid,
  p_expected_version integer,
  p_branch_id uuid,
  p_full_name text,
  p_staff_code text,
  p_role_label text,
  p_staff_type text,
  p_joined_on date,
  p_work_email text default null,
  p_phone text default null,
  p_base_salary_paisa bigint default null,
  p_salary_effective_on date default current_date,
  p_shift_template_id uuid default null
)
returns public.staff
language plpgsql
security definer
set search_path = public, app_private, extensions, pg_catalog
as $$
declare
  current_staff public.staff;
  result public.staff;
  resolved_designation_id uuid;
  designation_code text;
  target_shift_id uuid;
  current_shift_id uuid;
  current_contract public.employment_contracts;
  next_contract_starts_on date;
  transfer_effective_on date;
  assignment_changed boolean := false;
  salary_changed boolean := false;
begin
  select staff.* into current_staff
  from public.staff staff
  where staff.id = p_staff_id and staff.tenant_id = p_tenant_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'staff_not_found';
  end if;
  if p_expected_version is null or current_staff.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'staff_record_changed';
  end if;
  if not (
    app_private.has_branch_capability(p_tenant_id, current_staff.branch_id, 'staff.manage')
    and app_private.has_branch_capability(p_tenant_id, p_branch_id, 'staff.manage')
  ) then
    raise exception using errcode = '42501', message = 'staff_update_not_authorized';
  end if;
  if p_base_salary_paisa is not null
    and not app_private.has_branch_capability(p_tenant_id, p_branch_id, 'contracts.manage') then
    raise exception using errcode = '42501', message = 'salary_update_not_authorized';
  end if;

  perform 1 from public.branches branch
  where branch.id = p_branch_id
    and branch.tenant_id = p_tenant_id
    and branch.is_active
    and branch.archived_at is null;
  if not found then
    raise exception using errcode = '23503', message = 'active_branch_required';
  end if;
  if length(trim(coalesce(p_full_name, ''))) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'invalid_staff_name';
  end if;
  if upper(trim(coalesce(p_staff_code, ''))) !~ '^[A-Z0-9-]{2,32}$' then
    raise exception using errcode = '22023', message = 'invalid_staff_code';
  end if;
  if length(trim(coalesce(p_role_label, ''))) not between 2 and 80
    or trim(p_role_label) !~ '[[:alnum:]]' then
    raise exception using errcode = '22023', message = 'invalid_role_label';
  end if;
  if p_staff_type is null
    or p_staff_type not in ('teacher', 'management', 'administration', 'finance', 'support', 'other') then
    raise exception using errcode = '22023', message = 'invalid_staff_type';
  end if;
  if p_joined_on is null or p_joined_on > current_date + 31 then
    raise exception using errcode = '22023', message = 'invalid_joined_on';
  end if;
  if p_joined_on <> current_staff.joined_on then
    raise exception using errcode = '22023', message = 'joined_on_requires_history_correction';
  end if;
  if nullif(trim(coalesce(p_work_email, '')), '') is not null
    and lower(trim(p_work_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using errcode = '22023', message = 'invalid_work_email';
  end if;
  if length(trim(coalesce(p_phone, ''))) > 32 then
    raise exception using errcode = '22023', message = 'invalid_phone';
  end if;
  if p_base_salary_paisa is not null and p_base_salary_paisa < 0 then
    raise exception using errcode = '22023', message = 'invalid_base_salary';
  end if;
  if p_salary_effective_on is null
    or p_salary_effective_on < p_joined_on
    or p_salary_effective_on > current_date + 366 then
    raise exception using errcode = '22023', message = 'invalid_salary_effective_on';
  end if;

  transfer_effective_on := greatest(p_joined_on, current_date);

  designation_code := upper(trim(regexp_replace(p_role_label, '[^[:alnum:]]+', '-', 'g')));
  insert into public.designations (tenant_id, code, name, created_by, updated_by)
  values (p_tenant_id, designation_code, trim(p_role_label), auth.uid(), auth.uid())
  on conflict (tenant_id, code) do update
  set name = excluded.name,
      archived_at = null,
      archived_by = null,
      updated_by = auth.uid()
  returning id into resolved_designation_id;

  if p_shift_template_id is null then
    select shift.id into target_shift_id
    from public.shift_templates shift
    where shift.tenant_id = p_tenant_id
      and (shift.branch_id is null or shift.branch_id = p_branch_id)
      and shift.archived_at is null
    order by (shift.branch_id = p_branch_id) desc, shift.created_at, shift.id
    limit 1;
  else
    select shift.id into target_shift_id
    from public.shift_templates shift
    where shift.id = p_shift_template_id
      and shift.tenant_id = p_tenant_id
      and (shift.branch_id is null or shift.branch_id = p_branch_id)
      and shift.archived_at is null;
  end if;
  if target_shift_id is null then
    raise exception using errcode = '23503', message = 'campus_schedule_required';
  end if;

  select assignment.shift_template_id into current_shift_id
  from public.staff_shift_assignments assignment
  where assignment.tenant_id = p_tenant_id
    and assignment.staff_id = p_staff_id
    and assignment.archived_at is null
    and assignment.effective_from <= transfer_effective_on
    and (assignment.effective_to is null or assignment.effective_to >= transfer_effective_on)
  order by assignment.effective_from desc, assignment.created_at desc
  limit 1;

  assignment_changed := current_staff.branch_id <> p_branch_id
    or current_shift_id is distinct from target_shift_id;

  if assignment_changed then
    perform app_private.assert_people_change_not_locked(
      p_tenant_id, p_staff_id, transfer_effective_on
    );

    update public.staff_shift_assignments assignment
    set effective_to = transfer_effective_on - 1,
        updated_by = auth.uid()
    where assignment.tenant_id = p_tenant_id
      and assignment.staff_id = p_staff_id
      and assignment.archived_at is null
      and assignment.effective_from < transfer_effective_on
      and (assignment.effective_to is null or assignment.effective_to >= transfer_effective_on);

    update public.staff_shift_assignments assignment
    set archived_at = now(), archived_by = auth.uid(), updated_by = auth.uid()
    where assignment.tenant_id = p_tenant_id
      and assignment.staff_id = p_staff_id
      and assignment.archived_at is null
      and assignment.effective_from >= transfer_effective_on;

    insert into public.staff_shift_assignments (
      tenant_id, staff_id, shift_template_id, effective_from, created_by, updated_by
    ) values (
      p_tenant_id, p_staff_id, target_shift_id, transfer_effective_on, auth.uid(), auth.uid()
    );
  end if;

  update public.staff staff
  set branch_id = p_branch_id,
      designation_id = resolved_designation_id,
      staff_code = upper(trim(p_staff_code)),
      full_name = trim(p_full_name),
      work_email = nullif(lower(trim(p_work_email)), ''),
      phone = nullif(trim(p_phone), ''),
      joined_on = p_joined_on,
      metadata = staff.metadata || jsonb_build_object('staff_type', p_staff_type),
      updated_by = auth.uid()
  where staff.id = p_staff_id and staff.tenant_id = p_tenant_id
  returning staff.* into result;

  if p_base_salary_paisa is not null then
    perform 1
    from public.employment_contracts contract
    where contract.tenant_id = p_tenant_id
      and contract.staff_id = p_staff_id
      and contract.archived_at is null
    for update;

    select min(contract.starts_on) into next_contract_starts_on
    from public.employment_contracts contract
    where contract.tenant_id = p_tenant_id
      and contract.staff_id = p_staff_id
      and contract.archived_at is null
      and contract.starts_on > p_salary_effective_on;

    select contract.* into current_contract
    from public.employment_contracts contract
    where contract.tenant_id = p_tenant_id
      and contract.staff_id = p_staff_id
      and contract.archived_at is null
      and contract.starts_on <= p_salary_effective_on
      and (contract.ends_on is null or contract.ends_on >= p_salary_effective_on)
    order by contract.starts_on desc, contract.created_at desc
    limit 1
    for update;

    if current_contract.id is null
      or current_contract.base_salary_paisa <> p_base_salary_paisa then
      perform app_private.assert_people_change_not_locked(
        p_tenant_id, p_staff_id, p_salary_effective_on
      );
    end if;

    if current_contract.id is null then
      insert into public.employment_contracts (
        tenant_id, staff_id, contract_reference, employment_type, starts_on,
        ends_on, base_salary_paisa, payroll_divisor, created_by, updated_by
      ) values (
        p_tenant_id, p_staff_id,
        result.staff_code::text || '-CONTRACT-' || to_char(p_salary_effective_on, 'YYYYMMDD'),
        'permanent', p_salary_effective_on,
        case when next_contract_starts_on is null then null else next_contract_starts_on - 1 end,
        p_base_salary_paisa, 'working_days',
        auth.uid(), auth.uid()
      );
      salary_changed := true;
    elsif current_contract.base_salary_paisa <> p_base_salary_paisa then
      if current_contract.starts_on = p_salary_effective_on then
        update public.employment_contracts
        set base_salary_paisa = p_base_salary_paisa, updated_by = auth.uid()
        where id = current_contract.id;
        salary_changed := true;
      else
        update public.employment_contracts
        set ends_on = p_salary_effective_on - 1, updated_by = auth.uid()
        where id = current_contract.id;

        insert into public.employment_contracts (
          tenant_id, staff_id, contract_reference, employment_type, starts_on, ends_on,
          base_salary_paisa, currency_code, payroll_divisor, fixed_divisor,
          weekly_hours, terms, created_by, updated_by
        ) values (
          p_tenant_id, p_staff_id,
          result.staff_code::text || '-REV-' || to_char(p_salary_effective_on, 'YYYYMMDD')
            || '-' || left(gen_random_uuid()::text, 4),
          current_contract.employment_type, p_salary_effective_on,
          case
            when next_contract_starts_on is null then current_contract.ends_on
            when current_contract.ends_on is null then next_contract_starts_on - 1
            else least(current_contract.ends_on, next_contract_starts_on - 1)
          end,
          p_base_salary_paisa, current_contract.currency_code, current_contract.payroll_divisor,
          current_contract.fixed_divisor, current_contract.weekly_hours, current_contract.terms,
          auth.uid(), auth.uid()
        );
        salary_changed := true;
      end if;
    end if;
  end if;

  if salary_changed then
    perform app_private.mark_people_payroll_stale(
      p_tenant_id,
      p_staff_id,
      p_salary_effective_on,
      'Staff compensation changed after payroll calculation'
    );
  end if;

  if assignment_changed then
    perform app_private.mark_people_payroll_stale(
      p_tenant_id,
      p_staff_id,
      transfer_effective_on,
      'Staff campus or working schedule changed after payroll calculation'
    );
  end if;

  return result;
end;
$$;

create or replace function public.set_staff_employment_state(
  p_tenant_id uuid,
  p_staff_id uuid,
  p_expected_version integer,
  p_action text,
  p_effective_on date,
  p_reason text
)
returns public.staff
language plpgsql
security definer
set search_path = public, app_private, extensions, pg_catalog
as $$
declare
  current_staff public.staff;
  result public.staff;
  latest_contract public.employment_contracts;
  latest_assignment public.staff_shift_assignments;
  target_shift_id uuid;
begin
  select staff.* into current_staff
  from public.staff staff
  where staff.id = p_staff_id and staff.tenant_id = p_tenant_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'staff_not_found';
  end if;
  if p_expected_version is null or current_staff.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'staff_record_changed';
  end if;
  if not (
    app_private.has_branch_capability(p_tenant_id, current_staff.branch_id, 'staff.manage')
    and app_private.has_branch_capability(p_tenant_id, current_staff.branch_id, 'contracts.manage')
  ) then
    raise exception using errcode = '42501', message = 'staff_lifecycle_not_authorized';
  end if;
  if p_action is null or p_action not in ('end', 'restore') then
    raise exception using errcode = '22023', message = 'invalid_staff_action';
  end if;
  if p_effective_on is null
    or p_effective_on < current_staff.joined_on
    or p_effective_on > current_date then
    raise exception using errcode = '22023', message = 'invalid_effective_date';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 4 then
    raise exception using errcode = '22023', message = 'lifecycle_reason_required';
  end if;
  if p_action = 'restore' and p_effective_on < current_staff.exited_on then
    raise exception using errcode = '22023', message = 'restore_must_follow_exit_date';
  end if;

  if p_action = 'end' and current_staff.profile_id = auth.uid() then
    raise exception using errcode = '42501', message = 'cannot_end_own_employment';
  end if;

  if current_staff.profile_id is not null
    and exists (
      select 1
      from public.tenant_memberships membership
      join public.membership_roles membership_role
        on membership_role.membership_id = membership.id
       and membership_role.tenant_id = membership.tenant_id
      join public.roles role on role.id = membership_role.role_id
      where membership.tenant_id = p_tenant_id
        and membership.user_id = current_staff.profile_id
        and membership.archived_at is null
        and role.code = 'TENANT_OWNER'
        and role.archived_at is null
    )
    and not (
      app_private.is_platform_admin()
      or app_private.has_capability(p_tenant_id, 'tenant.settings.manage')
  ) then
    raise exception using errcode = '42501', message = 'tenant_owner_access_requires_owner_authority';
  end if;

  if p_action = 'end'
    and current_staff.profile_id is not null
    and exists (
      select 1
      from public.tenant_memberships membership
      join public.membership_roles membership_role
        on membership_role.membership_id = membership.id
       and membership_role.tenant_id = membership.tenant_id
      join public.roles role on role.id = membership_role.role_id
      where membership.tenant_id = p_tenant_id
        and membership.user_id = current_staff.profile_id
        and membership.status = 'active'
        and membership.archived_at is null
        and role.code = 'TENANT_OWNER'
        and role.archived_at is null
    )
    and not exists (
      select 1
      from public.tenant_memberships other_membership
      join public.membership_roles other_membership_role
        on other_membership_role.membership_id = other_membership.id
       and other_membership_role.tenant_id = other_membership.tenant_id
      join public.roles other_role on other_role.id = other_membership_role.role_id
      where other_membership.tenant_id = p_tenant_id
        and other_membership.user_id <> current_staff.profile_id
        and other_membership.status = 'active'
        and other_membership.archived_at is null
        and other_role.code = 'TENANT_OWNER'
        and other_role.archived_at is null
    )
  then
    raise exception using errcode = '55000', message = 'last_tenant_owner_must_remain_active';
  end if;

  if p_action = 'end' then
    if current_staff.employment_status in ('exited', 'archived') then
      raise exception using errcode = '22023', message = 'staff_is_not_current';
    end if;

    perform app_private.assert_people_change_not_locked(
      p_tenant_id, p_staff_id, p_effective_on
    );

    update public.staff staff
    set employment_status = 'exited',
        exited_on = p_effective_on,
        metadata = staff.metadata || jsonb_build_object(
          'last_lifecycle_reason', trim(p_reason),
          'last_lifecycle_action', 'end'
        ),
        updated_by = auth.uid()
    where staff.id = p_staff_id and staff.tenant_id = p_tenant_id
    returning staff.* into result;

    update public.staff_shift_assignments assignment
    set effective_to = p_effective_on,
        updated_by = auth.uid()
    where assignment.tenant_id = p_tenant_id
      and assignment.staff_id = p_staff_id
      and assignment.archived_at is null
      and assignment.effective_from <= p_effective_on
      and (assignment.effective_to is null or assignment.effective_to > p_effective_on);
    update public.staff_shift_assignments assignment
    set archived_at = now(), archived_by = auth.uid(), updated_by = auth.uid()
    where assignment.tenant_id = p_tenant_id
      and assignment.staff_id = p_staff_id
      and assignment.archived_at is null
      and assignment.effective_from > p_effective_on;

    update public.employment_contracts contract
    set ends_on = p_effective_on,
        updated_by = auth.uid()
    where contract.tenant_id = p_tenant_id
      and contract.staff_id = p_staff_id
      and contract.archived_at is null
      and contract.starts_on <= p_effective_on
      and (contract.ends_on is null or contract.ends_on > p_effective_on);
    update public.employment_contracts contract
    set archived_at = now(), archived_by = auth.uid(), updated_by = auth.uid()
    where contract.tenant_id = p_tenant_id
      and contract.staff_id = p_staff_id
      and contract.archived_at is null
      and contract.starts_on > p_effective_on;

    if current_staff.profile_id is not null then
      update public.tenant_memberships membership
      set status = 'suspended', updated_by = auth.uid()
      where membership.tenant_id = p_tenant_id
        and membership.user_id = current_staff.profile_id
        and membership.status in ('active', 'invited')
        and membership.archived_at is null;

      if found then
        update public.staff staff
        set metadata = staff.metadata || jsonb_build_object(
              'portal_suspended_by_offboarding', true
            ),
            updated_by = auth.uid()
        where staff.id = p_staff_id and staff.tenant_id = p_tenant_id
        returning staff.* into result;
      end if;
    end if;
  else
    if current_staff.employment_status <> 'exited' then
      raise exception using errcode = '22023', message = 'only_exited_staff_can_be_restored';
    end if;

    perform app_private.assert_people_change_not_locked(
      p_tenant_id, p_staff_id, p_effective_on
    );

    select contract.* into latest_contract
    from public.employment_contracts contract
    where contract.tenant_id = p_tenant_id
      and contract.staff_id = p_staff_id
      and contract.archived_at is null
    order by contract.starts_on desc, contract.created_at desc
    limit 1;
    if latest_contract.id is null then
      raise exception using errcode = '23503', message = 'contract_required_for_restore';
    end if;

    update public.staff staff
    set employment_status = 'active',
        exited_on = null,
        metadata = staff.metadata || jsonb_build_object(
          'last_lifecycle_reason', trim(p_reason),
          'last_lifecycle_action', 'restore'
        ),
        updated_by = auth.uid()
    where staff.id = p_staff_id and staff.tenant_id = p_tenant_id
    returning staff.* into result;

    if latest_contract.ends_on is not null
      and latest_contract.ends_on >= p_effective_on - 1 then
      update public.employment_contracts
      set ends_on = null, updated_by = auth.uid()
      where id = latest_contract.id;
    else
      insert into public.employment_contracts (
        tenant_id, staff_id, contract_reference, employment_type, starts_on,
        base_salary_paisa, currency_code, payroll_divisor, fixed_divisor,
        weekly_hours, terms, created_by, updated_by
      ) values (
        p_tenant_id, p_staff_id,
        result.staff_code::text || '-RESTORE-' || to_char(p_effective_on, 'YYYYMMDD')
          || '-' || left(gen_random_uuid()::text, 4),
        latest_contract.employment_type, p_effective_on, latest_contract.base_salary_paisa,
        latest_contract.currency_code, latest_contract.payroll_divisor,
        latest_contract.fixed_divisor, latest_contract.weekly_hours, latest_contract.terms,
        auth.uid(), auth.uid()
      );
    end if;

    select assignment.* into latest_assignment
    from public.staff_shift_assignments assignment
    where assignment.tenant_id = p_tenant_id
      and assignment.staff_id = p_staff_id
      and assignment.archived_at is null
    order by assignment.effective_from desc, assignment.created_at desc
    limit 1;

    if latest_assignment.id is not null
      and latest_assignment.effective_to is not null
      and latest_assignment.effective_to >= p_effective_on - 1 then
      update public.staff_shift_assignments
      set effective_to = null, updated_by = auth.uid()
      where id = latest_assignment.id;
      target_shift_id := null;
    else
      select shift.id into target_shift_id
      from public.shift_templates shift
      where shift.tenant_id = p_tenant_id
        and (shift.branch_id is null or shift.branch_id = current_staff.branch_id)
        and shift.archived_at is null
      order by (shift.branch_id = current_staff.branch_id) desc, shift.created_at, shift.id
      limit 1;
    end if;

    if target_shift_id is not null then
      insert into public.staff_shift_assignments (
        tenant_id, staff_id, shift_template_id, effective_from, created_by, updated_by
      ) values (
        p_tenant_id, p_staff_id, target_shift_id, p_effective_on, auth.uid(), auth.uid()
      );
    end if;

    if current_staff.profile_id is not null
      and current_staff.metadata @> '{"portal_suspended_by_offboarding": true}'::jsonb then
      update public.tenant_memberships membership
      set status = case when membership.accepted_at is null then 'invited' else 'active' end,
          updated_by = auth.uid()
      where membership.tenant_id = p_tenant_id
        and membership.user_id = current_staff.profile_id
        and membership.status = 'suspended'
        and membership.archived_at is null;

      update public.staff staff
      set metadata = staff.metadata - 'portal_suspended_by_offboarding',
          updated_by = auth.uid()
      where staff.id = p_staff_id and staff.tenant_id = p_tenant_id
      returning staff.* into result;
    end if;
  end if;

  perform app_private.mark_people_payroll_stale(
    p_tenant_id,
    p_staff_id,
    p_effective_on,
    'Staff employment status changed after payroll calculation'
  );

  return result;
end;
$$;

-- Staff lifecycle and salary history are mutation-RPC-only. This prevents a
-- browser client from bypassing version checks or effective-dated transitions.
revoke insert, update, delete on public.staff from authenticated;
revoke insert, update, delete on public.employment_contracts from authenticated;
revoke insert, update, delete on public.staff_shift_assignments from authenticated;

drop trigger if exists tenant_memberships_audit on public.tenant_memberships;
create trigger tenant_memberships_audit
after insert or update or delete on public.tenant_memberships
for each row execute function app_private.audit_row_change();

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'staff'
  ) then
    alter publication supabase_realtime add table public.staff;
  end if;
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'staff_shift_assignments'
  ) then
    alter publication supabase_realtime add table public.staff_shift_assignments;
  end if;
end;
$$;

drop policy if exists tenant_private_object_read on storage.objects;
create policy tenant_private_object_read on storage.objects for select to authenticated
using (
  (
    bucket_id = 'staff-private'
    and exists (
      select 1
      from public.staff_documents document
      join public.staff staff_row
        on staff_row.id = document.staff_id
       and staff_row.tenant_id = document.tenant_id
      where document.storage_path = storage.objects.name
        and document.archived_at is null
        and (
          document.staff_id = app_private.current_staff_id(document.tenant_id)
          or app_private.has_branch_capability(
            document.tenant_id, staff_row.branch_id, 'contracts.read'
          )
          or app_private.has_branch_capability(
            document.tenant_id, staff_row.branch_id, 'contracts.manage'
          )
        )
    )
  )
  or (
    bucket_id = 'payroll-private'
    and app_private.can_access_tenant((storage.foldername(name))[1]::uuid)
    and app_private.has_any_capability(
      (storage.foldername(name))[1]::uuid, array['payroll.read','payroll.prepare']
    )
  )
  or (
    bucket_id = 'import-private'
    and app_private.can_access_tenant((storage.foldername(name))[1]::uuid)
    and app_private.has_any_capability(
      (storage.foldername(name))[1]::uuid,
      array['staff.manage','attendance.correct','payroll.prepare']
    )
  )
);

drop policy if exists tenant_private_object_write on storage.objects;
create policy tenant_private_object_write on storage.objects for insert to authenticated
with check (
  owner_id = auth.uid()::text
  and (
    (
      bucket_id = 'staff-private'
      and exists (
        select 1
        from public.staff staff_row
        where staff_row.tenant_id::text = (storage.foldername(name))[1]
          and staff_row.id::text = (storage.foldername(name))[2]
          and app_private.has_branch_capability(
            staff_row.tenant_id, staff_row.branch_id, 'contracts.manage'
          )
      )
    )
    or (
      bucket_id = 'payroll-private'
      and app_private.can_access_tenant((storage.foldername(name))[1]::uuid)
      and app_private.has_capability(
        (storage.foldername(name))[1]::uuid, 'payroll.prepare'
      )
    )
    or (
      bucket_id = 'import-private'
      and app_private.can_access_tenant((storage.foldername(name))[1]::uuid)
      and app_private.has_any_capability(
        (storage.foldername(name))[1]::uuid,
        array['staff.manage','attendance.correct','payroll.prepare']
      )
    )
  )
);

revoke all on function public.onboard_staff_member_v2(
  uuid, uuid, text, text, text, date, bigint, text, text, text, uuid
) from public, anon;
revoke all on function public.onboard_staff_member(
  uuid, uuid, text, text, text, date, bigint, text, text
) from authenticated;
revoke all on function public.update_staff_member(
  uuid, uuid, integer, uuid, text, text, text, text, date, text, text, bigint, date, uuid
) from public, anon;
revoke all on function public.set_staff_employment_state(
  uuid, uuid, integer, text, date, text
) from public, anon;

grant execute on function public.onboard_staff_member_v2(
  uuid, uuid, text, text, text, date, bigint, text, text, text, uuid
) to authenticated;
grant execute on function public.update_staff_member(
  uuid, uuid, integer, uuid, text, text, text, text, date, text, text, bigint, date, uuid
) to authenticated;
grant execute on function public.set_staff_employment_state(
  uuid, uuid, integer, text, date, text
) to authenticated;

comment on function public.onboard_staff_member_v2(
  uuid, uuid, text, text, text, date, bigint, text, text, text, uuid
) is 'Creates a staff record, designation, contract and default shift in one branch-scoped action.';
comment on function public.update_staff_member(
  uuid, uuid, integer, uuid, text, text, text, text, date, text, text, bigint, date, uuid
) is 'Updates a staff profile, campus assignment and effective-dated salary with optimistic locking.';
comment on function public.set_staff_employment_state(
  uuid, uuid, integer, text, date, text
) is 'Ends or restores employment while preserving historical attendance, payroll and audit records.';
