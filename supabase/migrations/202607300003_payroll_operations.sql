-- Payroll evidence ledger, notifications, jobs, and audit.
create type public.payroll_run_state as enum ('draft', 'review', 'approved', 'locked', 'partially_paid', 'paid', 'reversed');
create type public.adjustment_state as enum ('proposed', 'approved', 'rejected', 'applied', 'reversed');

create table public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  label text not null,
  starts_on date not null,
  ends_on date not null,
  pay_date date not null,
  state text not null default 'open' check (state in ('open', 'closed', 'archived')),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, starts_on, ends_on),
  check (ends_on >= starts_on and pay_date >= starts_on)
);

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_period_id uuid not null references public.payroll_periods(id),
  run_number integer not null default 1,
  state public.payroll_run_state not null default 'draft',
  calculation_version text not null default '1.0.0',
  policy_version_id uuid references public.policy_versions(id),
  source_fingerprint text not null,
  is_stale boolean not null default false,
  stale_reason text,
  warnings jsonb not null default '[]'::jsonb,
  totals jsonb not null default '{"grossPaisa":0,"deductionsPaisa":0,"netPaisa":0}'::jsonb,
  generated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  locked_at timestamptz,
  locked_by uuid references auth.users(id),
  reversed_at timestamptz,
  reversed_by uuid references auth.users(id),
  reversal_reason text,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  unique (tenant_id, payroll_period_id, run_number)
);

create table public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_run_id uuid not null references public.payroll_runs(id) on delete cascade,
  staff_id uuid not null,
  contract_id uuid not null references public.employment_contracts(id),
  currency_code text not null default 'PKR',
  base_salary_paisa bigint not null,
  gross_paisa bigint not null,
  deductions_paisa bigint not null,
  net_paisa bigint not null,
  attendance_snapshot jsonb not null,
  calculation_snapshot jsonb not null,
  warning_count integer not null default 0,
  payment_state text not null default 'unpaid' check (payment_state in ('unpaid', 'partially_paid', 'paid', 'reversed')),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id),
  unique (payroll_run_id, staff_id),
  check (base_salary_paisa >= 0 and gross_paisa >= 0 and deductions_paisa >= 0 and net_paisa = gross_paisa - deductions_paisa)
);

create table public.payroll_item_components (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_item_id uuid not null references public.payroll_items(id) on delete cascade,
  source_component_id uuid references public.salary_components(id),
  code text not null,
  label text not null,
  kind text not null check (kind in ('earning', 'deduction', 'employer_contribution', 'information')),
  amount_paisa bigint not null,
  evidence jsonb not null default '{}'::jsonb,
  sequence integer not null default 0,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  unique (payroll_item_id, code, sequence)
);

create table public.payroll_adjustments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_run_id uuid not null references public.payroll_runs(id),
  payroll_item_id uuid references public.payroll_items(id),
  staff_id uuid not null,
  kind text not null check (kind in ('earning', 'deduction')),
  code text not null,
  label text not null,
  amount_paisa bigint not null check (amount_paisa >= 0),
  state public.adjustment_state not null default 'proposed',
  explanation text not null,
  source_type text not null,
  source_id uuid,
  evidence jsonb not null,
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  rejected_at timestamptz,
  rejected_by uuid references auth.users(id),
  decision_note text,
  reversal_of uuid references public.payroll_adjustments(id),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id)
);

create table public.payroll_approvals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_run_id uuid not null references public.payroll_runs(id),
  action text not null check (action in ('submitted', 'approved', 'locked', 'reopened', 'reversed')),
  from_state public.payroll_run_state not null,
  to_state public.payroll_run_state not null,
  note text,
  actor_id uuid not null references auth.users(id),
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_run_id uuid not null references public.payroll_runs(id),
  payroll_item_id uuid not null references public.payroll_items(id),
  amount_paisa bigint not null check (amount_paisa > 0),
  currency_code text not null default 'PKR',
  method text not null check (method in ('bank_transfer', 'cash', 'cheque', 'wallet')),
  payment_reference text not null,
  paid_at timestamptz not null,
  state text not null default 'recorded' check (state in ('recorded', 'verified', 'reversed')),
  reversed_at timestamptz,
  reversed_by uuid references auth.users(id),
  reversal_reason text,
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  version integer not null default 1,
  unique (tenant_id, payment_reference)
);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_item_id uuid not null references public.payroll_items(id),
  staff_id uuid not null,
  storage_path text not null,
  checksum_sha256 text not null,
  generated_at timestamptz not null default now(),
  generation_version text not null default '1.0.0',
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id),
  unique (payroll_item_id, generation_version)
);

