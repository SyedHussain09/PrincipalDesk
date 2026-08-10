import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { invokeAuthenticatedEdgeFunction, type EdgeFunctionRuntimeConfig } from "../edgeFunctions";
import { fetchSelfServiceProfile } from "./selfService";

export const operationsModuleKeys = [
  "attendance",
  "exceptions",
  "calendar",
  "people",
  "payroll",
  "governance",
  "administration"
] as const;

export type OperationsModuleKey = (typeof operationsModuleKeys)[number];
export type RecordTone = "positive" | "warning" | "danger" | "info" | "neutral";

export type OperationsMetric = {
  label: string;
  value: string;
  detail: string;
  tone: RecordTone;
};

export type OperationsRecord = {
  id: string;
  title: string;
  description: string;
  status: string;
  tone: RecordTone;
  metadata: ReadonlyArray<{ label: string; value: string }>;
};

export type OperationsSnapshot = {
  metrics: OperationsMetric[];
  records: OperationsRecord[];
  updatedAt: string;
};

export type WorkspaceSetupState = {
  branchReady: boolean;
  staffCount: number;
  contractedStaffCount: number;
  shiftCount: number;
  activePolicyCount: number;
  openPayrollPeriodCount: number;
};

export type StaffOnboardingInput = {
  tenantId: string;
  branchId: string;
  staffCode?: string;
  fullName: string;
  roleLabel: string;
  staffType?: "teacher" | "management" | "administration" | "finance" | "support" | "other";
  joinedOn: string;
  baseSalaryPkr: number;
  workEmail?: string;
  phone?: string;
  shiftTemplateId?: string;
};

export type StaffOnboardingResult = {
  id: string;
  fullName: string;
  staffCode: string;
};

const statusTone = (status: string): RecordTone => {
  if (["active", "present", "approved", "paid", "ready", "resolved"].includes(status))
    return "positive";
  if (
    ["missing_check_in", "missing_check_out", "rejected", "failed", "restricted"].includes(status)
  )
    return "danger";
  if (
    ["late_beyond_grace", "submitted", "proposed", "draft", "review", "open", "stale"].includes(
      status
    )
  )
    return "warning";
  if (["late_within_grace", "on_leave", "locked", "queued", "trialing"].includes(status))
    return "info";
  return "neutral";
};

function check(error: { code?: string; message?: string } | null, operation: string): void {
  if (error) throw new Error(`${operation}:${error.code ?? "query_failed"}`);
}

export async function fetchWorkspaceSetupState(
  client: SupabaseClient,
  tenantId: string,
  branchId: string
): Promise<WorkspaceSetupState> {
  const [branch, staff, contracts, shifts, policies, periods] = await Promise.all([
    client
      .from("branches")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("id", branchId)
      .eq("is_active", true)
      .is("archived_at", null),
    client
      .from("staff")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("branch_id", branchId)
      .is("archived_at", null),
    client
      .from("employment_contracts")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .is("archived_at", null),
    client
      .from("shift_templates")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .is("archived_at", null),
    client
      .from("policy_versions")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("state", "active")
      .is("archived_at", null),
    client
      .from("payroll_periods")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("state", "open")
      .is("archived_at", null)
  ]);

  check(branch.error, "setup_branch");
  check(staff.error, "setup_staff");
  check(contracts.error, "setup_contracts");
  check(shifts.error, "setup_shifts");
  check(policies.error, "setup_policies");
  check(periods.error, "setup_payroll_periods");

  return {
    branchReady: (branch.count ?? 0) > 0,
    staffCount: staff.count ?? 0,
    contractedStaffCount: contracts.count ?? 0,
    shiftCount: shifts.count ?? 0,
    activePolicyCount: policies.count ?? 0,
    openPayrollPeriodCount: periods.count ?? 0
  };
}

const onboardedStaffSchema = z.object({
  id: z.string(),
  full_name: z.string(),
  staff_code: z.string()
});

