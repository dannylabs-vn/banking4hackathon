import { describe, test, expect } from "vitest";
import { buildScheduleWithGrace } from "./grace-period";
import { detectCliffs, getPrimaryCliff } from "./cliff-detector";
import type { RatePeriod } from "../floating/rate-schedule";

describe("Cashflow Grace Period & Cliff Detector Engine", () => {
  const sampleRateSchedule: RatePeriod[] = [
    { fromMonth: 1, toMonth: 24, annualRateBps: 750, kind: "PROMO" },
    { fromMonth: 25, toMonth: 240, annualRateBps: 1150, kind: "FLOATING" },
  ];

  test("1. subsidy 24 + grace 24 + term 240: payment(24) === 0, payment(25) > 0, severity CLIFF, multiplier null", () => {
    const schedule = buildScheduleWithGrace({
      loanAmount: 2_000_000_000,
      termMonths: 240,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      method: "ANNUITY",
    });

    expect(schedule[23].totalPayment).toBe(0); // Month 24
    expect(schedule[24].totalPayment).toBeGreaterThan(0); // Month 25

    const cliffs = detectCliffs(
      schedule,
      { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      sampleRateSchedule,
    );
    const primary = getPrimaryCliff(cliffs);

    expect(primary).not.toBeNull();
    expect(primary?.month).toBe(25);
    expect(primary?.severity).toBe("CLIFF");
    expect(primary?.multiplier).toBeNull();
    expect(primary?.deltaVnd).toBeGreaterThan(0);
  });

  test("2. subsidy 24 + grace 0: payment(1..24) chỉ có principal, interest === 0", () => {
    const schedule = buildScheduleWithGrace({
      loanAmount: 1_200_000_000,
      termMonths: 120,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 0 },
      method: "ANNUITY",
    });

    for (let m = 0; m < 24; m += 1) {
      expect(schedule[m].interest).toBe(0);
      expect(schedule[m].principal).toBeGreaterThan(0);
      expect(schedule[m].totalPayment).toBe(schedule[m].principal);
    }
  });

  test("3. subsidy 0 + grace 24: payment(1..24) chỉ có interest, principal === 0", () => {
    const schedule = buildScheduleWithGrace({
      loanAmount: 1_500_000_000,
      termMonths: 180,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 0, principalGraceMonths: 24 },
      method: "ANNUITY",
    });

    for (let m = 0; m < 24; m += 1) {
      expect(schedule[m].principal).toBe(0);
      expect(schedule[m].interest).toBeGreaterThan(0);
      expect(schedule[m].totalPayment).toBe(schedule[m].interest);
    }
  });

  test("4. sum(principal) === loanAmount trong CẢ 3 trường hợp trên", () => {
    const s1 = buildScheduleWithGrace({
      loanAmount: 2_000_000_000,
      termMonths: 240,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      method: "ANNUITY",
    });
    const s2 = buildScheduleWithGrace({
      loanAmount: 1_200_000_000,
      termMonths: 120,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 0 },
      method: "ANNUITY",
    });
    const s3 = buildScheduleWithGrace({
      loanAmount: 1_500_000_000,
      termMonths: 180,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 0, principalGraceMonths: 24 },
      method: "ANNUITY",
    });

    expect(s1.reduce((sum, r) => sum + r.principal, 0)).toBe(2_000_000_000);
    expect(s2.reduce((sum, r) => sum + r.principal, 0)).toBe(1_200_000_000);
    expect(s3.reduce((sum, r) => sum + r.principal, 0)).toBe(1_500_000_000);
  });

  test("5. EMI sau ân hạn CAO HƠN EMI của khoản vay tương đương không ân hạn (chứng minh nRemaining đúng)", () => {
    const withGrace = buildScheduleWithGrace({
      loanAmount: 2_000_000_000,
      termMonths: 240,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      method: "ANNUITY",
    });

    const noGrace = buildScheduleWithGrace({
      loanAmount: 2_000_000_000,
      termMonths: 240,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 0, principalGraceMonths: 0 },
      method: "ANNUITY",
    });

    // Sau tháng 24 (tháng 25), EMI khoản vay ân hạn 24 tháng (chỉ còn 216 tháng để trả gốc) phải cao hơn
    expect(withGrace[24].totalPayment).toBeGreaterThan(noGrace[24].totalPayment);
  });

  test("6. grace >= term => throw error tiếng Việt", () => {
    expect(() =>
      buildScheduleWithGrace({
        loanAmount: 1_000_000_000,
        termMonths: 60,
        rateSchedule: sampleRateSchedule,
        grace: { developerSubsidyMonths: 0, principalGraceMonths: 60 },
        method: "ANNUITY",
      }),
    ).toThrow("Số tháng ân hạn nợ gốc phải nhỏ hơn tổng thời hạn vay");
  });

  test("7. Property test: 500 input ngẫu nhiên đều thoả sum(principal) === loanAmount và closingBalance === 0", () => {
    for (let i = 0; i < 500; i += 1) {
      const loanAmount = 500_000_000 + ((i * 19_000_000) % 9_500_000_000);
      const termMonths = 60 + (i % 301); // 60..360
      const graceMonths = i % 37; // 0..36

      if (graceMonths >= termMonths) continue;

      const customRateSchedule: RatePeriod[] = [
        { fromMonth: 1, toMonth: termMonths, annualRateBps: 800 + (i % 500), kind: "FLOATING" },
      ];

      const schedule = buildScheduleWithGrace({
        loanAmount,
        termMonths,
        rateSchedule: customRateSchedule,
        grace: { developerSubsidyMonths: graceMonths, principalGraceMonths: graceMonths },
        method: i % 2 === 0 ? "ANNUITY" : "EQUAL_PRINCIPAL",
      });

      const sumP = schedule.reduce((acc, r) => acc + r.principal, 0);
      expect(sumP).toBe(loanAmount);
      expect(schedule[schedule.length - 1].closingBalance).toBe(0);
    }
  });

  test("8. detectCliffs trả mảng rỗng khi lãi suất phẳng và không ân hạn", () => {
    const flatSchedule: RatePeriod[] = [
      { fromMonth: 1, toMonth: 120, annualRateBps: 900, kind: "FLOATING" },
    ];
    const schedule = buildScheduleWithGrace({
      loanAmount: 1_000_000_000,
      termMonths: 120,
      rateSchedule: flatSchedule,
      grace: { developerSubsidyMonths: 0, principalGraceMonths: 0 },
      method: "EQUAL_PRINCIPAL",
    });

    const cliffs = detectCliffs(
      schedule,
      { developerSubsidyMonths: 0, principalGraceMonths: 0 },
      flatSchedule,
    );
    expect(cliffs.length).toBe(0);
  });

  test("9. causesVi chứa cả 2 nguyên nhân khi subsidy và grace kết thúc cùng tháng", () => {
    const schedule = buildScheduleWithGrace({
      loanAmount: 2_000_000_000,
      termMonths: 240,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      method: "ANNUITY",
    });

    const cliffs = detectCliffs(
      schedule,
      { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      sampleRateSchedule,
    );
    const primary = getPrimaryCliff(cliffs);

    expect(primary?.causesVi).toContain("Hết hỗ trợ lãi suất từ chủ đầu tư");
    expect(primary?.causesVi).toContain("Hết ân hạn nợ gốc");
    expect(primary?.causesVi).toContain("Các sự kiện xảy ra cùng lúc");
  });

  test("10. subsidy >= term => throw error tiếng Việt", () => {
    expect(() =>
      buildScheduleWithGrace({
        loanAmount: 1_000_000_000,
        termMonths: 60,
        rateSchedule: sampleRateSchedule,
        grace: { developerSubsidyMonths: 60, principalGraceMonths: 0 },
        method: "ANNUITY",
      }),
    ).toThrow("Số tháng hỗ trợ lãi suất CĐT phải nhỏ hơn tổng thời hạn vay");
  });

  test("11. Closing balance === 0 ở tháng cuối cùng 240", () => {
    const schedule = buildScheduleWithGrace({
      loanAmount: 3_000_000_000,
      termMonths: 240,
      rateSchedule: sampleRateSchedule,
      grace: { developerSubsidyMonths: 18, principalGraceMonths: 18 },
      method: "ANNUITY",
    });
    expect(schedule[239].closingBalance).toBe(0);
  });

  test("12. getPrimaryCliff trả về null khi không có cliff nào", () => {
    expect(getPrimaryCliff([])).toBeNull();
  });
});
