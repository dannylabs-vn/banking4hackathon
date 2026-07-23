export type RiskLevel = 'low' | 'medium' | 'high';

export interface RiskResult {
  score: number;
  level: RiskLevel;
}

/**
 * Weighted risk score: higher DTI and longer term push risk up.
 * Deterministic weighted scoring, no LLM.
 */
export function scoreRisk(dti: number, termMonths: number): RiskResult {
  const dtiComponent = Math.min(dti / 0.6, 1.5);
  const termComponent = Math.min(termMonths / 84, 1);
  const score = Math.round((dtiComponent * 0.7 + termComponent * 0.3) * 100) / 100;

  let level: RiskLevel = 'low';
  if (score > 0.85) level = 'high';
  else if (score > 0.5) level = 'medium';

  return { score, level };
}
