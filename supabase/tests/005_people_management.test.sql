begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","app_metadata":{"platform_role":"admin"}}',
  true
);

select lives_ok(
  $$select public.create_platform_tenant(
    'People Academy',
    'People Academy Private Limited',
    'people-academy-test',
    '90000000-0000-4000-8000-000000000001',
    current_date,
    current_date + 30
  )$$,
  'People-management test tenant is provisioned'
);

select lives_ok(
  $$select public.onboard_staff_member_v2(
    (select id from public.tenants where slug = 'people-academy-test'),
    (select branch.id from public.branches branch join public.tenants tenant on tenant.id = branch.tenant_id where tenant.slug = 'people-academy-test' limit 1),
    'Falak Iftikhar',
    'Mathematics Teacher',
    'teacher',
    current_date - 30,
    6500000,
    null,
    'falak@people-academy.test',
    '+92 300 0000001'
  )$$,
  'A principal-safe action creates a complete staff foundation'
);

select ok(
  (
    select staff.staff_code::text
    from public.staff staff
    join public.tenants tenant on tenant.id = staff.tenant_id
    where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'
  ) like 'MAIN-01-%',
  'A campus-aware staff code is generated automatically'
);

select is(
  (
    select staff.metadata ->> 'staff_type'
    from public.staff staff
    join public.tenants tenant on tenant.id = staff.tenant_id
    where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'
  ),
  'teacher',
  'Staff type is retained for useful directory filtering'
);

select lives_ok(
  $$select public.update_staff_member(
    (select tenant.id from public.tenants tenant where tenant.slug = 'people-academy-test'),
    (select staff.id from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    (select staff.version from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    (select branch.id from public.branches branch join public.tenants tenant on tenant.id = branch.tenant_id where tenant.slug = 'people-academy-test' limit 1),
    'Falak Iftikhar',
    (select staff.staff_code::text from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    'Senior Mathematics Teacher',
    'teacher',
    current_date - 30,
    'falak@people-academy.test',
    '+92 300 0000001',
    7000000,
    current_date
  )$$,
  'Profile and effective salary update succeeds atomically'
);

select is(
  (
    select designation.name
    from public.staff staff
    join public.designations designation on designation.id = staff.designation_id
    join public.tenants tenant on tenant.id = staff.tenant_id
    where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'
  ),
  'Senior Mathematics Teacher',
  'The updated job title is visible in the directory'
);

select is(
  (
    select contract.base_salary_paisa
    from public.employment_contracts contract
    join public.staff staff on staff.id = contract.staff_id
    join public.tenants tenant on tenant.id = contract.tenant_id
    where tenant.slug = 'people-academy-test'
      and staff.full_name = 'Falak Iftikhar'
      and contract.starts_on <= current_date
      and (contract.ends_on is null or contract.ends_on >= current_date)
    order by contract.starts_on desc
    limit 1
  ),
  7000000::bigint,
  'Salary changes retain an effective contract value'
);

select lives_ok(
  $$select public.set_staff_employment_state(
    (select tenant.id from public.tenants tenant where tenant.slug = 'people-academy-test'),
    (select staff.id from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    (select staff.version from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    'end',
    current_date,
    'Employment completed'
  )$$,
  'Employment can end without deleting historical records'
);

select is(
  (
    select staff.employment_status::text || ':' || staff.exited_on::text
    from public.staff staff
    join public.tenants tenant on tenant.id = staff.tenant_id
    where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'
  ),
  'exited:' || current_date::text,
  'Offboarding records the exit while preserving the staff row'
);

select throws_ok(
  $$select public.update_staff_member(
    (select tenant.id from public.tenants tenant where tenant.slug = 'people-academy-test'),
    (select staff.id from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    null::integer,
    (select branch.id from public.branches branch join public.tenants tenant on tenant.id = branch.tenant_id where tenant.slug = 'people-academy-test' limit 1),
    'Falak Iftikhar',
    (select staff.staff_code::text from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    'Senior Mathematics Teacher',
    'teacher',
    current_date - 30,
    'falak@people-academy.test',
    '+92 300 0000001',
    null,
    current_date,
    null
  )$$,
  '40001',
  'staff_record_changed',
  'A missing version cannot bypass optimistic locking'
);

select throws_ok(
  $$select public.set_staff_employment_state(
    (select tenant.id from public.tenants tenant where tenant.slug = 'people-academy-test'),
    (select staff.id from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    (select staff.version from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    null,
    current_date,
    'Invalid action test'
  )$$,
  '22023',
  'invalid_staff_action',
  'A null lifecycle action cannot fall through to restore'
);

select lives_ok(
  $$select public.set_staff_employment_state(
    (select tenant.id from public.tenants tenant where tenant.slug = 'people-academy-test'),
    (select staff.id from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    (select staff.version from public.staff staff join public.tenants tenant on tenant.id = staff.tenant_id where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'),
    'restore',
    current_date,
    'Returning to active employment'
  )$$,
  'A same-day correction safely restores employment history'
);

select is(
  (
    select staff.employment_status::text
    from public.staff staff
    join public.tenants tenant on tenant.id = staff.tenant_id
    where tenant.slug = 'people-academy-test' and staff.full_name = 'Falak Iftikhar'
  ),
  'active',
  'Restored staff returns to the current team'
);

select * from finish();
rollback;
