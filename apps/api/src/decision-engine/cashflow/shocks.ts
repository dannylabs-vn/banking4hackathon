export type ShockId = "NONE" | "JOB_LOSS_3M" | "INCOME_DROP_30" | "NEW_CHILD";

export interface ShockDefinition {
  id: ShockId;
  labelVi: string;
  descriptionVi: string;
  incomeOverride?: (m: number, base: number, onsetMonth: number) => number;
  costOverride?: (m: number, base: number, onsetMonth: number, extraCostVnd?: number) => number;
}

export const SHOCK_DEFINITIONS: Record<ShockId, ShockDefinition> = {
  NONE: {
    id: "NONE",
    labelVi: "Kịch bản chuẩn (Không cú sốc)",
    descriptionVi: "Dòng tiền sinh hoạt bình thường theo thu nhập và lạm phát giả định.",
  },
  JOB_LOSS_3M: {
    id: "JOB_LOSS_3M",
    labelVi: "Mất việc làm 3 tháng",
    descriptionVi: "Thu nhập tạm thời sụt giảm về 0đ trong 3 tháng liên tiếp kể từ thời điểm vách đá, sau đó hồi phục.",
    incomeOverride: (m, base, onsetMonth) => {
      if (m >= onsetMonth && m <= onsetMonth + 2) {
        return 0;
      }
      return base;
    },
  },
  INCOME_DROP_30: {
    id: "INCOME_DROP_30",
    labelVi: "Giảm 30% thu nhập vĩnh viễn",
    descriptionVi: "Thu nhập bị cắt giảm 30% kể từ thời điểm vách đá do suy thoái ngành hoặc biến động công việc.",
    incomeOverride: (m, base, onsetMonth) => {
      if (m >= onsetMonth) {
        return Math.round(base * 0.7);
      }
      return base;
    },
  },
  NEW_CHILD: {
    id: "NEW_CHILD",
    labelVi: "Sinh thêm con / Chi phí tăng",
    descriptionVi: "Chi phí sinh hoạt tăng thêm 8.000.000đ/tháng cố định kể từ mốc vách đá.",
    costOverride: (m, base, onsetMonth, extraCostVnd = 8_000_000) => {
      if (m >= onsetMonth) {
        return base + extraCostVnd;
      }
      return base;
    },
  },
};
