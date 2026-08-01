begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',
  true
);

select ok(
  app_private.can_access_tenant('10000000-0000-4000-8000-000000000001'),
  'A privileged member can load minimal tenant context before MFA enrollment'
);
select ok(
  not app_private.has_capability('10000000-0000-4000-8000-000000000001', 'staff.read'),
  'A principal capability is blocked at AAL1'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',
  true
);
select ok(
  app_private.has_capability('10000000-0000-4000-8000-000000000001', 'staff.read'),
  'A principal capability is granted after AAL2 verification'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000099","role":"authenticated","aal":"aal1","app_metadata":{"platform_role":"admin"}}',
  true
);
select ok(
  not app_private.is_platform_admin(),
  'A platform administrator is rejected at AAL1'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000099","role":"authenticated","aal":"aal2","app_metadata":{"platform_role":"admin"}}',
  true
);
select ok(
  app_private.is_platform_admin(),
  'A platform administrator is accepted at AAL2'
);

select * from finish();
rollback;
