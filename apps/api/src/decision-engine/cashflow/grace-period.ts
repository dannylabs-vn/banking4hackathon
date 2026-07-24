import type { InstallmentRow } from "../core/amortization";
import type { GraceConfig } from "./types";

interface GraceRatePeriod {
  fromMonth: number;
  toMonth: number;
  annualRateBps: number;
  kind?: "PROMO" | "FLOATING";
}

function monthlyRate(annualRateBps: number): number {
  return annualRateBps / 10_000 / 12;
}

function calcEmi(balance: number, annualRateBps: number, nRemaining: number): number {
  if (nRemaining <= 0) return balance;
  const i = monthlyRate(annualRateBps);
  if (i === 0) return Math.round(balance / nRemaining);
  const emi = (balance * i) / (1 - Math.pow(1 + i, -nRemaining));
  return Math.round(emi);
}

function periodForMonth(rateSchedule: GraceRatePeriod[], month: number): GraceRatePeriod {
  const period = rateSchedule.find((item) => month >= item.fromMonth && month <= item.toMonth);
  if (!period) throw new Error(`Không tìm thấy khung lãi suất cho tháng ${month}`);
  return period;
}

/**
 * Xây dựng lịch trả nợ tích hợp hỗ trợ lãi suất từ CĐT và ân hạn nợ gốc (chuẩn Việt Nam).
 */
export function buildScheduleWithGrace(input: {
  loanAmount: number;
  termMonths: number;
  rateSchedule: GraceRatePeriod[];
  grace: GraceConfig;
  method: "ANNUITY" | "EQUAL_PRINCIPAL";
}): InstallmentRow[] {
  const { loanAmount, termMonths, rateSchedule, grace, method } = input;

  if (!Number.isInteger(loanAmount) || loanAmount <= 0) {
    throw new Error("Số tiền vay phải là số nguyên dương VND");
  }
  if (!Number.isInteger(termMonths) || termMonths <= 0) {
    throw new Error("Thời hạn vay phải là số nguyên dương (tháng)");
  }
  if (grace.principalGraceMonths >= termMonths) {
    throw new Error("Số tháng ân hạn nợ gốc phải nhỏ hơn tổng thời hạn vay");
  }
  if (grace.developerSubsidyMonths >= termMonths) {
    throw new Error("Số tháng hỗ trợ lãi suất CĐT phải nhỏ hơn tổng thời hạn vay");
  }

  const rows: InstallmentRow[] = [];
  let openingBalance = loanAmount;
  const remainingPrincipalMonths = termMonths - grace.principalGraceMonths;

  let currentPeriodStart = -1;
  let currentEmi = 0;

  for (let month = 1; month <= termMonths; month += 1) {
    const period = periodForMonth(rateSchedule, month);
    const isRateResetMonth = month === period.fromMonth;
    const i = monthlyRate(period.annualRateBps);

    // Tính lãi suất thực tế phát sinh trong tháng
    const fullInterest = Math.round(openingBalance * i);

    // Hỗ trợ lãi suất CĐT: nếu đang trong subsidyMonths, người vay trả 0đ tiền lãi
    const isSubsidized = month <= grace.developerSubsidyMonths;
    const borrowerInterest = isSubsidized ? 0 : fullInterest;

    // Ân hạn gốc: nếu đang trong principalGraceMonths, gốc người vay trả = 0
    const isPrincipalGrace = month <= grace.principalGraceMonths;

    let principal = 0;
    let totalPayment = 0;

    if (!isPrincipalGrace) {
      // Đã hết ân hạn gốc: phân bổ nợ gốc trên số tháng còn lại
      const monthsElapsedPostGrace = month - grace.principalGraceMonths; // 1-indexed post grace
      const nRemainingForPrincipal = remainingPrincipalMonths - monthsElapsedPostGrace + 1;

      if (method === "ANNUITY") {
        if (currentPeriodStart !== period.fromMonth || isPrincipalGrace) {
          currentEmi = calcEmi(openingBalance, period.annualRateBps, nRemainingForPrincipal);
          currentPeriodStart = period.fromMonth;
        }
        totalPayment = currentEmi;
        principal = totalPayment - borrowerInterest;
        if (principal < 0) principal = 0;
      } else {
        // EQUAL_PRINCIPAL
        principal = Math.round(openingBalance / nRemainingForPrincipal);
        totalPayment = principal + borrowerInterest;
      }
    } else {
      // Đang trong thời gian ân hạn gốc
      principal = 0;
      totalPayment = borrowerInterest;
    }

    // Tháng cuối cùng hoặc khi principal vượt quá dư nợ còn lại
    if (month === termMonths || principal > openingBalance) {
      if (!isPrincipalGrace) {
        principal = openingBalance;
        totalPayment = principal + borrowerInterest;
      }
    }

    const closingBalance = openingBalance - principal;

    rows.push({
      month,
      openingBalance,
      annualRateBps: period.annualRateBps,
      interest: borrowerInterest,
      principal,
      totalPayment,
      closingBalance,
      isRateResetMonth,
    });

    openingBalance = closingBalance;
  }

  // Khớp chính xác dư nợ cuối cùng về 0 & tổng gốc đúng bằng khoản vay
  if (rows.length > 0) {
    const sumPrincipal = rows.reduce((sum, r) => sum + r.principal, 0);
    const diff = loanAmount - sumPrincipal;
    if (diff !== 0) {
      const lastRow = rows[rows.length - 1];
      lastRow.principal += diff;
      lastRow.totalPayment += diff;
      lastRow.closingBalance = 0;
    }
  }

  const finalSumPrincipal = rows.reduce((sum, r) => sum + r.principal, 0);
  if (finalSumPrincipal !== loanAmount) {
    throw new Error(`Lỗi Reconcile: Tổng nợ gốc (${finalSumPrincipal}) không bằng khoản vay (${loanAmount})`);
  }
  if (rows[rows.length - 1].closingBalance !== 0) {
    throw new Error("Lỗi Reconcile: Dư nợ cuối kỳ không bằng 0");
  }

  return rows;
}
