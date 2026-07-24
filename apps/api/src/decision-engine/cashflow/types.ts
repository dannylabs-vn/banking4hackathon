import type { Bps } from "../data/schema";

/** Cấu hình ân hạn nợ gốc và hỗ trợ lãi suất từ chủ đầu tư. */
export interface GraceConfig {
  /** Số tháng CĐT hỗ trợ lãi. Trong giai đoạn này lãi người vay trả = 0. */
  developerSubsidyMonths: number;
  /** Số tháng ân hạn nợ gốc. Trong giai đoạn này principal = 0. */
  principalGraceMonths: number;
  /** Nếu true: CĐT trả lãi nhưng người vay VẪN trả gốc. Mặc định false. */
  borrowerPaysPrincipalDuringSubsidy?: boolean;
}

/** Sự kiện vách đá payment shock (tăng vọt khoản trả hàng tháng). */
export interface CliffEvent {
  /** Tháng đầu tiên sau vách đá (1-indexed). */
  month: number;
  /** Khoản trả tháng trước đó. */
  paymentBefore: number;
  /** Khoản trả tháng này. */
  paymentAfter: number;
  /** Mức tăng khoản trả (VND). */
  deltaVnd: number;
  /** Tỷ lệ gấp bao nhiêu lần. null nếu paymentBefore === 0. */
  multiplier: number | null;
  /** Nguyên nhân dẫn tới vách đá bằng tiếng Việt. */
  causesVi: string[];
  /** Mức độ nghiêm trọng của vách đá. */
  severity: "MINOR" | "MAJOR" | "CLIFF";
}
