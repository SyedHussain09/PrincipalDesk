import { useState } from "react";
import { Check, CircleDollarSign, Landmark, LockKeyhole, ReceiptText } from "lucide-react";
import { Button, StatusBadge } from "@nizamhq/ui";

export type PayrollRunState =
  "draft" | "review" | "approved" | "locked" | "partially_paid" | "paid" | "reversed";

export type PayrollControlRun = {
  id: string;
  label: string;
  period: string;
  state: PayrollRunState;
  isStale: boolean;
  grossPaisa: number;
  deductionsPaisa: number;
  netPaisa: number;
  staffCount: number;
};

export type PayrollControlAdjustment = {
  id: string;
  label: string;
  kind: "earning" | "deduction";
  amountPaisa: number;
  state: string;
  explanation: string;
};

export type PayrollPaymentEvidence = {
  id: string;
  amountPaisa: number;
  method: string;
  reference: string;
  paidAt: string;
  state: string;
};

export type PayrollControlData = {
  run: PayrollControlRun | null;
  adjustments: PayrollControlAdjustment[];
  payments: PayrollPaymentEvidence[];
};

export type PayrollPaymentValues = {
  paymentReference: string;
  paidAt: string;
  method: "bank_transfer" | "cash" | "cheque" | "wallet";
  note: string;
};

function formatPkr(paisa: number) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0
  }).format(paisa / 100);
}

