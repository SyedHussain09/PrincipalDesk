import { describe, expect, it } from "vitest";
import {
  assertPayrollTransition,
  calculateDailyRatePaisa,
  calculatePayroll,
  getPriorityPosition,
  rankAttentionItems
} from "../src";
import type { AttentionItem } from "../src";

describe("attention ranking", () => {
  it("uses the documented deterministic order", () => {
    const items: AttentionItem[] = [
      {
        id: "b",
        kind: "missing_check_in",
        title: "Missing",
        explanation: "Shift started.",
        staffName: "Sara",
        localDate: "2026-07-30",
        state: "open",
        payrollImpacting: false
      },
      {
        id: "a",
        kind: "payroll_blocking",
        title: "Blocking",
        explanation: "Payroll cannot close.",
        staffName: "Imran",
        localDate: "2026-07-30",
        state: "open",
        payrollImpacting: true
      }
    ];

    expect(rankAttentionItems(items).map((item) => item.id)).toEqual(["a", "b"]);
    expect(getPriorityPosition("informational")).toBe(7);
  });
});

describe("payroll controls", () => {
  it("uses integer paisa and policy-specific divisors", () => {
    expect(
      calculateDailyRatePaisa(130_000_00, {
        divisorMethod: "working_days",
        divisor: 26,
        rounding: "nearest_paisa"
      })
    ).toBe(500_000);
  });

  it("calculates an explainable net amount", () => {
    const result = calculatePayroll(
      100_000_00,
      [
        {
          key: "transport",
          label: "Transport allowance",
          amountPaisa: 5_000_00,
          source: "salary_component",
          explanation: "Fixed component active for the period."
        },
        {
          key: "unpaid_leave",
          label: "Unpaid leave",
          amountPaisa: -4_000_00,
          source: "attendance",
          explanation: "One approved unpaid leave day under Payroll Policy v3."
        }
      ],
      { divisorMethod: "fixed", divisor: 25, rounding: "nearest_rupee" }
    );

    expect(result.net.amountPaisa).toBe(101_000_00);
    expect(result.components).toHaveLength(3);
  });

  it("blocks unsafe payroll transitions", () => {
    expect(() => assertPayrollTransition("locked", "draft")).toThrow();
    expect(() => assertPayrollTransition("review", "approved")).not.toThrow();
  });
});