export async function onboardStaffMember(
  client: SupabaseClient,
  input: StaffOnboardingInput
): Promise<StaffOnboardingResult> {
  const salaryPaisa = Math.round(input.baseSalaryPkr * 100);
  if (!Number.isSafeInteger(salaryPaisa) || salaryPaisa < 0) {
    throw new Error("staff_onboarding:invalid_base_salary");
  }

  const { data, error } = await client.rpc("onboard_staff_member_v2", {
    p_tenant_id: input.tenantId,
    p_branch_id: input.branchId,
    p_full_name: input.fullName,
    p_role_label: input.roleLabel,
    p_staff_type: input.staffType ?? "teacher",
    p_joined_on: input.joinedOn,
    p_base_salary_paisa: salaryPaisa,
    p_staff_code: input.staffCode?.trim() || null,
    p_work_email: input.workEmail?.trim() || null,
    p_phone: input.phone?.trim() || null,
    p_shift_template_id: input.shiftTemplateId || null
  });
  check(error, "staff_onboarding");
  const staff = onboardedStaffSchema.parse(data);
  return { id: staff.id, fullName: staff.full_name, staffCode: staff.staff_code };
}

const staffStatusSchema = z.object({
  staff_id: z.string(),
  full_name: z.string(),
  staff_code: z.string(),
  role_label: z.string(),
  attendance_status: z.string(),
  first_check_in: z.string().nullable(),
  last_check_out: z.string().nullable(),
  exception_count: z.number().int().nonnegative(),
  payroll_impact_state: z.string()
});

async function fetchAttendance(
  client: SupabaseClient,
  tenantId: string,
  branchId: string
): Promise<OperationsSnapshot> {
  const { data, error } = await client
    .from("current_staff_status")
    .select("*")
    .eq("tenant_id", tenantId)
    .eq("branch_id", branchId)
    .order("full_name")
    .limit(100);
  check(error, "attendance_workspace");
  const rows = z.array(staffStatusSchema).parse(data);
  const present = rows.filter((row) =>
    ["present", "late_within_grace", "late_beyond_grace"].includes(row.attendance_status)
  ).length;
  const unresolved = rows.reduce((total, row) => total + row.exception_count, 0);
  return {
    metrics: [
      { label: "Expected", value: String(rows.length), detail: "Active roster", tone: "neutral" },
      { label: "Present", value: String(present), detail: "Verified today", tone: "positive" },
      {
        label: "Needs review",
        value: String(unresolved),
        detail: "Open exceptions",
        tone: unresolved > 0 ? "warning" : "positive"
      }
    ],
    records: rows.map((row) => ({
      id: row.staff_id,
      title: row.full_name,
      description: `${row.staff_code} · ${row.role_label}`,
      status: row.attendance_status,
      tone: statusTone(row.attendance_status),
      metadata: [
        { label: "First in", value: row.first_check_in ?? "Not recorded" },
        { label: "Last out", value: row.last_check_out ?? "Not recorded" },
        { label: "Payroll", value: row.payroll_impact_state }
      ]
    })),
    updatedAt: new Date().toISOString()
  };
}

const attentionSchema = z.object({
  id: z.string(),
  priority_kind: z.string(),
  title: z.string(),
  priority_explanation: z.string(),
  staff_name: z.string().nullable(),
  local_date: z.string(),
  state: z.string(),
  payroll_impacting: z.boolean()
});

