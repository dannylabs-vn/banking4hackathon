export interface MonthlyPaymentResult {
  /** Principal portion, flat per month (declining-balance schedule) */
  goc: number;
  /** Interest portion in the first month */
  laiThangDau: number;
  /** Total payment due in the first month (goc + laiThangDau) */
  tongThangDau: number;
}

/**
 * Declining-balance monthly payment calculator — tinhTraGopGiamDan.
 * Pure function, no LLM, no I/O. Directly runnable in a terminal for the demo's
 * "prove the numbers aren't AI-invented" moment.
 */
export function calcMonthlyPayment(
  soTien: number,
  laiSuatNamPercent: number,
  thoiHanThang: number
): MonthlyPaymentResult {
  if (thoiHanThang <= 0) throw new Error('thoiHanThang must be positive');
  if (soTien <= 0) throw new Error('soTien must be positive');

  const laiThang = laiSuatNamPercent / 12 / 100;
  const goc = soTien / thoiHanThang;
  const laiThangDau = soTien * laiThang;

  return {
    goc: Math.round(goc),
    laiThangDau: Math.round(laiThangDau),
    tongThangDau: Math.round(goc + laiThangDau),
  };
}
