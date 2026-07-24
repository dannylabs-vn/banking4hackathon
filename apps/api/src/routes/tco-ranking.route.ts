import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getAllProducts, getProduct } from "../decision-engine/data/registry";
import { buildRateSchedule } from "../decision-engine/floating/rate-schedule";
import { BASE_RATE_SCENARIOS } from "../decision-engine/floating/scenarios";
import { buildScheduleWithGrace } from "../decision-engine/cashflow/grace-period";
import {
  positiveIntegerVndSchema,
  termMonthsSchema,
  formatZodIssue,
} from "../validation/apiValidation";

const tcoRankingInputSchema = z
  .object({
    loanAmount: positiveIntegerVndSchema("loanAmount"),
    termMonths: termMonthsSchema,
    exitMonthCandidates: z
      .array(
        z
          .number({ invalid_type_error: "exitMonthCandidates phải chứa các số nguyên" })
          .int("Mốc tháng trả nợ trước hạn phải là số nguyên")
          .min(1, "Mốc tháng trả nợ trước hạn phải lớn hơn hoặc bằng 1")
      )
      .min(1, "Danh sách exitMonthCandidates không được rỗng"),
    productIds: z.array(z.string()).optional(),
  })
  .strip();

export const tcoRankingRouter = Router();

tcoRankingRouter.post("/", (req: Request, res: Response) => {
  const parsed = tcoRankingInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatZodIssue(parsed.error));
  }

  const { loanAmount, termMonths, exitMonthCandidates, productIds } = parsed.data;

  // Kiểm tra productId không tồn tại nếu người dùng truyền danh sách productIds
  if (productIds && productIds.length > 0) {
    for (const pid of productIds) {
      if (!getProduct(pid)) {
        return res.status(404).json({
          error: {
            code: "NOT_FOUND",
            messageVi: `Không tìm thấy sản phẩm tín dụng với productId: ${pid}`,
            field: "productId",
          },
        });
      }
    }
  }

  const requestedSet = new Set(productIds ?? []);
  const products = getAllProducts().filter(
    (p) => requestedSet.size === 0 || requestedSet.has(p.productId)
  );

  const baseScenario = BASE_RATE_SCENARIOS.find((s) => s.id === "BASE")!;

  const matrix = products.map((product) => {
    const promoTier = product.promoTiers[0];
    const rateSched = buildRateSchedule({
      product,
      promoTier,
      termMonths,
      scenario: baseScenario,
    });
    const schedule = buildScheduleWithGrace({
      loanAmount,
      termMonths,
      rateSchedule: rateSched,
      grace: { developerSubsidyMonths: 0, principalGraceMonths: 0 },
      method: "ANNUITY",
    });

    const exitMonthDetails = exitMonthCandidates.map((exitMonth) => {
      const activeExitMonth = Math.min(exitMonth, termMonths);
      const rowsPaid = schedule.slice(0, activeExitMonth);
      const interestPaid = rowsPaid.reduce((sum, r) => sum + r.interest, 0);
      const outstandingBalance = rowsPaid[rowsPaid.length - 1]?.closingBalance ?? 0;

      // Tính phí phạt trả nợ trước hạn
      const feeTier = product.prepaymentFeeTiers.find(
        (tier) => activeExitMonth >= tier.fromMonth && activeExitMonth <= tier.toMonth
      );
      const feeRateBps = feeTier?.feeRateBps ?? 0;
      const prepaymentFeeVnd = Math.round((outstandingBalance * feeRateBps) / 10_000);

      const upfrontFees = product.upfrontFees.appraisalFeeVnd + (product.upfrontFees.registrationFeeVnd ?? 0);
      const totalCostOfOwnership = interestPaid + prepaymentFeeVnd + upfrontFees;

      return {
        exitMonth: activeExitMonth,
        interestPaidVnd: interestPaid,
        outstandingBalanceVnd: outstandingBalance,
        prepaymentFeeVnd,
        upfrontFeesVnd: upfrontFees,
        totalCostOfOwnershipVnd: totalCostOfOwnership,
      };
    });

    return {
      productId: product.productId,
      bankName: product.bankName,
      exitMonthDetails,
    };
  });

  const asOfDate = "2026-07-24";
  const assumptions = [
    `Ma trận TCO (Tổng chi phí sở hữu khoản vay) được tính toán theo lãi suất cơ sở ngày ${asOfDate}.`,
    `Các mốc tất toán sớm ${exitMonthCandidates.join(", ")} tháng được áp dụng theo biểu phí trả nợ trước hạn chính thức của từng ngân hàng.`,
    `Chi phí ban đầu bao gồm phí thẩm định và đăng ký thế chấp công khai.`,
  ];

  return res.json({
    matrix,
    assumptions,
    asOfDate,
  });
});
