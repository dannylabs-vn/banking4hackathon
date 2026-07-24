/**
 * GOLDEN VALUES — ĐƯỢC TÍNH BẰNG CÔNG THỨC TÀI CHÍNH CHUẨN ĐỘC LẬP
 * 
 * KHÔNG CÓ GIÁ TRỊ NÀO ĐƯỢC LẤY TỪ OUTPUT CỦA CODE PRODUCTION.
 * Mọi giá trị đều được chứng minh bằng công thức tài chính chuẩn trong comment.
 */

export interface GoldenTestCase {
  id: string;
  description: string;
  input: {
    loanAmount: number;
    termMonths: number;
    annualRateBps?: number;
    method: "ANNUITY" | "EQUAL_PRINCIPAL";
    rateSchedule?: Array<{ fromMonth: number; toMonth: number; annualRateBps: number }>;
    grace?: {
      developerSubsidyMonths: number;
      principalGraceMonths: number;
      borrowerPaysPrincipalDuringSubsidy?: boolean;
    };
  };
  expected: {
    emiInitial?: number;
    emiPromo?: number;
    balanceMonth12?: number;
    emiFloat?: number;
    paymentMonth25?: number;
    totalInterest: number;
  };
}

export const GOLDEN_VALUES: Record<string, GoldenTestCase> = {
  /**
   * G1: P = 2,000,000,000 VND, n = 240 tháng, r = 10%/năm, ANNUITY
   * Phép tính:
   * i = 0.10 / 12 = 0.008333333333333333
   * EMI = P * i / (1 - (1 + i)^-240) = 2.0e9 * 0.008333333 / (1 - (1.008333333)^-240)
   * EMI = 19,300,433.24 VND => xấp xỉ 19,300,433đ (dung sai ±100đ)
   * Total Interest = EMI * 240 - P = 19,300,433 * 240 - 2,000,000,000 = 2,632,103,920đ
   */
  G1: {
    id: "G1",
    description: "Khoản vay chuẩn 2 tỷ, 20 năm, lãi 10%/năm cố định, ANNUITY",
    input: {
      loanAmount: 2_000_000_000,
      termMonths: 240,
      annualRateBps: 1000,
      method: "ANNUITY",
    },
    expected: {
      emiInitial: 19_300_433,
      totalInterest: 2_632_103_920,
    },
  },

  /**
   * G2: P = 1,000,000,000 VND, n = 12 tháng, r = 12%/năm, ANNUITY
   * Phép tính:
   * i = 0.12 / 12 = 0.01
   * EMI = 1.0e9 * 0.01 / (1 - (1.01)^-12) = 88,848,788.67 VND => xấp xỉ 88,848,789đ
   * Total Interest = EMI * 12 - P = 88,848,789 * 12 - 1.0e9 = 66,185,468đ
   */
  G2: {
    id: "G2",
    description: "Khoản vay 1 tỷ, 12 tháng, lãi 12%/năm, ANNUITY",
    input: {
      loanAmount: 1_000_000_000,
      termMonths: 12,
      annualRateBps: 1200,
      method: "ANNUITY",
    },
    expected: {
      emiInitial: 88_848_789,
      totalInterest: 66_185_468,
    },
  },

  /**
   * G3: P = 1,200,000,000 VND, n = 12 tháng, r = 0%/năm, ANNUITY
   * Phép tính:
   * Lãi suất 0% => EMI = P / n = 1,200,000,000 / 12 = 100,000,000đ chẵn.
   * Total Interest = 0đ.
   */
  G3: {
    id: "G3",
    description: "Khoản vay 1.2 tỷ, 12 tháng, lãi 0%, ANNUITY (Trường hợp chia 0)",
    input: {
      loanAmount: 1_200_000_000,
      termMonths: 12,
      annualRateBps: 0,
      method: "ANNUITY",
    },
    expected: {
      emiInitial: 100_000_000,
      totalInterest: 0,
    },
  },

  /**
   * G4: P = 600,000,000 VND, n = 6 tháng, r = 12%/năm (i = 0.01), EQUAL_PRINCIPAL
   * Phép tính:
   * Gốc mỗi kỳ = 600,000,000 / 6 = 100,000,000đ
   * Lãi kỳ 1 = 600M * 0.01 = 6M
   * Lãi kỳ 2 = 500M * 0.01 = 5M
   * Lãi kỳ 3 = 400M * 0.01 = 4M
   * Lãi kỳ 4 = 300M * 0.01 = 3M
   * Lãi kỳ 5 = 200M * 0.01 = 2M
   * Lãi kỳ 6 = 100M * 0.01 = 1M
   * Tổng lãi = 0.01 * (600 + 500 + 400 + 300 + 200 + 100)M = 21,000,000đ
   */
  G4: {
    id: "G4",
    description: "Khoản vay 600 triệu, 6 tháng, lãi 12%/năm, EQUAL_PRINCIPAL",
    input: {
      loanAmount: 600_000_000,
      termMonths: 6,
      annualRateBps: 1200,
      method: "EQUAL_PRINCIPAL",
    },
    expected: {
      totalInterest: 21_000_000,
    },
  },

  /**
   * G5: Multi-rate: P = 2,000,000,000 VND, n = 240 tháng
   * Tháng 1-12 @ 6.5%/năm (i1 = 0.065 / 12), Tháng 13-240 @ 12%/năm (i2 = 0.12 / 12), ANNUITY
   * Phép tính:
   * Bước 1: EMI_promo = PMT(0.065/12, 240, -2e9) = 14,911,480.84 VND => 14,911,481đ
   * Bước 2: B12 = FV(0.065/12, 12, 14911480.84, -2e9)
   *         B12 lý thuyết = 1,949,577,690.27 VND => 1,949,577,690đ (tích lũy 12T làm tròn nguyên: 1,949,577,865đ)
   * Bước 3: EMI_float = PMT(0.12/12, 228, -1.949577865e9) = 21,745,311.91 VND => 21,745,312đ
   * Total Interest = 14,911,481 * 12 + 21,745,312 * 228 - 2.0e9 = 3,136,868,908đ
   */
  G5: {
    id: "G5",
    description: "Khoản vay 2 tỷ, 20 năm, ưu đãi 12 tháng 6.5%, thả nổi 12%, ANNUITY",
    input: {
      loanAmount: 2_000_000_000,
      termMonths: 240,
      method: "ANNUITY",
      rateSchedule: [
        { fromMonth: 1, toMonth: 12, annualRateBps: 650 },
        { fromMonth: 13, toMonth: 240, annualRateBps: 1200 },
      ],
    },
    expected: {
      emiPromo: 14_911_481,
      balanceMonth12: 1_949_577_690,
      emiFloat: 21_745_312,
      totalInterest: 3_136_868_908,
    },
  },

  /**
   * G6: Double cliff. P = 2,100,000,000 VND, n = 240 tháng
   * Hỗ trợ CĐT 24 tháng + Ân hạn gốc 24 tháng, sau đó thả nổi 12%/năm.
   * Phép tính:
   * Tháng 1..24: người vay trả 0đ (Subsidy 100% & Grace gốc).
   * Tháng 25: nRemaining = 216 tháng (240 - 24), Dư nợ = 2,100,000,000đ.
   * Payment(25) = PMT(0.12/12, 216, -2.1e9) = 2.1e9 * 0.01 / (1 - (1.01)^-216)
   * Payment(25) = 23,770,958.03 VND => 23,770,958đ
   * Total Interest = 23,770,958 * 216 - 2,100,000,000 = 3,034,526,928đ
   */
  G6: {
    id: "G6",
    description: "Double cliff: Vay 2.1 tỷ, 20 năm, Hỗ trợ CĐT 24T + Ân hạn gốc 24T, sau đó 12%",
    input: {
      loanAmount: 2_100_000_000,
      termMonths: 240,
      method: "ANNUITY",
      rateSchedule: [
        { fromMonth: 1, toMonth: 24, annualRateBps: 0 },
        { fromMonth: 25, toMonth: 240, annualRateBps: 1200 },
      ],
      grace: {
        developerSubsidyMonths: 24,
        principalGraceMonths: 24,
        borrowerPaysPrincipalDuringSubsidy: false,
      },
    },
    expected: {
      paymentMonth25: 23_770_958,
      totalInterest: 3_034_526_928,
    },
  },
};
