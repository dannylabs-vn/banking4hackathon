import { describe, expect, it } from "vitest";
import { amortize, type InstallmentRow } from "./amortization";
import type { RatePeriod } from "../floating/rate-schedule";

function principalSum(rows: InstallmentRow[]): number {
  return rows.reduce((sum, row) => sum + row.principal, 0);
}

describe("amortize multi-rate", () => {
  it("recomputes EMI when a new rate period starts", () => {
    const rows = amortize({
      loanAmount: 1_000_000_000,
      termMonths: 24,
      rateSchedule: [
        { fromMonth: 1, toMonth: 12, annualRateBps: 600, kind: "PROMO" },
        { fromMonth: 13, toMonth: 24, annualRateBps: 1200, kind: "FLOATING" },
      ],
      method: "ANNUITY",
    });

    expect(rows[0].isRateResetMonth).toBe(true);
    expect(rows[12].isRateResetMonth).toBe(true);
    expect(rows[12].totalPayment).toBeGreaterThan(rows[11].totalPayment);
  });

  it("reconciles final rounding exactly", () => {
    const rows = amortize({
      loanAmount: 999_999_999,
      termMonths: 37,
      rateSchedule: [{ fromMonth: 1, toMonth: 37, annualRateBps: 777, kind: "FLOATING" }],
      method: "ANNUITY",
    });

    expect(principalSum(rows)).toBe(999_999_999);
    expect(rows.at(-1)?.closingBalance).toBe(0);
  });

  it("handles 0% rate without NaN", () => {
    const rows = amortize({
      loanAmount: 120_000_000,
      termMonths: 24,
      rateSchedule: [{ fromMonth: 1, toMonth: 24, annualRateBps: 0, kind: "PROMO" }],
      method: "ANNUITY",
    });

    expect(rows.every((row) => Number.isFinite(row.totalPayment))).toBe(true);
    expect(rows.every((row) => Number.isFinite(row.interest))).toBe(true);
    expect(rows[0].totalPayment).toBe(5_000_000);
    expect(principalSum(rows)).toBe(120_000_000);
  });

  it("keeps equal principal stable except final reconciliation", () => {
    const rows = amortize({
      loanAmount: 120_000_001,
      termMonths: 12,
      rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: 900, kind: "FLOATING" }],
      method: "EQUAL_PRINCIPAL",
    });

    expect(new Set(rows.slice(0, -1).map((row) => row.principal)).size).toBe(1);
    expect(principalSum(rows)).toBe(120_000_001);
    expect(rows.at(-1)?.closingBalance).toBe(0);
  });

  it("property test: 1000 deterministic inputs always reconcile principal", () => {
    for (let idx = 0; idx < 1000; idx += 1) {
      const loanAmount = 100_000_000 + idx * 19_900_001;
      const termMonths = 12 + (idx % 349);
      const promoMonths = idx % termMonths;
      const promoRate = idx % 2001;
      const floatingRate = (idx * 37) % 2001;
      const schedule: RatePeriod[] = promoMonths === 0
        ? [{ fromMonth: 1, toMonth: termMonths, annualRateBps: floatingRate, kind: "FLOATING" }]
        : [
            { fromMonth: 1, toMonth: promoMonths, annualRateBps: promoRate, kind: "PROMO" },
            { fromMonth: promoMonths + 1, toMonth: termMonths, annualRateBps: floatingRate, kind: "FLOATING" },
          ];

      const rows = amortize({
        loanAmount,
        termMonths,
        rateSchedule: schedule,
        method: idx % 2 === 0 ? "ANNUITY" : "EQUAL_PRINCIPAL",
      });

      expect(principalSum(rows)).toBe(loanAmount);
      expect(rows.at(-1)?.closingBalance).toBe(0);
      expect(rows.every((row) => Number.isFinite(row.totalPayment))).toBe(true);
    }
  });
});
