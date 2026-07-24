import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { amortize } from "./amortization";
import { buildScheduleWithGrace } from "../cashflow/grace-period";
import { naiveAmortize } from "../__testutils__/reference";
import { GOLDEN_VALUES } from "../__testutils__/golden";

/**
 * Tính Nội suất sinh lời (IRR) của dòng tiền trả nợ bằng phương pháp Newton-Raphson
 */
function calculateIrr(cashflows: number[]): number {
  let rate = 0.01; // Giả định ban đầu 1%/tháng
  for (let iter = 0; iter < 100; iter++) {
    let npv = 0;
    let dNpv = 0;
    for (let t = 0; t < cashflows.length; t++) {
      npv += cashflows[t] / Math.pow(1 + rate, t);
      dNpv -= (t * cashflows[t]) / Math.pow(1 + rate, t + 1);
    }
    if (Math.abs(npv) < 1e-4) break;
    if (dNpv === 0) break;
    rate = rate - npv / dNpv;
  }
  return rate;
}

describe("amortization.spec.ts — Bộ test kiểm thử tính đúng đắn toán học tài chính", () => {

  describe("[1] Golden Values — So sánh với các giá trị tham chiếu độc lập", () => {
    it("G1: Khoản vay 2 tỷ, 240 tháng, 10%/năm, ANNUITY", () => {
      const g = GOLDEN_VALUES.G1;
      const rows = amortize({
        loanAmount: g.input.loanAmount,
        termMonths: g.input.termMonths,
        method: g.input.method,
        rateSchedule: [{ fromMonth: 1, toMonth: 240, annualRateBps: g.input.annualRateBps! }],
      });

      const totalInterest = rows.reduce((sum, r) => sum + r.interest, 0);
      expect(Math.abs(rows[0].totalPayment - g.expected.emiInitial!)).toBeLessThanOrEqual(100);
      expect(Math.abs(totalInterest - g.expected.totalInterest)).toBeLessThanOrEqual(100);
    });

    it("G2: Khoản vay 1 tỷ, 12 tháng, 12%/năm, ANNUITY", () => {
      const g = GOLDEN_VALUES.G2;
      const rows = amortize({
        loanAmount: g.input.loanAmount,
        termMonths: g.input.termMonths,
        method: g.input.method,
        rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: g.input.annualRateBps! }],
      });

      const totalInterest = rows.reduce((sum, r) => sum + r.interest, 0);
      expect(Math.abs(rows[0].totalPayment - g.expected.emiInitial!)).toBeLessThanOrEqual(100);
      expect(Math.abs(totalInterest - g.expected.totalInterest)).toBeLessThanOrEqual(100);
    });

    it("G3: Khoản vay 1.2 tỷ, 12 tháng, 0%, ANNUITY (Trường hợp chia 0)", () => {
      const g = GOLDEN_VALUES.G3;
      const rows = amortize({
        loanAmount: g.input.loanAmount,
        termMonths: g.input.termMonths,
        method: g.input.method,
        rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: g.input.annualRateBps! }],
      });

      const totalInterest = rows.reduce((sum, r) => sum + r.interest, 0);
      expect(rows[0].totalPayment).toBe(g.expected.emiInitial);
      expect(totalInterest).toBe(g.expected.totalInterest);
    });

    it("G4: Khoản vay 600 triệu, 6 tháng, 12%/năm, EQUAL_PRINCIPAL", () => {
      const g = GOLDEN_VALUES.G4;
      const rows = amortize({
        loanAmount: g.input.loanAmount,
        termMonths: g.input.termMonths,
        method: g.input.method,
        rateSchedule: [{ fromMonth: 1, toMonth: 6, annualRateBps: g.input.annualRateBps! }],
      });

      const totalInterest = rows.reduce((sum, r) => sum + r.interest, 0);
      expect(Math.abs(totalInterest - g.expected.totalInterest)).toBeLessThanOrEqual(100);
    });

    it("G5: Multi-rate 2 tỷ, 240 tháng (12T 6.5%, 228T 12%), ANNUITY", () => {
      const g = GOLDEN_VALUES.G5;
      const rows = amortize({
        loanAmount: g.input.loanAmount,
        termMonths: g.input.termMonths,
        method: g.input.method,
        rateSchedule: g.input.rateSchedule!,
      });

      const emiPromo = rows[0].totalPayment;
      const balanceMonth12 = rows[11].closingBalance;
      const emiFloat = rows[12].totalPayment;
      const totalInterest = rows.reduce((sum, r) => sum + r.interest, 0);

      expect(Math.abs(emiPromo - g.expected.emiPromo!)).toBeLessThanOrEqual(100);
      // Chấp nhận dung sai tích luỹ 12 tháng làm tròn nguyên <= 200đ
      expect(Math.abs(balanceMonth12 - g.expected.balanceMonth12!)).toBeLessThanOrEqual(200);
      expect(Math.abs(emiFloat - g.expected.emiFloat!)).toBeLessThanOrEqual(100);
      expect(Math.abs(totalInterest - g.expected.totalInterest)).toBeLessThanOrEqual(300);
    });

    it("G6: Double cliff 2.1 tỷ, 240 tháng (24T subsidy & grace, sau đó 12%)", () => {
      const g = GOLDEN_VALUES.G6;
      const rows = buildScheduleWithGrace({
        loanAmount: g.input.loanAmount,
        termMonths: g.input.termMonths,
        rateSchedule: g.input.rateSchedule!,
        grace: g.input.grace!,
        method: g.input.method,
      });

      const paymentMonth25 = rows[24].totalPayment;
      const totalInterest = rows.reduce((sum, r) => sum + r.interest, 0);

      expect(Math.abs(paymentMonth25 - g.expected.paymentMonth25!)).toBeLessThanOrEqual(100);
      expect(Math.abs(totalInterest - g.expected.totalInterest)).toBeLessThanOrEqual(100);
    });
  });

  describe("[2] Invariants — Bất biến toán học đúng với MỌI input (Property-Based 1000 runs)", () => {
    it("Kiểm tra 10 bất biến tối thượng I1..I10 trên 1000 mẫu ngẫu nhiên", () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 50_000_000, max: 50_000_000_000 }), // loanAmount 50tr..50tỷ
          fc.integer({ min: 1, max: 360 }),                    // termMonths 1..360
          fc.integer({ min: 0, max: 2500 }),                   // rateBps 0..2500
          fc.constantFrom("ANNUITY", "EQUAL_PRINCIPAL" as const),
          (loanAmount, termMonths, rateBps, method) => {
            const rows = amortize({
              loanAmount,
              termMonths,
              rateSchedule: [{ fromMonth: 1, toMonth: termMonths, annualRateBps: rateBps }],
              method,
            });

            // I8. rows.length === termMonths
            expect(rows.length).toBe(termMonths);

            // I1. sum(row.principal) === loanAmount (CHÍNH XÁC, không dung sai)
            const sumPrincipal = rows.reduce((sum, r) => sum + r.principal, 0);
            expect(sumPrincipal).toBe(loanAmount);

            // I2. rows[last].closingBalance === 0
            expect(rows[rows.length - 1].closingBalance).toBe(0);

            for (let i = 0; i < rows.length; i++) {
              const r = rows[i];

              // I10. Không có NaN / Infinity ở bất kỳ field nào
              expect(Number.isNaN(r.openingBalance)).toBe(false);
              expect(Number.isNaN(r.interest)).toBe(false);
              expect(Number.isNaN(r.principal)).toBe(false);
              expect(Number.isNaN(r.totalPayment)).toBe(false);
              expect(Number.isNaN(r.closingBalance)).toBe(false);
              expect(Number.isFinite(r.openingBalance)).toBe(true);

              // I3. closingBalance === openingBalance - principal
              expect(r.closingBalance).toBe(r.openingBalance - r.principal);

              // I4. totalPayment === principal + interest
              expect(r.totalPayment).toBe(r.principal + r.interest);

              // I5. openingBalance[i] === closingBalance[i-1]
              if (i > 0) {
                expect(r.openingBalance).toBe(rows[i - 1].closingBalance);
              }

              // I6. Mọi interest >= 0, principal >= 0
              expect(r.interest).toBeGreaterThanOrEqual(0);
              expect(r.principal).toBeGreaterThanOrEqual(0);

              // I7. Dư nợ đơn điệu không tăng
              expect(r.closingBalance).toBeLessThanOrEqual(r.openingBalance);

              // I9. interest[i] === round(openingBalance[i] * rate/12) (sai số <= 1đ)
              const expectedInterest = Math.round((r.openingBalance * (rateBps / 10_000)) / 12);
              expect(Math.abs(r.interest - expectedInterest)).toBeLessThanOrEqual(1);
            }
          }
        ),
        { numRuns: 1000 }
      );
    });
  });

  describe("[3] Cross-validation với reference implementation", () => {
    it("So sánh amortize() với naiveAmortize() trên 200 mẫu ngẫu nhiên", () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100_000_000, max: 10_000_000_000 }),
          fc.integer({ min: 6, max: 120 }),
          fc.integer({ min: 100, max: 1800 }),
          fc.constantFrom("ANNUITY", "EQUAL_PRINCIPAL" as const),
          (loanAmount, termMonths, rateBps, method) => {
            const rateSchedule = [{ fromMonth: 1, toMonth: termMonths, annualRateBps: rateBps }];
            const monthlyRateDecimal = rateBps / 10_000 / 12;
            const monthlyRatesArray = new Array(termMonths).fill(monthlyRateDecimal);

            const prodRows = amortize({ loanAmount, termMonths, rateSchedule, method });
            const refRows = naiveAmortize(loanAmount, termMonths, monthlyRatesArray, method);

            expect(prodRows.length).toBe(refRows.length);

            for (let m = 0; m < termMonths; m++) {
              const p = prodRows[m];
              const r = refRows[m];

              expect(Math.abs(p.interest - r.interest)).toBeLessThanOrEqual(10);
              expect(Math.abs(p.principal - r.principal)).toBeLessThanOrEqual(10);
            }

            const prodTotalInterest = prodRows.reduce((sum, row) => sum + row.interest, 0);
            const refTotalInterest = refRows.reduce((sum, row) => sum + row.interest, 0);
            expect(Math.abs(prodTotalInterest - refTotalInterest)).toBeLessThanOrEqual(100);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe("[4] Metamorphic — Quan hệ giữa các lần chạy", () => {
    it("M1: loanAmount x 2 => mọi payment x 2 (dung sai tích lũy làm tròn nguyên ±300đ)", () => {
      const loan1 = 1_000_000_000;
      const loan2 = 2_000_000_000;
      const term = 120;
      const rate = 1000;

      const r1 = amortize({ loanAmount: loan1, termMonths: term, rateSchedule: [{ fromMonth: 1, toMonth: term, annualRateBps: rate }], method: "ANNUITY" });
      const r2 = amortize({ loanAmount: loan2, termMonths: term, rateSchedule: [{ fromMonth: 1, toMonth: term, annualRateBps: rate }], method: "ANNUITY" });

      for (let i = 0; i < term; i++) {
        expect(Math.abs(r2[i].totalPayment - r1[i].totalPayment * 2)).toBeLessThanOrEqual(300);
      }
    });

    it("M2: Lãi suất cao hơn => tổng lãi cao hơn (strictly greater)", () => {
      const loan = 1_000_000_000;
      const term = 60;

      const rLow = amortize({ loanAmount: loan, termMonths: term, rateSchedule: [{ fromMonth: 1, toMonth: term, annualRateBps: 800 }], method: "ANNUITY" });
      const rHigh = amortize({ loanAmount: loan, termMonths: term, rateSchedule: [{ fromMonth: 1, toMonth: term, annualRateBps: 1200 }], method: "ANNUITY" });

      const sumLow = rLow.reduce((s, row) => s + row.interest, 0);
      const sumHigh = rHigh.reduce((s, row) => s + row.interest, 0);

      expect(sumHigh).toBeGreaterThan(sumLow);
    });

    it("M3: Term dài hơn => payment ban đầu thấp hơn NHƯNG tổng lãi cao hơn", () => {
      const loan = 1_000_000_000;
      const rate = 1000;

      const rShort = amortize({ loanAmount: loan, termMonths: 120, rateSchedule: [{ fromMonth: 1, toMonth: 120, annualRateBps: rate }], method: "ANNUITY" });
      const rLong = amortize({ loanAmount: loan, termMonths: 240, rateSchedule: [{ fromMonth: 1, toMonth: 240, annualRateBps: rate }], method: "ANNUITY" });

      expect(rLong[0].totalPayment).toBeLessThan(rShort[0].totalPayment);

      const sumShort = rShort.reduce((s, row) => s + row.interest, 0);
      const sumLong = rLong.reduce((s, row) => s + row.interest, 0);
      expect(sumLong).toBeGreaterThan(sumShort);
    });

    it("M4: EQUAL_PRINCIPAL: payment giảm dần đơn điệu", () => {
      const rows = amortize({
        loanAmount: 1_000_000_000,
        termMonths: 60,
        rateSchedule: [{ fromMonth: 1, toMonth: 60, annualRateBps: 1000 }],
        method: "EQUAL_PRINCIPAL",
      });

      for (let i = 1; i < rows.length; i++) {
        expect(rows[i].totalPayment).toBeLessThanOrEqual(rows[i - 1].totalPayment);
      }
    });

    it("M5: ANNUITY lãi cố định: payment không đổi (trừ kỳ cuối, ±100đ)", () => {
      const rows = amortize({
        loanAmount: 1_000_000_000,
        termMonths: 60,
        rateSchedule: [{ fromMonth: 1, toMonth: 60, annualRateBps: 1000 }],
        method: "ANNUITY",
      });

      const firstEmi = rows[0].totalPayment;
      for (let i = 0; i < rows.length - 1; i++) {
        expect(Math.abs(rows[i].totalPayment - firstEmi)).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(rows[rows.length - 1].totalPayment - firstEmi)).toBeLessThanOrEqual(100);
    });

    it("M6: Có grace => EMI sau grace CAO HƠN EMI khoản vay tương đương không grace", () => {
      const loan = 1_200_000_000;
      const term = 120;
      const rateSchedule = [{ fromMonth: 1, toMonth: 120, annualRateBps: 1000 }];

      const noGrace = buildScheduleWithGrace({
        loanAmount: loan,
        termMonths: term,
        rateSchedule,
        grace: { developerSubsidyMonths: 0, principalGraceMonths: 0 },
        method: "ANNUITY",
      });

      const withGrace = buildScheduleWithGrace({
        loanAmount: loan,
        termMonths: term,
        rateSchedule,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        method: "ANNUITY",
      });

      const emiNoGrace = noGrace[0].totalPayment;
      const emiPostGrace = withGrace[12].totalPayment; // tháng 13

      expect(emiPostGrace).toBeGreaterThan(emiNoGrace);
    });

    it("M7: rate = 0 => tổng lãi = 0", () => {
      const rows = amortize({
        loanAmount: 1_000_000_000,
        termMonths: 36,
        rateSchedule: [{ fromMonth: 1, toMonth: 36, annualRateBps: 0 }],
        method: "ANNUITY",
      });

      const totalInterest = rows.reduce((s, r) => s + r.interest, 0);
      expect(totalInterest).toBe(0);
    });
  });

  describe("[5] Analytical closed-form — Công thức giải tích độc lập", () => {
    it("A1: ANNUITY lãi cố định: tổng lãi === EMI * n - P (±100đ)", () => {
      const P = 2_000_000_000;
      const n = 120;
      const r = 900;

      const rows = amortize({
        loanAmount: P,
        termMonths: n,
        rateSchedule: [{ fromMonth: 1, toMonth: n, annualRateBps: r }],
        method: "ANNUITY",
      });

      const totalInterest = rows.reduce((s, row) => s + row.interest, 0);
      const emi = rows[0].totalPayment;
      const expectedInterest = emi * n - P;

      expect(Math.abs(totalInterest - expectedInterest)).toBeLessThanOrEqual(100);
    });

    it("A2: IRR của dòng tiền khoản vay KHÔNG phí === lãi danh nghĩa hàng tháng (±2bp)", () => {
      const P = 1_000_000_000;
      const n = 60;
      const rateBps = 1200; // 12%/năm = 1.0%/tháng

      const rows = amortize({
        loanAmount: P,
        termMonths: n,
        rateSchedule: [{ fromMonth: 1, toMonth: n, annualRateBps: rateBps }],
        method: "ANNUITY",
      });

      const cashflows = [-P, ...rows.map((r) => r.totalPayment)];
      const monthlyIrr = calculateIrr(cashflows);
      const annualIrrBps = Math.round(monthlyIrr * 12 * 10_000);

      expect(Math.abs(annualIrrBps - rateBps)).toBeLessThanOrEqual(2);
    });

    it("A3: EQUAL_PRINCIPAL: tổng lãi === i * P * (n+1)/2 (±100đ)", () => {
      const P = 1_200_000_000;
      const n = 24;
      const rateBps = 1000; // 10%/năm
      const i = rateBps / 10_000 / 12;

      const rows = amortize({
        loanAmount: P,
        termMonths: n,
        rateSchedule: [{ fromMonth: 1, toMonth: n, annualRateBps: rateBps }],
        method: "EQUAL_PRINCIPAL",
      });

      const totalInterest = rows.reduce((s, row) => s + row.interest, 0);
      const expectedTotalInterest = Math.round((i * P * (n + 1)) / 2);

      expect(Math.abs(totalInterest - expectedTotalInterest)).toBeLessThanOrEqual(100);
    });
  });

  describe("[6] Edge cases — Phải xử lý đúng, không crash", () => {
    it("E1: termMonths = 1", () => {
      const rows = amortize({
        loanAmount: 100_000_000,
        termMonths: 1,
        rateSchedule: [{ fromMonth: 1, toMonth: 1, annualRateBps: 1200 }],
        method: "ANNUITY",
      });
      expect(rows.length).toBe(1);
      expect(rows[0].principal).toBe(100_000_000);
      expect(rows[0].closingBalance).toBe(0);
    });

    it("E2: rateBps = 0", () => {
      const rows = amortize({
        loanAmount: 120_000_000,
        termMonths: 12,
        rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: 0 }],
        method: "ANNUITY",
      });
      expect(rows[0].totalPayment).toBe(10_000_000);
      expect(rows[11].closingBalance).toBe(0);
    });

    it("E3: loanAmount = 0 => throw error", () => {
      expect(() =>
        amortize({
          loanAmount: 0,
          termMonths: 12,
          rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: 1000 }],
          method: "ANNUITY",
        })
      ).toThrow();
    });

    it("E4: loanAmount âm => throw", () => {
      expect(() =>
        amortize({
          loanAmount: -100_000_000,
          termMonths: 12,
          rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: 1000 }],
          method: "ANNUITY",
        })
      ).toThrow();
    });

    it("E5: termMonths = 0 hoặc âm => throw", () => {
      expect(() =>
        amortize({
          loanAmount: 100_000_000,
          termMonths: 0,
          rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: 1000 }],
          method: "ANNUITY",
        })
      ).toThrow();
    });

    it("E6: rateBps âm => throw error (Báo cáo Bug Production nếu không throw)", () => {
      expect(() =>
        amortize({
          loanAmount: 100_000_000,
          termMonths: 12,
          rateSchedule: [{ fromMonth: 1, toMonth: 12, annualRateBps: -500 }],
          method: "ANNUITY",
        })
      ).toThrow();
    });

    it("E7: loanAmount = 50 tỷ, term 360, rate 2500bp => không overflow, mọi số < MAX_SAFE_INTEGER", () => {
      const rows = amortize({
        loanAmount: 50_000_000_000,
        termMonths: 360,
        rateSchedule: [{ fromMonth: 1, toMonth: 360, annualRateBps: 2500 }],
        method: "ANNUITY",
      });

      for (const r of rows) {
        expect(r.totalPayment).toBeLessThan(Number.MAX_SAFE_INTEGER);
        expect(r.interest).toBeLessThan(Number.MAX_SAFE_INTEGER);
        expect(r.principal).toBeLessThan(Number.MAX_SAFE_INTEGER);
      }
    });

    it("E8: graceMonths >= termMonths => throw với thông báo rõ ràng", () => {
      expect(() =>
        buildScheduleWithGrace({
          loanAmount: 1_000_000_000,
          termMonths: 24,
          rateSchedule: [{ fromMonth: 1, toMonth: 24, annualRateBps: 1000 }],
          grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
          method: "ANNUITY",
        })
      ).toThrow("Số tháng ân hạn nợ gốc phải nhỏ hơn tổng thời hạn vay");
    });

    it("E9: Rate schedule có gap (tháng không được phủ) => throw error", () => {
      expect(() =>
        amortize({
          loanAmount: 100_000_000,
          termMonths: 12,
          rateSchedule: [{ fromMonth: 1, toMonth: 6, annualRateBps: 1000 }], // thiếu tháng 7..12
          method: "ANNUITY",
        })
      ).toThrow();
    });

    it("E10: Rate schedule có overlap => throw error (Báo cáo Bug Production nếu không throw)", () => {
      expect(() =>
        amortize({
          loanAmount: 100_000_000,
          termMonths: 12,
          rateSchedule: [
            { fromMonth: 1, toMonth: 8, annualRateBps: 1000 },
            { fromMonth: 6, toMonth: 12, annualRateBps: 1200 }, // Trùng từ tháng 6..8
          ],
          method: "ANNUITY",
        })
      ).toThrow();
    });
  });
});
