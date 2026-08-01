-- Require an AAL2 session for tenant-owner, principal, payroll-manager and support capabilities.
-- Platform-administrator access was already upgraded to AAL2 in migration 005.
create or replace function app_private.membership_requires_mfa(target_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.tenant_memberships membership
    join public.membership_roles membership_role
      on membership_role.membership_id = membership.id
     and membership_role.tenant_id = membership.tenant_id
    join public.roles role on role.id = membership_role.role_id
    where membership.tenant_id = target_tenant_id
      and membership.user_id = auth.uid()
      and membership.status = 'active'
      and membership.archived_at is null
      and role.code in ('TENANT_OWNER', 'PRINCIPAL', 'PAYROLL_MANAGER')
      and role.archived_at is null
  );
$$;

revoke all on function app_private.membership_requires_mfa(uuid)
from public, anon, authenticated;

create or replace function app_private.has_capability(
  target_tenant_id uuid,
  required_capability text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select
    app_private.is_platform_admin()
    or (
      (
        not app_private.membership_requires_mfa(target_tenant_id)
        or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      )
      and exists (
        select 1
        from public.tenant_memberships membership
        join public.membership_roles membership_role
          on membership_role.membership_id = membership.id
         and membership_role.tenant_id = membership.tenant_id
        join public.role_permissions role_permission
          on role_permission.role_id = membership_role.role_id
         and (role_permission.tenant_id is null or role_permission.tenant_id = membership.tenant_id)
        join public.permissions permission on permission.id = role_permission.permission_id
        where membership.tenant_id = target_tenant_id
          and membership.user_id = auth.uid()
          and membership.status = 'active'
          and membership.archived_at is null
          and permission.capability = required_capability
      )
    )
    or (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      and exists (
        select 1
        from public.platform_support_sessions support
        where support.tenant_id = target_tenant_id
          and support.requested_by = auth.uid()
          and support.state = 'active'
          and support.starts_at <= now()
          and support.expires_at > now()
          and support.revoked_at is null
          and required_capability = any(support.allowed_capabilities)
      )
    );
$$;

revoke all on function app_private.has_capability(uuid, text)
from public, anon;
grant execute on function app_private.has_capability(uuid, text)
to authenticated;
