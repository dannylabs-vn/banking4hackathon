import type { Bps } from "../data/schema";
import type { InstallmentRow } from "../core/amortization";

export interface PaymentShockReport {
  scenarioId: string;
  promoMonthlyPayment: number;
  firstPostPromoPayment: number;
  peakMonthlyPayment: number;
  peakMonth: number;
  /** (peak - promo) / promo, bps. */
  shockMagnitudeBps: Bps;
  dtiByMonth: { month: number; dtiBps: Bps }[];
  /** Tháng đầu tiên DTI vượt ngưỡng cảnh báo. */
  firstBreachMonth: number | null;
  breachDtiBps: Bps | null;
  totalInterestPaid: number;
  warningsVi: string[];
}

function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString("vi-VN")}đ`;
}

function formatPercentFromBps(value: Bps): string {
  return `${(value / 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

function safeDtiBps(payment: number, otherMonthlyDebt: number, monthlyIncome: number): Bps {
  if (monthlyIncome <= 0) return 0;
  return Math.round(((payment + otherMonthlyDebt) / monthlyIncome) * 10_000);
}

/** Phân tích payment shock và DTI theo từng tháng từ lịch trả nợ đã tính. */
export function analyzePaymentShock(input: {
  scenarioId: string;
  schedule: InstallmentRow[];
  promoMonths: number;
  monthlyIncome: number;
  otherMonthlyDebt?: number;
  warningThresholdBps?: Bps;
}): PaymentShockReport {
  const {
    scenarioId,
    schedule,
    promoMonths,
    monthlyIncome,
    otherMonthlyDebt = 0,
    warningThresholdBps = 5000,
  } = input;

  if (schedule.length === 0) throw new Error("schedule must not be empty");

  const promoMonthlyPayment = schedule[0].totalPayment;
  const firstPostPromoRow = promoMonths < schedule.length ? schedule[promoMonths] : schedule[0];
  const firstPostPromoPayment = firstPostPromoRow.totalPayment;
  const peakRow = schedule.reduce((peak, row) =>
    row.totalPayment > peak.totalPayment ? row : peak,
  schedule[0]);
  const peakMonthlyPayment = peakRow.totalPayment;
  const peakMonth = peakRow.month;
  const shockMagnitudeBps = promoMonths >= schedule.length || promoMonthlyPayment <= 0
    ? 0
    : Math.max(0, Math.round(((peakMonthlyPayment - promoMonthlyPayment) / promoMonthlyPayment) * 10_000));

  const dtiByMonth = schedule.map((row) => ({
    month: row.month,
    dtiBps: safeDtiBps(row.totalPayment, otherMonthlyDebt, monthlyIncome),
  }));
  const breach = monthlyIncome <= 0
    ? null
    : dtiByMonth.find((row) => row.dtiBps > warningThresholdBps) ?? null;

  const warningsVi: string[] = [];
  if (monthlyIncome <= 0) {
    warningsVi.push("Không đủ dữ liệu thu nhập hàng tháng để tính DTI; hệ thống không trả Infinity hoặc NaN.");
  }
  if (promoMonths >= schedule.length) {
    warningsVi.push("Toàn bộ kỳ vay nằm trong giai đoạn ưu đãi, nên payment shock sau ưu đãi bằng 0.");
  } else if (shockMagnitudeBps > 0) {
    warningsVi.push(
      `Từ tháng ${firstPostPromoRow.month}, khoản trả hàng tháng tăng từ ${formatVnd(promoMonthlyPayment)} lên ${formatVnd(firstPostPromoPayment)}; đỉnh cao nhất là ${formatVnd(peakMonthlyPayment)} tại tháng ${peakMonth} (+${formatPercentFromBps(shockMagnitudeBps)}).`,
    );
  }
  if (breach) {
    warningsVi.push(
      `DTI vượt ngưỡng an toàn ${formatPercentFromBps(warningThresholdBps)} từ tháng ${breach.month}, đạt ${formatPercentFromBps(breach.dtiBps)}.`,
    );
  }

  return {
    scenarioId,
    promoMonthlyPayment,
    firstPostPromoPayment,
    peakMonthlyPayment,
    peakMonth,
    shockMagnitudeBps,
    dtiByMonth,
    firstBreachMonth: breach?.month ?? null,
    breachDtiBps: breach?.dtiBps ?? null,
    totalInterestPaid: schedule.reduce((sum, row) => sum + row.interest, 0),
    warningsVi,
  };
}
