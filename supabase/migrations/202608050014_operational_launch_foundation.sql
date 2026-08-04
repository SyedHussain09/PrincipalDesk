-- Give every customer a usable operational foundation, not an empty shell.
-- The defaults are intentionally conservative and can be changed later by an
-- authorized tenant owner without changing historical attendance evidence.

create or replace function app_private.provision_tenant_operational_defaults(
  p_tenant_id uuid,
  p_branch_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_branch_id uuid;
  tenant_created_on date;
  period_start date := date_trunc('month', current_date)::date;
  period_end date := (date_trunc('month', current_date) + interval '1 month - 1 day')::date;
begin
  select coalesce(p_branch_id, branch.id), tenant.created_at::date
  into target_branch_id, tenant_created_on
  from public.tenants tenant
  left join lateral (
    select candidate.id
    from public.branches candidate
    where candidate.tenant_id = tenant.id
      and candidate.is_active
      and candidate.archived_at is null
    order by candidate.created_at, candidate.id
    limit 1
  ) branch on true
  where tenant.id = p_tenant_id
    and tenant.archived_at is null;

  if target_branch_id is null then
    raise exception using errcode = '23503', message = 'active_branch_required';
  end if;

  insert into public.shift_templates (
    tenant_id,
    branch_id,
    code,
    name,
    starts_at,
    ends_at,
    working_weekdays
  )
  select
    p_tenant_id,
    target_branch_id,
    'STANDARD-DAY',
    'Standard day',
    time '08:00',
    time '16:00',
    array[1, 2, 3, 4, 5, 6]::smallint[]
  where not exists (
    select 1
    from public.shift_templates shift
    where shift.tenant_id = p_tenant_id
      and shift.archived_at is null
  );

  insert into public.policy_versions (
    tenant_id,
    code,
    name,
    version_label,
    effective_from,
    state,
    attendance_rules,
    payroll_rules,
    calculation_version,
    approved_at
  )
  select
    p_tenant_id,
    'STANDARD-ATTENDANCE',
    'Standard attendance policy',
    '1.0',
    coalesce(tenant_created_on, current_date),
    'active',
    jsonb_build_object(
      'graceMinutes', 10,
      'missingCheckoutBlocksPayroll', true,
      'manualCaptureRequiresReason', true
    ),
    jsonb_build_object(
      'currency', 'PKR',
      'deductionsRequireApproval', true
    ),
    '1.0.0',
    now()
  where not exists (
    select 1
    from public.policy_versions policy
    where policy.tenant_id = p_tenant_id
      and policy.state = 'active'
      and policy.archived_at is null
  );

  insert into public.payroll_periods (
    tenant_id,
    label,
    starts_on,
    ends_on,
    pay_date,
    state
  )
  select
    p_tenant_id,
    to_char(period_start, 'FMMonth YYYY'),
    period_start,
    period_end,
    period_end,
    'open'
  where not exists (
    select 1
    from public.payroll_periods period
    where period.tenant_id = p_tenant_id
      and period.state = 'open'
      and period.archived_at is null
  );
end;
$$;

revoke all on function app_private.provision_tenant_operational_defaults(uuid, uuid)
from public, anon, authenticated;

do $$
declare
  tenant_record record;
  branch_id uuid;
begin
  for tenant_record in
    select tenant.id
    from public.tenants tenant
    where tenant.archived_at is null
  loop
    select branch.id
    into branch_id
    from public.branches branch
    where branch.tenant_id = tenant_record.id
      and branch.is_active
      and branch.archived_at is null
    order by branch.created_at, branch.id
    limit 1;

    perform app_private.provision_tenant_operational_defaults(tenant_record.id, branch_id);
  end loop;
end;
$$;

create or replace function public.onboard_staff_member(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_staff_code text,
  p_full_name text,
  p_role_label text,
  p_joined_on date,
  p_base_salary_paisa bigint,
  p_work_email text default null,
  p_phone text default null
)
returns public.staff
language plpgsql
security definer
set search_path = public, app_private, extensions, pg_catalog
as $$
declare
  result public.staff;
  designation_id uuid;
  shift_id uuid;
  designation_code text;
begin
  if not (
    app_private.has_capability(p_tenant_id, 'staff.manage')
    and app_private.has_capability(p_tenant_id, 'contracts.manage')
  ) then
    raise exception using errcode = '42501', message = 'staff_onboarding_not_authorized';
  end if;

  if length(trim(coalesce(p_staff_code, ''))) not between 2 and 32 then
    raise exception using errcode = '22023', message = 'invalid_staff_code';
  end if;
  if length(trim(coalesce(p_full_name, ''))) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'invalid_staff_name';
  end if;
  if length(trim(coalesce(p_role_label, ''))) not between 2 and 80 then
    raise exception using errcode = '22023', message = 'invalid_role_label';
  end if;
  if p_joined_on is null or p_joined_on > current_date + 31 then
    raise exception using errcode = '22023', message = 'invalid_joined_on';
  end if;
  if p_base_salary_paisa is null or p_base_salary_paisa < 0 then
    raise exception using errcode = '22023', message = 'invalid_base_salary';
  end if;

  perform 1
  from public.branches branch
  where branch.id = p_branch_id
    and branch.tenant_id = p_tenant_id
    and branch.is_active
    and branch.archived_at is null;
  if not found then
    raise exception using errcode = '23503', message = 'active_branch_required';
  end if;

  designation_code := upper(trim(regexp_replace(p_role_label, '[^[:alnum:]]+', '-', 'g')));

  insert into public.designations (tenant_id, code, name, created_by, updated_by)
  values (p_tenant_id, designation_code, trim(p_role_label), auth.uid(), auth.uid())
  on conflict (tenant_id, code) do update
  set name = excluded.name,
      archived_at = null,
      archived_by = null,
      updated_by = auth.uid()
  returning id into designation_id;

  insert into public.staff (
    tenant_id,
    branch_id,
    designation_id,
    staff_code,
    full_name,
    work_email,
    phone,
    joined_on,
    metadata,
    created_by,
    updated_by
  )
  values (
    p_tenant_id,
    p_branch_id,
    designation_id,
    upper(trim(p_staff_code)),
    trim(p_full_name),
    nullif(lower(trim(p_work_email)), ''),
    nullif(trim(p_phone), ''),
    p_joined_on,
    jsonb_build_object('source', 'guided_onboarding'),
    auth.uid(),
    auth.uid()
  )
  returning * into result;

  insert into public.employment_contracts (
    tenant_id,
    staff_id,
    contract_reference,
    employment_type,
    starts_on,
    base_salary_paisa,
    payroll_divisor,
    created_by,
    updated_by
  )
  values (
    p_tenant_id,
    result.id,
    upper(trim(p_staff_code)) || '-CONTRACT-1',
    'permanent',
    p_joined_on,
    p_base_salary_paisa,
    'working_days',
    auth.uid(),
    auth.uid()
  );

  select shift.id
  into shift_id
  from public.shift_templates shift
  where shift.tenant_id = p_tenant_id
    and (shift.branch_id is null or shift.branch_id = p_branch_id)
    and shift.archived_at is null
  order by (shift.branch_id = p_branch_id) desc, shift.created_at, shift.id
  limit 1;

  if shift_id is not null then
    insert into public.staff_shift_assignments (
      tenant_id,
      staff_id,
      shift_template_id,
      effective_from,
      created_by,
      updated_by
    )
    values (
      p_tenant_id,
      result.id,
      shift_id,
      p_joined_on,
      auth.uid(),
      auth.uid()
    );
  end if;

  return result;
end;
$$;

revoke all on function public.onboard_staff_member(
  uuid, uuid, text, text, text, date, bigint, text, text
) from public, anon;

grant execute on function public.onboard_staff_member(
  uuid, uuid, text, text, text, date, bigint, text, text
) to authenticated;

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
set search_path = public, app_private, extensions, pg_catalog
as $$
declare
  tenant_id uuid;
  branch_id uuid;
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
    slug, legal_name, display_name, status, timezone, currency_code, locale,
    onboarding_state, created_by, updated_by
  )
  values (
    lower(trim(p_slug)), trim(p_legal_name), trim(p_display_name), 'onboarding',
    'Asia/Karachi', 'PKR', 'en-PK',
    '{"step":"people","completed":false}'::jsonb, auth.uid(), auth.uid()
  )
  returning id into tenant_id;

  insert into public.tenant_settings (tenant_id, created_by, updated_by)
  values (tenant_id, auth.uid(), auth.uid());

  insert into public.branches (
    tenant_id, code, name, timezone, is_active, created_by, updated_by
  )
  values (
    tenant_id, 'MAIN-01', 'Main Campus', 'Asia/Karachi', true, auth.uid(), auth.uid()
  )
  returning id into branch_id;

  perform app_private.provision_tenant_operational_defaults(tenant_id, branch_id);

  insert into public.subscriptions (
    tenant_id, plan_id, state, starts_on, renews_on, metadata, created_by, updated_by
  )
  values (
    tenant_id, p_plan_id, 'trialing', p_starts_on, p_renews_on,
    jsonb_build_object('collectionMethod', 'manual', 'source', 'platform_control'),
    auth.uid(), auth.uid()
  );

  return tenant_id;
end;
$$;

revoke all on function public.create_platform_tenant(text, text, text, uuid, date, date)
from public, anon;

grant execute on function public.create_platform_tenant(text, text, text, uuid, date, date)
to authenticated;

do $$
begin
  if exists (
    select 1
    from public.tenants tenant
    where tenant.archived_at is null
      and (
        not exists (
          select 1 from public.shift_templates shift
          where shift.tenant_id = tenant.id and shift.archived_at is null
        )
        or not exists (
          select 1 from public.policy_versions policy
          where policy.tenant_id = tenant.id and policy.state = 'active' and policy.archived_at is null
        )
        or not exists (
          select 1 from public.payroll_periods period
          where period.tenant_id = tenant.id and period.state = 'open' and period.archived_at is null
        )
      )
  ) then
    raise exception 'production_operational_foundation_incomplete';
  end if;
end;
$$;
