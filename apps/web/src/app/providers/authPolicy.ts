import type { AuthenticatedContext } from "@nizamhq/data";

const privilegedTenantRole = /owner|principal|payroll/i;

export function requiresPrivilegedMfa(context: AuthenticatedContext): boolean {
  return (
    context.isPlatformAdmin ||
    context.memberships.some((membership) =>
      membership.roleNames.some((role) => privilegedTenantRole.test(role))
    )
  );
}
