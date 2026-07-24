import type { InstallmentRow } from "../core/amortization";

export interface HouseholdInput {
  /** Quỹ dự phòng ban đầu (VND) sau khi đã trả vốn tự có. */
  initialSavingsVnd: number;
  /** Thu nhập hàng tháng cơ sở của hộ gia đình (VND). */
  baseMonthlyIncomeVnd: number;
  /** Chi phí sinh hoạt hàng tháng cơ sở của hộ gia đình (VND). */
  baseMonthlyLivingCostVnd: number;
  /** Các khoản nợ khác hàng tháng (VND). */
  otherMonthlyDebtVnd: number;
  /** Tăng trưởng thu nhập hàng năm, đơn vị bps (/năm, mặc định 800 = 8%). */
  incomeGrowthBps?: number;
  /** Lạm phát chi phí sinh hoạt hàng năm, đơn vị bps (/năm, mặc định 400 = 4%). */
  inflationBps?: number;
}

export interface CashflowRow {
  month: number;
  income: number;
  loanPayment: number;
  livingCost: number;
  otherDebt: number;
  /** Thặng dư hàng tháng (income - loanPayment - livingCost - otherDebt), có thể âm. */
  surplus: number;
  /** Số dư quỹ dự phòng tích luỹ (VND), có thể âm. */
  bufferBalance: number;
  /** Tỷ lệ DTI hàng tháng, đơn vị bps (10000 = 100%). */
  dtiBps: number;
}

export interface CashflowResult {
  rows: CashflowRow[];
  /** Tháng đầu tiên bufferBalance < 0 (1-indexed), null nếu luôn tích luỹ dương. */
  runwayMonth: number | null;
  /** Số dư quỹ dự phòng thấp nhất đạt tới trong suốt chu kỳ. */
  minBufferVnd: number;
  /** Tháng đạt số dư quỹ dự phòng thấp nhất. */
  minBufferMonth: number;
  /** Hộ gia đình có sống sót không (runwayMonth === null). */
  survives: boolean;
  /** Tỷ lệ DTI đỉnh cao nhất. */
  peakDtiBps: number;
  /** Tháng đạt DTI đỉnh. */
  peakDtiMonth: number;
}

/**
 * Mô phỏng dòng tiền hộ gia đình theo từng tháng với tăng trưởng thu nhập và lạm phát theo năm.
 */
export function simulateHousehold(input: {
  schedule: InstallmentRow[];
  household: HouseholdInput;
  incomeOverride?: (month: number, baseIncome: number) => number;
  costOverride?: (month: number, baseCost: number) => number;
}): CashflowResult {
  const { schedule, household, incomeOverride, costOverride } = input;

  const initialSavings = Math.max(0, household.initialSavingsVnd ?? 0);
  const baseIncome = Math.max(0, household.baseMonthlyIncomeVnd ?? 0);
  const baseCost = Math.max(0, household.baseMonthlyLivingCostVnd ?? 0);
  const otherDebt = Math.max(0, household.otherMonthlyDebtVnd ?? 0);
  const inflationBps = household.inflationBps ?? 400; // 4%/năm lạm phát
  // Thu nhập thực tế tăng trưởng nhẹ 1.5%/năm trên lạm phát (hoặc theo input)
  const growthBps = household.incomeGrowthBps !== undefined ? household.incomeGrowthBps : inflationBps + 150;

  const rows: CashflowRow[] = [];
  let currentBuffer = initialSavings;
  let runwayMonth: number | null = null;

  let minBufferVnd = initialSavings;
  let minBufferMonth = 0;
  let peakDtiBps = 0;
  let peakDtiMonth = 1;

  for (const row of schedule) {
    const month = row.month;
    // Công thức tăng trưởng & lạm phát theo năm (tối đa x1.8 thu nhập cơ sở)
    const yearIndex = Math.floor((month - 1) / 12);

    const incomeGrowthFactor = Math.min(1.8, Math.pow(1 + growthBps / 10_000, yearIndex));
    const inflationFactor = Math.pow(1 + inflationBps / 10_000, yearIndex);

    const rawIncome = Math.round(baseIncome * incomeGrowthFactor);
    const rawCost = Math.round(baseCost * inflationFactor);

    const income = incomeOverride ? incomeOverride(month, rawIncome) : rawIncome;
    const livingCost = costOverride ? costOverride(month, rawCost) : rawCost;

    const loanPayment = row.totalPayment;
    const surplus = income - loanPayment - livingCost - otherDebt;

    currentBuffer += surplus;

    // Tính DTI (bằng Bps, max 10000)
    let dtiBps = 10_000;
    if (income > 0) {
      dtiBps = Math.round(((loanPayment + otherDebt) / income) * 10_000);
    }

    if (currentBuffer < 0 && runwayMonth === null) {
      runwayMonth = month;
    }

    if (rows.length === 0 || currentBuffer < minBufferVnd) {
      minBufferVnd = currentBuffer;
      minBufferMonth = month;
    }

    if (dtiBps > peakDtiBps) {
      peakDtiBps = dtiBps;
      peakDtiMonth = month;
    }

    rows.push({
      month,
      income,
      loanPayment,
      livingCost,
      otherDebt,
      surplus,
      bufferBalance: currentBuffer,
      dtiBps,
    });
  }

  return {
    rows,
    runwayMonth,
    minBufferVnd,
    minBufferMonth,
    survives: runwayMonth === null,
    peakDtiBps,
    peakDtiMonth,
  };
}
