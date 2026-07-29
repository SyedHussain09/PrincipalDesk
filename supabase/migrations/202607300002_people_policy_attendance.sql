-- People, effective-dated policy, leave, and append-only attendance.
create type public.employment_status as enum ('invited', 'active', 'on_leave', 'exited', 'archived');
create type public.leave_request_state as enum ('draft', 'submitted', 'needs_information', 'approved', 'rejected', 'cancelled', 'reversed');
create type public.attendance_event_type as enum ('check_in', 'check_out', 'break_start', 'break_end');
create type public.attendance_source as enum ('qr', 'kiosk_pin', 'manual', 'import', 'external_device', 'offline_sync');
create type public.verification_state as enum ('verified', 'pending', 'rejected', 'not_required');
create type public.attendance_day_status as enum (
  'expected', 'present', 'late_within_grace', 'late_beyond_grace', 'absent',
  'on_leave', 'weekly_off', 'holiday', 'missing_check_in', 'missing_check_out',
  'pending_verification'
);
create type public.exception_state as enum ('open', 'awaiting_staff', 'awaiting_manager', 'resolved', 'reversed');

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id),
  code extensions.citext not null,
  name text not null,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, code)
);

create table public.designations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code extensions.citext not null,
  name text not null,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, code)
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id),
  profile_id uuid references public.profiles(id),
  department_id uuid references public.departments(id),
  designation_id uuid references public.designations(id),
  staff_code extensions.citext not null,
  full_name text not null,
  work_email extensions.citext,
  phone text,
  national_identifier_ciphertext text,
  employment_status public.employment_status not null default 'active',
  joined_on date not null,
  exited_on date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, staff_code),
  unique (tenant_id, id),
  check (exited_on is null or exited_on >= joined_on)
);

create table public.staff_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  staff_id uuid not null,
  document_kind text not null,
  storage_path text not null,
  original_filename text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  checksum_sha256 text not null,
  expires_on date,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  unique (tenant_id, storage_path)
);

create table public.employment_contracts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  staff_id uuid not null,
  contract_reference text not null,
  employment_type text not null check (employment_type in ('permanent', 'fixed_term', 'probation', 'part_time', 'consultant')),
  starts_on date not null,
  ends_on date,
  base_salary_paisa bigint not null check (base_salary_paisa >= 0),
  currency_code text not null default 'PKR',
  payroll_divisor text not null default 'working_days' check (payroll_divisor in ('working_days', 'calendar_days', 'fixed')),
  fixed_divisor smallint check (fixed_divisor between 1 and 31),
  weekly_hours numeric(5,2) check (weekly_hours > 0 and weekly_hours <= 168),
  terms jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  unique (tenant_id, contract_reference),
  check (ends_on is null or ends_on >= starts_on),
  check ((payroll_divisor = 'fixed') = (fixed_divisor is not null))
);

create table public.salary_components (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  staff_id uuid not null,
  contract_id uuid references public.employment_contracts(id),
  code extensions.citext not null,
  name text not null,
  kind text not null check (kind in ('earning', 'deduction', 'employer_contribution', 'information')),
  calculation_method text not null check (calculation_method in ('fixed', 'percentage_base', 'manual')),
  amount_paisa bigint,
  rate_basis_points integer,
  starts_on date not null,
  ends_on date,
  taxable boolean not null default false,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  unique (tenant_id, staff_id, code, starts_on),
  check (ends_on is null or ends_on >= starts_on),
  check ((calculation_method = 'percentage_base' and rate_basis_points is not null) or
         (calculation_method <> 'percentage_base' and amount_paisa is not null))
);

create table public.staff_payment_methods (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  staff_id uuid not null,
  method text not null check (method in ('bank_transfer', 'cash', 'cheque', 'wallet')),
  account_label text not null,
  account_reference_ciphertext text,
  is_primary boolean not null default false,
  starts_on date not null default current_date,
  ends_on date,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade
);

create table public.shift_templates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id),
  code extensions.citext not null,
  name text not null,
  starts_at time not null,
  ends_at time not null,
  crosses_midnight boolean not null default false,
  unpaid_break_minutes integer not null default 0 check (unpaid_break_minutes between 0 and 480),
  working_weekdays smallint[] not null default array[1,2,3,4,5,6],
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, code)
);

