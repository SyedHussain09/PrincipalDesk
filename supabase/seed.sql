-- Fictional local-development dataset. Password for seeded users: PrincipalDesk!Local2026
-- Never copy these credentials or records to staging/production.
set session_replication_role = replica;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000','30000000-0000-4000-8000-000000000001','authenticated','authenticated',
   'principal.a@principaldesk.local', extensions.crypt('PrincipalDesk!Local2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Arooj Fatima"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000','30000000-0000-4000-8000-000000000002','authenticated','authenticated',
   'payroll.a@principaldesk.local', extensions.crypt('PrincipalDesk!Local2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Syed Hussain"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000','30000000-0000-4000-8000-000000000003','authenticated','authenticated',
   'staff.a@principaldesk.local', extensions.crypt('PrincipalDesk!Local2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Falak Iftikhar"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000','30000000-0000-4000-8000-000000000004','authenticated','authenticated',
   'owner.b@principaldesk.local', extensions.crypt('PrincipalDesk!Local2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Sara Nadeem"}', now(), now())
on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select user_id, user_id, email, jsonb_build_object('sub', user_id, 'email', email), 'email', now(), now(), now()
from (values
  ('30000000-0000-4000-8000-000000000001'::uuid, 'principal.a@principaldesk.local'),
  ('30000000-0000-4000-8000-000000000002'::uuid, 'payroll.a@principaldesk.local'),
  ('30000000-0000-4000-8000-000000000003'::uuid, 'staff.a@principaldesk.local'),
  ('30000000-0000-4000-8000-000000000004'::uuid, 'owner.b@principaldesk.local')
) identities(user_id, email)
on conflict (provider, provider_id) do nothing;

insert into public.profiles (id, full_name, display_name) values
  ('30000000-0000-4000-8000-000000000001','Arooj Fatima','Arooj'),
  ('30000000-0000-4000-8000-000000000002','Syed Hussain','Hussain'),
  ('30000000-0000-4000-8000-000000000003','Falak Iftikhar','Falak'),
  ('30000000-0000-4000-8000-000000000004','Sara Nadeem','Sara')
on conflict (id) do update set full_name = excluded.full_name, display_name = excluded.display_name;

insert into public.plans (id, code, name, description, price_paisa, billing_interval, is_public) values
  ('90000000-0000-4000-8000-000000000001','ESSENTIAL-MONTHLY','Essential Monthly','Private monthly plan for one organization campus',0,'month',false),
  ('90000000-0000-4000-8000-000000000002','NETWORK-MONTHLY','Network Monthly','Private monthly multi-campus operations plan',0,'month',false),
  ('90000000-0000-4000-8000-000000000003','NETWORK-YEARLY','Network Yearly','Private yearly multi-campus operations plan',0,'year',false)
on conflict (id) do update set
  code = excluded.code,
  name = excluded.name,
  description = excluded.description,
  price_paisa = excluded.price_paisa,
  billing_interval = excluded.billing_interval,
  is_public = excluded.is_public,
  is_active = true;

insert into public.plan_entitlements (plan_id, entitlement_key, limit_value) values
  ('90000000-0000-4000-8000-000000000001','branches',1),
  ('90000000-0000-4000-8000-000000000001','active_staff',75),
  ('90000000-0000-4000-8000-000000000001','device_bridge',0),
  ('90000000-0000-4000-8000-000000000001','module.attendance',null),
  ('90000000-0000-4000-8000-000000000001','module.leave',null),
  ('90000000-0000-4000-8000-000000000001','module.calendar',null),
  ('90000000-0000-4000-8000-000000000001','module.people',null),
  ('90000000-0000-4000-8000-000000000001','module.payroll',null),
  ('90000000-0000-4000-8000-000000000001','module.reports',null),
  ('90000000-0000-4000-8000-000000000002','branches',10),
  ('90000000-0000-4000-8000-000000000002','active_staff',1000),
  ('90000000-0000-4000-8000-000000000002','device_bridge',10),
  ('90000000-0000-4000-8000-000000000002','module.attendance',null),
  ('90000000-0000-4000-8000-000000000002','module.leave',null),
  ('90000000-0000-4000-8000-000000000002','module.calendar',null),
  ('90000000-0000-4000-8000-000000000002','module.people',null),
  ('90000000-0000-4000-8000-000000000002','module.payroll',null),
  ('90000000-0000-4000-8000-000000000002','module.reports',null),
  ('90000000-0000-4000-8000-000000000002','module.audit',null),
  ('90000000-0000-4000-8000-000000000003','branches',10),
  ('90000000-0000-4000-8000-000000000003','active_staff',1000),
  ('90000000-0000-4000-8000-000000000003','device_bridge',10),
  ('90000000-0000-4000-8000-000000000003','module.attendance',null),
  ('90000000-0000-4000-8000-000000000003','module.leave',null),
  ('90000000-0000-4000-8000-000000000003','module.calendar',null),
  ('90000000-0000-4000-8000-000000000003','module.people',null),
  ('90000000-0000-4000-8000-000000000003','module.payroll',null),
  ('90000000-0000-4000-8000-000000000003','module.reports',null),
  ('90000000-0000-4000-8000-000000000003','module.audit',null)
on conflict do nothing;

insert into public.tenants (id, slug, legal_name, display_name, status, onboarding_state) values
  ('10000000-0000-4000-8000-000000000001','horizon-learning','Horizon Learning Network (Private) Limited','Horizon Learning Network','active','{"step":"review","completed":true}'),
  ('10000000-0000-4000-8000-000000000002','cedar-grove','Cedar Grove Academy (Private) Limited','Cedar Grove Academy','active','{"step":"review","completed":true}')
on conflict (id) do nothing;

insert into public.tenant_settings (tenant_id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002')
on conflict (tenant_id) do nothing;

insert into public.subscriptions (id, tenant_id, plan_id, state, starts_on, renews_on) values
  ('91000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002','active','2026-07-01','2026-08-01'),
  ('91000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001','trialing','2026-07-15','2026-08-15')
on conflict (id) do nothing;

insert into public.branches (id, tenant_id, code, name, latitude, longitude, geofence_radius_m) values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ARO-01','Arooj Campus',null,null,180),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','FAT-02','Fatima Campus',null,null,220),
  ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','CGA','Main Campus',33.684420,73.047884,150)
on conflict (id) do nothing;

insert into public.roles (id, tenant_id, code, name, description, is_system) values
  ('a0000000-0000-4000-8000-000000000001',null,'TENANT_OWNER','Tenant owner','Full tenant administration',true),
  ('a0000000-0000-4000-8000-000000000002',null,'PRINCIPAL','Principal','Operational leadership',true),
  ('a0000000-0000-4000-8000-000000000003',null,'PAYROLL_MANAGER','Payroll manager','Prepare and control payroll',true),
  ('a0000000-0000-4000-8000-000000000004',null,'ATTENDANCE_MANAGER','Attendance manager','Manage attendance and leave',true),
  ('a0000000-0000-4000-8000-000000000005',null,'STAFF','Staff member','Own self-service records',true)
on conflict (id) do nothing;

insert into public.role_permissions (tenant_id, role_id, permission_id)
select null, role.id, permission.id
from public.roles role cross join public.permissions permission
where role.code = 'TENANT_OWNER'
on conflict do nothing;

insert into public.role_permissions (tenant_id, role_id, permission_id)
select null, 'a0000000-0000-4000-8000-000000000002', id from public.permissions
where capability in (
  'staff.read','staff.manage','contracts.read','attendance.read','attendance.correct','leave.review',
  'policy.manage','payroll.read','payroll.prepare','payroll.approve','payroll.lock','reports.export','audit.read'
) on conflict do nothing;

insert into public.role_permissions (tenant_id, role_id, permission_id)
select null, 'a0000000-0000-4000-8000-000000000003', id from public.permissions
where capability in ('staff.read','contracts.read','attendance.read','payroll.read','payroll.prepare','payroll.approve','payroll.lock','payroll.mark_paid','reports.export')
on conflict do nothing;

insert into public.role_permissions (tenant_id, role_id, permission_id)
select null, 'a0000000-0000-4000-8000-000000000004', id from public.permissions
where capability in ('staff.read','attendance.read','attendance.capture','attendance.correct','leave.review','reports.export')
on conflict do nothing;

insert into public.tenant_memberships (id, tenant_id, user_id, status, accepted_at) values
  ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','active',now()),
  ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','active',now()),
  ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','active',now()),
  ('40000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000004','active',now())
on conflict (id) do nothing;

insert into public.membership_roles (tenant_id, membership_id, role_id, branch_ids) values
  ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002',array['20000000-0000-4000-8000-000000000001'::uuid,'20000000-0000-4000-8000-000000000002'::uuid]),
  ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000003',array['20000000-0000-4000-8000-000000000001'::uuid,'20000000-0000-4000-8000-000000000002'::uuid]),
  ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000005',array['20000000-0000-4000-8000-000000000001'::uuid]),
  ('10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001',array['20000000-0000-4000-8000-000000000003'::uuid])
on conflict do nothing;

insert into public.departments (id, tenant_id, branch_id, code, name) values
  ('b0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',null,'ACADEMIC','Academic'),
  ('b0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',null,'ADMIN','Administration'),
  ('b0000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002',null,'FACULTY','Faculty')
on conflict (id) do nothing;

insert into public.designations (id, tenant_id, code, name) values
  ('b1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','TEACHER','Teacher'),
  ('b1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','COORDINATOR','Academic Coordinator'),
  ('b1000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','TEACHER','Teacher')
on conflict (id) do nothing;

with fictional_names as (
  select row_number() over () as number, full_name
  from unnest(array[
    'Falak Iftikhar','Syed Hussain','Ayesha','Ali','Abdullah','Fatima',
    'Arooj','Syed Hussain','Ayesha Khan','Arooj Iftikhar','Ali Raza','Fatima Shah',
    'Abdullah Hussain','Ayesha Noor','Syed Ali','Falak Fatima','Hussain Raza','Arooj Javed',
    'Ali Sheikh','Ayesha Siddiqui','Abdullah Ahmed','Fatima Saleem','Syed Hussain','Falak Noor'
  ]) full_name
)
insert into public.staff (
  id, tenant_id, branch_id, profile_id, department_id, designation_id,
  staff_code, full_name, work_email, employment_status, joined_on
)
select
  ('50000000-0000-4000-8000-' || lpad(number::text, 12, '0'))::uuid,
  '10000000-0000-4000-8000-000000000001',
  case when number <= 16 then '20000000-0000-4000-8000-000000000001'::uuid else '20000000-0000-4000-8000-000000000002'::uuid end,
  case when number = 1 then '30000000-0000-4000-8000-000000000003'::uuid else null end,
  case when number % 6 = 0 then 'b0000000-0000-4000-8000-000000000002'::uuid else 'b0000000-0000-4000-8000-000000000001'::uuid end,
  case when number % 7 = 0 then 'b1000000-0000-4000-8000-000000000002'::uuid else 'b1000000-0000-4000-8000-000000000001'::uuid end,
  'HLN-' || lpad(number::text, 3, '0'),
  full_name,
  'staff' || number || '@horizon.invalid',
  'active',
  date '2024-08-01' + (number * interval '3 days')::interval
from fictional_names
on conflict (id) do nothing;

insert into public.staff (
  id, tenant_id, branch_id, department_id, designation_id, staff_code, full_name,
  work_email, employment_status, joined_on
)
select
  ('51000000-0000-4000-8000-' || lpad(number::text, 12, '0'))::uuid,
  '10000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003',
  'b0000000-0000-4000-8000-000000000003',
  'b1000000-0000-4000-8000-000000000003',
  'CGA-' || lpad(number::text, 3, '0'),
  (array['Kiran Ali','Musa Khan','Aleena Tariq','Ibrahim Riaz','Zoya Asif','Azlan Saeed','Hania Noor','Fahad Zaman'])[number],
  'team' || number || '@cedargrove.invalid',
  'active',
  date '2025-01-01' + (number * interval '5 days')::interval
from generate_series(1,8) number
on conflict (id) do nothing;

insert into public.shift_templates (id, tenant_id, branch_id, code, name, starts_at, ends_at, working_weekdays) values
  ('c0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',null,'DAY','Campus day','08:30','16:00',array[1,2,3,4,5,6]),
  ('c0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',null,'ADMIN','Administration','09:00','17:00',array[1,2,3,4,5,6]),
  ('c0000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002',null,'CGA-DAY','Campus day','08:00','15:30',array[1,2,3,4,5])
on conflict (id) do nothing;

insert into public.staff_shift_assignments (tenant_id, staff_id, shift_template_id, effective_from)
select tenant_id, id,
  case
    when tenant_id = '10000000-0000-4000-8000-000000000002' then 'c0000000-0000-4000-8000-000000000003'::uuid
    when department_id = 'b0000000-0000-4000-8000-000000000002' then 'c0000000-0000-4000-8000-000000000002'::uuid
    else 'c0000000-0000-4000-8000-000000000001'::uuid
  end,
  '2026-01-01'
from public.staff
on conflict do nothing;

insert into public.policy_versions (
  id, tenant_id, code, name, version_label, effective_from, state, attendance_rules, payroll_rules, approved_at
) values
  ('c1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','STANDARD','Standard operations','2026.1','2026-01-01','active',
   '{"graceMinutes":10,"geofence":"optional","missingCheckoutAfterMinutes":180}',
   '{"absenceAdjustment":"propose","lateAdjustment":"review","divisorDefault":"working_days"}',now()),
  ('c1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','STANDARD','Standard operations','2026.1','2026-01-01','active',
   '{"graceMinutes":5,"geofence":"required","missingCheckoutAfterMinutes":120}',
   '{"absenceAdjustment":"propose","lateAdjustment":"ignore","divisorDefault":"calendar_days"}',now())
on conflict (id) do nothing;

insert into public.leave_types (id, tenant_id, code, name, is_paid, annual_allowance_days) values
  ('c2000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ANNUAL','Annual leave',true,20),
  ('c2000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','UNPAID','Unpaid leave',false,0),
  ('c2000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','PERSONAL','Personal leave',true,12)
on conflict (id) do nothing;

insert into public.employment_contracts (
  id, tenant_id, staff_id, contract_reference, employment_type, starts_on, base_salary_paisa, payroll_divisor, weekly_hours
)
select
  ('d0000000-0000-4000-8000-' || right(id::text, 12))::uuid,
  tenant_id, id, 'CTR-' || staff_code, 'permanent', joined_on,
  case when tenant_id = '10000000-0000-4000-8000-000000000001' then 8500000 + (right(staff_code::text,3)::integer * 175000)
       else 7200000 + (right(staff_code::text,3)::integer * 140000) end,
  case when tenant_id = '10000000-0000-4000-8000-000000000001' then 'working_days' else 'calendar_days' end,
  42
from public.staff
on conflict (id) do nothing;

insert into public.salary_components (
  tenant_id, staff_id, contract_id, code, name, kind, calculation_method, amount_paisa, starts_on
)
select contract.tenant_id, contract.staff_id, contract.id, 'TRANSPORT', 'Transport allowance', 'earning', 'fixed', 600000, contract.starts_on
from public.employment_contracts contract
on conflict do nothing;

-- Today's mixture supports command-center and isolation verification without real personal data.
insert into public.attendance_days (
  tenant_id, branch_id, staff_id, local_date, status, first_check_in, last_check_out,
  worked_minutes, late_minutes, policy_version_id, calculation_metadata
)
select
  staff.tenant_id, staff.branch_id, staff.id, (now() at time zone 'Asia/Karachi')::date,
  case
    when right(staff.staff_code::text, 3)::integer % 11 = 0 then 'on_leave'::public.attendance_day_status
    when right(staff.staff_code::text, 3)::integer % 7 = 0 then 'missing_check_in'::public.attendance_day_status
    when right(staff.staff_code::text, 3)::integer % 5 = 0 then 'late_beyond_grace'::public.attendance_day_status
    when right(staff.staff_code::text, 3)::integer % 3 = 0 then 'late_within_grace'::public.attendance_day_status
    else 'present'::public.attendance_day_status
  end,
  case when right(staff.staff_code::text, 3)::integer % 7 = 0 then null else
    ((now() at time zone 'Asia/Karachi')::date + time '08:25' + (right(staff.staff_code::text, 3)::integer % 6) * interval '4 minutes') at time zone 'Asia/Karachi'
  end,
  null, 0,
  case when right(staff.staff_code::text, 3)::integer % 5 = 0 then 19 else 0 end,
  case when staff.tenant_id = '10000000-0000-4000-8000-000000000001'
    then 'c1000000-0000-4000-8000-000000000001'::uuid
    else 'c1000000-0000-4000-8000-000000000002'::uuid end,
  '{"seedScenario":true}'
from public.staff
on conflict (tenant_id, staff_id, local_date) do nothing;

insert into public.attendance_exceptions (
  tenant_id, branch_id, staff_id, attendance_day_id, kind, title, explanation,
  local_date, state, severity, payroll_impacting
)
select day.tenant_id, day.branch_id, day.staff_id, day.id, day.status::text,
  'Missing check-in', 'No check-in is recorded for the scheduled shift. Review before payroll.',
  day.local_date, 'awaiting_manager', 'critical', true
from public.attendance_days day
where day.status = 'missing_check_in'
on conflict do nothing;

insert into public.leave_requests (
  id, tenant_id, staff_id, leave_type_id, starts_on, ends_on, requested_days,
  reason, state, submitted_at
)
values (
  'd1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000005','c2000000-0000-4000-8000-000000000001',
  (now() at time zone 'Asia/Karachi')::date,
  (now() at time zone 'Asia/Karachi')::date + 1,
  2,'Family commitment','submitted',now()
) on conflict (id) do nothing;

insert into public.payroll_periods (id, tenant_id, label, starts_on, ends_on, pay_date) values
  ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','July 2026','2026-07-01','2026-07-31','2026-08-01'),
  ('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','July 2026','2026-07-01','2026-07-31','2026-08-01')
on conflict (id) do nothing;

insert into public.payroll_runs (
  id, tenant_id, payroll_period_id, run_number, state, source_fingerprint, totals
) values
  ('71000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',1,'draft',repeat('a',64),'{"grossPaisa":248400000,"deductionsPaisa":0,"netPaisa":248400000,"staffCount":24}'),
  ('71000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002',1,'locked',repeat('b',64),'{"grossPaisa":65200000,"deductionsPaisa":1200000,"netPaisa":64000000,"staffCount":8}')
on conflict (id) do nothing;

insert into public.payroll_items (
  tenant_id, payroll_run_id, staff_id, contract_id, base_salary_paisa,
  gross_paisa, deductions_paisa, net_paisa, attendance_snapshot, calculation_snapshot
)
select
  staff.tenant_id,
  case when staff.tenant_id = '10000000-0000-4000-8000-000000000001'
    then '71000000-0000-4000-8000-000000000001'::uuid
    else '71000000-0000-4000-8000-000000000002'::uuid end,
  staff.id, contract.id, contract.base_salary_paisa, contract.base_salary_paisa + 600000,
  0, contract.base_salary_paisa + 600000,
  '{"source":"seed","resolved":true}',
  '{"calculationVersion":"1.0.0","currency":"PKR"}'
from public.staff
join public.employment_contracts contract on contract.staff_id = staff.id
on conflict (payroll_run_id, staff_id) do nothing;

insert into public.payroll_adjustments (
  id, tenant_id, payroll_run_id, payroll_item_id, staff_id, kind, code, label,
  amount_paisa, state, explanation, source_type, source_id, evidence
)
select
  '72000000-0000-4000-8000-000000000001', item.tenant_id, item.payroll_run_id,
  item.id, item.staff_id, 'deduction', 'UNPAID_ABSENCE', 'Unpaid absence proposal',
  385000, 'proposed',
  'One unresolved absence at the working-day rate; management approval is required.',
  'attendance_days', day.id,
  jsonb_build_object('absenceDays',1,'dailyRatePaisa',385000,'policyVersion','2026.1')
from public.payroll_items item
join public.attendance_days day on day.staff_id = item.staff_id and day.status = 'missing_check_in'
where item.tenant_id = '10000000-0000-4000-8000-000000000001'
limit 1
on conflict (id) do nothing;

insert into public.payroll_disputes (
  id, tenant_id, payroll_item_id, staff_id, component_code, state, question
)
select
  '73000000-0000-4000-8000-000000000001', item.tenant_id, item.id, item.staff_id,
  'TRANSPORT', 'under_review', 'Please confirm the effective date used for this allowance.'
from public.payroll_items item
where item.tenant_id = '10000000-0000-4000-8000-000000000002'
limit 1
on conflict (id) do nothing;

insert into public.payslips (
  id, tenant_id, payroll_item_id, staff_id, storage_path, checksum_sha256
)
select
  '74000000-0000-4000-8000-000000000001', item.tenant_id, item.id, item.staff_id,
  item.tenant_id::text || '/' || item.staff_id::text || '/2026-07.pdf', repeat('c',64)
from public.payroll_items item
where item.tenant_id = '10000000-0000-4000-8000-000000000002'
limit 1
on conflict (id) do nothing;

set session_replication_role = origin;
