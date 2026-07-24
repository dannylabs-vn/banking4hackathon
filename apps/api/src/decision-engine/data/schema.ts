import { z } from "zod";

/** Basis points: 10,5% = 1050 bps. */
export type Bps = number;

/** Nguồn gốc dữ liệu chính sách để truy vết và cảnh báo độ tin cậy. */
export interface Provenance {
  sourceUrl: string;
  sourceType: "BANK_OFFICIAL" | "BANK_PDF" | "PRESS" | "MANUAL_ENTRY";
  asOfDate: string;
  verifiedBy?: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  note?: string;
}

/** Định nghĩa loại lãi suất cơ sở mà từng ngân hàng sử dụng. */
export type BaseRateDefinition =
  | { kind: "SAVINGS_12M" }
  | { kind: "SAVINGS_13M" }
  | { kind: "SAVINGS_24M" }
  | { kind: "PUBLISHED_BASE_RATE" }
  | { kind: "AVG_SAVINGS_12M_TOP4" };

/** Loại chứng minh thu nhập được ngân hàng ghi nhận. */
export type IncomeProofType =
  | "PAYROLL_TRANSFER"
  | "PAYROLL_CASH"
  | "BUSINESS_REGISTERED"
  | "BUSINESS_UNREGISTERED"
  | "RENTAL_INCOME"
  | "FREELANCE_INVOICE"
  | "INVESTMENT_INCOME";

/** Một phương án lãi suất ưu đãi và biên độ sau ưu đãi. */
export interface PromoTier {
  promoMonths: number;
  promoRateBps: Bps;
  floatingMarginBps: Bps;
  conditions: string[];
  minLoanAmount?: number;
  requiresInsurance: boolean;
}

/** Một bậc phí trả nợ trước hạn. */
export interface PrepaymentFeeTier {
  fromMonth: number;
  toMonth: number;
  feeRateBps: Bps;
  base: "OUTSTANDING_PRINCIPAL" | "PREPAID_AMOUNT" | "ORIGINAL_DISBURSED";
  minFeeVnd?: number;
}

/** Sản phẩm vay được engine sử dụng để mô phỏng và đánh giá. */
export interface LoanProduct {
  productId: string;
  bankId: string;
  bankName: string;
  purpose: "HOME" | "CAR" | "CONSUMER" | "BUSINESS";

  /** Tier mặc định để demo nhanh; dữ liệu đầy đủ vẫn nằm trong promoTiers. */
  promoMonths: number;
  /** Lãi ưu đãi mặc định, đơn vị bps. */
  promoRateBps: Bps;
  /** Biên độ thả nổi mặc định sau ưu đãi, đơn vị bps. */
  floatingMarginBps: Bps;

  promoTiers: PromoTier[];
  baseRate: BaseRateDefinition;
  currentBaseRateBps: Bps;
  floorRateBps?: Bps;
  capRateBps?: Bps;
  rateResetIntervalMonths: number;

  maxTermMonths: number;
  maxLtvBps: Bps;
  maxDtiBps: Bps;
  minMonthlyIncomeVnd: number;
  maxAgeAtMaturity: number;
  minAgeAtApplication: number;

  prepaymentFeeTiers: PrepaymentFeeTier[];
  promoClawback: {
    applies: boolean;
    withinMonths?: number;
    description: string;
  };

  upfrontFees: {
    appraisalFeeVnd: number;
    notaryFeeBps?: Bps;
    registrationFeeVnd?: number;
    insuranceRateBps?: Bps;
    insuranceMandatory: boolean;
  };

  acceptedIncomeProofs: IncomeProofType[];
  incomeRecognitionBps: Record<IncomeProofType, Bps>;
  creditCardObligationBps: Bps;
  minEmploymentMonths: number;
  requiresLocalResidency: boolean;

  provenance: Provenance;
}

const bpsSchema = z.number().int().min(0);
const integerVndSchema = z.number().int().min(0);

export const provenanceSchema = z.object({
  sourceUrl: z.string().min(1),
  sourceType: z.enum(["BANK_OFFICIAL", "BANK_PDF", "PRESS", "MANUAL_ENTRY"]),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  verifiedBy: z.string().optional(),
  confidence: z.enum(["HIGH", "MEDIUM", "LOW"]),
  note: z.string().optional(),
});

export const incomeProofTypeSchema = z.enum([
  "PAYROLL_TRANSFER",
  "PAYROLL_CASH",
  "BUSINESS_REGISTERED",
  "BUSINESS_UNREGISTERED",
  "RENTAL_INCOME",
  "FREELANCE_INVOICE",
  "INVESTMENT_INCOME",
]);

