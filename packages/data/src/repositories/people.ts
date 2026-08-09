import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export const staffTypes = [
  "teacher",
  "management",
  "administration",
  "finance",
  "support",
  "other"
] as const;

export type StaffType = (typeof staffTypes)[number];
export type StaffEmploymentState = "invited" | "active" | "on_leave" | "exited" | "archived";

export type StaffDirectoryPerson = {
  id: string;
  version: number;
  branchId: string;
  branchName: string;
  branchCode: string;
  designationId: string | null;
  designation: string;
  shiftTemplateId: string | null;
  shiftName: string;
  staffCode: string;
  fullName: string;
  staffType: StaffType;
  workEmail: string | null;
  phone: string | null;
  employmentStatus: StaffEmploymentState;
  joinedOn: string;
  exitedOn: string | null;
  baseSalaryPaisa: number | null;
  employmentType: string;
  contractStartsOn: string | null;
  updatedAt: string;
};

export type PeopleDirectorySnapshot = {
  people: StaffDirectoryPerson[];
  designations: Array<{ id: string; name: string }>;
  shifts: Array<{ id: string; name: string; branchId: string | null }>;
  updatedAt: string;
};

const staffRowSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  branch_id: z.string(),
  designation_id: z.string().nullable(),
  staff_code: z.string(),
  full_name: z.string(),
  work_email: z.string().nullable(),
  phone: z.string().nullable(),
  employment_status: z.enum(["invited", "active", "on_leave", "exited", "archived"]),
  joined_on: z.string(),
  exited_on: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  updated_at: z.string()
});

const branchRowSchema = z.object({ id: z.string(), name: z.string(), code: z.string() });
const designationRowSchema = z.object({ id: z.string(), name: z.string() });
const contractRowSchema = z.object({
  id: z.string(),
  staff_id: z.string(),
  employment_type: z.string(),
  base_salary_paisa: z.union([z.number(), z.string()]).transform((value) => Number(value)),
  starts_on: z.string(),
  ends_on: z.string().nullable(),
  created_at: z.string()
});
const shiftOptionRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  branch_id: z.string().nullable()
});
const currentShiftRowSchema = z.object({
  staff_id: z.string(),
  shift_template_id: z.string(),
  shift_name: z.string()
});

function check(error: { code?: string } | null, operation: string): void {
  if (error) throw new Error(`${operation}:${error.code ?? "query_failed"}`);
}

function normalizeStaffType(metadata: Record<string, unknown>, designation: string): StaffType {
  const value = metadata["staff_type"];
  if (typeof value === "string" && staffTypes.includes(value as StaffType)) {
    return value as StaffType;
  }
  const normalized = designation.toLowerCase();
  if (normalized.includes("teacher") || normalized.includes("subject")) return "teacher";
  if (normalized.includes("principal") || normalized.includes("coordinator")) return "management";
  if (normalized.includes("finance") || normalized.includes("account")) return "finance";
  if (normalized.includes("admin")) return "administration";
  if (normalized.includes("support") || normalized.includes("facility")) return "support";
  return "other";
}

