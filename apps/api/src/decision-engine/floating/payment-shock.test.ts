import { describe, expect, it } from "vitest";
import { amortize } from "../core/amortization";
import { analyzePaymentShock } from "./payment-shock";

describe("analyzePaymentShock", () => {
  it("returns zero shock when promoMonths >= termMonths", () => {
    const schedule = amortize({
      loanAmount: 500_000_000,
      termMonths: 24,
      rateSchedule: [{ fromMonth: 1, toMonth: 24, annualRateBps: 650, kind: "PROMO" }],
      method: "ANNUITY",
    });
    const report = analyzePaymentShock({
      scenarioId: "BASE",
      schedule,
      promoMonths: 36,
      monthlyIncome: 50_000_000,
    });

    expect(report.shockMagnitudeBps).toBe(0);
  });

  it("detects first breach month after promo", () => {
    const schedule = amortize({
      loanAmount: 2_000_000_000,
      termMonths: 240,
      rateSchedule: [
        { fromMonth: 1, toMonth: 12, annualRateBps: 650, kind: "PROMO" },
        { fromMonth: 13, toMonth: 240, annualRateBps: 1350, kind: "FLOATING" },
      ],
      method: "ANNUITY",
    });
    const report = analyzePaymentShock({
      scenarioId: "HIGH",
      schedule,
      promoMonths: 12,
      monthlyIncome: 35_000_000,
      otherMonthlyDebt: 0,
      warningThresholdBps: 5000,
    });

    expect(report.dtiByMonth).toHaveLength(240);
    expect(report.firstBreachMonth).toBe(13);
    expect(report.warningsVi.join(" ")).toContain("tháng 13");
  });

  it("returns no Infinity when income is zero", () => {
    const schedule = amortize({
      loanAmount: 200_000_000,
      termMonths: 12,
      rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: 0, kind: "PROMO" }],
      method: "ANNUITY",
    });
    const report = analyzePaymentShock({
      scenarioId: "BASE",
      schedule,
      promoMonths: 12,
      monthlyIncome: 0,
    });

    expect(report.dtiByMonth.every((row) => Number.isFinite(row.dtiBps))).toBe(true);
    expect(report.firstBreachMonth).toBeNull();
    expect(report.warningsVi.join(" ")).toContain("thu nhập");
  });
});
