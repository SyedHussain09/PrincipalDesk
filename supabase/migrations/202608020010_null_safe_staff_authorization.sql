-- SQL's three-valued boolean logic must never let a missing staff mapping bypass
-- the authorization branch of a security-definer function. The reserved nil UUID
-- makes every self-staff comparison deterministically false when no mapping exists.
begin;

alter table public.staff
  add constraint staff_id_is_not_reserved_nil
  check (id <> '00000000-0000-0000-0000-000000000000'::uuid)
  not valid;

alter table public.staff
  validate constraint staff_id_is_not_reserved_nil;

create or replace function app_private.current_staff_id(target_tenant_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select coalesce(
    (
      select staff.id
      from public.staff
      where staff.tenant_id = target_tenant_id
        and staff.profile_id = auth.uid()
        and staff.archived_at is null
      limit 1
    ),
    '00000000-0000-0000-0000-000000000000'::uuid
  );
$$;

commit;
