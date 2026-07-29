import { rankAttentionItems } from "@nizamhq/domain";
import {
  attendanceStatusSchema,
  type AttentionItem,
  type StaffTodayStatus,
  type TodaySummary
} from "@nizamhq/domain";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { TodayWorkspace } from "../types";

const todaySummaryRowSchema = z.object({
  local_date: z.string(),
  expected_count: z.number().int().nonnegative(),
  present_count: z.number().int().nonnegative(),
  late_count: z.number().int().nonnegative(),
  absent_count: z.number().int().nonnegative(),
  leave_count: z.number().int().nonnegative(),
  missing_check_in_count: z.number().int().nonnegative(),
  missing_check_out_count: z.number().int().nonnegative(),
  pending_leave_count: z.number().int().nonnegative(),
  open_correction_count: z.number().int().nonnegative(),
  offline_pending_count: z.number().int().nonnegative(),
  payroll_blocking_count: z.number().int().nonnegative(),
  refreshed_at: z.string()
});

const staffStatusRowSchema = z.object({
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

const attentionRowSchema = z.object({
  id: z.string(),
  priority_kind: z.enum([
    "payroll_blocking",
    "missing_check_in",
    "missing_check_out",
    "leave_begins_today",
    "correction_request",
    "device_import_failure",
    "informational"
  ]),
  title: z.string(),
  priority_explanation: z.string(),
  staff_name: z.string().nullable(),
  local_date: z.string(),
  state: z.enum(["open", "awaiting_staff", "awaiting_manager", "resolved"]),
  payroll_impacting: z.boolean()
});

const payrollRowSchema = z.object({
  period_id: z.string(),
  label: z.string(),
  state: z.enum(["not_started", "draft", "review", "approved", "locked", "paid"]),
  resolved_days: z.number().int().nonnegative(),
  total_days: z.number().int().nonnegative(),
  blocking_cases: z.number().int().nonnegative(),
  is_stale: z.boolean()
});

export async function fetchTodayWorkspace(
  supabase: SupabaseClient,
  tenantId: string,
  branchId: string,
  localDate: string
): Promise<TodayWorkspace> {
  const [summaryResponse, staffResponse, attentionResponse, payrollResponse] = await Promise.all([
    supabase
      .from("today_summaries")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("branch_id", branchId)
      .eq("local_date", localDate)
      .single(),
    supabase
      .from("current_staff_status")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("branch_id", branchId)
      .order("full_name")
      .limit(100),
    supabase
      .from("attention_inbox")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("branch_id", branchId)
      .neq("state", "resolved")
      .limit(50),
    supabase
      .from("payroll_readiness")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("branch_id", branchId)
      .order("period_start", { ascending: false })
      .limit(1)
      .single()
  ]);

  for (const response of [summaryResponse, staffResponse, attentionResponse, payrollResponse]) {
    if (response.error) {
      throw new Error(`today_workspace:${response.error.code ?? "query_failed"}`);
    }
  }

  const summaryRow = todaySummaryRowSchema.parse(summaryResponse.data);
  const summary: TodaySummary = {
    localDate: summaryRow.local_date,
    expected: summaryRow.expected_count,
    present: summaryRow.present_count,
    late: summaryRow.late_count,
    absent: summaryRow.absent_count,
    onLeave: summaryRow.leave_count,
    missingCheckIn: summaryRow.missing_check_in_count,
    missingCheckOut: summaryRow.missing_check_out_count,
    pendingLeave: summaryRow.pending_leave_count,
    openCorrections: summaryRow.open_correction_count,
    offlinePending: summaryRow.offline_pending_count,
    payrollBlocking: summaryRow.payroll_blocking_count,
    lastUpdatedAt: summaryRow.refreshed_at
  };

  const staff: StaffTodayStatus[] = z
    .array(staffStatusRowSchema)
    .parse(staffResponse.data)
    .map((row) => ({
      id: row.staff_id,
      fullName: row.full_name,
      staffCode: row.staff_code,
      roleLabel: row.role_label,
      status: attendanceStatusSchema.parse(row.attendance_status),
      firstCheckIn: row.first_check_in,
      lastCheckOut: row.last_check_out,
      exceptionCount: row.exception_count,
      payrollImpacting: row.payroll_impact_state === "blocking"
    }));

  const attention: AttentionItem[] = z
    .array(attentionRowSchema)
    .parse(attentionResponse.data)
    .map((row) => ({
      id: row.id,
      kind: row.priority_kind,
      title: row.title,
      explanation: row.priority_explanation,
      staffName: row.staff_name,
      localDate: row.local_date,
      state: row.state,
      payrollImpacting: row.payroll_impacting
    }));

  const payrollRow = payrollRowSchema.parse(payrollResponse.data);
  return {
    summary,
    staff,
    attention: rankAttentionItems(attention),
    payroll: {
      periodId: payrollRow.period_id,
      label: payrollRow.label,
      state: payrollRow.state,
      resolvedDays: payrollRow.resolved_days,
      totalDays: payrollRow.total_days,
      blockingCases: payrollRow.blocking_cases,
      isStale: payrollRow.is_stale
    }
  };
}
