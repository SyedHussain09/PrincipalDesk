import type { Money, PayrollState } from "./types";

export type PayrollPolicy = {
  divisorMethod: "calendar_days" | "working_days" | "fixed";
  divisor: number;
  rounding: "nearest_paisa" | "nearest_rupee" | "floor_rupee" | "ceil_rupee";
};

export type PayrollComponent = {
  key: string;
  label: string;
  amountPaisa: number;
  source: "contract" | "salary_component" | "attendance" | "manual";
  explanation: string;
};

export type PayrollCalculation = {
  gross: Money;
  adjustments: Money;
  net: Money;
  components: PayrollComponent[];
};

const allowedTransitions: Record<PayrollState, readonly PayrollState[]> = {
  draft: ["review"],
  review: ["draft", "approved"],
  approved: ["review", "locked"],
  locked: ["partially_paid", "paid", "reversed"],
  partially_paid: ["paid", "reversed"],
  paid: ["reversed"],
  reversed: []
};

export function canTransitionPayroll(from: PayrollState, to: PayrollState): boolean {
  return allowedTransitions[from].includes(to);
}

export function assertPayrollTransition(from: PayrollState, to: PayrollState): void {
  if (!canTransitionPayroll(from, to)) {
    throw new Error(`Payroll transition ${from} -> ${to} is not permitted.`);
  }
}

export function calculateDailyRatePaisa(baseMonthlyPaisa: number, policy: PayrollPolicy): number {
  if (!Number.isSafeInteger(baseMonthlyPaisa) || baseMonthlyPaisa < 0) {
    throw new Error("Base monthly salary must be a non-negative integer number of paisa.");
  }
  if (!Number.isInteger(policy.divisor) || policy.divisor <= 0) {
    throw new Error("Payroll divisor must be a positive integer.");
  }
  return Math.round(baseMonthlyPaisa / policy.divisor);
}

function applyRounding(amountPaisa: number, method: PayrollPolicy["rounding"]): number {
  if (method === "nearest_paisa") return Math.round(amountPaisa);
  const amountRupees = amountPaisa / 100;
  if (method === "nearest_rupee") return Math.round(amountRupees) * 100;
  if (method === "floor_rupee") return Math.floor(amountRupees) * 100;
  return Math.ceil(amountRupees) * 100;
}

export function calculatePayroll(
  baseMonthlyPaisa: number,
  additionalComponents: readonly PayrollComponent[],
  policy: PayrollPolicy
): PayrollCalculation {
  const base: PayrollComponent = {
    key: "base_salary",
    label: "Base salary",
    amountPaisa: baseMonthlyPaisa,
    source: "contract",
    explanation: "Base salary from the effective employment contract."
  };
  const components = [base, ...additionalComponents];
  const grossPaisa = components
    .filter((component) => component.amountPaisa > 0)
    .reduce((total, component) => total + component.amountPaisa, 0);
  const adjustmentPaisa = components
    .filter((component) => component.amountPaisa < 0)
    .reduce((total, component) => total + component.amountPaisa, 0);
  const netPaisa = applyRounding(grossPaisa + adjustmentPaisa, policy.rounding);

  return {
    gross: { amountPaisa: grossPaisa, currency: "PKR" },
    adjustments: { amountPaisa: adjustmentPaisa, currency: "PKR" },
    net: { amountPaisa: netPaisa, currency: "PKR" },
    components
  };
}

export function calculateProratedBasePaisa(
  monthlyBasePaisa: number,
  eligibleDays: number,
  divisor: number
): number {
  if (![monthlyBasePaisa, eligibleDays, divisor].every(Number.isSafeInteger)) {
    throw new Error("Proration inputs must be integer values.");
  }
  if (monthlyBasePaisa < 0 || eligibleDays < 0 || divisor <= 0 || eligibleDays > divisor) {
    throw new Error("Proration inputs are outside the supported range.");
  }
  return Math.round((monthlyBasePaisa * eligibleDays) / divisor);
}

export function calculatePercentageComponentPaisa(basePaisa: number, basisPoints: number): number {
  if (!Number.isSafeInteger(basePaisa) || !Number.isInteger(basisPoints)) {
    throw new Error("Percentage component inputs must be integer values.");
  }
  if (basePaisa < 0 || basisPoints < 0 || basisPoints > 100_000) {
    throw new Error("Percentage component inputs are outside the supported range.");
  }
  return Math.round((basePaisa * basisPoints) / 10_000);
}
