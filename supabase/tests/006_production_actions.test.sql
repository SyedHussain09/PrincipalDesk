begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","app_metadata":{"platform_role":"admin"}}',
  true
);

select lives_ok(
  $$select public.update_platform_tenant_status(
    '10000000-0000-4000-8000-000000000001', 'active', 'restricted',
    'Production action test restriction'
  )$$,
  'Platform tenant status changes through the guarded RPC'
);

select is(
  (select status from public.tenants where id = '10000000-0000-4000-8000-000000000001'),
  'restricted',
  'Guarded platform transition persists the requested state'
);

select ok(
  exists (
    select 1 from public.audit_logs
    where tenant_id = '10000000-0000-4000-8000-000000000001'
      and entity_table = 'tenants'
      and action = 'update'
  ),
  'Tenant lifecycle change has a tenant-scoped audit record'
);

select throws_ok(
  $$select public.update_platform_tenant_status(
    '10000000-0000-4000-8000-000000000001', 'active', 'suspended',
    'Stale action must be rejected'
  )$$,
  '40001',
  'tenant_status_changed',
  'Stale platform status write cannot overwrite a newer decision'
);

select throws_ok(
  $$select public.update_platform_tenant_status(
    '10000000-0000-4000-8000-000000000001', null, 'active',
    'Null expected state must be rejected'
  )$$,
  '22023',
  'invalid_expected_tenant_status',
  'A null expected state cannot bypass optimistic concurrency'
);

select lives_ok(
  $$select public.update_tenant_workspace_settings(
    '10000000-0000-4000-8000-000000000001',
    (select version from public.tenant_settings where tenant_id = '10000000-0000-4000-8000-000000000001'),
    'Asia/Karachi', 'en-PK', '23:15'::time, 26::smallint, array['en','ur'], 'dd MMM yyyy',
    'support@principaldesk.test',
    '{"attendance":true,"leave":true,"payroll":true}'::jsonb,
    'Verified settings update'
  )$$,
  'Tenant settings persist through one guarded transition'
);

select is(
  (select payroll_day from public.tenant_settings where tenant_id = '10000000-0000-4000-8000-000000000001'),
  26::smallint,
  'Payroll day is durably updated'
);

select is(
  (select timezone from public.tenants where id = '10000000-0000-4000-8000-000000000001'),
  'Asia/Karachi',
  'Tenant timezone is durably updated with settings'
);

select ok(
  not has_table_privilege('authenticated', 'public.tenants', 'UPDATE'),
  'Authenticated clients cannot bypass the platform tenant RPC'
);

select lives_ok(
  $$select public.create_report_export_job(
    '10000000-0000-4000-8000-000000000001',
    'daily_attendance', 'csv', '{}'::jsonb
  )$$,
  'Authorized report request creates a distinct running job'
);

-- The staff identity linked to user 3 is Falak Iftikhar in Tenant A.
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',
  true
);

select is(
  public.get_self_service_profile('10000000-0000-4000-8000-000000000001') ->> 'fullName',
  'Falak Iftikhar',
  'Self-service profile is resolved from the authenticated staff link'
);

select lives_ok(
  $$select public.submit_leave_request(
    '10000000-0000-4000-8000-000000000001',
    'c2000000-0000-4000-8000-000000000001',
    date '2099-01-05', date '2099-01-05', 1, 'Planned family commitment'
  )$$,
  'Staff can submit an auditable leave request'
);

select ok(
  exists (
    select 1 from public.leave_request_events event
    join public.leave_requests request on request.id = event.leave_request_id
    where request.staff_id = '50000000-0000-4000-8000-000000000001'
      and request.starts_on = date '2099-01-05'
      and event.event_kind = 'submitted'
  ),
  'Leave submission writes the append-only domain event'
);

select throws_ok(
  $$select public.submit_leave_request(
    '10000000-0000-4000-8000-000000000001',
    'c2000000-0000-4000-8000-000000000001',
    date '2099-01-05', date '2099-01-06', 1, 'Overlapping duplicate request'
  )$$,
  '23P01',
  'overlapping_leave_request',
  'Overlapping leave cannot be submitted in another tab'
);

select throws_ok(
  $$select public.submit_leave_request(
    '10000000-0000-4000-8000-000000000001',
    'c2000000-0000-4000-8000-000000000001',
    date '2099-02-01', date '2099-03-15', 1, 'Request beyond annual balance'
  )$$,
  '22023',
  'insufficient_leave_balance',
  'Paid leave cannot exceed the effective annual balance'
);

-- Finance user owns the complete payroll decision and payment capabilities.
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',
  true
);