function toLocalDateTimeInput(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function nextState(state: PayrollRunState): PayrollRunState | null {
  if (state === "draft") return "review";
  if (state === "review") return "approved";
  if (state === "approved") return "locked";
  return null;
}

const transitionLabels: Partial<Record<PayrollRunState, string>> = {
  review: "Submit for review",
  approved: "Approve payroll",
  locked: "Lock payroll evidence"
};

export function PayrollControlPanel({
  busyAction,
  canApprove,
  canLock,
  canMarkPaid,
  canPrepare,
  data,
  onAdjustmentDecision,
  onRecordPayment,
  onTransition,
  view
}: {
  busyAction: string | null;
  canApprove: boolean;
  canLock: boolean;
  canMarkPaid: boolean;
  canPrepare: boolean;
  data: PayrollControlData;
  onAdjustmentDecision: (adjustmentId: string, decision: "approved" | "rejected") => void;
  onRecordPayment: (runId: string, values: PayrollPaymentValues) => void;
  onTransition: (runId: string, targetState: PayrollRunState) => void;
  view: string | null;
}) {
  const [paymentReference, setPaymentReference] = useState("");
  const [paidAt, setPaidAt] = useState(() => toLocalDateTimeInput(new Date()));
  const [maxPaidAt] = useState(() => toLocalDateTimeInput(new Date(Date.now() + 300_000)));
  const [method, setMethod] = useState<PayrollPaymentValues["method"]>("bank_transfer");
  const [paymentNote, setPaymentNote] = useState("");
  const { run } = data;

  if (!run) {
    return (
      <section className="module-workspace payroll-control" aria-labelledby="payroll-control-title">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <Landmark size={19} aria-hidden="true" />
          </span>
          <div>
            <span className="eyebrow">Payroll control</span>
            <h2 id="payroll-control-title">No payroll run yet</h2>
            <p>Generate a draft after staff contracts and the pay period are ready.</p>
          </div>
        </div>
      </section>
    );
  }

  const target = nextState(run.state);
  const proposedCount = data.adjustments.filter((item) => item.state === "proposed").length;
  const canTransition =
    target === "review"
      ? canPrepare
      : target === "approved"
        ? canApprove
        : target === "locked"
          ? canLock
          : false;
  const transitionBlocked = run.isStale || (target === "approved" && proposedCount > 0);

  return (
    <section className="module-workspace payroll-control" aria-labelledby="payroll-control-title">
      <div className="module-workspace__heading">
        <span className="icon-frame">
          <Landmark size={19} aria-hidden="true" />
        </span>
        <div>
          <span className="eyebrow">Persisted payroll workflow</span>
          <h2 id="payroll-control-title">{run.label}</h2>
          <p>
            {run.period} · {run.staffCount} staff calculation snapshots
          </p>
        </div>
        <StatusBadge tone={run.isStale ? "danger" : run.state === "paid" ? "positive" : "info"}>
          {run.isStale ? "stale" : run.state.replaceAll("_", " ")}
        </StatusBadge>
      </div>

      <div className="payroll-control__totals">
        <div>
          <span>Gross</span>
          <strong>{formatPkr(run.grossPaisa)}</strong>
        </div>
        <div>
          <span>Deductions</span>
          <strong>{formatPkr(run.deductionsPaisa)}</strong>
        </div>
        <div>
          <span>Net payroll</span>
          <strong>{formatPkr(run.netPaisa)}</strong>
        </div>
      </div>

      {view === "adjustments" ? (
        <div className="payroll-adjustments">
          <div className="payroll-section-heading">
            <div>
              <span className="eyebrow">Adjustment decisions</span>
              <h3>Review every proposal before approval</h3>
              {run.state !== "review" ? (
                <p>Adjustment decisions unlock only while the payroll run is in review.</p>
              ) : !canApprove ? (
                <p>Your role can read proposals but cannot approve or reject them.</p>
              ) : null}
            </div>
            <StatusBadge tone={proposedCount > 0 ? "warning" : "positive"}>
              {proposedCount} proposed
            </StatusBadge>
          </div>
          {data.adjustments.length === 0 ? (
            <p className="payroll-control__empty">
              No adjustment proposal is attached to this run.
            </p>
          ) : (
            data.adjustments.map((adjustment) => (
              <article key={adjustment.id}>
                <CircleDollarSign size={18} aria-hidden="true" />
                <div>
                  <strong>{adjustment.label}</strong>
                  <p>{adjustment.explanation}</p>
                </div>
                <span className="payroll-adjustment__amount">
                  {adjustment.kind === "deduction" ? "−" : "+"}
                  {formatPkr(adjustment.amountPaisa)}
                </span>
                <StatusBadge
                  tone={
                    adjustment.state === "approved"
                      ? "positive"
                      : adjustment.state === "rejected"
                        ? "neutral"
                        : "warning"
                  }
                >
                  {adjustment.state}
                </StatusBadge>
                {adjustment.state === "proposed" && run.state === "review" ? (
                  <div className="payroll-adjustment__actions">
                    <Button
                      disabled={busyAction !== null || !canApprove}
                      onClick={() => onAdjustmentDecision(adjustment.id, "approved")}
                      size="compact"
                    >
                      <Check size={15} aria-hidden="true" /> Approve
                    </Button>
                    <Button
                      disabled={busyAction !== null || !canApprove}
                      onClick={() => onAdjustmentDecision(adjustment.id, "rejected")}
                      size="compact"
                      variant="secondary"
                    >
                      Reject
                    </Button>
                  </div>
                ) : null}
              </article>
            ))
          )}
        </div>
      ) : view === "payments" ? (
        <div className="payroll-payments">
          <div className="payroll-section-heading">
            <div>
              <span className="eyebrow">Payment evidence</span>
              <h3>Recorded settlement references</h3>
            </div>
            <StatusBadge tone={data.payments.length > 0 ? "positive" : "info"}>
              {data.payments.length} records
            </StatusBadge>
          </div>
          {(run.state === "locked" || run.state === "partially_paid") && canMarkPaid ? (
            <form
              className="payroll-payment-form"
              onSubmit={(event) => {
                event.preventDefault();
                const paidAtDate = new Date(paidAt);
                if (
                  paymentReference.trim().length >= 2 &&
                  paymentNote.trim().length >= 3 &&
                  !Number.isNaN(paidAtDate.getTime())
                ) {
                  onRecordPayment(run.id, {
                    paymentReference: paymentReference.trim(),
                    paidAt: paidAtDate.toISOString(),
                    method,
                    note: paymentNote.trim()
                  });
                }
              }}
            >
              <div className="payroll-payment-form__intro">
                <strong>Record full-run payment evidence</strong>
                <p>
                  Use one bank or cash settlement reference. The server records the remaining net
                  amount for every item and moves the run to paid only after evidence is complete.
                </p>
              </div>
              <label>
                Payment reference
                <input
                  minLength={2}
                  onChange={(event) => setPaymentReference(event.target.value)}
                  placeholder="Bank batch or voucher reference"
                  required
                  value={paymentReference}
                />
              </label>
              <label>
                Paid at
                <input
                  max={maxPaidAt}
                  onChange={(event) => setPaidAt(event.target.value)}
                  required
                  type="datetime-local"
                  value={paidAt}
                />
              </label>
              <label>
                Method
                <select
                  onChange={(event) =>
                    setMethod(event.target.value as PayrollPaymentValues["method"])
                  }
                  value={method}
                >
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                  <option value="wallet">Wallet</option>
                </select>
              </label>
              <label className="payroll-payment-form__note">
                Evidence note
                <textarea
                  minLength={3}
                  onChange={(event) => setPaymentNote(event.target.value)}
                  placeholder="Who verified this settlement and where the source evidence is kept"
                  required
                  rows={2}
                  value={paymentNote}
                />
              </label>
              <Button
                disabled={
                  busyAction !== null ||
                  paymentReference.trim().length < 2 ||
                  paymentNote.trim().length < 3 ||
                  paidAt.length === 0
                }
                type="submit"
              >
                <ReceiptText size={16} aria-hidden="true" />
                {busyAction === "payment" ? "Recording…" : "Record payment evidence"}
              </Button>
            </form>
          ) : run.state === "locked" || run.state === "partially_paid" ? (
            <p className="payroll-control__empty">
              Your role can view payment evidence but cannot record a settlement.
            </p>
          ) : null}
          {data.payments.length === 0 ? (
            <p className="payroll-control__empty">
              No payment evidence has been recorded for this run. PrincipalDesk does not move money.
            </p>
          ) : (
            data.payments.map((payment) => (
              <article key={payment.id}>
                <ReceiptText size={18} aria-hidden="true" />
                <div>
                  <strong>{formatPkr(payment.amountPaisa)}</strong>
                  <p>
                    {payment.method.replaceAll("_", " ")} ·{" "}
                    {new Date(payment.paidAt).toLocaleString()}
                  </p>
                </div>
                <span>{payment.reference}</span>
                <StatusBadge tone={payment.state === "verified" ? "positive" : "info"}>
                  {payment.state}
                </StatusBadge>
              </article>
            ))
          )}
        </div>
      ) : (
        <div className="payroll-workflow">
          <div className="payroll-workflow__steps" aria-label="Payroll approval progress">
            {(["draft", "review", "approved", "locked"] as const).map((state, index) => {
              const order = ["draft", "review", "approved", "locked", "partially_paid", "paid"];
              const complete = order.indexOf(run.state) >= order.indexOf(state);
              return (
                <span className={complete ? "is-complete" : ""} key={state}>
                  <i>{complete ? <Check size={13} aria-hidden="true" /> : index + 1}</i>
                  {state === "review"
                    ? "Review"
                    : state === "draft"
                      ? "Draft"
                      : state === "approved"
                        ? "Approved"
                        : "Locked"}
                </span>
              );
            })}
          </div>
          <div className="payroll-workflow__action">
            {target ? (
              <>
                <div>
                  <strong>{transitionLabels[target]}</strong>
                  <p>
                    {!canTransition
                      ? `Your role can view this run but cannot ${target === "review" ? "submit it for review" : target === "approved" ? "approve payroll" : "lock payroll evidence"}.`
                      : transitionBlocked
                        ? run.isStale
                          ? "Regenerate this stale run before approval or locking."
                          : "Decide every proposed adjustment before approving payroll."
                        : "This action is capability-checked and recorded in payroll approval history."}
                  </p>
                </div>
                <Button
                  disabled={busyAction !== null || transitionBlocked || !canTransition}
                  onClick={() => onTransition(run.id, target)}
                >
                  {target === "locked" ? (
                    <LockKeyhole size={16} aria-hidden="true" />
                  ) : (
                    <Check size={16} aria-hidden="true" />
                  )}
                  {busyAction === `transition:${target}` ? "Saving…" : transitionLabels[target]}
                </Button>
              </>
            ) : (
              <div>
                <strong>Forward approval steps complete</strong>
                <p>Payment evidence and any later reversal remain separate auditable records.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
