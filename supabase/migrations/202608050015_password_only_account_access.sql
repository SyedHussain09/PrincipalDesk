-- Remove mandatory authenticator assurance while preserving invite-only identities,
-- tenant isolation, platform-admin metadata checks, roles, capabilities and support-session scope.
create or replace function app_private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select
    auth.uid() is not null
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'platform_role', '') = 'admin';
$$;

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
    or exists (
      select 1
      from public.tenant_memberships membership
      join public.membership_roles membership_role
        on membership_role.membership_id = membership.id
       and membership_role.tenant_id = membership.tenant_id
      join public.roles role
        on role.id = membership_role.role_id
       and role.archived_at is null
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
    or exists (
      select 1
      from public.platform_support_sessions support
      where support.tenant_id = target_tenant_id
        and support.requested_by = auth.uid()
        and support.state = 'active'
        and support.starts_at <= now()
        and support.expires_at > now()
        and support.revoked_at is null
        and required_capability = any(support.allowed_capabilities)
    );
$$;

revoke all on function app_private.has_capability(uuid, text)
from public, anon;
grant execute on function app_private.has_capability(uuid, text)
to authenticated;

drop function if exists app_private.membership_requires_mfa(uuid);

comment on function app_private.is_platform_admin() is
  'Accepts an authenticated invite-only platform administrator without an authenticator challenge.';
comment on function app_private.has_capability(uuid, text) is
  'Authorizes platform admins, active tenant roles and scoped support sessions at password assurance.';
