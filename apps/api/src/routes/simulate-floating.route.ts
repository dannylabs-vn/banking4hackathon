import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getAllProducts, getProduct } from "../decision-engine/data/registry";
import { BASE_RATE_SCENARIOS } from "../decision-engine/floating/scenarios";
import { buildRateSchedule } from "../decision-engine/floating/rate-schedule";
import { amortize } from "../decision-engine/core/amortization";
import { analyzePaymentShock } from "../decision-engine/floating/payment-shock";
import {
  positiveIntegerVndSchema,
  termMonthsSchema,
  formatZodIssue,
} from "../validation/apiValidation";

const simulateFloatingInputSchema = z
  .object({
    loanAmount: positiveIntegerVndSchema("loanAmount"),
    termMonths: termMonthsSchema,
    monthlyIncome: z
      .number({
        required_error: "Trường monthlyIncome là bắt buộc",
        invalid_type_error: "Trường monthlyIncome phải là số",
      })
      .int("Trường monthlyIncome phải là số nguyên")
      .min(1, "Thu nhập hàng tháng phải lớn hơn 0"),
    otherMonthlyDebt: z.number().int().min(0).optional().default(0),
    productIds: z.array(z.string()).optional(),
    method: z.enum(["ANNUITY", "EQUAL_PRINCIPAL"]).optional().default("ANNUITY"),
  })
  .strip();

export const simulateFloatingRouter = Router();

simulateFloatingRouter.post("/", (req: Request, res: Response) => {
  const parsed = simulateFloatingInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatZodIssue(parsed.error));
  }

  const input = parsed.data;

  if (input.productIds && input.productIds.length > 0) {
    for (const pid of input.productIds) {
      if (!getProduct(pid)) {
        return res.status(404).json({
          error: {
            code: "NOT_FOUND",
            messageVi: `Không tìm thấy sản phẩm với productId: ${pid}`,
            field: "productId",
          },
        });
      }
    }
  }

  const requested = new Set(input.productIds ?? []);
  const products = getAllProducts().filter((product) =>
    requested.size === 0 || requested.has(product.productId)
  );

  const responseProducts = products.map((product) => {
    const termMonths = Math.min(input.termMonths, product.maxTermMonths);
    const promoTier = product.promoTiers[0];
    const scenarios = BASE_RATE_SCENARIOS.map((scenario) => {
      const rateSchedule = buildRateSchedule({ product, promoTier, termMonths, scenario });
      const schedule = amortize({
        loanAmount: input.loanAmount,
        termMonths,
        rateSchedule,
        method: input.method,
      });

      const shockAnalysis = analyzePaymentShock({
        scenarioId: scenario.id,
        schedule,
        promoMonths: promoTier.promoMonths,
        monthlyIncome: input.monthlyIncome,
        otherMonthlyDebt: input.otherMonthlyDebt,
      });

      // Tạo mảng dtiByMonth cho đúng termMonths
      const dtiByMonth = schedule.map((row) => {
        const payment = row.totalPayment;
        const totalDebt = payment + input.otherMonthlyDebt;
        return Number((totalDebt / input.monthlyIncome).toFixed(4));
      });

      return {
        ...shockAnalysis,
        dtiByMonth,
      };
    });

    return {
      productId: product.productId,
      bankName: product.bankName,
      termMonthsUsed: termMonths,
      scenarios,
    };
  });

  const asOfDate = "2026-07-24";
  const assumptions = products.flatMap((product) => {
    const promoTier = product.promoTiers[0];
    return [
      `${product.bankName}: dữ liệu chính sách asOfDate ${product.provenance.asOfDate}, confidence ${product.provenance.confidence}.`,
      `${product.bankName}: lãi suất cơ sở hiện tại ${product.currentBaseRateBps}bps, biên độ thả nổi ${promoTier.floatingMarginBps}bps, reset mỗi ${product.rateResetIntervalMonths} tháng.`,
      `${product.bankName}: ${product.provenance.note ?? "Không có ghi chú provenance."}`,
    ];
  });

  return res.json({
    products: responseProducts,
    assumptions,
    asOfDate,
  });
});
