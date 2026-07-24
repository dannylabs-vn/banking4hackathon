import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getProduct, getAllProducts } from "../decision-engine/data/registry";
import { BASE_RATE_SCENARIOS } from "../decision-engine/floating/scenarios";
import { buildRateSchedule } from "../decision-engine/floating/rate-schedule";
import { buildScheduleWithGrace } from "../decision-engine/cashflow/grace-period";
import { detectCliffs } from "../decision-engine/cashflow/cliff-detector";
import { simulateHousehold, type HouseholdInput } from "../decision-engine/cashflow/household";
import { computeSurvivability } from "../decision-engine/cashflow/survivability";
import type { GraceConfig } from "../decision-engine/cashflow/types";
import {
  positiveIntegerVndSchema,
  termMonthsSchema,
  formatZodIssue,
} from "../validation/apiValidation";

const cashflowSimulateSchema = z
  .object({
    productId: z.string().optional(),
    loanAmount: positiveIntegerVndSchema("loanAmount"),
    termMonths: termMonthsSchema,
    method: z.enum(["ANNUITY", "EQUAL_PRINCIPAL"]).optional().default("ANNUITY"),
    grace: z
      .object({
        developerSubsidyMonths: z.number().int().min(0).optional().default(0),
        principalGraceMonths: z.number().int().min(0).optional().default(0),
        borrowerPaysPrincipalDuringSubsidy: z.boolean().optional().default(false),
      })
      .optional()
      .default({ developerSubsidyMonths: 0, principalGraceMonths: 0, borrowerPaysPrincipalDuringSubsidy: false }),
    household: z
      .object({
        initialSavingsVnd: z.number().int().min(0).optional().default(200_000_000),
        baseMonthlyIncomeVnd: positiveIntegerVndSchema("household.baseMonthlyIncomeVnd"),
        baseMonthlyLivingCostVnd: z.number().int().min(0).optional().default(12_000_000),
        otherMonthlyDebtVnd: z.number().int().min(0).optional().default(0),
        incomeGrowthBps: z.number().int().min(0).optional().default(500),
        inflationBps: z.number().int().min(0).optional().default(400),
      })
      .optional(),
  })
  .strip();

export const cashflowSimulateRouter = Router();

