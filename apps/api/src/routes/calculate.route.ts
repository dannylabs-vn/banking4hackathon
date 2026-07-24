import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { runCalculation } from "../services/calculateService";
import {
  positiveIntegerVndSchema,
  termMonthsSchema,
  formatZodIssue,
} from "../validation/apiValidation";

const calculateInputSchema = z
  .object({
    muc_dich: z.enum(["mua_xe", "mua_nha", "kinh_doanh", "tin_chap"], {
      required_error: "Trường muc_dich là bắt buộc",
      invalid_type_error: "Mục đích vay không hợp lệ",
    }),
    so_tien: positiveIntegerVndSchema("so_tien"),
    thoi_han_thang: termMonthsSchema,
    thu_nhap_hang_thang: positiveIntegerVndSchema("thu_nhap_hang_thang"),
    no_hien_tai_hang_thang: z.number().int().min(0).optional().default(0),
    uu_tien: z.array(z.string()).optional().default([]),
  })
  .strip();

export const calculateRouter = Router();

calculateRouter.post("/", (req: Request, res: Response) => {
  const parsed = calculateInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatZodIssue(parsed.error));
  }

  const profile = parsed.data;
  const scoreLog = runCalculation(profile);

  const asOfDate = "2026-07-24";
  const assumptions = [
    `Tính toán điểm xếp hạng dựa trên lãi suất và điều kiện vay cập nhật ngày ${asOfDate}.`,
    `Tỷ lệ DTI tối đa được áp dụng là 60% thu nhập hàng tháng.`,
  ];

  return res.json({
    valid: true,
    missingFields: [],
    ranked: scoreLog.ranked,
    rejected: scoreLog.rejected,
    assumptions,
    asOfDate,
  });
});
