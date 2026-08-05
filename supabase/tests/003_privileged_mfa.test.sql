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
  'A password-authenticated principal can load their tenant context'
);
select ok(
  app_private.has_capability('10000000-0000-4000-8000-000000000001', 'staff.read'),
  'A password-authenticated principal receives the capability assigned to their role'
);
select ok(
  not app_private.has_capability('10000000-0000-4000-8000-000000000002', 'staff.read'),
  'Password-only access does not weaken tenant isolation'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000099","role":"authenticated","aal":"aal1","app_metadata":{"platform_role":"admin"}}',
  true
);
select ok(
  app_private.is_platform_admin(),
  'A password-authenticated platform administrator is accepted'
);

select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","aal":"aal1","app_metadata":{"platform_role":"admin"}}',
  true
);
select ok(
  not app_private.is_platform_admin(),
  'Platform metadata without an authenticated user identity is rejected'
);

select * from finish();
rollback;
