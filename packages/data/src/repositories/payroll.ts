import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

function check(error: { code?: string; message?: string } | null, operation: string): void {
  if (error) {
    throw new Error(
      `${operation}:${error.code ?? "query_failed"}:${error.message ?? "request_failed"}`
    );
  }
}

export type PayrollRunState =
  "draft" | "review" | "approved" | "locked" | "partially_paid" | "paid" | "reversed";

export type PayrollAdjustmentDecision = "approved" | "rejected";
export type PayrollPaymentMethod = "bank_transfer" | "cash" | "cheque" | "wallet";

export type PayrollWorkspace = {
  run: {
    id: string;
    state: PayrollRunState;
    isStale: boolean;
    label: string;
    startsOn: string;
    endsOn: string;
    grossPaisa: number;
    deductionsPaisa: number;
    netPaisa: number;
    staffCount: number;
    generatedAt: string;
  } | null;
  items: Array<{
    id: string;
    staffId: string;
    staffName: string;
    staffCode: string;
    grossPaisa: number;
    deductionsPaisa: number;
    netPaisa: number;
    warningCount: number;
  }>;
  adjustments: Array<{
    id: string;
    payrollItemId: string;
    staffId: string;
    staffName: string;
    kind: "earning" | "deduction";
    label: string;
    amountPaisa: number;
    state: string;
    explanation: string;
    decisionNote: string | null;
  }>;
  payments: Array<{
    id: string;
    payrollItemId: string;
    amountPaisa: number;
    method: PayrollPaymentMethod;
    paymentReference: string;
    paidAt: string;
    state: "recorded" | "verified" | "reversed";
  }>;
};

const runSchema = z.object({
  id: z.string(),
  state: z.enum(["draft", "review", "approved", "locked", "partially_paid", "paid", "reversed"]),
  is_stale: z.boolean(),
  totals: z.record(z.string(), z.unknown()),
  generated_at: z.string(),
  payroll_periods: z
    .object({ label: z.string(), starts_on: z.string(), ends_on: z.string() })
    .nullable()
});

const itemSchema = z.object({
  id: z.string(),
  staff_id: z.string(),
  gross_paisa: z.coerce.number(),
  deductions_paisa: z.coerce.number(),
  net_paisa: z.coerce.number(),
  warning_count: z.number().int(),
  staff: z.object({ full_name: z.string(), staff_code: z.string() }).nullable()
});

const adjustmentSchema = z.object({
  id: z.string(),
  payroll_item_id: z.string(),
  staff_id: z.string(),
  kind: z.enum(["earning", "deduction"]),
  label: z.string(),
  amount_paisa: z.coerce.number(),
  state: z.string(),
  explanation: z.string(),
  decision_note: z.string().nullable(),
  staff: z.object({ full_name: z.string() }).nullable()
});

const paymentSchema = z.object({
  id: z.string(),
  payroll_item_id: z.string(),
  amount_paisa: z.coerce.number(),
  method: z.enum(["bank_transfer", "cash", "cheque", "wallet"]),
  payment_reference: z.string(),
  paid_at: z.string(),
  state: z.enum(["recorded", "verified", "reversed"])
});

function numericTotal(value: Record<string, unknown>, key: string): number {
  const candidate = value[key];
  return typeof candidate === "number" && Number.isFinite(candidate) ? candidate : 0;
}

