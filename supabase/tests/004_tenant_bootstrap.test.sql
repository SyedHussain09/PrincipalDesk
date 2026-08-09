begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","app_metadata":{"platform_role":"admin"}}',
  true
);

select lives_ok(
  $$select public.create_platform_tenant(
    'Bootstrap Academy',
    'Bootstrap Academy Private Limited',
    'bootstrap-academy-test',
    '90000000-0000-4000-8000-000000000001',
    current_date,
    current_date + 30
  )$$,
  'Platform tenant creation provisions a sellable workspace'
);

select is(
  (
    select count(*)
    from public.branches branch
    join public.tenants tenant on tenant.id = branch.tenant_id
    where tenant.slug = 'bootstrap-academy-test'
      and branch.is_active
      and branch.archived_at is null
  ),
  1::bigint,
  'A new tenant receives one active branch'
);

select is(
  (
    select branch.code::text || ':' || branch.name
    from public.branches branch
    join public.tenants tenant on tenant.id = branch.tenant_id
    where tenant.slug = 'bootstrap-academy-test'
  ),
  'MAIN-01:Main Campus',
  'The default branch has a professional production identity'
);

select is(
  (
    select count(*)
    from public.shift_templates shift
    join public.tenants tenant on tenant.id = shift.tenant_id
    where tenant.slug = 'bootstrap-academy-test'
      and shift.archived_at is null
  ),
  1::bigint,
  'A new tenant receives a usable default work schedule'
);

select is(
  (
    select count(*)
    from public.policy_versions policy
    join public.tenants tenant on tenant.id = policy.tenant_id
    where tenant.slug = 'bootstrap-academy-test'
      and policy.state = 'active'
      and policy.archived_at is null
  ),
  1::bigint,
  'A new tenant receives an active attendance policy'
);

select is(
  (
    select count(*)
    from public.payroll_periods period
    join public.tenants tenant on tenant.id = period.tenant_id
    where tenant.slug = 'bootstrap-academy-test'
      and period.state = 'open'
      and period.archived_at is null
  ),
  1::bigint,
  'A new tenant receives an open payroll period'
);

select ok(
  has_function_privilege(
    'authenticated',
    'public.onboard_staff_member_v2(uuid,uuid,text,text,text,date,bigint,text,text,text,uuid)',
    'EXECUTE'
  ),
  'Authenticated tenant managers can call the branch-safe staff onboarding RPC'
);

select * from finish();
rollback;
