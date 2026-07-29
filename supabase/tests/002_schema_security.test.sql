begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select ok(
  not has_table_privilege('anon', 'public.staff', 'SELECT'),
  'Anonymous users have no direct staff access'
);
select ok(
  not has_table_privilege('anon', 'public.payroll_items', 'SELECT'),
  'Anonymous users have no direct payroll access'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.attendance_events'::regclass),
  'Attendance events have RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.employment_contracts'::regclass),
  'Contracts have RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.staff_documents'::regclass),
  'Staff documents have RLS enabled'
);
select is(
  (select public from storage.buckets where id = 'staff-private'),
  false,
  'Staff document bucket is private'
);
select is(
  (select public from storage.buckets where id = 'payroll-private'),
  false,
  'Payroll bucket is private'
);
select has_trigger(
  'public',
  'attendance_events',
  'attendance_events_immutable',
  'Attendance ledger has an append-only trigger'
);

select * from finish();
rollback;
