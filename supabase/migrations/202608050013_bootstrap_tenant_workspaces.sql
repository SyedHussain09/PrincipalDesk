-- A sellable tenant must have an operational branch immediately after it is
-- created. Production does not run seed.sql, so bootstrap the existing tenant
-- and make the platform tenant-creation RPC provision future workspaces.

insert into public.branches (
  tenant_id,
  code,
  name,
  timezone,
  is_active,
  created_by,
  updated_by
)
select
  tenant.id,
  'MAIN-01',
  'Main Campus',
  tenant.timezone,
  true,
  tenant.created_by,
  tenant.updated_by
from public.tenants tenant
where tenant.archived_at is null
  and not exists (
    select 1
    from public.branches branch
    where branch.tenant_id = tenant.id
      and branch.archived_at is null
  )
on conflict (tenant_id, code) do nothing;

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

  insert into public.branches (
    tenant_id,
    code,
    name,
    timezone,
    is_active,
    created_by,
    updated_by
  )
  values (
    tenant_id,
    'MAIN-01',
    'Main Campus',
    'Asia/Karachi',
    true,
    auth.uid(),
    auth.uid()
  );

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

do $$
begin
  if exists (
    select 1
    from public.tenants tenant
    where tenant.archived_at is null
      and not exists (
        select 1
        from public.branches branch
        where branch.tenant_id = tenant.id
          and branch.archived_at is null
      )
  ) then
    raise exception 'production_tenant_workspace_bootstrap_incomplete';
  end if;
end;
$$;