async function fetchExceptions(
  client: SupabaseClient,
  tenantId: string,
  branchId: string
): Promise<OperationsSnapshot> {
  const { data, error } = await client
    .from("attention_inbox")
    .select("*")
    .eq("tenant_id", tenantId)
    .eq("branch_id", branchId)
    .neq("state", "resolved")
    .limit(100);
  check(error, "exceptions_workspace");
  const rows = z.array(attentionSchema).parse(data);
  const blocking = rows.filter((row) => row.payroll_impacting).length;
  return {
    metrics: [
      {
        label: "Open",
        value: String(rows.length),
        detail: "Ranked by urgency",
        tone: rows.length > 0 ? "warning" : "positive"
      },
      {
        label: "Payroll blocking",
        value: String(blocking),
        detail: "Resolve before lock",
        tone: blocking > 0 ? "danger" : "positive"
      },
      {
        label: "Awaiting manager",
        value: String(rows.filter((row) => row.state === "awaiting_manager").length),
        detail: "Decision required",
        tone: "info"
      }
    ],
    records: rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.priority_explanation,
      status: row.state,
      tone: row.payroll_impacting ? "danger" : statusTone(row.state),
      metadata: [
        { label: "Person", value: row.staff_name ?? "Operational" },
        { label: "Date", value: row.local_date },
        { label: "Priority", value: row.priority_kind.replaceAll("_", " ") }
      ]
    })),
    updatedAt: new Date().toISOString()
  };
}

const policySchema = z.object({
  id: z.string(),
  name: z.string(),
  version_label: z.string(),
  effective_from: z.string(),
  effective_to: z.string().nullable(),
  state: z.string(),
  calculation_version: z.string()
});

async function fetchCalendar(
  client: SupabaseClient,
  tenantId: string
): Promise<OperationsSnapshot> {
  const { data, error } = await client
    .from("policy_versions")
    .select("id,name,version_label,effective_from,effective_to,state,calculation_version")
    .eq("tenant_id", tenantId)
    .order("effective_from", { ascending: false });
  check(error, "policy_workspace");
  const rows = z.array(policySchema).parse(data);
  return {
    metrics: [
      {
        label: "Active policies",
        value: String(rows.filter((row) => row.state === "active").length),
        detail: "Effective dated",
        tone: "positive"
      },
      {
        label: "Drafts",
        value: String(rows.filter((row) => row.state === "draft").length),
        detail: "Not yet applied",
        tone: "warning"
      },
      {
        label: "Calculation",
        value: rows[0]?.calculation_version ?? "Not set",
        detail: "Current rule version",
        tone: "info"
      }
    ],
    records: rows.map((row) => ({
      id: row.id,
      title: row.name,
      description: `Policy ${row.version_label}`,
      status: row.state,
      tone: statusTone(row.state),
      metadata: [
        { label: "Effective", value: row.effective_from },
        { label: "Ends", value: row.effective_to ?? "Open ended" },
        { label: "Engine", value: row.calculation_version }
      ]
    })),
    updatedAt: new Date().toISOString()
  };
}

const staffSchema = z.object({
  id: z.string(),
  full_name: z.string(),
  staff_code: z.string(),
  employment_status: z.string(),
  joined_on: z.string(),
  work_email: z.string().nullable()
});

async function fetchPeople(
  client: SupabaseClient,
  tenantId: string,
  branchId: string
): Promise<OperationsSnapshot> {
  const { data, error } = await client
    .from("staff")
    .select("id,full_name,staff_code,employment_status,joined_on,work_email")
    .eq("tenant_id", tenantId)
    .eq("branch_id", branchId)
    .is("archived_at", null)
    .order("full_name")
    .limit(200);
  check(error, "people_workspace");
  const rows = z.array(staffSchema).parse(data);
  return {
    metrics: [
      {
        label: "Active staff",
        value: String(rows.filter((row) => row.employment_status === "active").length),
        detail: "Current branch",
        tone: "positive"
      },
      {
        label: "On leave",
        value: String(rows.filter((row) => row.employment_status === "on_leave").length),
        detail: "Employment status",
        tone: "info"
      },
      { label: "Records", value: String(rows.length), detail: "Visible by role", tone: "neutral" }
    ],
    records: rows.map((row) => ({
      id: row.id,
      title: row.full_name,
      description: `${row.staff_code} · ${row.work_email ?? "No work email"}`,
      status: row.employment_status,
      tone: statusTone(row.employment_status),
      metadata: [
        { label: "Joined", value: row.joined_on },
        { label: "Contract", value: "Effective record" },
        { label: "Vault", value: "Private" }
      ]
    })),
    updatedAt: new Date().toISOString()
  };
}

