begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","app_metadata":{"platform_role":"admin"}}',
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

select * from finish();
rollback;
