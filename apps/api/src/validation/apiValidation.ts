import { z } from "zod";

export interface ApiErrorBody {
  error: {
    code: string;
    messageVi: string;
    field?: string;
  };
}

export const MAX_SAFE_VND = Number.MAX_SAFE_INTEGER; // 9,007,199,254,740,991

/** Helper Zod Schema cho khoản tiền VND nguyên dương */
export const positiveIntegerVndSchema = (fieldName: string) =>
  z
    .number({
      required_error: `Trường ${fieldName} là bắt buộc`,
      invalid_type_error: `Trường ${fieldName} phải là số`,
    })
    .int(`Trường ${fieldName} phải là số nguyên`)
    .positive(`Trường ${fieldName} phải lớn hơn 0`)
    .max(MAX_SAFE_VND, `Trường ${fieldName} vượt quá giới hạn số nguyên an toàn`);

/** Helper Zod Schema cho thoi_han_thang (1..360) */
export const termMonthsSchema = z
  .number({
    required_error: "Trường termMonths là bắt buộc",
    invalid_type_error: "Trường termMonths phải là số",
  })
  .int("Trường termMonths phải là số nguyên")
  .min(1, "Trường termMonths phải lớn hơn hoặc bằng 1")
  .max(360, "Trường termMonths không được vượt quá 360 tháng");

/** Chuyển ZodError thành response body chuẩn { error: { code, messageVi, field } } */
export function formatZodIssue(error: z.ZodError): ApiErrorBody {
  const issue = error.issues[0];
  const fieldPath = issue.path.join(".") || undefined;

  let code = "INVALID_INPUT";
  let messageVi = issue.message;

  if (issue.code === "invalid_type") {
    if (issue.received === "undefined") {
      code = "MISSING_REQUIRED_FIELD";
      messageVi = `Thiếu trường dữ liệu bắt buộc: ${fieldPath ?? "unknown"}`;
    } else if (issue.received === "null") {
      code = "MISSING_REQUIRED_FIELD";
      messageVi = `Trường ${fieldPath ?? "dữ liệu"} không được là null`;
    } else {
      messageVi = `Trường ${fieldPath ?? "dữ liệu"} có kiểu dữ liệu không hợp lệ`;
    }
  } else if (fieldPath === "monthlyIncome" || fieldPath === "thu_nhap_hang_thang") {
    if (issue.code === "too_small") {
      code = "INSUFFICIENT_DATA";
      messageVi = "Thu nhập hàng tháng phải lớn hơn 0";
    }
  }

  return {
    error: {
      code,
      messageVi,
      ...(fieldPath ? { field: fieldPath } : {}),
    },
  };
}
