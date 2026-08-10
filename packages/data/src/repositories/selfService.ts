import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

function check(error: { code?: string; message?: string } | null, operation: string): void {
  if (error) {
    throw new Error(
      `${operation}:${error.code ?? "query_failed"}:${error.message ?? "request_failed"}`
    );
  }
}

const profileSchema = z.object({
  staffId: z.string(),
  fullName: z.string(),
  staffCode: z.string(),
  workEmail: z.string().nullable(),
  phone: z.string().nullable(),
  employmentStatus: z.string(),
  joinedOn: z.string(),
  branchId: z.string(),
  branchName: z.string(),
  designation: z.string(),
  tenantId: z.string(),
  tenantName: z.string(),
  locale: z.string(),
  timezone: z.string()
});

export type SelfServiceProfile = z.infer<typeof profileSchema>;

export async function fetchSelfServiceProfile(
  client: SupabaseClient,
  tenantId: string
): Promise<SelfServiceProfile> {
  const { data, error } = await client.rpc("get_self_service_profile", {
    p_tenant_id: tenantId
  });
  check(error, "self_service_profile");
  return profileSchema.parse(data);
}

export type SelfServiceRequest = {
  id: string;
  kind: "leave" | "attendance_correction";
  title: string;
  detail: string;
  state: string;
  startsOn: string;
  endsOn: string;
  createdAt: string;
  updatedAt: string;
};

const leaveRequestSchema = z.object({
  id: z.string(),
  starts_on: z.string(),
  ends_on: z.string(),
  requested_days: z.coerce.number(),
  reason: z.string(),
  state: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  leave_types: z.object({ name: z.string() }).nullable()
});

const correctionRequestSchema = z.object({
  id: z.string(),
  correction_kind: z.string(),
  reason: z.string(),
  state: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  attendance_days: z.object({ local_date: z.string() }).nullable()
});

export async function fetchSelfServiceRequests(
  client: SupabaseClient,
  tenantId: string
): Promise<SelfServiceRequest[]> {
  const profile = await fetchSelfServiceProfile(client, tenantId);
  const [leaveResponse, correctionResponse] = await Promise.all([
    client
      .from("leave_requests")
      .select(
        "id,starts_on,ends_on,requested_days,reason,state,created_at,updated_at,leave_types(name)"
      )
      .eq("tenant_id", tenantId)
      .eq("staff_id", profile.staffId)
      .is("archived_at", null)
      .order("created_at", { ascending: false }),
    client
      .from("attendance_corrections")
      .select("id,correction_kind,reason,state,created_at,updated_at,attendance_days(local_date)")
      .eq("tenant_id", tenantId)
      .eq("staff_id", profile.staffId)
      .order("created_at", { ascending: false })
  ]);
  check(leaveResponse.error, "self_service_leave_requests");
  check(correctionResponse.error, "self_service_correction_requests");

  const leave = z
    .array(leaveRequestSchema)
    .parse(leaveResponse.data)
    .map((request) => ({
      id: request.id,
      kind: "leave" as const,
      title: request.leave_types?.name ?? "Leave request",
      detail: `${request.requested_days} day${request.requested_days === 1 ? "" : "s"} | ${request.reason}`,
      state: request.state,
      startsOn: request.starts_on,
      endsOn: request.ends_on,
      createdAt: request.created_at,
      updatedAt: request.updated_at
    }));
  const corrections = z
    .array(correctionRequestSchema)
    .parse(correctionResponse.data)
    .map((request) => ({
      id: request.id,
      kind: "attendance_correction" as const,
      title:
        request.correction_kind === "add_check_in"
          ? "Missing check-in correction"
          : "Missing check-out correction",
      detail: request.reason,
      state: request.state,
      startsOn: request.attendance_days?.local_date ?? request.created_at.slice(0, 10),
      endsOn: request.attendance_days?.local_date ?? request.created_at.slice(0, 10),
      createdAt: request.created_at,
      updatedAt: request.updated_at
    }));

  return [...leave, ...corrections].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export type SelfServiceHistoryEntry = {
  id: string;
  localDate: string;
  status: string;
  firstCheckIn: string | null;
  lastCheckOut: string | null;
  workedMinutes: number;
  lateMinutes: number;
  updatedAt: string;
};

const historySchema = z.object({
  id: z.string(),
  local_date: z.string(),
  status: z.string(),
  first_check_in: z.string().nullable(),
  last_check_out: z.string().nullable(),
  worked_minutes: z.number().int(),
  late_minutes: z.number().int(),
  updated_at: z.string()
});

export async function fetchSelfServiceHistory(
  client: SupabaseClient,
  tenantId: string,
  limit = 90
): Promise<SelfServiceHistoryEntry[]> {
  const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 366));
  const profile = await fetchSelfServiceProfile(client, tenantId);
  const { data, error } = await client
    .from("attendance_days")
    .select(
      "id,local_date,status,first_check_in,last_check_out,worked_minutes,late_minutes,updated_at"
    )
    .eq("tenant_id", tenantId)
    .eq("staff_id", profile.staffId)
    .order("local_date", { ascending: false })
    .limit(safeLimit);
  check(error, "self_service_history");
  return z
    .array(historySchema)
    .parse(data)
    .map((row) => ({
      id: row.id,
      localDate: row.local_date,
      status: row.status,
      firstCheckIn: row.first_check_in,
      lastCheckOut: row.last_check_out,
      workedMinutes: row.worked_minutes,
      lateMinutes: row.late_minutes,
      updatedAt: row.updated_at
    }));
}