export async function fetchPeopleDirectory(
  client: SupabaseClient,
  tenantId: string,
  options: { includeCompensation?: boolean } = {}
): Promise<PeopleDirectorySnapshot> {
  const contractRequest = options.includeCompensation
    ? client
        .from("current_staff_contracts")
        .select("id,staff_id,employment_type,base_salary_paisa,starts_on,ends_on,created_at")
        .eq("tenant_id", tenantId)
        .order("starts_on", { ascending: false })
    : Promise.resolve({ data: [] as unknown[], error: null });
  const [
    staffResponse,
    branchResponse,
    designationResponse,
    contractResponse,
    shiftOptionsResponse,
    currentShiftsResponse
  ] = await Promise.all([
    client
      .from("staff")
      .select(
        "id,version,branch_id,designation_id,staff_code,full_name,work_email,phone,employment_status,joined_on,exited_on,metadata,updated_at"
      )
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      .order("full_name")
      .limit(1000),
    client
      .from("branches")
      .select("id,name,code")
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .is("archived_at", null)
      .order("name"),
    client
      .from("designations")
      .select("id,name")
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      .order("name"),
    contractRequest,
    client
      .from("shift_templates")
      .select("id,name,branch_id")
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      .order("name"),
    client
      .from("current_staff_shifts")
      .select("staff_id,shift_template_id,shift_name")
      .eq("tenant_id", tenantId)
  ]);

  check(staffResponse.error, "people_staff");
  check(branchResponse.error, "people_branches");
  check(designationResponse.error, "people_designations");
  check(contractResponse.error, "people_contracts");
  check(shiftOptionsResponse.error, "people_shift_options");
  check(currentShiftsResponse.error, "people_current_shifts");

  const staffRows = z.array(staffRowSchema).parse(staffResponse.data);
  const branchRows = z.array(branchRowSchema).parse(branchResponse.data);
  const designationRows = z.array(designationRowSchema).parse(designationResponse.data);
  const contractRows = z.array(contractRowSchema).parse(contractResponse.data);
  const shiftOptions = z.array(shiftOptionRowSchema).parse(shiftOptionsResponse.data);
  const currentShifts = z.array(currentShiftRowSchema).parse(currentShiftsResponse.data);
  const branches = new Map(branchRows.map((branch) => [branch.id, branch]));
  const designations = new Map(designationRows.map((designation) => [designation.id, designation]));
  const shiftsByStaff = new Map(currentShifts.map((shift) => [shift.staff_id, shift]));
  const contractsByStaff = new Map<string, Array<z.infer<typeof contractRowSchema>>>();
  for (const contract of contractRows) {
    const contracts = contractsByStaff.get(contract.staff_id) ?? [];
    contracts.push(contract);
    contractsByStaff.set(contract.staff_id, contracts);
  }
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");

  return {
    people: staffRows.map((staff) => {
      const branch = branches.get(staff.branch_id);
      const designation = staff.designation_id
        ? designations.get(staff.designation_id)?.name
        : null;
      const contracts = contractsByStaff.get(staff.id) ?? [];
      const shift = shiftsByStaff.get(staff.id);
      const contract =
        contracts.find(
          (item) => item.starts_on <= today && (!item.ends_on || item.ends_on >= today)
        ) ??
        contracts.find((item) => item.starts_on <= today) ??
        contracts.at(-1);
      const roleLabel = designation ?? "Role not set";
      return {
        id: staff.id,
        version: staff.version,
        branchId: staff.branch_id,
        branchName: branch?.name ?? "Campus unavailable",
        branchCode: branch?.code ?? "Not set",
        designationId: staff.designation_id,
        designation: roleLabel,
        shiftTemplateId: shift?.shift_template_id ?? null,
        shiftName: shift?.shift_name ?? "Schedule not assigned",
        staffCode: staff.staff_code,
        fullName: staff.full_name,
        staffType: normalizeStaffType(staff.metadata, roleLabel),
        workEmail: staff.work_email,
        phone: staff.phone,
        employmentStatus: staff.employment_status,
        joinedOn: staff.joined_on,
        exitedOn: staff.exited_on,
        baseSalaryPaisa: contract?.base_salary_paisa ?? null,
        employmentType: contract?.employment_type ?? "not_set",
        contractStartsOn: contract?.starts_on ?? null,
        updatedAt: staff.updated_at
      };
    }),
    designations: designationRows,
    shifts: shiftOptions.map((shift) => ({
      id: shift.id,
      name: shift.name,
      branchId: shift.branch_id
    })),
    updatedAt:
      staffRows.reduce(
        (latest, staff) => (staff.updated_at > latest ? staff.updated_at : latest),
        ""
      ) || new Date().toISOString()
  };
}

export type UpdateStaffMemberInput = {
  tenantId: string;
  staffId: string;
  expectedVersion: number;
  branchId: string;
  fullName: string;
  staffCode: string;
  roleLabel: string;
  staffType: StaffType;
  joinedOn: string;
  workEmail?: string;
  phone?: string;
  baseSalaryPkr: number | null;
  salaryEffectiveOn: string;
  shiftTemplateId?: string;
};

export async function updateStaffMember(
  client: SupabaseClient,
  input: UpdateStaffMemberInput
): Promise<void> {
  const salaryPaisa = input.baseSalaryPkr === null ? null : Math.round(input.baseSalaryPkr * 100);
  if (salaryPaisa !== null && (!Number.isSafeInteger(salaryPaisa) || salaryPaisa < 0)) {
    throw new Error("staff_update:invalid_base_salary");
  }
  const { error } = await client.rpc("update_staff_member", {
    p_tenant_id: input.tenantId,
    p_staff_id: input.staffId,
    p_expected_version: input.expectedVersion,
    p_branch_id: input.branchId,
    p_full_name: input.fullName,
    p_staff_code: input.staffCode,
    p_role_label: input.roleLabel,
    p_staff_type: input.staffType,
    p_joined_on: input.joinedOn,
    p_work_email: input.workEmail?.trim() || null,
    p_phone: input.phone?.trim() || null,
    p_base_salary_paisa: salaryPaisa,
    p_salary_effective_on: input.salaryEffectiveOn,
    p_shift_template_id: input.shiftTemplateId || null
  });
  check(error, "staff_update");
}

export async function setStaffEmploymentState(
  client: SupabaseClient,
  input: {
    tenantId: string;
    staffId: string;
    expectedVersion: number;
    action: "end" | "restore";
    effectiveOn: string;
    reason: string;
  }
): Promise<void> {
  const { error } = await client.rpc("set_staff_employment_state", {
    p_tenant_id: input.tenantId,
    p_staff_id: input.staffId,
    p_expected_version: input.expectedVersion,
    p_action: input.action,
    p_effective_on: input.effectiveOn,
    p_reason: input.reason
  });
  check(error, "staff_lifecycle");
}
