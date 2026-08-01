-- PrincipalDesk manual commercial operations for monthly/yearly subscriptions.
create or replace function app_private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select
    coalesce(auth.jwt() -> 'app_metadata' ->> 'platform_role', '') = 'admin'
    and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

create type public.subscription_payment_state as enum ('recorded', 'verified', 'reversed');

create table public.subscription_payment_records (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  amount_paisa bigint not null check (amount_paisa > 0),
  currency_code text not null default 'PKR' check (currency_code ~ '^[A-Z]{3}$'),
  billing_interval text not null check (billing_interval in ('month', 'year')),
  period_starts_on date not null,
  period_ends_on date not null,
  received_on date not null default current_date,
  external_reference text not null check (length(external_reference) between 2 and 120),
  payment_method text not null default 'manual' check (length(payment_method) between 2 and 60),
  state public.subscription_payment_state not null default 'verified',
  notes text not null default '' check (length(notes) <= 1000),
  recorded_by uuid not null references auth.users(id),
  reversed_at timestamptz,
  reversed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (tenant_id, external_reference),
  check (period_ends_on > period_starts_on)
);

create index subscription_payments_tenant_received_idx
on public.subscription_payment_records (tenant_id, received_on desc);

create index subscription_payments_subscription_period_idx
on public.subscription_payment_records (subscription_id, period_ends_on desc);

create trigger subscription_payment_records_set_updated_at
before update on public.subscription_payment_records
for each row execute function app_private.set_updated_at();

alter table public.subscription_payment_records enable row level security;

create policy subscriptions_platform_manage
on public.subscriptions
for all to authenticated
using (app_private.is_platform_admin())
with check (app_private.is_platform_admin());

create policy subscription_payments_platform_select
on public.subscription_payment_records
for select to authenticated
using (app_private.is_platform_admin());

create policy subscription_payments_platform_manage
on public.subscription_payment_records
for all to authenticated
using (app_private.is_platform_admin())
with check (app_private.is_platform_admin());

create or replace function app_private.entitlement_limit(
  target_tenant_id uuid,
  target_key text
)
returns integer
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select coalesce(
    (
      select tenant_entitlement.limit_value
      from public.tenant_entitlements tenant_entitlement
      where tenant_entitlement.tenant_id = target_tenant_id
        and tenant_entitlement.entitlement_key = target_key
        and tenant_entitlement.enabled
        and tenant_entitlement.archived_at is null
        and tenant_entitlement.effective_from <= current_date
        and (
          tenant_entitlement.effective_to is null
          or tenant_entitlement.effective_to >= current_date
        )
      order by tenant_entitlement.effective_from desc
      limit 1
    ),
    (
      select plan_entitlement.limit_value
      from public.subscriptions subscription
      join public.plan_entitlements plan_entitlement
        on plan_entitlement.plan_id = subscription.plan_id
      where subscription.tenant_id = target_tenant_id
        and subscription.state in ('trialing', 'active', 'grace')
        and subscription.archived_at is null
        and plan_entitlement.entitlement_key = target_key
        and plan_entitlement.enabled
        and plan_entitlement.effective_from <= current_date
        and (
          plan_entitlement.effective_to is null
          or plan_entitlement.effective_to >= current_date
        )
      order by subscription.starts_on desc, plan_entitlement.effective_from desc
      limit 1
    )
  );
$$;

revoke all on function app_private.entitlement_limit(uuid, text) from public, anon, authenticated;

create or replace function app_private.enforce_branch_entitlement()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  permitted_count integer;
  current_count integer;
begin
  if not new.is_active then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.tenant_id = new.tenant_id and old.is_active then
      return new;
    end if;
  end if;

  permitted_count := app_private.entitlement_limit(new.tenant_id, 'branches');
  if permitted_count is null then
    return new;
  end if;

  select count(*)::integer
  into current_count
  from public.branches branch
  where branch.tenant_id = new.tenant_id
    and branch.is_active
    and branch.archived_at is null
    and branch.id <> new.id;

  if current_count >= permitted_count then
    raise exception using
      errcode = '23514',
      message = 'branch_plan_limit_reached',
      detail = format('The current plan permits %s active campus(es).', permitted_count);
  end if;

  return new;
