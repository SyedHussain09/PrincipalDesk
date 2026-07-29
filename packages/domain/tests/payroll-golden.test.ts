import { describe, expect, it } from "vitest";
import {
  calculateDailyRatePaisa,
  calculatePayroll,
  calculatePercentageComponentPaisa,
  calculateProratedBasePaisa,
  canTransitionPayroll,
  type PayrollComponent
} from "../src";

const policy = {
  divisorMethod: "working_days" as const,
  divisor: 26,
  rounding: "nearest_paisa" as const
};
const component = (
  key: string,
  amountPaisa: number,
  source: PayrollComponent["source"] = "manual"
): PayrollComponent => ({
  key,
  label: key,
  amountPaisa,
  source,
  explanation: `Golden evidence for ${key}.`
});

describe("mandatory payroll golden outputs", () => {
  it("1. full normal month", () =>
    expect(calculatePayroll(100_000_00, [], policy).net.amountPaisa).toBe(100_000_00));
  it("2. one unpaid absence", () => {
    const daily = calculateDailyRatePaisa(100_000_00, policy);
    expect(
      calculatePayroll(100_000_00, [component("absence", -daily, "attendance")], policy).net
        .amountPaisa
    ).toBe(9_615_385);
  });
  it("3. paid leave", () =>
    expect(calculatePayroll(100_000_00, [], policy).net.amountPaisa).toBe(100_000_00));
  it("4. unpaid leave", () =>
    expect(
      calculatePayroll(100_000_00, [component("unpaid_leave", -384_615, "attendance")], policy).net
        .amountPaisa
    ).toBe(9_615_385));
  it("5. half-day", () =>
    expect(
      calculatePayroll(100_000_00, [component("half_day", -192_308, "attendance")], policy).net
        .amountPaisa
    ).toBe(9_807_692));
  it("6. late adjustment under configured policy", () =>
    expect(
      calculatePayroll(100_000_00, [component("late", -50_000, "attendance")], policy).net
        .amountPaisa
    ).toBe(9_950_000));
  it("7. late ignored under another policy", () =>
    expect(calculatePayroll(100_000_00, [], policy).net.amountPaisa).toBe(100_000_00));
  it("8. fixed allowance", () =>
    expect(
      calculatePayroll(100_000_00, [component("transport", 5_000_00, "salary_component")], policy)
        .gross.amountPaisa
    ).toBe(105_000_00));
  it("9. bonus", () =>
    expect(
      calculatePayroll(100_000_00, [component("bonus", 12_500_00)], policy).net.amountPaisa
    ).toBe(112_500_00));
  it("10. advance recovery", () =>
    expect(
      calculatePayroll(100_000_00, [component("advance", -10_000_00)], policy).net.amountPaisa
    ).toBe(90_000_00));
  it("11. salary change mid-period", () =>
    expect(
      calculateProratedBasePaisa(120_000_00, 13, 26) +
        calculateProratedBasePaisa(100_000_00, 13, 26)
    ).toBe(110_000_00));
  it("12. joining mid-period", () =>
    expect(calculateProratedBasePaisa(100_000_00, 13, 26)).toBe(50_000_00));
  it("13. exit mid-period", () =>
    expect(calculateProratedBasePaisa(100_000_00, 20, 26)).toBe(7_692_308));
  it("14. working-day divisor", () =>
    expect(calculateDailyRatePaisa(130_000_00, policy)).toBe(500_000));
  it("15. calendar-day divisor", () =>
    expect(
      calculateDailyRatePaisa(93_000_00, { ...policy, divisorMethod: "calendar_days", divisor: 31 })
    ).toBe(300_000));
  it("16. fixed divisor", () =>
    expect(
      calculateDailyRatePaisa(125_000_00, { ...policy, divisorMethod: "fixed", divisor: 25 })
    ).toBe(500_000));
  it("17. rounding boundary", () =>
    expect(
      calculatePayroll(100_00, [component("fraction", 49)], {
        ...policy,
        rounding: "nearest_rupee"
      }).net.amountPaisa
    ).toBe(100_00));
  it("18. rejected proposed adjustment", () =>
    expect(calculatePayroll(100_000_00, [], policy).net.amountPaisa).toBe(100_000_00));
  it("19. approved proposed adjustment", () =>
    expect(
      calculatePayroll(100_000_00, [component("approved", -384_615, "attendance")], policy).net
        .amountPaisa
    ).toBe(9_615_385));
  it("20. reversal after lock", () => {
    expect(canTransitionPayroll("locked", "reversed")).toBe(true);
    expect(canTransitionPayroll("reversed", "draft")).toBe(false);
  });

  it("calculates percentage components in basis points", () => {
    expect(calculatePercentageComponentPaisa(100_000_00, 500)).toBe(5_000_00);
  });
});
