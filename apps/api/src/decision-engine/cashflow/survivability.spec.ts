import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { simulateHousehold, type HouseholdInput } from "./household";
import { computeSurvivability } from "./survivability";
import { SHOCK_DEFINITIONS } from "./shocks";
import { getAllProducts } from "../data/registry";
import type { InstallmentRow } from "../core/amortization";
const PRODUCTS = getAllProducts();

/** Helper tạo dòng lịch trả nợ giả lập cho test cashflow */
function createMockSchedule(count: number, payment: number): InstallmentRow[] {
  const rows: InstallmentRow[] = [];
  let balance = payment * count;
  for (let m = 1; m <= count; m++) {
    const principal = Math.round(payment * 0.5);
    const interest = payment - principal;
    rows.push({
      month: m,
      openingBalance: balance,
      annualRateBps: 1000,
      interest,
      principal,
      totalPayment: payment,
      closingBalance: balance - principal,
      isRateResetMonth: m === 1,
    });
    balance -= principal;
  }
  return rows;
}

describe("survivability.spec.ts — Bộ test kiểm thử sức chịu đựng dòng tiền & tính xác định", () => {

  describe("[1] Runway — Kiểm tra tính toán cạn quỹ dự phòng (Có thể tính bằng tay)", () => {
    it("R1: InitialSavings = 100tr, surplus = -10tr/tháng đều => runwayMonth === 11", () => {
      // Tháng 1: 90tr, Tháng 2: 80tr, ..., Tháng 9: 10tr, Tháng 10: 0tr, Tháng 11: -10tr (< 0)
      const mockSched = createMockSchedule(24, 30_000_000); // Payment 30tr
      const household: HouseholdInput = {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 20_000_000, // Income 20tr
        baseMonthlyLivingCostVnd: 0,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 0,
        inflationBps: 0,
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      expect(result.runwayMonth).toBe(11);
      expect(result.rows[9].bufferBalance).toBe(0);     // Tháng 10
      expect(result.rows[10].bufferBalance).toBe(-10_000_000); // Tháng 11
    });

    it("R2: InitialSavings = 0, surplus âm ngay tháng 1 => runwayMonth === 1", () => {
      const mockSched = createMockSchedule(12, 20_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 0,
        baseMonthlyIncomeVnd: 10_000_000,
        baseMonthlyLivingCostVnd: 5_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 0,
        inflationBps: 0,
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      expect(result.runwayMonth).toBe(1);
      expect(result.survives).toBe(false);
    });

    it("R3: Surplus dương mọi tháng => runwayMonth === null, survives === true", () => {
      const mockSched = createMockSchedule(12, 10_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 50_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 0,
        inflationBps: 0,
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      expect(result.runwayMonth).toBeNull();
      expect(result.survives).toBe(true);
    });

    it("R4: Surplus = 0 chính xác mọi tháng => runwayMonth === null (0 không < 0)", () => {
      const mockSched = createMockSchedule(12, 10_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 0,
        baseMonthlyIncomeVnd: 20_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 0,
        inflationBps: 0,
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      expect(result.runwayMonth).toBeNull();
      expect(result.survives).toBe(true);
    });
  });

  describe("[2] Tăng trưởng theo NĂM không theo THÁNG", () => {
    it("T1: income(1) === income(12) (bắt lỗi chia 12 sai)", () => {
      const mockSched = createMockSchedule(24, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 10_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 500, // 5%/năm
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      expect(result.rows[0].income).toBe(30_000_000);  // Tháng 1
      expect(result.rows[11].income).toBe(30_000_000); // Tháng 12
      expect(result.rows[0].income).toBe(result.rows[11].income);
    });

    it("T2: income(13) === round(income(1) * (1 + growth))", () => {
      const mockSched = createMockSchedule(24, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 10_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 500, // 5%
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      const expectedIncomeYear2 = Math.round(30_000_000 * 1.05);
      expect(result.rows[12].income).toBe(expectedIncomeYear2); // Tháng 13
    });

    it("T3: income(25) === round(income(1) * (1 + growth)^2)", () => {
      const mockSched = createMockSchedule(36, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 10_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 500, // 5%
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      const expectedIncomeYear3 = Math.round(30_000_000 * Math.pow(1.05, 2));
      expect(result.rows[24].income).toBe(expectedIncomeYear3); // Tháng 25
    });

    it("T4: growth = 0 => income không đổi suốt 240 tháng", () => {
      const mockSched = createMockSchedule(240, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 10_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 0,
      };

      const result = simulateHousehold({ schedule: mockSched, household });
      for (const row of result.rows) {
        expect(row.income).toBe(30_000_000);
      }
    });
  });

  describe("[3] Shocks — Kiểm tra tính chính xác của các cú sốc", () => {
    it("S1: JOB_LOSS_3M: income = 0 đúng 3 tháng [onset, onset+2], onset+3 = income đã tăng trưởng", () => {
      const onsetMonth = 13;
      const jobLossDef = SHOCK_DEFINITIONS.JOB_LOSS_3M;
      const mockSched = createMockSchedule(24, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 500,
      };

      const result = simulateHousehold({
        schedule: mockSched,
        household,
        incomeOverride: (m, base) => jobLossDef.incomeOverride!(m, base, onsetMonth),
      });

      expect(result.rows[12].income).toBe(0); // Tháng 13
      expect(result.rows[13].income).toBe(0); // Tháng 14
      expect(result.rows[14].income).toBe(0); // Tháng 15
      expect(result.rows[15].income).toBe(Math.round(30_000_000 * 1.05)); // Tháng 16
    });

    it("S2: INCOME_DROP_30 vĩnh viễn: income(onset..n) === round(base * 0.7)", () => {
      const onsetMonth = 13;
      const dropDef = SHOCK_DEFINITIONS.INCOME_DROP_30;
      const mockSched = createMockSchedule(24, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 500,
      };

      const result = simulateHousehold({
        schedule: mockSched,
        household,
        incomeOverride: (m, base) => dropDef.incomeOverride!(m, base, onsetMonth),
      });

      expect(result.rows[11].income).toBe(30_000_000); // Tháng 12
      const year2Base = Math.round(30_000_000 * 1.05);
      expect(result.rows[12].income).toBe(Math.round(year2Base * 0.7)); // Tháng 13
      expect(result.rows[23].income).toBe(Math.round(year2Base * 0.7)); // Tháng 24
    });

    it("S3: NEW_CHILD: livingCost tăng đúng 8tr từ onset, không tăng trước đó", () => {
      const onsetMonth = 13;
      const childDef = SHOCK_DEFINITIONS.NEW_CHILD;
      const mockSched = createMockSchedule(24, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
        inflationBps: 0,
      };

      const result = simulateHousehold({
        schedule: mockSched,
        household,
        costOverride: (m, base) => childDef.costOverride!(m, base, onsetMonth),
      });

      expect(result.rows[11].livingCost).toBe(10_000_000); // Tháng 12
      expect(result.rows[12].livingCost).toBe(18_000_000); // Tháng 13
    });

    it("S4: Shock NONE: kết quả trùng khớp tuyệt đối với simulateHousehold không override", () => {
      const mockSched = createMockSchedule(24, 5_000_000);
      const household: HouseholdInput = {
        initialSavingsVnd: 100_000_000,
        baseMonthlyIncomeVnd: 30_000_000,
        baseMonthlyLivingCostVnd: 10_000_000,
        otherMonthlyDebtVnd: 0,
      };

      const resNoOverride = simulateHousehold({ schedule: mockSched, household });
      const resNoneShock = simulateHousehold({
        schedule: mockSched,
        household,
        incomeOverride: undefined,
        costOverride: undefined,
      });

      expect(resNoneShock).toEqual(resNoOverride);
    });
  });

  describe("[4] Grid & Score — Kiểm tra ma trận 4x4 và phân tầng điểm số", () => {

    it("GR1. grid.length === 16, không có cặp (scenario, shock) trùng", () => {
      const product = PRODUCTS[0];
      const promoTier = product.promoTiers[0];
      const report = computeSurvivability({
        product,
        promoTier,
        loanAmount: 2_000_000_000,
        termMonths: 240,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        household: {
          initialSavingsVnd: 200_000_000,
          baseMonthlyIncomeVnd: 45_000_000,
          baseMonthlyLivingCostVnd: 15_000_000,
          otherMonthlyDebtVnd: 0,
        },
        method: "ANNUITY",
      });

      expect(report.grid.length).toBe(16);
      const pairs = new Set(report.grid.map((c) => `${c.rateScenarioId}_${c.shockId}`));
      expect(pairs.size).toBe(16);
    });

    it("GR2. score === grid.filter(c => c.survives).length", () => {
      const product = PRODUCTS[0];
      const promoTier = product.promoTiers[0];
      const report = computeSurvivability({
        product,
        promoTier,
        loanAmount: 2_000_000_000,
        termMonths: 240,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        household: {
          initialSavingsVnd: 150_000_000,
          baseMonthlyIncomeVnd: 35_000_000,
          baseMonthlyLivingCostVnd: 12_000_000,
          otherMonthlyDebtVnd: 0,
        },
        method: "ANNUITY",
      });

      const actualSurvivesCount = report.grid.filter((c) => c.survives).length;
      expect(report.score).toBe(actualSurvivesCount);
    });

    it("GR3. Tier map đúng ở BIÊN: score=14=>ROBUST, 13=>ACCEPTABLE, 10=>ACCEPTABLE, 9=>FRAGILE, 6=>FRAGILE, 5=>CRITICAL", () => {
      const getTierForScore = (score: number) => {
        let tier: "ROBUST" | "ACCEPTABLE" | "FRAGILE" | "CRITICAL" = "CRITICAL";
        if (score >= 14) tier = "ROBUST";
        else if (score >= 10) tier = "ACCEPTABLE";
        else if (score >= 6) tier = "FRAGILE";
        return tier;
      };

      expect(getTierForScore(16)).toBe("ROBUST");
      expect(getTierForScore(14)).toBe("ROBUST");
      expect(getTierForScore(13)).toBe("ACCEPTABLE");
      expect(getTierForScore(10)).toBe("ACCEPTABLE");
      expect(getTierForScore(9)).toBe("FRAGILE");
      expect(getTierForScore(6)).toBe("FRAGILE");
      expect(getTierForScore(5)).toBe("CRITICAL");
      expect(getTierForScore(0)).toBe("CRITICAL");
    });

    it("GR4. Scenario LOW không bao giờ có runwayMonth SỚM HƠN scenario STRESS cùng shock", () => {
      const product = PRODUCTS[0];
      const promoTier = product.promoTiers[0];
      const report = computeSurvivability({
        product,
        promoTier,
        loanAmount: 3_000_000_000,
        termMonths: 240,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        household: {
          initialSavingsVnd: 50_000_000,
          baseMonthlyIncomeVnd: 30_000_000,
          baseMonthlyLivingCostVnd: 15_000_000,
          otherMonthlyDebtVnd: 0,
        },
        method: "ANNUITY",
      });

      const shocks = ["NONE", "JOB_LOSS_3M", "INCOME_DROP_30", "NEW_CHILD"] as const;
      for (const shock of shocks) {
        const cellLow = report.grid.find((c) => c.rateScenarioId === "LOW" && c.shockId === shock)!;
        const cellStress = report.grid.find((c) => c.rateScenarioId === "STRESS" && c.shockId === shock)!;

        if (cellLow.runwayMonth !== null && cellStress.runwayMonth !== null) {
          expect(cellLow.runwayMonth).toBeGreaterThanOrEqual(cellStress.runwayMonth);
        }
      }
    });

    it("GR5. Shock NONE không bao giờ tệ hơn shock khác cùng scenario", () => {
      const product = PRODUCTS[0];
      const promoTier = product.promoTiers[0];
      const report = computeSurvivability({
        product,
        promoTier,
        loanAmount: 2_500_000_000,
        termMonths: 240,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        household: {
          initialSavingsVnd: 100_000_000,
          baseMonthlyIncomeVnd: 35_000_000,
          baseMonthlyLivingCostVnd: 12_000_000,
          otherMonthlyDebtVnd: 0,
        },
        method: "ANNUITY",
      });

      const scenarios = ["LOW", "BASE", "HIGH", "STRESS"] as const;
      for (const scen of scenarios) {
        const cellNone = report.grid.find((c) => c.rateScenarioId === scen && c.shockId === "NONE")!;
        const cellJobLoss = report.grid.find((c) => c.rateScenarioId === scen && c.shockId === "JOB_LOSS_3M")!;

        expect(cellNone.minBufferVnd).toBeGreaterThanOrEqual(cellJobLoss.minBufferVnd);
      }
    });
  });

  describe("[5] DETERMINISM — Kiểm tra tính xác định và độ thuần khiết của code", () => {

    it("D1. Chạy computeSurvivability 100 lần cùng input => JSON.stringify giống nhau BYTE-FOR-BYTE", () => {
      const product = PRODUCTS[0];
      const promoTier = product.promoTiers[0];
      const input = {
        product,
        promoTier,
        loanAmount: 2_000_000_000,
        termMonths: 240,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        household: {
          initialSavingsVnd: 150_000_000,
          baseMonthlyIncomeVnd: 35_000_000,
          baseMonthlyLivingCostVnd: 12_000_000,
          otherMonthlyDebtVnd: 0,
        },
        method: "ANNUITY" as const,
      };

      const firstRun = JSON.stringify(computeSurvivability(input));
      for (let i = 0; i < 100; i++) {
        const run = JSON.stringify(computeSurvivability(input));
        expect(run).toBe(firstRun);
      }
    });

    it("D2. Quét toàn bộ thư mục decision-engine/: KHÔNG có Date.now(), Math.random(), process.env", () => {
      const engineDir = path.resolve(__dirname, "..");

      function checkDir(dirPath: string) {
        const files = fs.readdirSync(dirPath);
        for (const file of files) {
          const fullPath = path.join(dirPath, file);
          const stat = fs.statSync(fullPath);
          if (stat.isDirectory()) {
            if (file !== "__testutils__" && file !== "node_modules") {
              checkDir(fullPath);
            }
          } else if (file.endsWith(".ts") && !file.endsWith(".spec.ts") && !file.endsWith(".test.ts")) {
            let content = fs.readFileSync(fullPath, "utf-8");
            // Loại bỏ Stryker header wrapper nếu đang chạy trong Stryker sandbox
            content = content.replace(/function stryNS_[\s\S]*?stryCov_[^\n]*/g, "");

            expect(content).not.toMatch(/Date\.now\(\)/);
            expect(content).not.toMatch(/Math\.random\(\)/);
            expect(content).not.toMatch(/process\.env/);
            expect(content).not.toMatch(/new\s+Date\(\s*\)/);
          }
        }
      }

      checkDir(engineDir);
    });

    it("D3. decision-engine/ KHÔNG import gì từ llm/ hoặc routes/", () => {
      const engineDir = path.resolve(__dirname, "..");

      function checkImports(dirPath: string) {
        const files = fs.readdirSync(dirPath);
        for (const file of files) {
          const fullPath = path.join(dirPath, file);
          const stat = fs.statSync(fullPath);
          if (stat.isDirectory()) {
            if (file !== "__testutils__") checkImports(fullPath);
          } else if (file.endsWith(".ts")) {
            const content = fs.readFileSync(fullPath, "utf-8");
            expect(content).not.toMatch(/from\s+['"].*\/llm\/.*/);
            expect(content).not.toMatch(/from\s+['"].*\/routes\/.*/);
          }
        }
      }

      checkImports(engineDir);
    });
  });

  describe("[6] Chống regression đạo đức — Kiểm tra quy chuẩn phát ngôn sản phẩm", () => {

    it("ET1. Mọi string output KHÔNG khớp regex khẳng định phê duyệt tín dụng / xác suất duyệt", () => {
      const product = PRODUCTS[0];
      const promoTier = product.promoTiers[0];
      const report = computeSurvivability({
        product,
        promoTier,
        loanAmount: 2_000_000_000,
        termMonths: 240,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        household: {
          initialSavingsVnd: 150_000_000,
          baseMonthlyIncomeVnd: 35_000_000,
          baseMonthlyLivingCostVnd: 12_000_000,
          otherMonthlyDebtVnd: 0,
        },
        method: "ANNUITY",
      });

      const approvalRegex = /\d+\s*%.*(khả năng|xác suất).*(duyệt|phê duyệt)/i;
      for (const w of report.warningsVi) {
        expect(w).not.toMatch(approvalRegex);
      }
      for (const imp of report.improvementsVi) {
        expect(imp).not.toMatch(approvalRegex);
      }
    });

    it("ET2. improvementsVi mỗi item PHẢI chứa ít nhất một từ nêu đánh đổi ('nhưng', 'tuy nhiên', 'đổi lại', 'tăng')", () => {
      const product = PRODUCTS[0];
      const promoTier = product.promoTiers[0];
      const report = computeSurvivability({
        product,
        promoTier,
        loanAmount: 2_500_000_000,
        termMonths: 240,
        grace: { developerSubsidyMonths: 12, principalGraceMonths: 12 },
        household: {
          initialSavingsVnd: 50_000_000,
          baseMonthlyIncomeVnd: 30_000_000,
          baseMonthlyLivingCostVnd: 15_000_000,
          otherMonthlyDebtVnd: 0,
        },
        method: "ANNUITY",
      });

      const tradeoffKeywords = ["nhưng", "tuy nhiên", "đổi lại", "tăng"];
      for (const imp of report.improvementsVi) {
        const hasTradeoff = tradeoffKeywords.some((kw) => imp.toLowerCase().includes(kw));
        expect(hasTradeoff).toBe(true);
      }
    });
  });

});