end;
$$;

create or replace function app_private.enforce_staff_entitlement()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  permitted_count integer;
  current_count integer;
begin
  if new.employment_status <> 'active' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.tenant_id = new.tenant_id and old.employment_status = 'active' then
      return new;
    end if;
  end if;

  permitted_count := app_private.entitlement_limit(new.tenant_id, 'active_staff');
  if permitted_count is null then
    return new;
  end if;

  select count(*)::integer
  into current_count
  from public.staff staff_member
  where staff_member.tenant_id = new.tenant_id
    and staff_member.employment_status = 'active'
    and staff_member.archived_at is null
    and staff_member.id <> new.id;

  if current_count >= permitted_count then
    raise exception using
      errcode = '23514',
      message = 'active_staff_plan_limit_reached',
      detail = format('The current plan permits %s active staff member(s).', permitted_count);
  end if;

  return new;
end;
$$;

revoke all on function app_private.enforce_branch_entitlement() from public, anon, authenticated;
revoke all on function app_private.enforce_staff_entitlement() from public, anon, authenticated;

create trigger branches_enforce_plan_limit
before insert or update of tenant_id, is_active on public.branches
for each row execute function app_private.enforce_branch_entitlement();

create trigger staff_enforce_plan_limit
before insert or update of tenant_id, employment_status on public.staff
for each row execute function app_private.enforce_staff_entitlement();