cashflowSimulateRouter.post("/", async (req: Request, res: Response) => {
  const parsed = cashflowSimulateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatZodIssue(parsed.error));
  }

  const { productId, loanAmount, termMonths, method, grace, household } = parsed.data;

  if (productId) {
    const existing = getProduct(productId);
    if (!existing) {
      return res.status(404).json({
        error: {
          code: "NOT_FOUND",
          messageVi: `Không tìm thấy sản phẩm tín dụng với productId: ${productId}`,
          field: "productId",
        },
      });
    }
  }

  if (grace.developerSubsidyMonths >= termMonths || grace.principalGraceMonths >= termMonths) {
    return res.status(400).json({
      error: {
        code: "INVALID_GRACE_PERIOD",
        messageVi: "Số tháng ân hạn phải nhỏ hơn tổng thời hạn vay",
        field: "grace",
      },
    });
  }

  const product = (productId ? getProduct(productId) : null) ?? getAllProducts()[0];
  const promoTier = product.promoTiers[0] ?? {
    promoMonths: product.promoMonths,
    promoRateBps: product.promoRateBps,
    floatingMarginBps: product.floatingMarginBps,
    conditions: [],
    requiresInsurance: false,
  };

  const effectiveHousehold: HouseholdInput = {
    initialSavingsVnd: household?.initialSavingsVnd ?? 200_000_000,
    baseMonthlyIncomeVnd: household?.baseMonthlyIncomeVnd ?? 35_000_000,
    baseMonthlyLivingCostVnd: household?.baseMonthlyLivingCostVnd ?? 12_000_000,
    otherMonthlyDebtVnd: household?.otherMonthlyDebtVnd ?? 0,
    incomeGrowthBps: household?.incomeGrowthBps ?? 500,
    inflationBps: household?.inflationBps ?? 400,
  };

  const effectiveGrace: GraceConfig = {
    developerSubsidyMonths: grace.developerSubsidyMonths,
    principalGraceMonths: grace.principalGraceMonths,
    borrowerPaysPrincipalDuringSubsidy: grace.borrowerPaysPrincipalDuringSubsidy,
  };

  // 1. Tính toán lịch cơ sở (BASE Scenario + Shock NONE)
  const baseScenario = BASE_RATE_SCENARIOS.find((s) => s.id === "BASE")!;
  const baseRateSched = buildRateSchedule({
    product,
    promoTier,
    termMonths,
    scenario: baseScenario,
  });
  const baseSchedule = buildScheduleWithGrace({
    loanAmount,
    termMonths,
    rateSchedule: baseRateSched,
    grace: effectiveGrace,
    method,
  });
  const baseCashflowSim = simulateHousehold({
    schedule: baseSchedule,
    household: effectiveHousehold,
  });
  const cliffs = detectCliffs(baseSchedule, effectiveGrace, baseRateSched);

  // 2. Chạy 16 kịch bản tính Survivability Report
  const survivability = computeSurvivability({
    product,
    promoTier,
    loanAmount,
    termMonths,
    grace: effectiveGrace,
    household: effectiveHousehold,
    method,
  });

  const onsetMonth = survivability.primaryCliff
    ? survivability.primaryCliff.month
    : Math.max(1, effectiveGrace.principalGraceMonths + 1);

  // 3. Tính sẵn cashflow rows cho cả 16 kịch bản để FE hiển thị tức thì
  const scenarioCashflows: Record<string, { schedule: typeof baseSchedule; cashflow: typeof baseCashflowSim.rows }> = {};
  const shockIds = ["NONE", "JOB_LOSS_3M", "INCOME_DROP_30", "NEW_CHILD"] as const;
  const { SHOCK_DEFINITIONS } = await import("../decision-engine/cashflow/shocks");

  for (const scenario of BASE_RATE_SCENARIOS) {
    const rateSchedule = buildRateSchedule({ product, promoTier, termMonths, scenario });
    const schedule = buildScheduleWithGrace({ loanAmount, termMonths, rateSchedule, grace: effectiveGrace, method });

    for (const shockId of shockIds) {
      const shockDef = SHOCK_DEFINITIONS[shockId];
      const sim = simulateHousehold({
        schedule,
        household: effectiveHousehold,
        incomeOverride: shockDef.incomeOverride ? (m, base) => shockDef.incomeOverride!(m, base, onsetMonth) : undefined,
        costOverride: shockDef.costOverride ? (m, base) => shockDef.costOverride!(m, base, onsetMonth) : undefined,
      });
      scenarioCashflows[`${scenario.id}_${shockId}`] = {
        schedule,
        cashflow: sim.rows,
      };
    }
  }

  const asOfDate = "2026-07-24";

  const assumptions = [
    `Lãi suất cơ sở tham chiếu theo sản phẩm ${product.bankName} (${(product.currentBaseRateBps / 100).toFixed(1)}%/năm), ngày dữ liệu ${asOfDate}, độ tin cậy HIGH.`,
    `Các biên độ kịch bản lãi suất: LOW (-1.0%), BASE (+0.0%), HIGH (+2.5%), STRESS (+4.5%).`,
    `Mốc vách đá thanh toán chính xảy ra ở tháng ${onsetMonth} (sau khi kết thúc ưu đãi CĐT & ân hạn nợ gốc).`,
    `Giả định kinh tế vĩ mô: Tăng trưởng thu nhập hộ gia đình ${(effectiveHousehold.incomeGrowthBps! / 100).toFixed(1)}%/năm, Lạm phát chi phí sinh hoạt ${(effectiveHousehold.inflationBps! / 100).toFixed(1)}%/năm (compounded theo từng năm).`,
    `Chi phí sinh hoạt ban đầu (${effectiveHousehold.baseMonthlyLivingCostVnd.toLocaleString("vi-VN")}đ) và thu nhập (${effectiveHousehold.baseMonthlyIncomeVnd.toLocaleString("vi-VN")}đ) do người dùng cung cấp.`,
  ];

  const disclaimerVi =
    "Kết quả mô phỏng dựa trên công thức toán học xác định của Động cơ Quyết định (Decision Engine), không sử dụng LLM để sinh số liệu. Đây là công cụ tham khảo quản trị rủi ro dòng tiền cá nhân, không phải cam kết phê duyệt tín dụng của ngân hàng.";

  return res.json({
    product: {
      productId: product.productId,
      bankId: product.bankId,
      bankName: product.bankName,
      promoRateBps: product.promoRateBps,
      currentBaseRateBps: product.currentBaseRateBps,
      floatingMarginBps: promoTier.floatingMarginBps ?? product.floatingMarginBps,
      promoMonths: product.promoMonths,
      rateResetIntervalMonths: product.rateResetIntervalMonths,
    },
    survivability,
    baseSchedule,
    baseCashflow: baseCashflowSim.rows,
    scenarioCashflows,
    cliffs,
    assumptions,
    asOfDate,
    disclaimerVi,
  });
});