export const promoTierSchema = z.object({
  promoMonths: z.number().int().min(0),
  promoRateBps: bpsSchema,
  floatingMarginBps: bpsSchema,
  conditions: z.array(z.string()),
  minLoanAmount: integerVndSchema.optional(),
  requiresInsurance: z.boolean(),
});

export const prepaymentFeeTierSchema = z.object({
  fromMonth: z.number().int().min(1),
  toMonth: z.number().int().min(1),
  feeRateBps: bpsSchema,
  base: z.enum(["OUTSTANDING_PRINCIPAL", "PREPAID_AMOUNT", "ORIGINAL_DISBURSED"]),
  minFeeVnd: integerVndSchema.optional(),
});

const incomeRecognitionSchema = z.object({
  PAYROLL_TRANSFER: bpsSchema,
  PAYROLL_CASH: bpsSchema,
  BUSINESS_REGISTERED: bpsSchema,
  BUSINESS_UNREGISTERED: bpsSchema,
  RENTAL_INCOME: bpsSchema,
  FREELANCE_INVOICE: bpsSchema,
  INVESTMENT_INCOME: bpsSchema,
});

export const loanProductSchema = z
  .object({
    productId: z.string().min(1),
    bankId: z.string().min(1),
    bankName: z.string().min(1),
    purpose: z.enum(["HOME", "CAR", "CONSUMER", "BUSINESS"]),

    promoMonths: z.number().int().min(0),
    promoRateBps: bpsSchema,
    floatingMarginBps: bpsSchema,

    promoTiers: z.array(promoTierSchema).min(1),
    baseRate: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("SAVINGS_12M") }),
      z.object({ kind: z.literal("SAVINGS_13M") }),
      z.object({ kind: z.literal("SAVINGS_24M") }),
      z.object({ kind: z.literal("PUBLISHED_BASE_RATE") }),
      z.object({ kind: z.literal("AVG_SAVINGS_12M_TOP4") }),
    ]),
    currentBaseRateBps: bpsSchema,
    floorRateBps: bpsSchema.optional(),
    capRateBps: bpsSchema.optional(),
    rateResetIntervalMonths: z.number().int().min(1),

    maxTermMonths: z.number().int().min(1),
    maxLtvBps: bpsSchema,
    maxDtiBps: bpsSchema,
    minMonthlyIncomeVnd: integerVndSchema,
    maxAgeAtMaturity: z.number().int().min(18),
    minAgeAtApplication: z.number().int().min(18),

    prepaymentFeeTiers: z.array(prepaymentFeeTierSchema),
    promoClawback: z.object({
      applies: z.boolean(),
      withinMonths: z.number().int().min(1).optional(),
      description: z.string(),
    }),
    upfrontFees: z.object({
      appraisalFeeVnd: integerVndSchema,
      notaryFeeBps: bpsSchema.optional(),
      registrationFeeVnd: integerVndSchema.optional(),
      insuranceRateBps: bpsSchema.optional(),
      insuranceMandatory: z.boolean(),
    }),

    acceptedIncomeProofs: z.array(incomeProofTypeSchema).min(1),
    incomeRecognitionBps: incomeRecognitionSchema,
    creditCardObligationBps: bpsSchema,
    minEmploymentMonths: z.number().int().min(0),
    requiresLocalResidency: z.boolean(),

    provenance: provenanceSchema,
  })
  .superRefine((product, ctx) => {
    for (const [idx, tier] of product.promoTiers.entries()) {
      if (tier.promoMonths > product.maxTermMonths) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["promoTiers", idx, "promoMonths"],
          message: "promoMonths must be less than or equal to maxTermMonths",
        });
      }
    }

    if (product.floorRateBps != null && product.capRateBps != null && product.floorRateBps > product.capRateBps) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["floorRateBps"],
        message: "floorRateBps must be less than or equal to capRateBps",
      });
    }

    const sorted = [...product.prepaymentFeeTiers].sort((a, b) => a.fromMonth - b.fromMonth);
    for (let i = 0; i < sorted.length; i += 1) {
      const tier = sorted[i];
      if (tier.fromMonth > tier.toMonth) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["prepaymentFeeTiers", i],
          message: "fromMonth must be less than or equal to toMonth",
        });
      }
      const previous = sorted[i - 1];
      if (previous && tier.fromMonth !== previous.toMonth + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["prepaymentFeeTiers"],
          message: "prepaymentFeeTiers must be contiguous without gaps or overlaps",
        });
      }
    }
  });

/** Validate raw JSON và trả về LoanProduct đã đúng schema. */
export function parseLoanProduct(raw: unknown): LoanProduct {
  const parsed = loanProductSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid LoanProduct: ${details}`);
  }
  return parsed.data;
}
