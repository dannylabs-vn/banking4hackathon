import type { LoanProduct, PromoTier } from "../data/schema";
import { BASE_RATE_SCENARIOS } from "../floating/scenarios";
import { buildRateSchedule } from "../floating/rate-schedule";
import { buildScheduleWithGrace } from "./grace-period";
import { detectCliffs, getPrimaryCliff } from "./cliff-detector";
import { simulateHousehold, type HouseholdInput } from "./household";
import { SHOCK_DEFINITIONS, type ShockId } from "./shocks";
import type { CliffEvent, GraceConfig } from "./types";
import { suggestImprovements } from "./improvements";

export interface GridCell {
  rateScenarioId: "LOW" | "BASE" | "HIGH" | "STRESS";
  shockId: ShockId;
  runwayMonth: number | null;
  minBufferVnd: number;
  peakDtiBps: number;
  survives: boolean;
  status: "SAFE" | "TIGHT" | "FAIL";
}

export interface SurvivabilityReport {
  grid: GridCell[];
  score: number;
  scoreLabel: string;
  tier: "ROBUST" | "ACCEPTABLE" | "FRAGILE" | "CRITICAL";
  weakestCell: GridCell;
  primaryCliff: CliffEvent | null;
  warningsVi: string[];
  improvementsVi: string[];
}

export function formatVndVi(amount: number): string {
  if (Math.abs(amount) >= 1_000_000_000) {
    const b = (amount / 1_000_000_000).toFixed(2).replace(".", ",");
    return `${b} tỷđ`;
  }
  return amount.toLocaleString("vi-VN") + "đ";
}

export function computeSurvivability(input: {
  product: LoanProduct;
  promoTier: PromoTier;
  loanAmount: number;
  termMonths: number;
  grace: GraceConfig;
  household: HouseholdInput;
  method: "ANNUITY" | "EQUAL_PRINCIPAL";
}): SurvivabilityReport {
  const { product, promoTier, loanAmount, termMonths, grace, household, method } = input;

  const maxGraceAllowed = Math.max(0, termMonths - 1);
  const effectiveGrace: GraceConfig = {
    developerSubsidyMonths: Math.min(Math.max(0, grace.developerSubsidyMonths ?? 0), maxGraceAllowed),
    principalGraceMonths: Math.min(Math.max(0, grace.principalGraceMonths ?? 0), maxGraceAllowed),
    borrowerPaysPrincipalDuringSubsidy: grace.borrowerPaysPrincipalDuringSubsidy ?? false,
  };

  // 1. Tạo lịch trả nợ cơ sở (Base Rate Scenario) để tìm vách đá chính
  const baseRateSched = buildRateSchedule({
    product,
    promoTier,
    termMonths,
    scenario: BASE_RATE_SCENARIOS.find((s) => s.id === "BASE")!,
  });
  const baseSchedule = buildScheduleWithGrace({
    loanAmount,
    termMonths,
    rateSchedule: baseRateSched,
    grace: effectiveGrace,
    method,
  });
  const cliffs = detectCliffs(baseSchedule, effectiveGrace, baseRateSched);
  const primaryCliff = getPrimaryCliff(cliffs);

  // Mốc vách đá chính dùng làm điểm kích hoạt shock (onsetMonth)
  const onsetMonth = primaryCliff ? primaryCliff.month : Math.max(1, grace.principalGraceMonths + 1);

  const grid: GridCell[] = [];
  let score = 0;

  const shockIds: ShockId[] = ["NONE", "JOB_LOSS_3M", "INCOME_DROP_30", "NEW_CHILD"];

  for (const scenario of BASE_RATE_SCENARIOS) {
    const rateSchedule = buildRateSchedule({
      product,
      promoTier,
      termMonths,
      scenario,
    });
    const schedule = buildScheduleWithGrace({
      loanAmount,
      termMonths,
      rateSchedule,
      grace: effectiveGrace,
      method,
    });

    for (const shockId of shockIds) {
      const shockDef = SHOCK_DEFINITIONS[shockId];

      const sim = simulateHousehold({
        schedule,
        household,
        incomeOverride: shockDef.incomeOverride
          ? (m, base) => shockDef.incomeOverride!(m, base, onsetMonth)
          : undefined,
        costOverride: shockDef.costOverride
          ? (m, base) => shockDef.costOverride!(m, base, onsetMonth)
          : undefined,
      });

      // Chuẩn prudential: Sống sót khi không cạn quỹ VÀ Tỷ lệ DTI đỉnh <= 75%
      const survives = sim.survives && sim.peakDtiBps <= 7500;
      if (survives) score += 1;

      let status: "SAFE" | "TIGHT" | "FAIL" = "FAIL";
      if (survives) {
        const tightThreshold = (household.baseMonthlyLivingCostVnd ?? 0) * 3;
        status = sim.minBufferVnd >= tightThreshold && sim.peakDtiBps <= 5500 ? "SAFE" : "TIGHT";
      }

      grid.push({
        rateScenarioId: scenario.id,
        shockId,
        runwayMonth: sim.runwayMonth,
        minBufferVnd: sim.minBufferVnd,
        peakDtiBps: sim.peakDtiBps,
        survives,
        status,
      });
    }
  }

  let tier: "ROBUST" | "ACCEPTABLE" | "FRAGILE" | "CRITICAL" = "CRITICAL";
  if (score >= 14) tier = "ROBUST";
  else if (score >= 10) tier = "ACCEPTABLE";
  else if (score >= 6) tier = "FRAGILE";

  // Tìm weakestCell: cell có minBufferVnd thấp nhất
  let weakestCell = grid[0];
  for (const cell of grid) {
    if (cell.minBufferVnd < weakestCell.minBufferVnd) {
      weakestCell = cell;
    }
  }

  // Cảnh báo tiếng Việt tự nhiên với con số cụ thể
  const warningsVi: string[] = [];
  if (primaryCliff) {
    const beforeStr = formatVndVi(primaryCliff.paymentBefore);
    const afterStr = formatVndVi(primaryCliff.paymentAfter);
    if (weakestCell.runwayMonth !== null) {
      warningsVi.push(
        `Từ tháng ${primaryCliff.month}, khoản trả tăng từ ${beforeStr} lên ${afterStr}. Quỹ dự phòng ${formatVndVi(
          household.initialSavingsVnd,
        )} của bạn sẽ cạn ở tháng ${weakestCell.runwayMonth} trong kịch bản căng thẳng.`,
      );
    } else {
      warningsVi.push(
        `Từ tháng ${primaryCliff.month}, khoản trả tăng vọt từ ${beforeStr} lên ${afterStr} (${primaryCliff.causesVi.join(
          ", ",
        )}).`,
      );
    }
  }

  if (score < 10) {
    warningsVi.push(
      `Điểm sống sót đạt ${score}/16 (${tier}). Hộ gia đình có nguy cơ mất khả năng thanh toán khi gặp cú sốc thu nhập hoặc lãi suất tăng cao.`,
    );
  }

  const reportPartial: SurvivabilityReport = {
    grid,
    score,
    scoreLabel: `${score}/16`,
    tier,
    weakestCell,
    primaryCliff,
    warningsVi,
    improvementsVi: [],
  };

  // Tính toán gợi ý cải thiện định lượng
  reportPartial.improvementsVi = suggestImprovements(input, reportPartial);

  return reportPartial;
}