create table public.staff_shift_assignments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  staff_id uuid not null,
  shift_template_id uuid not null references public.shift_templates(id),
  effective_from date not null,
  effective_to date,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  unique (tenant_id, staff_id, effective_from),
  check (effective_to is null or effective_to >= effective_from)
);

create table public.holiday_calendars (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id),
  name text not null,
  year integer not null check (year between 2020 and 2100),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique nulls not distinct (tenant_id, branch_id, year)
);

create table public.calendar_days (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  holiday_calendar_id uuid not null references public.holiday_calendars(id) on delete cascade,
  local_date date not null,
  day_kind text not null check (day_kind in ('working_day', 'holiday', 'weekly_off', 'special_working_day')),
  label text not null,
  is_paid boolean not null default true,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, holiday_calendar_id, local_date)
);

create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code extensions.citext not null,
  name text not null,
  version_label text not null,
  effective_from date not null,
  effective_to date,
  state text not null default 'draft' check (state in ('draft', 'active', 'superseded', 'archived')),
  attendance_rules jsonb not null,
  payroll_rules jsonb not null,
  calculation_version text not null default '1.0.0',
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, code, effective_from),
  check (effective_to is null or effective_to >= effective_from)
);

create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code extensions.citext not null,
  name text not null,
  is_paid boolean not null,
  allows_half_day boolean not null default true,
  requires_attachment boolean not null default false,
  annual_allowance_days numeric(6,2) not null default 0,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, code)
);

create table public.leave_balances (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  staff_id uuid not null,
  leave_type_id uuid not null references public.leave_types(id),
  year integer not null,
  opening_days numeric(6,2) not null default 0,
  accrued_days numeric(6,2) not null default 0,
  used_days numeric(6,2) not null default 0,
  adjustment_days numeric(6,2) not null default 0,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  unique (tenant_id, staff_id, leave_type_id, year)
);

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  staff_id uuid not null,
  leave_type_id uuid not null references public.leave_types(id),
  starts_on date not null,
  ends_on date not null,
  day_fraction numeric(3,2) not null default 1 check (day_fraction in (0.5, 1)),
  requested_days numeric(6,2) not null check (requested_days > 0),
  reason text not null,
  state public.leave_request_state not null default 'draft',
  submitted_at timestamptz,
  decided_at timestamptz,
  decided_by uuid references auth.users(id),
  decision_note text,
  reversal_of uuid references public.leave_requests(id),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  check (ends_on >= starts_on)
);

create table public.leave_request_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  leave_request_id uuid not null references public.leave_requests(id) on delete cascade,
  event_kind text not null,
  from_state public.leave_request_state,
  to_state public.leave_request_state not null,
  note text,
  occurred_at timestamptz not null default now(),
  actor_id uuid references auth.users(id),
  metadata jsonb not null default '{}'::jsonb
);

create table public.attendance_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id),
  staff_id uuid not null,
  event_type public.attendance_event_type not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  local_date date not null,
  source public.attendance_source not null,
  source_reference text,
  device_id uuid references public.registered_devices(id),
  idempotency_key text not null check (length(idempotency_key) between 16 and 160),
  offline_created_at timestamptz,
  latitude numeric(9,6),
  longitude numeric(9,6),
  accuracy_meters numeric(10,2),
  verification_status public.verification_state not null default 'not_required',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  unique (tenant_id, idempotency_key)
);

create table public.attendance_days (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id),
  staff_id uuid not null,
  local_date date not null,
  status public.attendance_day_status not null,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  first_check_in timestamptz,
  last_check_out timestamptz,
  worked_minutes integer not null default 0,
  late_minutes integer not null default 0,
  early_departure_minutes integer not null default 0,
  leave_request_id uuid references public.leave_requests(id),
  policy_version_id uuid references public.policy_versions(id),
  calculation_version text not null default '1.0.0',
  calculation_metadata jsonb not null default '{}'::jsonb,
  calculated_at timestamptz not null default now(),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade,
  unique (tenant_id, staff_id, local_date)
);

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  attendance_day_id uuid not null references public.attendance_days(id),
  staff_id uuid not null,
  correction_kind text not null,
  requested_value jsonb not null,
  reason text not null,
  state text not null default 'submitted' check (state in ('submitted', 'needs_information', 'approved', 'rejected', 'reversed')),
  evidence_path text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text,
  reversal_of uuid references public.attendance_corrections(id),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id) on delete cascade
);

