import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { onboardStaffMember, updateStaffMember } from "@nizamhq/data";

describe("onboardStaffMember", () => {
  it("creates a staff foundation through the guarded database operation", async () => {
    let submitted: Record<string, unknown> | null = null;
    let calledFunction = "";
    const client = {
      rpc: (name: string, input: Record<string, unknown>) => {
        calledFunction = name;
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
      staffType: "teacher",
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
    expect(calledFunction).toBe("onboard_staff_member_v2");
  });

  it("omits unchanged compensation from ordinary profile updates", async () => {
    let submitted: Record<string, unknown> | null = null;
    const client = {
      rpc: (_name: string, input: Record<string, unknown>) => {
        submitted = input;
        return Promise.resolve({ data: null, error: null });
      }
    } as unknown as SupabaseClient;

    await updateStaffMember(client, {
      tenantId: "tenant-1",
      staffId: "staff-1",
      expectedVersion: 3,
      branchId: "branch-1",
      fullName: "Falak Iftikhar",
      staffCode: "STF-001",
      roleLabel: "Senior Teacher",
      staffType: "teacher",
      joinedOn: "2026-08-05",
      workEmail: "falak@example.com",
      phone: "+92 300 0000001",
      baseSalaryPkr: null,
      salaryEffectiveOn: "2026-08-09",
      shiftTemplateId: "shift-1"
    });

    expect(submitted).toMatchObject({
      p_base_salary_paisa: null,
      p_shift_template_id: "shift-1"
    });
  });
});
