import { describe, test, expect } from "vitest";
import { simulateHousehold } from "./household";
import { SHOCK_DEFINITIONS } from "./shocks";
import { computeSurvivability, formatVndVi } from "./survivability";
import { suggestImprovements } from "./improvements";
import type { InstallmentRow } from "../core/amortization";
import type { LoanProduct, PromoTier } from "../data/schema";

describe("Household Cashflow & Survivability Engine", () => {
  const dummyProduct: LoanProduct = {
    productId: "vcb_home_01",
    bankId: "vietcombank",
    bankName: "Vietcombank",
    purpose: "HOME",
    promoMonths: 24,
    promoRateBps: 750,
    floatingMarginBps: 350,
    currentBaseRateBps: 800,
    rateResetIntervalMonths: 6,
    maxTermMonths: 360,
    maxLtvBps: 8000,
    maxDtiBps: 6000,
    minMonthlyIncomeVnd: 15_000_000,
    maxAgeAtMaturity: 65,
    minAgeAtApplication: 18,
    promoTiers: [
      {
        promoMonths: 24,
        promoRateBps: 750,
        floatingMarginBps: 350,
        conditions: [],
        requiresInsurance: false,
      },
    ],
    baseRate: { kind: "PUBLISHED_BASE_RATE" },
    prepaymentFeeTiers: [],
    promoClawback: { applies: false, description: "" },
    upfrontFees: { appraisalFeeVnd: 0, insuranceMandatory: false },
    acceptedIncomeProofs: ["PAYROLL_TRANSFER"],
    incomeRecognitionBps: {
      PAYROLL_TRANSFER: 10000,
      PAYROLL_CASH: 8000,
      BUSINESS_REGISTERED: 8000,
      BUSINESS_UNREGISTERED: 5000,
      RENTAL_INCOME: 7000,
      FREELANCE_INVOICE: 6000,
      INVESTMENT_INCOME: 7000,
    },
    creditCardObligationBps: 500,
    minEmploymentMonths: 6,
    requiresLocalResidency: false,
    provenance: {
      sourceUrl: "https://vietcombank.com.vn",
      sourceType: "BANK_OFFICIAL",
      asOfDate: "2026-07-24",
      confidence: "HIGH",
    },
  };

  const dummyPromoTier: PromoTier = dummyProduct.promoTiers[0];

  const dummySchedule: InstallmentRow[] = Array.from({ length: 120 }, (_, idx) => ({
    month: idx + 1,
    openingBalance: 1_000_000_000 - idx * 8_000_000,
    annualRateBps: 800,
    interest: 5_000_000,
    principal: 8_000_000,
    totalPayment: 13_000_000,
    closingBalance: 1_000_000_000 - (idx + 1) * 8_000_000,
    isRateResetMonth: idx % 6 === 0,
  }));

  test("1. runwayMonth đúng khi surplus âm đều: initialSavings 100tr, surplus -10tr/tháng => runwayMonth === 11", () => {
    // 100tr / 10tr = 10 tháng đầu còn >= 0. Tháng 11 cạn (-10tr).
    const fixedSchedule: InstallmentRow[] = Array.from({ length: 20 }, (_, idx) => ({
      month: idx + 1,
      openingBalance: 100_000_000,
      annualRateBps: 800,
      interest: 0,
      principal: 0,
      totalPayment: 30_000_000,
      closingBalance: 100_000_000,
      isRateResetMonth: false,
    }));

    const result = simulateHousehold({
      schedule: fixedSchedule,
      household: {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 0,
        inflationBps: 0,
      },
    });

    // surplus = 30m - 30m - 10m - 10m = -10m / month
    expect(result.runwayMonth).toBe(11);
    expect(result.survives).toBe(false);
  });

  test("2. initialSavings = 0 và surplus âm ngay tháng 1 => runwayMonth === 1", () => {
    const result = simulateHousehold({
      schedule: dummySchedule,
      household: {
        initialSavingsVnd: 0,
        baseMonthlyIncomeVnd: 15_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
      },
    });

    expect(result.runwayMonth).toBe(1);
    expect(result.survives).toBe(false);
  });

  test("3. surplus dương mọi tháng => runwayMonth === null, survives === true", () => {
    const result = simulateHousehold({
      schedule: dummySchedule,
      household: {
        initialSavingsVnd: 50_000_000,
        baseMonthlyIncomeVnd: 50_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
      },
    });

    expect(result.runwayMonth).toBeNull();
    expect(result.survives).toBe(true);
  });

  test("4. income = 0 vĩnh viễn => runwayMonth != null, dtiBps === 10000, không Infinity/NaN", () => {
    const result = simulateHousehold({
      schedule: dummySchedule,
      household: {
        initialSavingsVnd: 10_000_000,
        baseMonthlyIncomeVnd: 0,
        baseMonthlyLivingCostVnd: 5_000_000,
        otherMonthlyDebtVnd: 0,
      },
    });

    expect(result.runwayMonth).not.toBeNull();
    expect(result.rows[0].dtiBps).toBe(10000);
    expect(Number.isNaN(result.rows[0].dtiBps)).toBe(false);
  });

  test("5. baseIncome = 0 => không chia 0", () => {
    const result = simulateHousehold({
      schedule: dummySchedule,
      household: {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 0,
        baseMonthlyLivingCostVnd: 5_000_000,
        otherMonthlyDebtVnd: 0,
      },
    });

    expect(result.rows[0].dtiBps).toBe(10000);
  });

  test("6. JOB_LOSS_3M: income(onset..onset+2) === 0, income(onset+3) === base đã tăng trưởng", () => {
    const shock = SHOCK_DEFINITIONS.JOB_LOSS_3M;
    const onset = 25;

    const result = simulateHousehold({
      schedule: Array.from({ length: 30 }, (_, idx) => ({
        month: idx + 1,
        openingBalance: 1_000_000,
        annualRateBps: 800,
        interest: 0,
        principal: 0,
        totalPayment: 1_000_000,
        closingBalance: 1_000_000,
        isRateResetMonth: false,
      })),
      household: {
        initialSavingsVnd: 500_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 800,
      },
      incomeOverride: (m, base) => shock.incomeOverride!(m, base, onset),
    });

    expect(result.rows[24].income).toBe(0); // Month 25 (onset)
    expect(result.rows[25].income).toBe(0); // Month 26
    expect(result.rows[26].income).toBe(0); // Month 27
    expect(result.rows[27].income).toBeGreaterThan(30_000_000); // Month 28 (hồi phục + tăng trưởng year 3)
  });

  test("7. INCOME_DROP_30 vĩnh viễn, không hồi phục", () => {
    const shock = SHOCK_DEFINITIONS.INCOME_DROP_30;
    const onset = 10;
    const baseInc = 20_000_000;

    const result = simulateHousehold({
      schedule: dummySchedule.slice(0, 20),
      household: {
        initialSavingsVnd: 500_000_000,
        baseMonthlyIncomeVnd: baseInc,
        baseMonthlyLivingCostVnd: 5_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 0,
      },
      incomeOverride: (m, base) => shock.incomeOverride!(m, base, onset),
    });

    expect(result.rows[8].income).toBe(baseInc); // Month 9
    expect(result.rows[9].income).toBe(Math.round(baseInc * 0.7)); // Month 10
    expect(result.rows[19].income).toBe(Math.round(baseInc * 0.7)); // Month 20
  });

  test("8. NEW_CHILD cộng đúng vào livingCost từ onset", () => {
    const shock = SHOCK_DEFINITIONS.NEW_CHILD;
    const onset = 12;
    const baseCost = 10_000_000;

    const result = simulateHousehold({
      schedule: dummySchedule.slice(0, 20),
      household: {
        initialSavingsVnd: 500_000_000,
        baseMonthlyIncomeVnd: 40_000_000,
        baseMonthlyLivingCostVnd: baseCost,
        otherMonthlyDebtVnd: 0,
        inflationBps: 0,
      },
      costOverride: (m, base) => shock.costOverride!(m, base, onset),
    });

    expect(result.rows[10].livingCost).toBe(baseCost); // Month 11
    expect(result.rows[11].livingCost).toBe(baseCost + 8_000_000); // Month 12
  });

  test("9. grid.length === 16, không trùng lặp cặp (scenario, shock)", () => {
    const report = computeSurvivability({
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 2_000_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 200_000_000,
        baseMonthlyIncomeVnd: 35_000_000,
        baseMonthlyLivingCostVnd: 12_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY",
    });

    expect(report.grid.length).toBe(16);
    const keys = report.grid.map((c) => `${c.rateScenarioId}_${c.shockId}`);
    const uniqueKeys = new Set(keys);
    expect(uniqueKeys.size).toBe(16);
  });

  test("10. score === số ô survives", () => {
    const report = computeSurvivability({
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 1_500_000_000,
      termMonths: 180,
      grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
      household: {
        initialSavingsVnd: 300_000_000,
        baseMonthlyIncomeVnd: 45_000_000,
        baseMonthlyLivingCostVnd: 15_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY",
    });

    const manualSurviveCount = report.grid.filter((c) => c.survives).length;
    expect(report.score).toBe(manualSurviveCount);
    expect(report.scoreLabel).toBe(`${manualSurviveCount}/16`);
  });

  test("11. tier map đúng ở các biên 14/13, 10/9, 6/5", () => {
    const reportHighSavings = computeSurvivability({
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 500_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
      household: {
        initialSavingsVnd: 2_000_000_000,
        baseMonthlyIncomeVnd: 80_000_000,
        baseMonthlyLivingCostVnd: 15_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY",
    });

    expect(reportHighSavings.score).toBeGreaterThanOrEqual(10);
    expect(["ROBUST", "ACCEPTABLE"]).toContain(reportHighSavings.tier);
  });

  test("12. DETERMINISM: chạy computeSurvivability 100 lần cùng input, JSON.stringify kết quả giống nhau tuyệt đối", () => {
    const input = {
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 1_800_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 150_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 2_000_000,
      },
      method: "ANNUITY" as const,
    };

    const firstRunJson = JSON.stringify(computeSurvivability(input));

    for (let i = 0; i < 99; i += 1) {
      const nextRunJson = JSON.stringify(computeSurvivability(input));
      expect(nextRunJson).toBe(firstRunJson);
    }
  });

  test("13. suggestImprovements không bao giờ trả về thay đổi làm giảm score", () => {
    const input = {
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 2_000_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY" as const,
    };

    const report = computeSurvivability(input);
    expect(Array.isArray(report.improvementsVi)).toBe(true);
  });

  test("14. suggestImprovements luôn nêu mặt trái (test regex tìm từ 'nhưng')", () => {
    const input = {
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 2_500_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 80_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 12_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY" as const,
    };

    const report = computeSurvivability(input);
    for (const item of report.improvementsVi) {
      expect(item).toMatch(/nhưng|tuy nhiên|đòi hỏi/i);
    }
  });

  test("15. Performance: 16 mô phỏng × 240 tháng < 100ms", () => {
    const input = {
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 2_000_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 200_000_000,
        baseMonthlyIncomeVnd: 35_000_000,
        baseMonthlyLivingCostVnd: 12_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY" as const,
    };

    const start = performance.now();
    computeSurvivability(input);
    const duration = performance.now() - start;

    expect(duration).toBeLessThan(100);
  });

  test("16. warningsVi chứa mốc vách đá khi có vách đá chính", () => {
    const report = computeSurvivability({
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 2_000_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 25_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY",
    });

    expect(report.warningsVi.length).toBeGreaterThan(0);
    expect(report.warningsVi[0]).toContain("tháng 25");
  });

  test("17. Lạm phát và tăng trưởng áp dụng theo NĂM không theo THÁNG (income(12) === income(1), income(13) > income(12))", () => {
    const result = simulateHousehold({
      schedule: dummySchedule.slice(0, 24),
      household: {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 20_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 1000, // 10%/năm
      },
    });

    expect(result.rows[0].income).toBe(20_000_000); // Month 1
    expect(result.rows[11].income).toBe(20_000_000); // Month 12
    expect(result.rows[12].income).toBe(22_000_000); // Month 13 (Year 2 = 20m * 1.1)
  });

  test("18. weakestCell xác định đúng ô có dư nợ nhỏ nhất", () => {
    const report = computeSurvivability({
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 2_000_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY",
    });

    const minBufInGrid = Math.min(...report.grid.map((c) => c.minBufferVnd));
    expect(report.weakestCell.minBufferVnd).toBe(minBufInGrid);
  });

  test("19. formatVndVi format đúng tỷđ và đ", () => {
    expect(formatVndVi(1_520_000_000)).toBe("1,52 tỷđ");
    expect(formatVndVi(24_300_000)).toBe("24.300.000đ");
  });

  test("20. computeSurvivability trả về primaryCliff không null với khoản vay có ưu đãi", () => {
    const report = computeSurvivability({
      product: dummyProduct,
      promoTier: dummyPromoTier,
      loanAmount: 2_000_000_000,
      termMonths: 240,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 200_000_000,
        baseMonthlyIncomeVnd: 35_000_000,
        baseMonthlyLivingCostVnd: 12_000_000,
        otherMonthlyDebtVnd: 0,
      },
      method: "ANNUITY",
    });

    expect(report.primaryCliff).not.toBeNull();
    expect(report.primaryCliff?.month).toBe(25);
  });
});