select lives_ok(
  $$select public.transition_payroll_run(
    '71000000-0000-4000-8000-000000000001', 'review', 'Submitted for human review'
  )$$,
  'Draft payroll enters review before decisions'
);

select lives_ok(
  $$select public.decide_payroll_adjustment(
    '72000000-0000-4000-8000-000000000001', 'approved', 'Evidence verified'
  )$$,
  'Adjustment can be approved while the run is in review'
);

select is(
  (
    select item.deductions_paisa
    from public.payroll_items item
    join public.payroll_adjustments adjustment on adjustment.payroll_item_id = item.id
    where adjustment.id = '72000000-0000-4000-8000-000000000001'
  ),
  385000::bigint,
  'Approved deduction is applied exactly once to the payroll item'
);

select lives_ok(
  $$select public.transition_payroll_run(
    '71000000-0000-4000-8000-000000000001', 'approved', 'All proposals decided'
  )$$,
  'Reviewed payroll can be approved'
);

select lives_ok(
  $$select public.transition_payroll_run(
    '71000000-0000-4000-8000-000000000001', 'locked', 'Final payroll evidence locked'
  )$$,
  'Approved payroll can be locked'
);

select throws_ok(
  $$select public.transition_payroll_run(
    '71000000-0000-4000-8000-000000000001', 'paid', 'Attempt without payment records'
  )$$,
  '55000',
  'payment_evidence_incomplete',
  'A run cannot be marked paid without settlement evidence'
);

select lives_ok(
  $$select public.record_payroll_payment(
    '71000000-0000-4000-8000-000000000001', 'BANK-TEST-2099',
    now(), 'bank_transfer', 'Bank settlement evidence verified'
  )$$,
  'Recording settlement evidence marks the full locked run paid'
);

select is(
  (select state::text from public.payroll_runs where id = '71000000-0000-4000-8000-000000000001'),
  'paid',
  'Payment workflow ends in the paid state'
);

-- Prove that a role scoped to one branch cannot reach another branch through
-- direct selects or through a SECURITY DEFINER workflow.
set local role postgres;
update public.membership_roles
set branch_ids = array['20000000-0000-4000-8000-000000000001'::uuid]
where membership_id = '40000000-0000-4000-8000-000000000001'
  and role_id = 'a0000000-0000-4000-8000-000000000002';

insert into public.attendance_days (
  id, tenant_id, branch_id, staff_id, local_date, status
) values (
  'f6100000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '50000000-0000-4000-8000-000000000017',
  date '2098-12-01',
  'expected'
);

insert into public.leave_requests (
  id, tenant_id, staff_id, leave_type_id, starts_on, ends_on,
  day_fraction, requested_days, reason, state, submitted_at
) values (
  'f6200000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000017',
  'c2000000-0000-4000-8000-000000000001',
  date '2098-12-02', date '2098-12-02', 1, 1,
  'Branch isolation test request', 'submitted', now()
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',
  true
);

select is(
  (select count(*) from public.attendance_days where id = 'f6100000-0000-4000-8000-000000000001'),
  0::bigint,
  'Branch-scoped manager cannot read attendance from another branch'
);

select throws_ok(
  $$select public.submit_attendance_event(
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000017',
    'check_in', now(), 'manual', 'branch-isolation-2098-0001'
  )$$,
  '42501',
  'attendance_branch_not_authorized',
  'Branch-scoped manager cannot capture attendance in another branch'
);

select is(
  (select count(*) from public.leave_requests where id = 'f6200000-0000-4000-8000-000000000001'),
  0::bigint,
  'Branch-scoped reviewer cannot read leave from another branch'
);

select throws_ok(
  $$select public.review_leave_request(
    'f6200000-0000-4000-8000-000000000001', 'approved', 'Cross branch review attempt'
  )$$,
  '42501',
  'leave_branch_not_authorized',
  'Branch-scoped reviewer cannot decide leave in another branch'
);

select is(
  (select count(*) from public.payroll_runs where tenant_id = '10000000-0000-4000-8000-000000000001'),
  0::bigint,
  'Branch-scoped role cannot read tenant-wide payroll run headers'
);

select throws_ok(
  $$select public.generate_payroll_draft(
    '10000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001'
  )$$,
  '42501',
  'tenant_wide_payroll_required',
  'Branch-scoped role cannot generate tenant-wide payroll'
);

select throws_ok(
  $$select public.create_report_export_job(
    '10000000-0000-4000-8000-000000000001',
    'daily_attendance',
    'csv',
    '{"branchId":"20000000-0000-4000-8000-000000000002"}'::jsonb
  )$$,
  '42501',
  'report_branch_not_authorized',
  'Branch-scoped role cannot request an export for another branch'
);

select * from finish();
rollback;
