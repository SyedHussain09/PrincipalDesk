import { describe, expect, it } from "vitest";
import type { AuthenticatedContext } from "@nizamhq/data";
import { requiresPrivilegedMfa } from "./authPolicy";

function context(
  roleNames: string[] = [],
  isPlatformAdmin = false
): AuthenticatedContext {
  return {
    userId: "user-1",
    email: "person@example.com",
    fullName: "Arooj Fatima",
    isPlatformAdmin,
    memberships:
      roleNames.length === 0
        ? []
        : [
            {
              id: "membership-1",
              tenantId: "tenant-1",
              tenantName: "Arooj Campus",
              branchIds: [],
              roleNames,
              capabilities: []
            }
          ]
  };
}

describe("requiresPrivilegedMfa", () => {
  it("requires MFA for the production platform administrator", () => {
    expect(requiresPrivilegedMfa(context([], true))).toBe(true);
  });

  it.each(["Tenant owner", "Principal", "Payroll manager"])(
    "requires MFA for the %s role",
    (role) => {
      expect(requiresPrivilegedMfa(context([role]))).toBe(true);
    }
  );

  it("does not force MFA for an ordinary staff membership", () => {
    expect(requiresPrivilegedMfa(context(["Staff member"]))).toBe(false);
  });
});