create table public.attendance_exceptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id),
  staff_id uuid,
  attendance_day_id uuid references public.attendance_days(id),
  kind text not null,
  title text not null,
  explanation text not null,
  local_date date not null,
  state public.exception_state not null default 'open',
  severity text not null check (severity in ('info', 'warning', 'critical')),
  payroll_impacting boolean not null default false,
  resolution_code text,
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique nulls not distinct (tenant_id, attendance_day_id, kind, state)
);

create table public.attendance_exception_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  attendance_exception_id uuid not null references public.attendance_exceptions(id) on delete cascade,
  event_kind text not null,
  from_state public.exception_state,
  to_state public.exception_state not null,
  note text,
  occurred_at timestamptz not null default now(),
  actor_id uuid references auth.users(id),
  metadata jsonb not null default '{}'::jsonb
);

create table public.kiosk_devices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id),
  registered_device_id uuid references public.registered_devices(id),
  name text not null,
  pin_pepper_version text not null default 'v1',
  rotating_qr_secret_ciphertext text,
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1
);

create table public.external_device_connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id),
  name text not null,
  adapter_kind text not null check (adapter_kind in ('mock', 'csv_folder', 'zkteco_timestamp')),
  scoped_credential_hash text not null,
  configuration jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1
);

create table public.device_sync_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  connection_id uuid not null references public.external_device_connections(id),
  state text not null check (state in ('queued', 'running', 'succeeded', 'partially_failed', 'failed')),
  cursor_value text,
  received_count integer not null default 0,
  accepted_count integer not null default 0,
  rejected_count integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  error_summary text,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  version integer not null default 1
);

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id),
  kind text not null check (kind in ('staff', 'attendance', 'salary_components', 'payments')),
  idempotency_key text not null,
  original_filename text not null,
  storage_path text not null,
  state text not null default 'uploaded' check (state in ('uploaded', 'mapping', 'validating', 'ready', 'importing', 'completed', 'failed')),
  total_rows integer not null default 0,
  valid_rows integer not null default 0,
  invalid_rows integer not null default 0,
  column_mapping jsonb not null default '{}'::jsonb,
  report jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, idempotency_key)
);

create table public.import_job_rows (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  import_job_id uuid not null references public.import_jobs(id) on delete cascade,
  row_number integer not null check (row_number > 0),
  source_data jsonb not null,
  normalized_data jsonb,
  errors jsonb not null default '[]'::jsonb,
  state text not null default 'pending' check (state in ('pending', 'valid', 'invalid', 'imported', 'skipped')),
  created_at timestamptz not null default now(),
  unique (import_job_id, row_number)
);

create index staff_tenant_branch_idx on public.staff (tenant_id, branch_id, employment_status);
create index contracts_effective_idx on public.employment_contracts (tenant_id, staff_id, starts_on desc, ends_on);
create index salary_components_effective_idx on public.salary_components (tenant_id, staff_id, starts_on desc, ends_on);
create index shift_assignments_effective_idx on public.staff_shift_assignments (tenant_id, staff_id, effective_from desc, effective_to);
create index policies_effective_idx on public.policy_versions (tenant_id, effective_from desc, effective_to) where state = 'active';
create index attendance_events_staff_date_idx on public.attendance_events (tenant_id, staff_id, local_date, occurred_at);
create index attendance_events_branch_date_idx on public.attendance_events (tenant_id, branch_id, local_date, occurred_at);
create index attendance_days_branch_date_idx on public.attendance_days (tenant_id, branch_id, local_date, status);
create index attendance_exceptions_open_idx on public.attendance_exceptions (tenant_id, branch_id, local_date, payroll_impacting desc) where state <> 'resolved';
create index leave_requests_state_idx on public.leave_requests (tenant_id, state, starts_on);

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'departments','designations','staff','staff_documents','employment_contracts','salary_components',
    'staff_payment_methods','shift_templates','staff_shift_assignments','holiday_calendars','calendar_days',
    'policy_versions','leave_types','leave_balances','leave_requests','attendance_days',
    'attendance_corrections','attendance_exceptions','kiosk_devices','external_device_connections',
    'device_sync_runs','import_jobs'
  ] loop
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function app_private.set_updated_at()',
      table_name, table_name
    );
  end loop;
end;
$$;

create or replace function app_private.prevent_attendance_event_mutation()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'attendance_events are append-only' using errcode = '55000';
end;
$$;

create trigger attendance_events_immutable
before update or delete on public.attendance_events
for each row execute function app_private.prevent_attendance_event_mutation();