const payrollRunSchema = z.object({
  id: z.string(),
  state: z.string(),
  is_stale: z.boolean(),
  generated_at: z.string(),
  totals: z
    .object({
      grossPaisa: z.number().optional(),
      deductionsPaisa: z.number().optional(),
      netPaisa: z.number().optional(),
      staffCount: z.number().optional()
    })
    .passthrough(),
  payroll_periods: z
    .object({ label: z.string(), starts_on: z.string(), ends_on: z.string() })
    .nullable()
});

function formatPkr(paisa: number | undefined): string {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0
  }).format((paisa ?? 0) / 100);
}

async function fetchPayroll(client: SupabaseClient, tenantId: string): Promise<OperationsSnapshot> {
  const { data, error } = await client
    .from("payroll_runs")
    .select("id,state,is_stale,generated_at,totals,payroll_periods(label,starts_on,ends_on)")
    .eq("tenant_id", tenantId)
    .order("generated_at", { ascending: false })
    .limit(24);
  check(error, "payroll_workspace");
  const rows = z.array(payrollRunSchema).parse(data);
  const latest = rows[0];
  return {
    metrics: [
      {
        label: "Latest net",
        value: formatPkr(latest?.totals.netPaisa),
        detail: latest?.payroll_periods?.label ?? "No run",
        tone: "positive"
      },
      {
        label: "Staff in run",
        value: String(latest?.totals.staffCount ?? 0),
        detail: "With calculation snapshots",
        tone: "neutral"
      },
      {
        label: "Freshness",
        value: latest?.is_stale ? "Stale" : "Current",
        detail: "Source fingerprint",
        tone: latest?.is_stale ? "danger" : "positive"
      }
    ],
    records: rows.map((row) => ({
      id: row.id,
      title: row.payroll_periods?.label ?? "Payroll run",
      description: `${row.payroll_periods?.starts_on ?? "Not scheduled"} to ${row.payroll_periods?.ends_on ?? "Not scheduled"}`,
      status: row.is_stale ? "stale" : row.state,
      tone: statusTone(row.is_stale ? "stale" : row.state),
      metadata: [
        { label: "Gross", value: formatPkr(row.totals.grossPaisa) },
        { label: "Deductions", value: formatPkr(row.totals.deductionsPaisa) },
        { label: "Net", value: formatPkr(row.totals.netPaisa) }
      ]
    })),
    updatedAt: latest?.generated_at ?? new Date().toISOString()
  };
}

const auditSchema = z.object({
  id: z.string(),
  action: z.string(),
  entity_table: z.string(),
  entity_id: z.string().nullable(),
  occurred_at: z.string()
});

async function fetchGovernance(
  client: SupabaseClient,
  tenantId: string
): Promise<OperationsSnapshot> {
  const { data, error } = await client
    .from("audit_logs")
    .select("id,action,entity_table,entity_id,occurred_at")
    .eq("tenant_id", tenantId)
    .order("occurred_at", { ascending: false })
    .limit(100);
  check(error, "governance_workspace");
  const rows = z.array(auditSchema).parse(data);
  return {
    metrics: [
      {
        label: "Recent changes",
        value: String(rows.length),
        detail: "Latest visible entries",
        tone: "neutral"
      },
      { label: "Exports", value: "On demand", detail: "Private, expiring files", tone: "info" },
      { label: "Evidence", value: "Immutable", detail: "Actor and before/after", tone: "positive" }
    ],
    records: rows.map((row) => ({
      id: row.id,
      title: `${row.action} · ${row.entity_table.replaceAll("_", " ")}`,
      description: row.entity_id ?? "System-level record",
      status: "recorded",
      tone: "neutral",
      metadata: [
        { label: "Occurred", value: row.occurred_at },
        { label: "Source", value: "Database audit" },
        { label: "Retention", value: "Tenant policy" }
      ]
    })),
    updatedAt: rows[0]?.occurred_at ?? new Date().toISOString()
  };
}

const branchSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
  is_active: z.boolean(),
  timezone: z.string().nullable()
});

async function fetchAdministration(
  client: SupabaseClient,
  tenantId: string
): Promise<OperationsSnapshot> {
  const { data, error } = await client
    .from("branches")
    .select("id,name,code,is_active,timezone")
    .eq("tenant_id", tenantId)
    .order("name");
  check(error, "administration_workspace");
  const rows = z.array(branchSchema).parse(data);
  return {
    metrics: [
      { label: "Branches", value: String(rows.length), detail: "Tenant boundary", tone: "neutral" },
      {
        label: "Active",
        value: String(rows.filter((row) => row.is_active).length),
        detail: "Operational campuses",
        tone: "positive"
      },
      { label: "Timezone", value: "Asia/Karachi", detail: "Business-date default", tone: "info" }
    ],
    records: rows.map((row) => ({
      id: row.id,
      title: row.name,
      description: `Branch ${row.code}`,
      status: row.is_active ? "active" : "archived",
      tone: row.is_active ? "positive" : "neutral",
      metadata: [
        { label: "Timezone", value: row.timezone ?? "Tenant default" },
        { label: "Access", value: "Role scoped" },
        { label: "Records", value: "Tenant isolated" }
      ]
    })),
    updatedAt: new Date().toISOString()
  };
}

export function fetchOperationsSnapshot(
  client: SupabaseClient,
  module: OperationsModuleKey,
  tenantId: string,
  branchId: string
): Promise<OperationsSnapshot> {
  switch (module) {
    case "attendance":
      return fetchAttendance(client, tenantId, branchId);
    case "exceptions":
      return fetchExceptions(client, tenantId, branchId);
    case "calendar":
      return fetchCalendar(client, tenantId);
    case "people":
      return fetchPeople(client, tenantId, branchId);
    case "payroll":
      return fetchPayroll(client, tenantId);
    case "governance":
      return fetchGovernance(client, tenantId);
    case "administration":
      return fetchAdministration(client, tenantId);
  }
}

const selfAttendanceSchema = z.object({
  id: z.string(),
  local_date: z.string(),
  status: z.string(),
  first_check_in: z.string().nullable(),
  last_check_out: z.string().nullable()
});
const selfLeaveSchema = z.object({
  id: z.string(),
  starts_on: z.string(),
  ends_on: z.string(),
  state: z.string(),
  reason: z.string()
});
const selfPayrollSchema = z.object({
  id: z.string(),
  net_paisa: z.number(),
  payment_state: z.string()
});