create table public.payroll_disputes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_item_id uuid not null references public.payroll_items(id),
  staff_id uuid not null,
  component_code text,
  state text not null default 'submitted' check (state in ('submitted', 'under_review', 'answered', 'corrected', 'closed')),
  question text not null,
  evidence_path text,
  response text,
  responded_at timestamptz,
  responded_by uuid references auth.users(id),
  created_at timestamptz not null default now(), created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  archived_at timestamptz, archived_by uuid references auth.users(id), version integer not null default 1,
  foreign key (tenant_id, staff_id) references public.staff(tenant_id, id)
);

create table public.payroll_dispute_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  payroll_dispute_id uuid not null references public.payroll_disputes(id) on delete cascade,
  event_kind text not null,
  from_state text,
  to_state text not null,
  note text,
  occurred_at timestamptz not null default now(),
  actor_id uuid references auth.users(id),
  metadata jsonb not null default '{}'::jsonb
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  kind text not null,
  title text not null,
  body text not null,
  action_url text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  channel text not null check (channel in ('in_app', 'email', 'push', 'sms', 'whatsapp')),
  provider text not null,
  state text not null default 'queued' check (state in ('queued', 'sending', 'delivered', 'failed', 'suppressed')),
  attempt_count integer not null default 0,
  provider_reference text,
  last_error text,
  next_attempt_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create table public.job_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  job_key text not null,
  idempotency_key text not null,
  state text not null check (state in ('queued', 'running', 'succeeded', 'partially_failed', 'failed')),
  started_at timestamptz,
  finished_at timestamptz,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique nulls not distinct (tenant_id, idempotency_key)
);

create table public.job_failures (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  job_run_id uuid not null references public.job_runs(id) on delete cascade,
  error_code text not null,
  redacted_message text not null,
  context jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  actor_id uuid references auth.users(id),
  support_session_id uuid references public.platform_support_sessions(id),
  action text not null,
  entity_table text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  request_id text,
  ip_hash text,
  user_agent_hash text,
  occurred_at timestamptz not null default now()
);

create table public.export_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  report_key text not null,
  format text not null check (format in ('csv', 'xlsx', 'pdf')),
  filters jsonb not null default '{}'::jsonb,
  state text not null default 'queued' check (state in ('queued', 'running', 'ready', 'expired', 'failed')),
  storage_path text,
  row_count integer,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create index payroll_runs_period_idx on public.payroll_runs (tenant_id, payroll_period_id, state);
create index payroll_items_staff_idx on public.payroll_items (tenant_id, staff_id, payroll_run_id);
create index payroll_adjustments_decision_idx on public.payroll_adjustments (tenant_id, payroll_run_id, state);
create index notifications_inbox_idx on public.notifications (user_id, read_at, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (tenant_id, entity_table, entity_id, occurred_at desc);
create index exports_state_idx on public.export_jobs (tenant_id, state, created_at desc);

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'payroll_periods','payroll_runs','payroll_items','payroll_adjustments','payment_records',
    'payslips','payroll_disputes','notification_deliveries','export_jobs'
  ] loop
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function app_private.set_updated_at()',
      table_name, table_name
    );
  end loop;
end;
$$;

create or replace function app_private.prevent_locked_payroll_mutation()
returns trigger language plpgsql set search_path = public, pg_catalog as $$
declare
  run_state public.payroll_run_state;
  target_run_id uuid;
  target_item_id uuid;
begin
  target_run_id := coalesce(
    (to_jsonb(new) ->> 'payroll_run_id')::uuid,
    (to_jsonb(old) ->> 'payroll_run_id')::uuid
  );
  if target_run_id is null then
    target_item_id := coalesce(
      (to_jsonb(new) ->> 'payroll_item_id')::uuid,
      (to_jsonb(old) ->> 'payroll_item_id')::uuid
    );
    select item.payroll_run_id into target_run_id
    from public.payroll_items item where item.id = target_item_id;
  end if;
  select pr.state into run_state
  from public.payroll_runs pr
  where pr.id = target_run_id;
  if run_state in ('locked', 'partially_paid', 'paid', 'reversed') then
    raise exception 'locked payroll evidence cannot be mutated; create a reversal' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger payroll_items_lock_guard before update or delete on public.payroll_items
for each row execute function app_private.prevent_locked_payroll_mutation();
create trigger payroll_components_lock_guard before update or delete on public.payroll_item_components
for each row execute function app_private.prevent_locked_payroll_mutation();
