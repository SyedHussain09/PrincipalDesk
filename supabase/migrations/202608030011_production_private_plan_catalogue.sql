-- Seed the editable private catalogue required by production tenant onboarding.
-- Production never runs supabase/seed.sql, so these records belong in an
-- idempotent migration rather than demo seed data.

insert into public.plans (
  id,
  code,
  name,
  description,
  price_paisa,
  billing_interval,
  is_public,
  is_active
)
values
  (
    '90000000-0000-4000-8000-000000000001',
    'ESSENTIAL-MONTHLY',
    'Essential Monthly',
    'Private monthly plan for one organization campus',
    0,
    'month',
    false,
    true
  ),
  (
    '90000000-0000-4000-8000-000000000002',
    'NETWORK-MONTHLY',
    'Network Monthly',
    'Private monthly multi-campus operations plan',
    0,
    'month',
    false,
    true
  ),
  (
    '90000000-0000-4000-8000-000000000003',
    'NETWORK-YEARLY',
    'Network Yearly',
    'Private yearly multi-campus operations plan',
    0,
    'year',
    false,
    true
  )
on conflict (code) do nothing;

with desired_entitlements(plan_code, entitlement_key, limit_value) as (
  values
    ('ESSENTIAL-MONTHLY', 'branches', 1),
    ('ESSENTIAL-MONTHLY', 'active_staff', 75),
    ('ESSENTIAL-MONTHLY', 'device_bridge', 0),
    ('ESSENTIAL-MONTHLY', 'module.attendance', null::integer),
    ('ESSENTIAL-MONTHLY', 'module.leave', null::integer),
    ('ESSENTIAL-MONTHLY', 'module.calendar', null::integer),
    ('ESSENTIAL-MONTHLY', 'module.people', null::integer),
    ('ESSENTIAL-MONTHLY', 'module.payroll', null::integer),
    ('ESSENTIAL-MONTHLY', 'module.reports', null::integer),
    ('NETWORK-MONTHLY', 'branches', 10),
    ('NETWORK-MONTHLY', 'active_staff', 1000),
    ('NETWORK-MONTHLY', 'device_bridge', 10),
    ('NETWORK-MONTHLY', 'module.attendance', null::integer),
    ('NETWORK-MONTHLY', 'module.leave', null::integer),
    ('NETWORK-MONTHLY', 'module.calendar', null::integer),
    ('NETWORK-MONTHLY', 'module.people', null::integer),
    ('NETWORK-MONTHLY', 'module.payroll', null::integer),
    ('NETWORK-MONTHLY', 'module.reports', null::integer),
    ('NETWORK-MONTHLY', 'module.audit', null::integer),
    ('NETWORK-YEARLY', 'branches', 10),
    ('NETWORK-YEARLY', 'active_staff', 1000),
    ('NETWORK-YEARLY', 'device_bridge', 10),
    ('NETWORK-YEARLY', 'module.attendance', null::integer),
    ('NETWORK-YEARLY', 'module.leave', null::integer),
    ('NETWORK-YEARLY', 'module.calendar', null::integer),
    ('NETWORK-YEARLY', 'module.people', null::integer),
    ('NETWORK-YEARLY', 'module.payroll', null::integer),
    ('NETWORK-YEARLY', 'module.reports', null::integer),
    ('NETWORK-YEARLY', 'module.audit', null::integer)
)
insert into public.plan_entitlements (
  plan_id,
  entitlement_key,
  limit_value,
  enabled
)
select
  plan.id,
  desired.entitlement_key,
  desired.limit_value,
  true
from desired_entitlements desired
join public.plans plan on plan.code = desired.plan_code
where not exists (
  select 1
  from public.plan_entitlements entitlement
  where entitlement.plan_id = plan.id
    and entitlement.entitlement_key = desired.entitlement_key
    and entitlement.effective_to is null
);

do $$
begin
  if (
    select count(*)
    from public.plans
    where code in ('ESSENTIAL-MONTHLY', 'NETWORK-MONTHLY', 'NETWORK-YEARLY')
      and is_active
      and not is_public
      and billing_interval in ('month', 'year')
  ) <> 3 then
    raise exception 'production_private_plan_catalogue_incomplete';
  end if;
end;
$$;
