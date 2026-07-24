import type { LoanProduct, PromoTier } from "../data/schema";
import { BASE_RATE_SCENARIOS } from "../floating/scenarios";
import { buildRateSchedule } from "../floating/rate-schedule";
import { buildScheduleWithGrace } from "./grace-period";
import { detectCliffs, getPrimaryCliff } from "./cliff-detector";
import { simulateHousehold, type HouseholdInput } from "./household";
import { SHOCK_DEFINITIONS } from "./shocks";
import type { GraceConfig } from "./types";
import { formatVndVi, type SurvivabilityReport } from "./survivability";

/**
 * Đề xuất các giải pháp định lượng giúp tăng Điểm Sống Sót, kèm phân tích hai mặt (lợi ích vs đánh đổi).
 */
export function suggestImprovements(
  baseInput: {
    product: LoanProduct;
    promoTier: PromoTier;
    loanAmount: number;
    termMonths: number;
    grace: GraceConfig;
    household: HouseholdInput;
    method: "ANNUITY" | "EQUAL_PRINCIPAL";
  },
  baseReport: Omit<SurvivabilityReport, "improvementsVi">,
): string[] {
  const suggestions: string[] = [];
  const baseScore = baseReport.score;
  const { product, promoTier, loanAmount, termMonths, grace, household } = baseInput;

  // 1. Kéo dài kỳ hạn vay thêm 5 năm (+60 tháng)
  const newTerm = termMonths + 60;
  if (newTerm <= product.maxTermMonths) {
    const trialInput = { ...baseInput, termMonths: newTerm };
    const trialScore = computeTrialScore(trialInput);
    if (trialScore > baseScore) {
      const termYearsOld = Math.round(termMonths / 12);
      const termYearsNew = Math.round(newTerm / 12);
      suggestions.push(
        `Kéo dài kỳ hạn từ ${termYearsOld} lên ${termYearsNew} năm: điểm sống sót ${baseScore}/16 -> ${trialScore}/16. Khoản trả hàng tháng giảm, nhưng tổng chi phí lãi vay trong suốt kỳ hạn sẽ tăng thêm.`,
      );
    }
  }

  // 2. Giảm số tiền vay 10%
  const newAmount = Math.round(loanAmount * 0.9);
  if (newAmount > 0) {
    const trialInput = { ...baseInput, loanAmount: newAmount };
    const trialScore = computeTrialScore(trialInput);
    if (trialScore > baseScore) {
      const diffAmount = loanAmount - newAmount;
      suggestions.push(
        `Giảm 10% số tiền vay (${formatVndVi(diffAmount)}): điểm sống sót ${baseScore}/16 -> ${trialScore}/16. Giảm áp lực trả nợ tháng, nhưng bạn cần chuẩn bị thêm vốn tự có ban đầu.`,
      );
    }
  }

  // 3. Tăng quỹ dự phòng lên 6 tháng chi phí sinh hoạt
  const targetBuffer = (household.baseMonthlyLivingCostVnd ?? 0) * 6;
  if (household.initialSavingsVnd < targetBuffer) {
    const trialInput = {
      ...baseInput,
      household: { ...household, initialSavingsVnd: targetBuffer },
    };
    const trialScore = computeTrialScore(trialInput);
    if (trialScore > baseScore) {
      suggestions.push(
        `Tăng quỹ dự phòng lên 6 tháng chi phí sinh hoạt (${formatVndVi(targetBuffer)}): điểm sống sót ${baseScore}/16 -> ${trialScore}/16. Giúp gia tăng khả năng chịu đựng cú sốc, nhưng đòi hỏi thời gian tích luỹ thêm tiết kiệm.`,
      );
    }
  }

  return suggestions;
}

function computeTrialScore(input: {
  product: LoanProduct;
  promoTier: PromoTier;
  loanAmount: number;
  termMonths: number;
  grace: GraceConfig;
  household: HouseholdInput;
  method: "ANNUITY" | "EQUAL_PRINCIPAL";
}): number {
  const { product, promoTier, loanAmount, termMonths, grace, household, method } = input;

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
    grace,
    method,
  });
  const cliffs = detectCliffs(baseSchedule, grace, baseRateSched);
  const primaryCliff = getPrimaryCliff(cliffs);
  const onsetMonth = primaryCliff ? primaryCliff.month : Math.max(1, grace.principalGraceMonths + 1);

  let score = 0;
  const shockIds: (keyof typeof SHOCK_DEFINITIONS)[] = ["NONE", "JOB_LOSS_3M", "INCOME_DROP_30", "NEW_CHILD"];

  for (const scenario of BASE_RATE_SCENARIOS) {
    const rateSchedule = buildRateSchedule({ product, promoTier, termMonths, scenario });
    const schedule = buildScheduleWithGrace({ loanAmount, termMonths, rateSchedule, grace, method });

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
      if (sim.survives) score += 1;
    }
  }

  return score;
}
