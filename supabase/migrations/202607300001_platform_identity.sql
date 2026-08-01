-- PrincipalDesk platform, identity, and access foundation.
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create type public.subscription_state as enum
  ('trialing', 'active', 'grace', 'restricted', 'suspended', 'cancelled');
create type public.support_session_state as enum
  ('requested', 'approved', 'active', 'expired', 'revoked');

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug extensions.citext not null unique,
  legal_name text not null check (length(legal_name) between 2 and 160),
  display_name text not null check (length(display_name) between 2 and 120),
  status text not null default 'active' check (status in ('onboarding', 'active', 'restricted', 'suspended', 'archived')),
  timezone text not null default 'Asia/Karachi',
  currency_code text not null default 'PKR' check (currency_code ~ '^[A-Z]{3}$'),
  locale text not null default 'en-PK',
  onboarding_state jsonb not null default '{"step":"identity","completed":false}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  archived_at timestamptz,
  archived_by uuid references auth.users(id),
  version integer not null default 1 check (version > 0)
);

create table public.tenant_settings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.tenants(id) on delete cascade,
  attendance_day_close_time time not null default '23:30',
  payroll_day smallint not null default 25 check (payroll_day between 1 and 28),
  enabled_locales text[] not null default array['en', 'ur'],
  date_format text not null default 'dd MMM yyyy',
  support_email text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  archived_at timestamptz,
  archived_by uuid references auth.users(id),
  version integer not null default 1
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code extensions.citext not null,
  name text not null,
  timezone text,
  address jsonb not null default '{}'::jsonb,
  latitude numeric(9,6),
  longitude numeric(9,6),
  geofence_radius_m integer check (geofence_radius_m between 25 and 10000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  archived_at timestamptz,
  archived_by uuid references auth.users(id),
  version integer not null default 1,
  unique (tenant_id, code),
  unique (tenant_id, id)
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code extensions.citext not null unique,
  name text not null,
  description text not null default '',
  price_paisa bigint not null default 0 check (price_paisa >= 0),
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year', 'custom')),
  is_public boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create table public.plan_entitlements (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  entitlement_key text not null,
  limit_value integer,
  enabled boolean not null default true,
  effective_from date not null default current_date,
  effective_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (plan_id, entitlement_key, effective_from),
  check (effective_to is null or effective_to >= effective_from)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  state public.subscription_state not null default 'trialing',
  starts_on date not null,
  renews_on date,
  grace_ends_at timestamptz,
  restricted_at timestamptz,
  external_reference text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  archived_at timestamptz,
  archived_by uuid references auth.users(id),
  version integer not null default 1
);

create table public.tenant_entitlements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  entitlement_key text not null,
  limit_value integer,
  enabled boolean not null default true,
  effective_from date not null default current_date,
  effective_to date,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  archived_at timestamptz,
  archived_by uuid references auth.users(id),
  version integer not null default 1,
  unique (tenant_id, entitlement_key, effective_from),
  check (effective_to is null or effective_to >= effective_from)
);

create table public.feature_flags (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  flag_key text not null,
  enabled boolean not null default false,
  configuration jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  version integer not null default 1,
  unique nulls not distinct (tenant_id, flag_key)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  display_name text,
  preferred_locale text not null default 'en',
  timezone text not null default 'Asia/Karachi',
  phone text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create table public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'active', 'suspended', 'revoked')),
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  archived_at timestamptz,
  archived_by uuid references auth.users(id),
  version integer not null default 1,
  unique (tenant_id, user_id),
  unique (tenant_id, id)
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  code extensions.citext not null,
  name text not null,
  description text not null default '',
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  archived_at timestamptz,
  archived_by uuid references auth.users(id),
  version integer not null default 1,
  unique nulls not distinct (tenant_id, code)
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  capability text not null unique,
  description text not null,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  unique (role_id, permission_id)
);

create table public.membership_roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  membership_id uuid not null,
  role_id uuid not null references public.roles(id) on delete cascade,
  branch_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  unique (membership_id, role_id),
  foreign key (tenant_id, membership_id) references public.tenant_memberships(tenant_id, id) on delete cascade
);

create table public.registered_devices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  installation_id text not null,
  platform text not null check (platform in ('web', 'windows', 'android', 'ios', 'macos', 'bridge')),
  public_key text,
  push_token_ciphertext text,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  version integer not null default 1,
  unique (tenant_id, installation_id)
);

create table public.platform_support_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  revoked_by uuid references auth.users(id),
  reason text not null check (length(reason) between 8 and 500),
  allowed_capabilities text[] not null default '{}',
  state public.support_session_state not null default 'requested',
  starts_at timestamptz,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check (expires_at <= created_at + interval '8 hours')
);

create index tenant_memberships_user_active_idx on public.tenant_memberships (user_id, tenant_id) where status = 'active';
create index subscriptions_tenant_state_idx on public.subscriptions (tenant_id, state);
create index support_sessions_tenant_state_idx on public.platform_support_sessions (tenant_id, state, expires_at);

create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := statement_timestamp();
  new.version := old.version + 1;
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'tenants','tenant_settings','branches','plans','plan_entitlements','subscriptions',
    'tenant_entitlements','feature_flags','profiles','tenant_memberships','roles',
    'registered_devices','platform_support_sessions'
  ]
  loop
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function app_private.set_updated_at()',
      table_name, table_name
    );
  end loop;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  insert into public.profiles (id, full_name, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, 'User'), '@', 1)),
    nullif(new.raw_user_meta_data ->> 'display_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

insert into public.permissions (capability, description) values
  ('tenant.settings.manage', 'Manage tenant settings and subscription-visible configuration'),
  ('branches.manage', 'Create and update branches'),
  ('staff.read', 'View staff directory and contracts allowed by policy'),
  ('staff.manage', 'Manage people, assignments, and staff imports'),
  ('contracts.read', 'View employment contract details'),
  ('contracts.manage', 'Create effective-dated contracts and salary components'),
  ('attendance.read', 'View attendance data'),
  ('attendance.capture', 'Capture attendance events'),
  ('attendance.correct', 'Review and correct attendance'),
  ('leave.review', 'Review leave requests'),
  ('policy.manage', 'Manage calendars, shifts, and policies'),
  ('payroll.read', 'View payroll data'),
  ('payroll.prepare', 'Generate and prepare payroll'),
  ('payroll.approve', 'Approve payroll'),
  ('payroll.lock', 'Lock approved payroll'),
  ('payroll.mark_paid', 'Record payroll payments'),
  ('reports.export', 'Generate and download reports'),
  ('audit.read', 'View the tenant audit trail')
on conflict (capability) do update set description = excluded.description;