export async function fetchSelfServiceSnapshot(
  client: SupabaseClient,
  tenantId: string
): Promise<OperationsSnapshot> {
  const profile = await fetchSelfServiceProfile(client, tenantId);
  const [attendanceResponse, leaveResponse, payrollResponse] = await Promise.all([
    client
      .from("attendance_days")
      .select("id,local_date,status,first_check_in,last_check_out")
      .eq("tenant_id", tenantId)
      .eq("staff_id", profile.staffId)
      .order("local_date", { ascending: false })
      .limit(31),
    client
      .from("leave_requests")
      .select("id,starts_on,ends_on,state,reason")
      .eq("tenant_id", tenantId)
      .eq("staff_id", profile.staffId)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(20),
    client
      .from("payroll_items")
      .select("id,net_paisa,payment_state")
      .eq("tenant_id", tenantId)
      .eq("staff_id", profile.staffId)
      .order("created_at", { ascending: false })
      .limit(12)
  ]);
  check(attendanceResponse.error, "self_attendance");
  check(leaveResponse.error, "self_leave");
  check(payrollResponse.error, "self_payroll");
  const attendance = z.array(selfAttendanceSchema).parse(attendanceResponse.data);
  const leave = z.array(selfLeaveSchema).parse(leaveResponse.data);
  const payroll = z.array(selfPayrollSchema).parse(payrollResponse.data);
  const records: OperationsRecord[] = [
    ...attendance.map((row) => ({
      id: row.id,
      title: row.local_date,
      description: "My attendance day",
      status: row.status,
      tone: statusTone(row.status),
      metadata: [
        { label: "First in", value: row.first_check_in ?? "Not recorded" },
        { label: "Last out", value: row.last_check_out ?? "Not recorded" },
        { label: "Visibility", value: "Only me and authorized managers" }
      ]
    })),
    ...leave.map((row) => ({
      id: row.id,
      title: `${row.starts_on} to ${row.ends_on}`,
      description: row.reason,
      status: row.state,
      tone: statusTone(row.state),
      metadata: [
        { label: "Request", value: "Leave" },
        { label: "Decision", value: row.state },
        { label: "Visibility", value: "Own record" }
      ]
    })),
    ...payroll.map((row) => ({
      id: row.id,
      title: formatPkr(row.net_paisa),
      description: "My payroll item",
      status: row.payment_state,
      tone: statusTone(row.payment_state),
      metadata: [
        { label: "Net", value: formatPkr(row.net_paisa) },
        { label: "Payment", value: row.payment_state },
        { label: "Visibility", value: "Own record" }
      ]
    }))
  ];
  return {
    metrics: [
      {
        label: "Attendance days",
        value: String(attendance.length),
        detail: "Latest visible period",
        tone: "neutral"
      },
      {
        label: "Open requests",
        value: String(
          leave.filter((row) => ["submitted", "needs_information"].includes(row.state)).length
        ),
        detail: "Awaiting a decision",
        tone: "warning"
      },
      {
        label: "Payslips",
        value: String(payroll.length),
        detail: "Your own payroll only",
        tone: "positive"
      }
    ],
    records,
    updatedAt: new Date().toISOString()
  };
}

export async function submitMissingPunchCorrection(
  client: SupabaseClient,
  input: {
    tenantId: string;
    attendanceDayId: string;
    occurredAt: string;
    reason: string;
    kind: "add_check_in" | "add_check_out";
  }
): Promise<void> {
  const { data, error } = await client
    .from("attendance_days")
    .select("staff_id")
    .eq("tenant_id", input.tenantId)
    .eq("id", input.attendanceDayId)
    .single();
  check(error, "correction_day_lookup");
  const day = z.object({ staff_id: z.string() }).parse(data);
  const response = await client.from("attendance_corrections").insert({
    tenant_id: input.tenantId,
    attendance_day_id: input.attendanceDayId,
    staff_id: day.staff_id,
    correction_kind: input.kind,
    requested_value: { occurredAt: input.occurredAt },
    reason: input.reason,
    state: "submitted"
  });
  check(response.error, "correction_submit");
}

export async function submitAttendanceCapture(
  client: SupabaseClient,
  input: {
    tenantId: string;
    branchId: string;
    staffId: string;
    eventType: "check_in" | "check_out";
    occurredAt: string;
    idempotencyKey: string;
    source: "manual" | "offline_sync";
    offlineCreatedAt?: string;
  }
): Promise<void> {
  const { error } = await client.rpc("submit_attendance_event", {
    p_tenant_id: input.tenantId,
    p_branch_id: input.branchId,
    p_staff_id: input.staffId,
    p_event_type: input.eventType,
    p_occurred_at: input.occurredAt,
    p_source: input.source,
    p_idempotency_key: input.idempotencyKey,
    p_offline_created_at: input.offlineCreatedAt ?? null
  });
  check(error, "attendance_capture");
}

export async function generatePayrollDraft(
  client: SupabaseClient,
  tenantId: string,
  periodId: string
): Promise<void> {
  const { error } = await client.rpc("generate_payroll_draft", {
    p_tenant_id: tenantId,
    p_period_id: periodId
  });
  check(error, "generate_payroll");
}

