begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',
  true
);

select is(
  (select count(*)::integer from public.tenants where id = '10000000-0000-4000-8000-000000000001'),
  1,
  'Tenant A principal can read Tenant A'
);
select is(
  (select count(*)::integer from public.tenants where id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Tenant A principal cannot read Tenant B by direct ID'
);
select is(
  (select count(*)::integer from public.staff where tenant_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Tenant A principal cannot query Tenant B staff'
);
select is(
  (select count(*)::integer from public.payroll_items where tenant_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Tenant A principal cannot query Tenant B payroll'
);
select is(
  (select count(*)::integer from public.attendance_days where tenant_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Tenant A principal cannot query Tenant B attendance'
);
select is(
  (select count(*)::integer from public.leave_requests where tenant_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Tenant A principal cannot query Tenant B leave'
);
select is(
  (select count(*)::integer from public.audit_logs where tenant_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Tenant A principal cannot query Tenant B audit records'
);
select is(
  (select count(*)::integer from public.my_memberships where tenant_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Authentication context contains no Tenant B membership'
);
select ok(
  not app_private.can_access_tenant('10000000-0000-4000-8000-000000000002'),
  'Tenant access helper rejects Tenant B'
);
select ok(
  not app_private.has_capability('10000000-0000-4000-8000-000000000002', 'staff.read'),
  'Capability helper does not leak capability across tenants'
);
select throws_ok(
  $$select public.generate_payroll_draft(
    '10000000-0000-4000-8000-000000000002',
    '70000000-0000-4000-8000-000000000002'
  )$$,
  '42501',
  'not authorized to prepare payroll',
  'Cross-tenant payroll Edge/RPC path is rejected'
);
select throws_ok(
  $$select public.submit_attendance_event(
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000003',
    '51000000-0000-4000-8000-000000000000',
    'check_in',
    now(),
    'manual',
    'cross-tenant-test-000001'
  )$$,
  '42501',
  'not authorized to capture attendance',
  'Cross-tenant attendance Edge/RPC path is rejected'
);
select ok(
  not app_private.can_access_tenant(
    (storage.foldername('10000000-0000-4000-8000-000000000002/secret.pdf'))[1]::uuid
  ),
  'Tenant B Storage prefix is not authorized'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.payroll_items'::regclass),
  'Payroll table has RLS enabled'
);

select * from finish();
rollback;