export type LeaveRequestOption = {
  id: string;
  name: string;
  isPaid: boolean;
  allowsHalfDay: boolean;
  requiresAttachment: boolean;
  annualAllowanceDays: number;
  availableDays: number | null;
};

export type LeaveRequestOptions = {
  staffId: string;
  year: number;
  leaveTypes: LeaveRequestOption[];
};

const leaveTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  is_paid: z.boolean(),
  allows_half_day: z.boolean(),
  requires_attachment: z.boolean(),
  annual_allowance_days: z.coerce.number()
});

const leaveBalanceSchema = z.object({
  leave_type_id: z.string(),
  opening_days: z.coerce.number(),
  accrued_days: z.coerce.number(),
  used_days: z.coerce.number(),
  adjustment_days: z.coerce.number()
});

const leaveCommitmentSchema = z.object({
  leave_type_id: z.string(),
  requested_days: z.coerce.number(),
  state: z.enum(["submitted", "needs_information", "approved"])
});

export async function fetchLeaveRequestOptions(
  client: SupabaseClient,
  tenantId: string
): Promise<LeaveRequestOptions> {
  const profile = await fetchSelfServiceProfile(client, tenantId);
  const year = new Date().getFullYear();
  const [typeResponse, balanceResponse, commitmentResponse] = await Promise.all([
    client
      .from("leave_types")
      .select("id,name,is_paid,allows_half_day,requires_attachment,annual_allowance_days")
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      .order("name"),
    client
      .from("leave_balances")
      .select("leave_type_id,opening_days,accrued_days,used_days,adjustment_days")
      .eq("tenant_id", tenantId)
      .eq("staff_id", profile.staffId)
      .eq("year", year),
    client
      .from("leave_requests")
      .select("leave_type_id,requested_days,state")
      .eq("tenant_id", tenantId)
      .eq("staff_id", profile.staffId)
      .gte("starts_on", `${year}-01-01`)
      .lte("starts_on", `${year}-12-31`)
      .in("state", ["submitted", "needs_information", "approved"])
      .is("archived_at", null)
  ]);
  check(typeResponse.error, "self_service_leave_types");
  check(balanceResponse.error, "self_service_leave_balances");
  check(commitmentResponse.error, "self_service_leave_commitments");
  const balances = new Map(
    z
      .array(leaveBalanceSchema)
      .parse(balanceResponse.data)
      .map((balance) => [balance.leave_type_id, balance])
  );
  const commitments = z.array(leaveCommitmentSchema).parse(commitmentResponse.data);
  return {
    staffId: profile.staffId,
    year,
    leaveTypes: z
      .array(leaveTypeSchema)
      .parse(typeResponse.data)
      .map((type) => {
        const balance = balances.get(type.id);
        const typeCommitments = commitments.filter((row) => row.leave_type_id === type.id);
        const pending = typeCommitments
          .filter((row) => row.state !== "approved")
          .reduce((total, row) => total + row.requested_days, 0);
        const approved = typeCommitments
          .filter((row) => row.state === "approved")
          .reduce((total, row) => total + row.requested_days, 0);
        const entitlement = balance
          ? balance.opening_days + balance.accrued_days + balance.adjustment_days
          : type.annual_allowance_days;
        const consumed = Math.max(balance?.used_days ?? 0, approved) + pending;
        return {
          id: type.id,
          name: type.name,
          isPaid: type.is_paid,
          allowsHalfDay: type.allows_half_day,
          requiresAttachment: type.requires_attachment,
          annualAllowanceDays: type.annual_allowance_days,
          availableDays: type.is_paid ? Math.max(0, entitlement - consumed) : null
        };
      })
  };
}

export async function submitLeaveRequest(
  client: SupabaseClient,
  input: {
    tenantId: string;
    leaveTypeId: string;
    startsOn: string;
    endsOn: string;
    dayFraction: 0.5 | 1;
    reason: string;
  }
): Promise<string> {
  const { data, error } = await client.rpc("submit_leave_request", {
    p_tenant_id: input.tenantId,
    p_leave_type_id: input.leaveTypeId,
    p_starts_on: input.startsOn,
    p_ends_on: input.endsOn,
    p_day_fraction: input.dayFraction,
    p_reason: input.reason
  });
  check(error, "leave_request_submit");
  return z.object({ id: z.string() }).parse(data).id;
}