export async function generateLatestPayrollDraft(
  client: SupabaseClient,
  tenantId: string
): Promise<void> {
  const { data, error } = await client
    .from("payroll_periods")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("state", "open")
    .order("starts_on", { ascending: false })
    .limit(1)
    .single();
  check(error, "payroll_period_lookup");
  const period = z.object({ id: z.string() }).parse(data);
  await generatePayrollDraft(client, tenantId, period.id);
}

export async function reviewAttentionItem(
  client: SupabaseClient,
  input: {
    tenantId: string;
    itemId: string;
    decision: "approved" | "rejected" | "needs_information";
    note: string;
  }
): Promise<void> {
  const { data, error } = await client
    .from("attention_inbox")
    .select("priority_kind")
    .eq("tenant_id", input.tenantId)
    .eq("id", input.itemId)
    .single();
  check(error, "attention_lookup");
  const row = z.object({ priority_kind: z.string() }).parse(data);
  if (row.priority_kind === "correction_request") {
    const response = await client.rpc("review_attendance_correction", {
      p_correction_id: input.itemId,
      p_decision: input.decision,
      p_note: input.note
    });
    check(response.error, "correction_review");
    return;
  }
  if (row.priority_kind === "leave_begins_today") {
    const response = await client.rpc("review_leave_request", {
      p_leave_request_id: input.itemId,
      p_decision: input.decision,
      p_note: input.note
    });
    check(response.error, "leave_review");
    return;
  }
  const nextState = input.decision === "needs_information" ? "awaiting_staff" : "resolved";
  const response = await client
    .from("attendance_exceptions")
    .update({
      state: nextState,
      resolution_code: input.decision,
      resolved_at: nextState === "resolved" ? new Date().toISOString() : null
    })
    .eq("tenant_id", input.tenantId)
    .eq("id", input.itemId);
  check(response.error, "exception_review");
}

export async function requestReportExport(
  client: SupabaseClient,
  tenantId: string,
  reportKey: ReportExportKey,
  format: "csv",
  runtime: EdgeFunctionRuntimeConfig,
  filters: ReportExportFilters = {}
): Promise<ReportExportResult> {
  const response = await invokeAuthenticatedEdgeFunction(client, runtime, "export-report", {
    tenantId,
    reportKey,
    format,
    filters
  });
  return reportExportResponseSchema.parse(response).export;
}

const reportExportResultSchema = z.object({
  id: z.string(),
  state: z.literal("ready"),
  downloadUrl: z.url(),
  expiresAt: z.string(),
  filename: z.string(),
  rowCount: z.number().int().nonnegative(),
  format: z.literal("csv")
});

const reportExportResponseSchema = z.object({ export: reportExportResultSchema });

export type ReportExportResult = z.infer<typeof reportExportResultSchema>;

export type ReportExportKey =
  | "daily_attendance"
  | "monthly_attendance"
  | "late_departure"
  | "absence"
  | "missing_punch"
  | "leave"
  | "payroll_summary"
  | "payroll_detail"
  | "adjustment_ledger"
  | "payment_status"
  | "contract_history"
  | "audit";

export type ReportExportFilters = {
  branchId?: string;
  dateFrom?: string;
  dateTo?: string;
};

const notificationSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  action_url: z.string().nullable(),
  created_at: z.string()
});

export type InboxNotification = z.infer<typeof notificationSchema>;

export async function fetchUnreadNotifications(
  client: SupabaseClient,
  tenantId: string
): Promise<InboxNotification[]> {
  const { data, error } = await client
    .from("notifications")
    .select("id,title,body,action_url,created_at")
    .eq("tenant_id", tenantId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(10);
  check(error, "notification_inbox");
  return z.array(notificationSchema).parse(data);
}

export async function markNotificationRead(
  client: SupabaseClient,
  tenantId: string,
  notificationId: string
): Promise<void> {
  const { data, error } = await client
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("tenant_id", tenantId)
    .eq("id", notificationId)
    .select("id")
    .maybeSingle();
  check(error, "notification_read");
  if (!data) throw new Error("notification_read:not_found");
}
