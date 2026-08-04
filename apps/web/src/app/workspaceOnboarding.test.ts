import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { onboardStaffMember } from "@nizamhq/data";

describe("onboardStaffMember", () => {
  it("creates a staff foundation through the guarded database operation", async () => {
    let submitted: Record<string, unknown> | null = null;
    const client = {
      rpc: (_name: string, input: Record<string, unknown>) => {
        submitted = input;
        return Promise.resolve({
          data: { id: "staff-1", full_name: "Falak Iftikhar", staff_code: "STF-001" },
          error: null
        });
      }
    } as unknown as SupabaseClient;

    const result = await onboardStaffMember(client, {
      tenantId: "tenant-1",
      branchId: "branch-1",
      fullName: "Falak Iftikhar",
      staffCode: "STF-001",
      roleLabel: "Teacher",
      joinedOn: "2026-08-05",
      baseSalaryPkr: 65000,
      workEmail: "falak@example.com"
    });

    expect(result).toEqual({
      id: "staff-1",
      fullName: "Falak Iftikhar",
      staffCode: "STF-001"
    });
    expect(submitted).toMatchObject({
      p_tenant_id: "tenant-1",
      p_branch_id: "branch-1",
      p_base_salary_paisa: 6500000,
      p_work_email: "falak@example.com"
    });
  });
});