export async function fetchPayrollWorkspace(
  client: SupabaseClient,
  tenantId: string,
  runId?: string
): Promise<PayrollWorkspace> {
  let runQuery = client
    .from("payroll_runs")
    .select("id,state,is_stale,totals,generated_at,payroll_periods(label,starts_on,ends_on)")
    .eq("tenant_id", tenantId);
  runQuery = runId
    ? runQuery.eq("id", runId)
    : runQuery.order("generated_at", { ascending: false }).limit(1);
  const runResponse = await runQuery.maybeSingle();
  check(runResponse.error, "payroll_workspace_run");
  if (!runResponse.data) return { run: null, items: [], adjustments: [], payments: [] };
  const run = runSchema.parse(runResponse.data);

  const [itemResponse, adjustmentResponse, paymentResponse] = await Promise.all([
    client
      .from("payroll_items")
      .select(
        "id,staff_id,gross_paisa,deductions_paisa,net_paisa,warning_count,staff(full_name,staff_code)"
      )
      .eq("tenant_id", tenantId)
      .eq("payroll_run_id", run.id)
      .order("created_at"),
    client
      .from("payroll_adjustments")
      .select(
        "id,payroll_item_id,staff_id,kind,label,amount_paisa,state,explanation,decision_note,staff(full_name)"
      )
      .eq("tenant_id", tenantId)
      .eq("payroll_run_id", run.id)
      .order("created_at"),
    client
      .from("payment_records")
      .select("id,payroll_item_id,amount_paisa,method,payment_reference,paid_at,state")
      .eq("tenant_id", tenantId)
      .eq("payroll_run_id", run.id)
      .order("paid_at", { ascending: false })
  ]);
  check(itemResponse.error, "payroll_workspace_items");
  check(adjustmentResponse.error, "payroll_workspace_adjustments");
  check(paymentResponse.error, "payroll_workspace_payments");
  const items = z.array(itemSchema).parse(itemResponse.data);
  const adjustments = z.array(adjustmentSchema).parse(adjustmentResponse.data);
  const payments = z.array(paymentSchema).parse(paymentResponse.data);

  return {
    run: {
      id: run.id,
      state: run.state,
      isStale: run.is_stale,
      label: run.payroll_periods?.label ?? "Payroll run",
      startsOn: run.payroll_periods?.starts_on ?? "",
      endsOn: run.payroll_periods?.ends_on ?? "",
      grossPaisa: numericTotal(run.totals, "grossPaisa"),
      deductionsPaisa: numericTotal(run.totals, "deductionsPaisa"),
      netPaisa: numericTotal(run.totals, "netPaisa"),
      staffCount: numericTotal(run.totals, "staffCount"),
      generatedAt: run.generated_at
    },
    items: items.map((item) => ({
      id: item.id,
      staffId: item.staff_id,
      staffName: item.staff?.full_name ?? "Staff member",
      staffCode: item.staff?.staff_code ?? "",
      grossPaisa: item.gross_paisa,
      deductionsPaisa: item.deductions_paisa,
      netPaisa: item.net_paisa,
      warningCount: item.warning_count
    })),
    adjustments: adjustments.map((adjustment) => ({
      id: adjustment.id,
      payrollItemId: adjustment.payroll_item_id,
      staffId: adjustment.staff_id,
      staffName: adjustment.staff?.full_name ?? "Staff member",
      kind: adjustment.kind,
      label: adjustment.label,
      amountPaisa: adjustment.amount_paisa,
      state: adjustment.state,
      explanation: adjustment.explanation,
      decisionNote: adjustment.decision_note
    })),
    payments: payments.map((payment) => ({
      id: payment.id,
      payrollItemId: payment.payroll_item_id,
      amountPaisa: payment.amount_paisa,
      method: payment.method,
      paymentReference: payment.payment_reference,
      paidAt: payment.paid_at,
      state: payment.state
    }))
  };
}

export async function decidePayrollAdjustment(
  client: SupabaseClient,
  input: { adjustmentId: string; decision: PayrollAdjustmentDecision; note: string }
): Promise<void> {
  const { error } = await client.rpc("decide_payroll_adjustment", {
    p_adjustment_id: input.adjustmentId,
    p_decision: input.decision,
    p_note: input.note
  });
  check(error, "payroll_adjustment_decision");
}

export async function transitionPayrollRun(
  client: SupabaseClient,
  input: { runId: string; targetState: PayrollRunState; note: string }
): Promise<void> {
  const { error } = await client.rpc("transition_payroll_run", {
    p_run_id: input.runId,
    p_target_state: input.targetState,
    p_note: input.note
  });
  check(error, "payroll_run_transition");
}

export async function recordPayrollPayment(
  client: SupabaseClient,
  input: {
    runId: string;
    paymentReference: string;
    paidAt: string;
    method: PayrollPaymentMethod;
    note: string;
  }
): Promise<void> {
  const { error } = await client.rpc("record_payroll_payment", {
    p_run_id: input.runId,
    p_payment_reference: input.paymentReference,
    p_paid_at: input.paidAt,
    p_method: input.method,
    p_note: input.note
  });
  check(error, "payroll_payment_record");
}
