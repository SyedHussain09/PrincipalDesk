-- Provision the global RBAC catalogue required by every production tenant.
-- Production never runs supabase/seed.sql, so these records must be created by
-- an idempotent migration before an invited owner can be attached safely.

insert into public.roles (
  id,
  tenant_id,
  code,
  name,
  description,
  is_system
)
values
  (
    'a0000000-0000-4000-8000-000000000001',
    null,
    'TENANT_OWNER',
    'Tenant owner',
    'Full tenant administration',
    true
  ),
  (
    'a0000000-0000-4000-8000-000000000002',
    null,
    'PRINCIPAL',
    'Principal',
    'Operational leadership',
    true
  ),
  (
    'a0000000-0000-4000-8000-000000000003',
    null,
    'PAYROLL_MANAGER',
    'Payroll manager',
    'Prepare and control payroll',
    true
  ),
  (
    'a0000000-0000-4000-8000-000000000004',
    null,
    'ATTENDANCE_MANAGER',
    'Attendance manager',
    'Manage attendance and leave',
    true
  ),
  (
    'a0000000-0000-4000-8000-000000000005',
    null,
    'STAFF',
    'Staff member',
    'Own self-service records',
    true
  )
on conflict (tenant_id, code) do update
set
  name = excluded.name,
  description = excluded.description,
  is_system = true,
  archived_at = null,
  archived_by = null;

-- A tenant owner receives the complete platform capability catalogue.
insert into public.role_permissions (tenant_id, role_id, permission_id)
select null, role.id, permission.id
from public.roles role
cross join public.permissions permission
where role.tenant_id is null
  and role.code = 'TENANT_OWNER'
  and role.is_system
  and role.archived_at is null
on conflict (role_id, permission_id) do nothing;

with desired_role_permissions(role_code, capability) as (
  values
    ('PRINCIPAL', 'staff.read'),
    ('PRINCIPAL', 'staff.manage'),
    ('PRINCIPAL', 'contracts.read'),
    ('PRINCIPAL', 'attendance.read'),
    ('PRINCIPAL', 'attendance.correct'),
    ('PRINCIPAL', 'leave.review'),
    ('PRINCIPAL', 'policy.manage'),
    ('PRINCIPAL', 'payroll.read'),
    ('PRINCIPAL', 'payroll.prepare'),
    ('PRINCIPAL', 'payroll.approve'),
    ('PRINCIPAL', 'payroll.lock'),
    ('PRINCIPAL', 'reports.export'),
    ('PRINCIPAL', 'audit.read'),
    ('PAYROLL_MANAGER', 'staff.read'),
    ('PAYROLL_MANAGER', 'contracts.read'),
    ('PAYROLL_MANAGER', 'attendance.read'),
    ('PAYROLL_MANAGER', 'payroll.read'),
    ('PAYROLL_MANAGER', 'payroll.prepare'),
    ('PAYROLL_MANAGER', 'payroll.approve'),
    ('PAYROLL_MANAGER', 'payroll.lock'),
    ('PAYROLL_MANAGER', 'payroll.mark_paid'),
    ('PAYROLL_MANAGER', 'reports.export'),
    ('ATTENDANCE_MANAGER', 'staff.read'),
    ('ATTENDANCE_MANAGER', 'attendance.read'),
    ('ATTENDANCE_MANAGER', 'attendance.capture'),
    ('ATTENDANCE_MANAGER', 'attendance.correct'),
    ('ATTENDANCE_MANAGER', 'leave.review'),
    ('ATTENDANCE_MANAGER', 'reports.export')
)
insert into public.role_permissions (tenant_id, role_id, permission_id)
select null, role.id, permission.id
from desired_role_permissions desired
join public.roles role
  on role.tenant_id is null
 and role.code = desired.role_code
 and role.is_system
 and role.archived_at is null
join public.permissions permission on permission.capability = desired.capability
on conflict (role_id, permission_id) do nothing;

do $$
declare
  owner_permission_count bigint;
  permission_count bigint;
begin
  if (
    select count(*)
    from public.roles
    where tenant_id is null
      and code in ('TENANT_OWNER', 'PRINCIPAL', 'PAYROLL_MANAGER', 'ATTENDANCE_MANAGER', 'STAFF')
      and is_system
      and archived_at is null
  ) <> 5 then
    raise exception 'production_system_role_catalogue_incomplete';
  end if;

  select count(*)
  into owner_permission_count
  from public.role_permissions role_permission
  join public.roles role on role.id = role_permission.role_id
  where role.tenant_id is null
    and role.code = 'TENANT_OWNER'
    and role.is_system
    and role.archived_at is null;

  select count(*) into permission_count from public.permissions;

  if owner_permission_count <> permission_count then
    raise exception 'production_tenant_owner_permissions_incomplete';
  end if;
end;
$$;
