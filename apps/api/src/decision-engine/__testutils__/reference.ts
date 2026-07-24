/**
 * REFERENCE IMPLEMENTATION — DÙNG CHO TEST CHÉO (CROSS-VALIDATION)
 * 
 * KHÔNG IMPORT FILE NÀY VÀO PRODUCTION CODE.
 * 
 * Viết theo cách ngây thơ nhất, ưu tiên tính độc lập và dễ đọc hơn hiệu năng.
 * Với ANNUITY: mỗi tháng kiểm tra rate có đổi so với tháng trước không, nếu đổi thì
 * tính lại EMI bằng vòng lặp bisection tìm EMI sao cho dư nợ về 0 sau nRemaining kỳ
 * (KHÔNG dùng công thức đóng PMT = P*i/(1-(1+i)^-n)).
 */

function bisectionEmi(balance: number, monthlyRate: number, nRemaining: number): number {
  if (nRemaining <= 0) return balance;
  if (monthlyRate === 0) return balance / nRemaining;

  let low = balance / nRemaining;
  let high = (balance * (1 + monthlyRate * nRemaining)) / nRemaining;

  for (let iter = 0; iter < 100; iter++) {
    const mid = (low + high) / 2;
    let b = balance;
    for (let k = 0; k < nRemaining; k++) {
      const interest = b * monthlyRate;
      const principal = mid - interest;
      b = b - principal;
    }
    if (b > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return (low + high) / 2;
}

export function naiveAmortize(
  loanAmount: number,
  termMonths: number,
  monthlyRates: number[],
  method: "ANNUITY" | "EQUAL_PRINCIPAL"
): { interest: number; principal: number; balance: number }[] {
  if (loanAmount <= 0 || termMonths <= 0 || monthlyRates.length < termMonths) {
    throw new Error("Invalid parameters for naiveAmortize");
  }

  const result: { interest: number; principal: number; balance: number }[] = [];
  let openingBalance = loanAmount;
  let currentEmi = 0;
  let prevRate: number | null = null;

  const equalPrincipalBase = Math.round(loanAmount / termMonths);

  for (let month = 1; month <= termMonths; month++) {
    const rate = monthlyRates[month - 1];
    const nRemaining = termMonths - month + 1;

    if (method === "ANNUITY") {
      if (prevRate === null || prevRate !== rate) {
        currentEmi = bisectionEmi(openingBalance, rate, nRemaining);
        prevRate = rate;
      }
    }

    const interest = Math.round(openingBalance * rate);
    let principal = 0;

    if (method === "ANNUITY") {
      principal = Math.round(currentEmi) - interest;
    } else {
      principal = equalPrincipalBase;
    }

    if (month === termMonths || principal > openingBalance) {
      principal = openingBalance;
    }

    const balance = openingBalance - principal;
    result.push({
      interest,
      principal,
      balance,
    });

    openingBalance = balance;
  }

  // Khớp chính xác dư nợ về 0 nếu còn lệch lẻ
  const principalSum = result.reduce((sum, r) => sum + r.principal, 0);
  const diff = loanAmount - principalSum;
  if (diff !== 0 && result.length > 0) {
    const last = result[result.length - 1];
    last.principal += diff;
    last.balance = 0;
  }

  return result;
}
