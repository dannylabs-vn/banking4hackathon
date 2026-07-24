import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { filterEligible } from "../decision-engine/filterEligible";
import { getLoanPackages, getEligibilityRules } from "../data/packageStore";
import {
  positiveIntegerVndSchema,
  termMonthsSchema,
  formatZodIssue,
} from "../validation/apiValidation";

const eligibilityInputSchema = z
  .object({
    muc_dich: z.enum(["mua_xe", "mua_nha", "kinh_doanh", "tin_chap"], {
      required_error: "Trường muc_dich là bắt buộc",
      invalid_type_error: "Mục dịch vay không hợp lệ",
    }),
    so_tien: positiveIntegerVndSchema("so_tien"),
    thoi_han_thang: termMonthsSchema,
    thu_nhap_hang_thang: positiveIntegerVndSchema("thu_nhap_hang_thang"),
    no_hien_tai_hang_thang: z.number().int().min(0).optional().default(0),
  })
  .strip();

export const eligibilityRouter = Router();

eligibilityRouter.post("/", (req: Request, res: Response) => {
  const parsed = eligibilityInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatZodIssue(parsed.error));
  }

  const profile = parsed.data;
  const loanPackages = getLoanPackages();
  const rules = getEligibilityRules();

  const { eligible, rejected } = filterEligible(
    {
      muc_dich: profile.muc_dich,
      so_tien: profile.so_tien,
      thoi_han_thang: profile.thoi_han_thang,
      thu_nhap_hang_thang: profile.thu_nhap_hang_thang,
      no_hien_tai_hang_thang: profile.no_hien_tai_hang_thang,
    },
    loanPackages,
    rules
  );

  const asOfDate = "2026-07-24";
  const assumptions = [
    `Kết quả sàng lọc điều kiện tín dụng dựa trên chính sách công khai ngày ${asOfDate}.`,
    `Điều kiện phê duyệt chính thức thuộc thẩm quyền của từng ngân hàng cấp tín dụng.`,
  ];

  return res.json({
    eligible,
    rejected,
    assumptions,
    asOfDate,
  });
});
