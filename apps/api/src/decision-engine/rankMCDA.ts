export interface RankInput {
  packageId: string;
  laiSuat: number;
  riskScore: number;
  hanMuc?: number;
  thoiHanMax?: number;
  phiPat?: number;
  giaiNganNhanh?: number;
}

export interface RankedResult extends RankInput {
  score: number;
  breakdown: { lai_suat_thap: number; giai_ngan_nhanh: number; do_an_toan: number };
}

const BASE_WEIGHTS = { w1: 0.5, w2: 0.3, w3: 0.2 }; // rate, risk-safety, disbursement speed / extra attributes

/**
 * Simple MCDA weighted-sum ranking: score = w1*(1/rate) + w2*(1/risk) + w3*(speed/attributes).
 * Supports both standard priority flags and continuous slider weight parameters.
 */
export function rankMCDA(candidates: RankInput[], priorities: string[] = []): RankedResult[] {
  const weights = { ...BASE_WEIGHTS };

  let customRate = -1;
  let customLtv = 0;
  let customTerm = 0;
  let customPenalty = 0;

  for (const p of priorities) {
    if (p.startsWith("weight_interest:")) customRate = parseFloat(p.split(":")[1]);
    else if (p.startsWith("weight_ltv:")) customLtv = parseFloat(p.split(":")[1]);
    else if (p.startsWith("weight_term:")) customTerm = parseFloat(p.split(":")[1]);
    else if (p.startsWith("weight_penalty:")) customPenalty = parseFloat(p.split(":")[1]);
  }

  if (customRate >= 0) {
    // Continuous slider weight mode
    const totalCustom = customRate + customLtv + customTerm + customPenalty || 1;
    weights.w1 = (customRate / totalCustom) * 0.7 + 0.1;
    weights.w3 = ((customLtv + customTerm + customPenalty) / totalCustom) * 0.6;
    weights.w2 = 1.0 - weights.w1 - weights.w3;
  } else {
    // Discrete flag mode
    if (priorities.includes('lai_suat_thap')) weights.w1 += 0.2;
    if (priorities.includes('giai_ngan_nhanh')) weights.w3 += 0.2;
    if (priorities.includes('han_muc_cao')) weights.w3 += 0.2;
    if (priorities.includes('thoi_han_dai')) weights.w3 += 0.15;
    if (priorities.includes('phi_pat_it')) weights.w1 += 0.15;

    const total = weights.w1 + weights.w2 + weights.w3;
    weights.w1 /= total;
    weights.w2 /= total;
    weights.w3 /= total;
  }

  return candidates
    .map((c) => {
      const rateComponent = 1 / Math.max(c.laiSuat, 0.1);
      const riskComponent = 1 / Math.max(c.riskScore, 0.05);

      // Attribute score boost from LTV, Term, and Penalty when custom weights are active
      let attributeBonus = c.giaiNganNhanh ?? 0.5;
      if (customRate >= 0) {
        const ltvBoost = (c.hanMuc ?? 5_000_000_000) / 10_000_000_000;
        const termBoost = (c.thoiHanMax ?? 240) / 360;
        const penaltyBoost = 1.5 / Math.max(c.phiPat ?? 1.5, 0.1);

        const attributeWeightSum = customLtv + customTerm + customPenalty || 1;
        attributeBonus =
          (customLtv * ltvBoost + customTerm * termBoost + customPenalty * penaltyBoost) /
          attributeWeightSum;
      }

      const score = weights.w1 * rateComponent + weights.w2 * riskComponent + weights.w3 * attributeBonus;
      return {
        ...c,
        score: Math.round(score * 1000) / 1000,
        breakdown: {
          lai_suat_thap: Math.round(weights.w1 * rateComponent * 1000) / 1000,
          giai_ngan_nhanh: Math.round(weights.w3 * attributeBonus * 1000) / 1000,
          do_an_toan: Math.round(weights.w2 * riskComponent * 1000) / 1000,
        },
      };
    })
    .sort((a, b) => b.score - a.score);
}
