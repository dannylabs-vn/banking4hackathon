export interface DTIResult {
  dti: number;
  withinLimit: boolean;
}

/** Affordability cap per the design doc: monthly payment / income should not exceed this. */
export const DTI_CAP = 0.6;

/**
 * Debt-to-income ratio: (monthly loan payment + existing monthly debt) / monthly income.
 * In plain English: of every dong the customer earns each month, how much is already
 * committed to debt payments. `withinLimit` is true when the ratio stays at or under
 * DTI_CAP (0.6 = 60% of income). If income is zero or negative, DTI is treated as
 * infinite and never within limit. Pure function, no LLM, no I/O.
 */
export function calcDTI(
  monthlyPayment: number,
  monthlyIncome: number,
  existingMonthlyDebt = 0,
): DTIResult {
  if (monthlyIncome <= 0) return { dti: Infinity, withinLimit: false };
  const dti = (monthlyPayment + existingMonthlyDebt) / monthlyIncome;
  return { dti: Math.round(dti * 1000) / 1000, withinLimit: dti <= DTI_CAP };
}