create or replace function public.record_manual_subscription_payment(
  p_subscription_id uuid,
  p_amount_paisa bigint,
  p_received_on date,
  p_period_ends_on date,
  p_external_reference text,
  p_payment_method text,
  p_notes text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  target_subscription_id uuid;
  target_tenant_id uuid;
  target_starts_on date;
  target_renews_on date;
  target_interval text;
  target_currency text;
  period_start date;
  payment_id uuid;
begin
  if not app_private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'platform_admin_required';
  end if;

  select
    subscription.id,
    subscription.tenant_id,
    subscription.starts_on,
    subscription.renews_on,
    plan.billing_interval,
    tenant.currency_code
  into
    target_subscription_id,
    target_tenant_id,
    target_starts_on,
    target_renews_on,
    target_interval,
    target_currency
  from public.subscriptions subscription
  join public.plans plan on plan.id = subscription.plan_id
  join public.tenants tenant on tenant.id = subscription.tenant_id
  where subscription.id = p_subscription_id
    and subscription.archived_at is null
  for update of subscription;

  if not found then
    raise exception using errcode = 'P0002', message = 'subscription_not_found';
  end if;

  if target_interval not in ('month', 'year') then
    raise exception using errcode = '22023', message = 'unsupported_billing_interval';
  end if;

  if p_amount_paisa <= 0 then
    raise exception using errcode = '22023', message = 'payment_amount_required';
  end if;

  period_start := coalesce(target_renews_on, target_starts_on);
  if p_period_ends_on <= period_start then
    raise exception using errcode = '22023', message = 'payment_period_must_advance';
  end if;

  insert into public.subscription_payment_records (
    tenant_id,
    subscription_id,
    amount_paisa,
    currency_code,
    billing_interval,
    period_starts_on,
    period_ends_on,
    received_on,
    external_reference,
    payment_method,
    state,
    notes,
    recorded_by
  )
  values (
    target_tenant_id,
    target_subscription_id,
    p_amount_paisa,
    target_currency,
    target_interval,
    period_start,
    p_period_ends_on,
    p_received_on,
    trim(p_external_reference),
    trim(p_payment_method),
    'verified',
    coalesce(trim(p_notes), ''),
    auth.uid()
  )
  returning id into payment_id;

  update public.subscriptions
  set
    state = 'active',
    renews_on = p_period_ends_on,
    grace_ends_at = null,
    restricted_at = null,
    external_reference = trim(p_external_reference),
    updated_by = auth.uid()
  where id = target_subscription_id;

  update public.tenants
  set
    status = case when status in ('onboarding', 'restricted', 'suspended') then 'active' else status end,
    updated_by = auth.uid()
  where id = target_tenant_id;

  return payment_id;
end;
$$;

revoke all on function public.record_manual_subscription_payment(
  uuid,
  bigint,
  date,
  date,
  text,
  text,
  text
) from public, anon;

grant execute on function public.record_manual_subscription_payment(
  uuid,
  bigint,
  date,
  date,
  text,
  text,
  text
) to authenticated;

create or replace function public.update_private_plan(
  p_plan_id uuid,
  p_name text,
  p_description text,
  p_billing_interval text,
  p_branch_limit integer,
  p_staff_limit integer,
  p_device_bridge_limit integer,
  p_enabled_modules text[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  module_key text;
  entitlement_limit integer;
  entitlement_name text;
begin
  if not app_private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'platform_admin_required';
  end if;

  if p_billing_interval not in ('month', 'year') then
    raise exception using errcode = '22023', message = 'monthly_or_yearly_plan_required';
  end if;

  if p_branch_limit < 1 or p_staff_limit < 1 or p_device_bridge_limit < 0 then
    raise exception using errcode = '22023', message = 'invalid_plan_limits';
  end if;

  if p_enabled_modules is null
    or cardinality(p_enabled_modules) = 0
    or not (
      p_enabled_modules <@ array[
        'attendance',
        'leave',
        'calendar',
        'people',
        'payroll',
        'reports',
        'audit'
      ]::text[]
    )
  then
    raise exception using errcode = '22023', message = 'invalid_plan_modules';
  end if;

  if length(trim(p_name)) < 2 or length(trim(p_description)) < 2 then
    raise exception using errcode = '22023', message = 'plan_name_and_description_required';
  end if;

  update public.plans
  set
    name = trim(p_name),
    description = trim(p_description),
    billing_interval = p_billing_interval,
    price_paisa = 0,
    is_public = false,
    is_active = true
  where id = p_plan_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'plan_not_found';
  end if;

  foreach entitlement_name in array array['branches', 'active_staff', 'device_bridge']::text[]
  loop
    entitlement_limit := case entitlement_name
      when 'branches' then p_branch_limit
      when 'active_staff' then p_staff_limit
      else p_device_bridge_limit
    end;

    update public.plan_entitlements
    set
      limit_value = entitlement_limit,
      enabled = true
    where plan_id = p_plan_id
      and entitlement_key = entitlement_name
      and effective_to is null;

    if not found then
      insert into public.plan_entitlements (plan_id, entitlement_key, limit_value, enabled)
      values (p_plan_id, entitlement_name, entitlement_limit, true);
    end if;
  end loop;

  update public.plan_entitlements
  set enabled = false
  where plan_id = p_plan_id
    and entitlement_key like 'module.%'
    and effective_to is null;

  foreach module_key in array p_enabled_modules
  loop
    update public.plan_entitlements
    set enabled = true
    where plan_id = p_plan_id
      and entitlement_key = 'module.' || module_key
      and effective_to is null;

    if not found then
      insert into public.plan_entitlements (plan_id, entitlement_key, limit_value, enabled)
      values (p_plan_id, 'module.' || module_key, null, true);
    end if;
  end loop;
end;
$$;

revoke all on function public.update_private_plan(
  uuid,
  text,
  text,
  text,
  integer,
  integer,
  integer,
  text[]
) from public, anon;

grant execute on function public.update_private_plan(
  uuid,
  text,
  text,
  text,
  integer,
  integer,
  integer,
  text[]
) to authenticated;

create or replace function public.attach_invited_tenant_owner(
  p_tenant_id uuid,
  p_user_id uuid,
  p_full_name text,
  p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  membership_id uuid;
  owner_role_id uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception using errcode = '42501', message = 'service_role_required';
  end if;

  if length(trim(p_full_name)) < 2 then
    raise exception using errcode = '22023', message = 'owner_name_required';
  end if;

  perform 1
  from public.tenants tenant
  where tenant.id = p_tenant_id
    and tenant.archived_at is null;

  if not found then
    raise exception using errcode = 'P0002', message = 'tenant_not_found';
  end if;

  select role.id
  into owner_role_id
  from public.roles role
  where role.tenant_id is null
    and role.code = 'TENANT_OWNER'
    and role.is_system
    and role.archived_at is null;

  if owner_role_id is null then
    raise exception using errcode = 'P0002', message = 'tenant_owner_role_not_found';
  end if;

  insert into public.profiles (id, full_name, display_name)
  values (p_user_id, trim(p_full_name), trim(p_full_name))
  on conflict (id) do update set
    full_name = excluded.full_name,
    display_name = excluded.display_name;

  insert into public.tenant_memberships (
    tenant_id,
    user_id,
    status,
    created_by,
    updated_by
  )
  values (
    p_tenant_id,
    p_user_id,
    'active',
    p_actor_id,
    p_actor_id
  )
  on conflict (tenant_id, user_id) do update set
    status = 'active',
    archived_at = null,
    archived_by = null,
    updated_by = excluded.updated_by
  returning id into membership_id;

  insert into public.membership_roles (
    tenant_id,
    membership_id,
    role_id,
    created_by
  )
  values (
    p_tenant_id,
    membership_id,
    owner_role_id,
    p_actor_id
  )
  on conflict (membership_id, role_id) do nothing;

  update public.tenants
  set
    onboarding_state = onboarding_state || '{"ownerInvited":true}'::jsonb,
    updated_by = p_actor_id
  where id = p_tenant_id;

  return membership_id;
end;
$$;

revoke all on function public.attach_invited_tenant_owner(
  uuid,
  uuid,
  text,
  uuid
) from public, anon, authenticated;

grant execute on function public.attach_invited_tenant_owner(
  uuid,
  uuid,
  text,
  uuid
) to service_role;

create or replace function public.create_platform_tenant(
  p_display_name text,
  p_legal_name text,
  p_slug text,
  p_plan_id uuid,
  p_starts_on date default current_date,
  p_renews_on date default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_catalog
as $$
declare
  tenant_id uuid;
  billing_interval text;
begin
  if not app_private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'platform_admin_required';
  end if;

  select plan.billing_interval
  into billing_interval
  from public.plans plan
  where plan.id = p_plan_id
    and plan.is_active;

  if not found or billing_interval not in ('month', 'year') then
    raise exception using errcode = '22023', message = 'active_monthly_or_yearly_plan_required';
  end if;

  insert into public.tenants (
    slug,
    legal_name,
    display_name,
    status,
    timezone,
    currency_code,
    locale,
    onboarding_state,
    created_by,
    updated_by
  )
  values (
    lower(trim(p_slug)),
    trim(p_legal_name),
    trim(p_display_name),
    'onboarding',
    'Asia/Karachi',
    'PKR',
    'en-PK',
    '{"step":"identity","completed":false}'::jsonb,
    auth.uid(),
    auth.uid()
  )
  returning id into tenant_id;

  insert into public.tenant_settings (tenant_id, created_by, updated_by)
  values (tenant_id, auth.uid(), auth.uid());

  insert into public.subscriptions (
    tenant_id,
    plan_id,
    state,
    starts_on,
    renews_on,
    metadata,
    created_by,
    updated_by
  )
  values (
    tenant_id,
    p_plan_id,
    'trialing',
    p_starts_on,
    p_renews_on,
    jsonb_build_object('collectionMethod', 'manual', 'source', 'platform_control'),
    auth.uid(),
    auth.uid()
  );

  return tenant_id;
end;
$$;

revoke all on function public.create_platform_tenant(
  text,
  text,
  text,
  uuid,
  date,
  date
) from public, anon;

grant execute on function public.create_platform_tenant(
  text,
  text,
  text,
  uuid,
  date,
  date
) to authenticated;

create trigger subscription_payment_records_audit
after insert or update or delete on public.subscription_payment_records
for each row execute function app_private.audit_row_change();
