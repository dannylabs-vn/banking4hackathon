"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  getCashflowSimulation,
  getPackages,
  sendChatMessage,
  type CashflowSimulateResponse,
  type CashflowSimulatePayload,
  type LoanPackageFull,
} from "../../lib/api";
import { useLanguage } from "../../context/LanguageContext";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import { motion, AnimatePresence } from "framer-motion";

function formatVnd(amount: number, t: (k: string) => string): string {
  if (Math.abs(amount) >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(2).replace(".", ",")} ${t("billionShort")}đ`;
  }
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace(".", ",")} ${t("millionShort")}đ`;
  }
  return amount.toLocaleString("en-US") + "đ";
}

function getPurposeLabel(purpose: string, language: string): string {
  const p = (purpose || "").toLowerCase().replace("-", "_");
  if (p.includes("nha") || p.includes("home")) {
    return language === "vi" ? "Vay Mua Nhà" : language === "zh" ? "住房贷款" : "Home Loan";
  }
  if (p.includes("xe") || p.includes("car")) {
    return language === "vi" ? "Vay Mua Xe" : language === "zh" ? "购车贷款" : "Car Loan";
  }
  if (p.includes("doanh") || p.includes("business")) {
    return language === "vi" ? "Vay Kinh Doanh" : language === "zh" ? "商业贷款" : "Business Loan";
  }
  if (p.includes("tieu_dung") || p.includes("personal")) {
    return language === "vi" ? "Vay Tiêu Dùng" : language === "zh" ? "消费贷款" : "Personal Loan";
  }
  return purpose;
}

function getScenarioRateNote(scenId: string, language: string): string {
  switch (scenId) {
    case "LOW":
      return language === "vi"
        ? "Lãi suất thả nổi giảm 1.0%/năm so với hiện tại. Áp lực trả nợ nhẹ hơn, giúp hộ gia đình tích lũy số dư thặng dư tốt hơn."
        : language === "zh"
        ? "浮动利率比当前下降1.0%/年。还款压力减轻，有助于加快家庭资金积累。"
        : "Floating interest rate drops 1.0%/yr from baseline. Debt service is lower, allowing faster savings accumulation.";
    case "HIGH":
      return language === "vi"
        ? "Lãi suất thả nổi tăng 2.5%/năm sau ưu đãi. Khoản trả hàng tháng gia tăng đáng kể, đòi hỏi dòng tiền thặng dư đủ lớn để duy trì số dư an toàn."
        : language === "zh"
        ? "优惠期后浮动利率上升2.5%/年。月供显著增加，需要足够的净现金流来维持储备金。"
        : "Floating interest rate surges by 2.5%/yr post-promo. Monthly debt service increases significantly.";
    case "STRESS":
      return language === "vi"
        ? "Kịch bản căng thẳng thị trường: Lãi suất tăng vọt +4.5%/năm. Đây là bài kiểm tra sức chịu đựng dòng tiền khắt khe nhất đối với đòn bẩy tài chính cá nhân."
        : language === "zh"
        ? "极端压力测试情景：利率大涨+4.5%/年。这是对个人财务杠杆最严苛的现金流承受力测试。"
        : "Extreme market stress scenario: Interest rate surges +4.5%/yr. Severe stress test for household financial leverage.";
    default:
      return language === "vi"
        ? "Lãi suất thả nổi duy trì ở mức cơ sở tham chiếu của ngân hàng."
        : language === "zh"
        ? "浮动利率维持在银行基准参考水平。"
        : "Floating rate remains unchanged at bank reference base rate.";
  }
}

function getScenarioShockNote(shockId: string, language: string): string {
  switch (shockId) {
    case "JOB_LOSS_3M":
      return language === "vi"
        ? "Thu nhập bị gián đoạn về 0đ trong 3 tháng liên tiếp kể từ mốc vách đá (tháng 25). Quỹ tiết kiệm dự phòng phải gánh toàn bộ chi phí trả gốc lãi và chi phí sinh hoạt."
        : language === "zh"
        ? "悬崖点 (第25个月) 起连续3个月收入中断为0。应急储备金需承担全部月供与生活开支。"
        : "Income drops to 0 for 3 consecutive months from cliff onset (Month 25). Emergency savings buffer absorbs all debt payments and living expenses.";
    case "INCOME_DROP_30":
      return language === "vi"
        ? "Thu nhập sụt giảm 30% vĩnh viễn từ mốc vách đá. Tỷ lệ DTI nợ/thu nhập gia tăng và số dư dự phòng bị bào mòn nhanh hơn."
        : language === "zh"
        ? "悬崖点起收入永久性减少30%。DTI负债比率上升，储备金更快被消耗。"
        : "Income permanently drops by 30% from cliff onset. DTI ratio inflates and savings buffer drains faster.";
    case "NEW_CHILD":
      return language === "vi"
        ? "Chi phí sinh hoạt tăng cố định +8.000.000đ/tháng từ mốc vách đá do phát sinh thêm chi phí gia đình."
        : language === "zh"
        ? "悬崖点起每月生活支出固定增加8,000,000 VND。"
        : "Living expenses permanently increase by +8,000,000 VND/month from cliff onset due to extra family expenses.";
    default:
      return language === "vi"
        ? "Thu nhập và chi phí sinh hoạt diễn biến bình thường theo kế hoạch giả định."
        : language === "zh"
        ? "收入与生活支出按基准假设正常运行。"
        : "Income and living expenses perform strictly according to baseline plan.";
  }
}

function getScenarioVerdictNote(cell: any, language: string): string {
  if (!cell) return "";
  if (cell.status === "SAFE") {
    return language === "vi"
      ? "AN TOÀN: Hộ gia đình duy trì thặng dư dòng tiền dương và số dư quỹ dự phòng luôn trên 3 tháng chi phí sinh hoạt. Khoản vay đạt chuẩn an toàn ở kịch bản này."
      : language === "zh"
      ? "安全: 家庭保持正向现金流盈余，应急储备金始终高于3个月生活开支。本情景下贷款具备极高安全性。"
      : "SAFE: Household maintains positive monthly cashflow surplus and emergency buffer exceeds 3 months of living expenses.";
  }
  if (cell.status === "TIGHT") {
    return language === "vi"
      ? "CẢNH BÁO: Quỹ dự phòng không bị cạn kiệt hoàn toàn nhưng bị bào mòn xuống dưới mức an toàn (dưới 3 tháng chi phí sinh hoạt) hoặc DTI tăng cao. Khuyến nghị chuẩn bị thêm tiền tích lũy."
      : language === "zh"
      ? "预警: 储备金未耗尽但已被消耗至安全线以下 (低于3个月生活费) 或DTI比例偏高。建议增加储备金。"
      : "TIGHT: Savings buffer remains positive but drops below 3 months of living costs or DTI is elevated. Boosting savings buffer is advised.";
  }
  const m = cell.runwayMonth ? `Tháng ${cell.runwayMonth}` : "";
  return language === "vi"
    ? `RỦI RO VỠ NỢ (${m}): Dòng tiền thặng dư âm kéo dài làm quỹ dự phòng cạn kiệt hoàn toàn ở ${m} hoặc tỷ lệ DTI vượt ngưỡng an toàn 75%. Khuyến nghị kéo dài thời hạn vay hoặc tăng tiền tự có.`
    : language === "zh"
    ? `违约风险 (第 ${cell.runwayMonth || ""} 月): 持续现金流赤字导致储备金在第 ${cell.runwayMonth || ""} 个月耗尽，或DTI超过75%安全线。建议延长贷款期限或增加首付。`
    : `FAIL (M${cell.runwayMonth || ""}): Negative cashflow surplus completely depletes emergency savings at Month ${cell.runwayMonth || ""} or DTI exceeds 75% limit. Consider extending loan term or boosting down payment.`;
}

function SurvivabilityPageContent() {
  const { t, language } = useLanguage();
  const searchParams = useSearchParams();
  const initialPackageFromUrl = searchParams.get("package");

  const [packages, setPackages] = useState<LoanPackageFull[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CashflowSimulateResponse | null>(null);

  // User Input Factors (Streamlined Input Form)
  const [loanAmount, setLoanAmount] = useState(2_000_000_000);
  const [termMonths, setTermMonths] = useState(240);
  const [initialSavings, setInitialSavings] = useState(200_000_000);
  const [baseIncome, setBaseIncome] = useState(35_000_000);
  const [baseLivingCost, setBaseLivingCost] = useState(12_000_000);

  // Simulation execution state (do not auto-run until user submits)
  const [hasSimulated, setHasSimulated] = useState(false);

  // Interactive Scenario Selection State
  const [activeScenarioId, setActiveScenarioId] = useState<string>("BASE");
  const [activeShockId, setActiveShockId] = useState<string>("NONE");

  // AI Analysis State
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiAnalysisResult, setAiAnalysisResult] = useState<string | null>(null);

  // UI State
  const [showConfigForm, setShowConfigForm] = useState(true);
  const [showAssumptions, setShowAssumptions] = useState(true);

  // Fetch available bank packages on mount
  useEffect(() => {
    getPackages()
      .then((res) => {
        const list = res.packages ?? [];
        setPackages(list);
        if (list.length > 0) {
          const matched = list.find((p) => p.id === initialPackageFromUrl);
          setSelectedProductId(matched ? matched.id : list[0].id);
        }
      })
      .catch(() => {});
  }, [initialPackageFromUrl]);

  // Selected Bank Package Details
  const activePackage = useMemo(() => {
    return packages.find((p) => p.id === selectedProductId);
  }, [packages, selectedProductId]);

  // Fetch simulation from Backend API (explicitly triggered by user)
  const fetchSim = async (overrideParams?: Partial<CashflowSimulatePayload>) => {
    setLoading(true);
    setError(null);
    try {
      const currentTerm = overrideParams?.termMonths ?? termMonths;
      const safeGrace = Math.min(24, Math.max(0, currentTerm - 1));
      const payload: CashflowSimulatePayload = {
        productId: overrideParams?.productId ?? selectedProductId,
        loanAmount: overrideParams?.loanAmount ?? loanAmount,
        termMonths: currentTerm,
        grace: {
          developerSubsidyMonths: safeGrace,
          principalGraceMonths: safeGrace,
        },
        household: {
          initialSavingsVnd: overrideParams?.household?.initialSavingsVnd ?? initialSavings,
          baseMonthlyIncomeVnd: overrideParams?.household?.baseMonthlyIncomeVnd ?? baseIncome,
          baseMonthlyLivingCostVnd: overrideParams?.household?.baseMonthlyLivingCostVnd ?? baseLivingCost,
          otherMonthlyDebtVnd: 0,
          incomeGrowthBps: 500,
          inflationBps: 400,
        },
      };

      const res = await getCashflowSimulation(payload);
      setData(res);
      setHasSimulated(true);
      setAiAnalysisResult(null);
    } catch (err: any) {
      setError(err.message ?? t("browseLoadError"));
    } finally {
      setLoading(false);
    }
  };

  // Dynamic labels dictionary for scenarios and shocks
  const scenarioLabels: Record<string, { label: string; desc: string }> = {
    LOW: {
      label: language === "vi" ? "Lãi suất giảm (-1.0%)" : language === "zh" ? "利率下降 (-1.0%)" : "Interest Rate Drop (-1.0%)",
      desc: language === "vi" ? "Mặt bằng lãi suất cơ sở giảm 1% so với hiện tại." : language === "zh" ? "基准利率比当前下降1%。" : "Base rate drops 1% from current level.",
    },
    BASE: {
      label: language === "vi" ? "Lãi suất giữ nguyên" : language === "zh" ? "利率保持不变" : "Base Rate Unchanged",
      desc: language === "vi" ? "Lãi suất cơ sở duy trì ở mức hiện tại." : language === "zh" ? "基准利率维持在当前水平。" : "Base rate remains at current bank level.",
    },
    HIGH: {
      label: language === "vi" ? "Lãi suất tăng cao (+2.5%)" : language === "zh" ? "利率大幅上升 (+2.5%)" : "High Rate Rise (+2.5%)",
      desc: language === "vi" ? "Mặt bằng lãi suất cơ sở tăng 2.5 điểm %." : language === "zh" ? "基准利率上升2.5个百分点。" : "Base rate rises by 2.5 percentage points.",
    },
    STRESS: {
      label: language === "vi" ? "Kịch bản căng thẳng (+4.5%)" : language === "zh" ? "压力测试情景 (+4.5%)" : "Stress Scenario (+4.5%)",
      desc: language === "vi" ? "Kịch bản căng thẳng thị trường lãi suất tăng 4.5%." : language === "zh" ? "市场流动性紧张，利率大涨4.5%。" : "Market stress scenario with 4.5% rate surge.",
    },
  };

  const shockLabels: Record<string, { label: string; desc: string }> = {
    NONE: {
      label: language === "vi" ? "Bình thường" : language === "zh" ? "正常无冲击" : "Normal Baseline",
      desc: language === "vi" ? "Không gặp cú sốc thu nhập hay chi phí." : language === "zh" ? "未遇到收入或支出冲击。" : "No income or expenditure shocks.",
    },
    JOB_LOSS_3M: {
      label: language === "vi" ? "Mất việc 3 tháng" : language === "zh" ? "失业3个月" : "3-Month Job Loss",
      desc: language === "vi" ? "Thu nhập = 0đ trong 3 tháng từ mốc vách đá." : language === "zh" ? "悬崖点起连续3个月收入为0。" : "Income equals 0 for 3 consecutive months.",
    },
    INCOME_DROP_30: {
      label: language === "vi" ? "Giảm 30% thu nhập" : language === "zh" ? "收入永久下降30%" : "30% Income Drop",
      desc: language === "vi" ? "Thu nhập bị giảm 30% vĩnh viễn từ mốc vách đá." : language === "zh" ? "悬崖点起收入永久性减少30%。" : "Income drops by 30% permanently.",
    },
    NEW_CHILD: {
      label: language === "vi" ? "Chi phí tăng (+8 triệu/tháng)" : language === "zh" ? "支出增加 (+800万/月)" : "Cost Increase (+8M/mo)",
      desc: language === "vi" ? "Chi phí sinh hoạt tăng 8tr/tháng cố định từ mốc vách đá." : language === "zh" ? "悬崖点起每月生活支出增加800万。" : "Living expense increases by 8M/month.",
    },
  };

  // Selected cell data
  const activeKey = `${activeScenarioId}_${activeShockId}`;
  const activeCell = data?.survivability.grid.find(
    (c) => c.rateScenarioId === activeScenarioId && c.shockId === activeShockId,
  );

  // Active dataset for chart (renders selected scenario curves dynamically)
  const chartData = useMemo(() => {
    if (!data) return [];
    const scenarioData = data.scenarioCashflows?.[activeKey];
    const cashflows = scenarioData?.cashflow ?? data.baseCashflow;
    const schedules = scenarioData?.schedule ?? data.baseSchedule;

    return cashflows.map((row, idx) => {
      const sched = schedules[idx];
      return {
        month: row.month,
        payment: row.loanPayment,
        buffer: row.bufferBalance,
        income: row.income,
        dti: (row.dtiBps / 100).toFixed(1),
        rateBps: sched ? (sched.annualRateBps / 100).toFixed(1) : "0",
      };
    });
  }, [data, activeKey]);

  const report = data?.survivability;
  const primaryCliff = report?.primaryCliff;
  const activeRunwayMonth = activeCell?.runwayMonth;

  // AI analysis trigger function
  const triggerAiAnalysis = async () => {
    if (!data) return;
    setAiAnalyzing(true);
    setAiAnalysisResult(null);

    const bankName = data.product?.bankName ?? activePackage?.bank ?? "Bank";
    const prompt = language === "vi"
      ? `Phân tích chi tiết rủi ro an toàn dòng tiền hộ gia đình với kịch bản:
- Ngân hàng: ${bankName}
- Kịch bản lãi suất: ${scenarioLabels[activeScenarioId]?.label}
- Cú sốc thu nhập: ${shockLabels[activeShockId]?.label}
- Chỉ số an toàn dòng tiền: ${report?.scoreLabel} (${report?.tier})
- Tháng cạn quỹ dự phòng: ${activeCell?.runwayMonth ? `Tháng ${activeCell.runwayMonth}` : "Không cạn quỹ"}
- Tỷ lệ DTI đỉnh: ${((activeCell?.peakDtiBps ?? 0) / 100).toFixed(1)}%
Hãy đưa ra 3 lời khuyên tài chính ngắn gọn, an toàn nhất.`
      : `Provide a detailed financial cashflow safety analysis for:
- Bank: ${bankName}
- Rate Scenario: ${scenarioLabels[activeScenarioId]?.label}
- Income Shock: ${shockLabels[activeShockId]?.label}
- Cashflow Safety Index: ${report?.scoreLabel} (${report?.tier})
- Buffer Depleted Month: ${activeCell?.runwayMonth ? `Month ${activeCell.runwayMonth}` : "Intact"}
- Peak DTI Ratio: ${((activeCell?.peakDtiBps ?? 0) / 100).toFixed(1)}%
Provide 3 concise, safe financial recommendations.`;

    try {
      const res = await sendChatMessage("survivability_analysis", prompt);
      setAiAnalysisResult(res.reply ?? res.explanation ?? (language === "vi" ? "AI đã hoàn tất phân tích kịch bản." : "AI completed scenario analysis."));
    } catch {
      setAiAnalysisResult(
        language === "vi"
          ? "Khuyến nghị duy trì quỹ dự phòng ít nhất 6 tháng chi phí sinh hoạt để đảm bảo an toàn dòng tiền."
          : "Recommend maintaining emergency savings equal to at least 6 months of living expenses."
      );
    } finally {
      setAiAnalyzing(false);
    }
  };

  // Tier badge formatting without emojis and WITHOUT English technical terms
  const getTierBadge = (tier?: string) => {
    switch (tier) {
      case "ROBUST":
        return { color: "#065f46", bg: "#d1fae5", text: t("robustTier"), desc: t("robustDesc") };
      case "ACCEPTABLE":
        return { color: "#1e40af", bg: "#dbeafe", text: t("acceptableTier"), desc: t("acceptableDesc") };
      case "FRAGILE":
        return { color: "#92400e", bg: "#fef3c7", text: t("fragileTier"), desc: t("fragileDesc") };
      default:
        return { color: "#991b1b", bg: "#fee2e2", text: t("criticalTier"), desc: t("criticalDesc") };
    }
  };

  return (
    <main style={{ display: "grid", gap: "1.75rem", position: "relative" }}>
      {/* 1. BANK PACKAGE SELECTION & STREAMLINED USER INPUT FORM */}
      <section className="payline-card" style={{ background: "#ffffff", padding: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1rem" }}>
          <div>
            <span className="badge-lime-pill">{t("cashflowSafetyBadge")}</span>
            <h1 style={{ fontSize: "1.75rem", fontWeight: 800, marginTop: "0.4rem", marginBottom: "0.4rem", letterSpacing: "-0.02em" }}>
              {t("cashflowSafetyTitle")}
            </h1>
            <p style={{ color: "#64748b", fontSize: "0.92rem", margin: 0, lineHeight: 1.5 }}>
              {t("presetNotice")}
            </p>
          </div>

          <button
            className="btn-pill-dark"
            onClick={() => setShowConfigForm(!showConfigForm)}
            style={{ fontSize: "0.85rem", padding: "0.45rem 1rem" }}
          >
            {showConfigForm ? t("collapseText") : t("expandText")}
          </button>
        </div>

        {/* STREAMLINED INPUT SETUP FORM */}
        {showConfigForm && (
          <div style={{ paddingTop: "1rem", borderTop: "1px solid #e2e8f0", display: "grid", gap: "1.25rem" }}>
            {/* Selected Bank Package Verified Policy Banner */}
            <div style={{ background: "#f8fbfd", border: "1px solid #cbd5e1", borderRadius: "14px", padding: "1rem 1.25rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.8rem" }}>
                <div>
                  <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    {t("selectBankPackage")}
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.8rem", marginTop: "0.3rem" }}>
                    <select
                      className="select-pill"
                      value={selectedProductId}
                      onChange={(e) => setSelectedProductId(e.target.value)}
                      style={{ padding: "0.55rem 1rem", fontSize: "0.95rem", fontWeight: 800, color: "#0f172a" }}
                    >
                      {packages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.bank} - {getPurposeLabel(pkg.muc_dich, language)} ({pkg.lai_suat_tu}%)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activePackage && (
                  <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", fontSize: "0.85rem" }}>
                    <div>
                      <span style={{ color: "#64748b", display: "block", fontSize: "0.75rem" }}>
                        {language === "vi" ? "Lãi suất ưu đãi:" : language === "zh" ? "优惠利率:" : "Promo Rate:"}
                      </span>
                      <strong style={{ color: "#065f46" }}>{activePackage.lai_suat_tu}%/{t("perYear").replace("/", "")}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748b", display: "block", fontSize: "0.75rem" }}>
                        {language === "vi" ? "Hạn mức vay:" : language === "zh" ? "最高额度:" : "Max Limit:"}
                      </span>
                      <strong style={{ color: "#0f172a" }}>{formatVnd(activePackage.han_muc, t)}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748b", display: "block", fontSize: "0.75rem" }}>
                        {language === "vi" ? "Thời hạn tối đa:" : language === "zh" ? "最长期限:" : "Max Term:"}
                      </span>
                      <strong style={{ color: "#0f172a" }}>{activePackage.thoi_han_max} {t("mos")}</strong>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Inputs: Loan Amount, Term, Income, Cost, Buffer */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem" }}>
              {/* Loan Amount */}
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0f172a", display: "block", marginBottom: "0.3rem" }}>
                  {t("loanAmountLabel")}: <strong style={{ color: "#0f172a" }}>{formatVnd(loanAmount, t)}</strong>
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={loanAmount}
                  step={50000000}
                  onChange={(e) => setLoanAmount(Number(e.target.value))}
                  style={{ width: "100%", padding: "0.55rem 0.9rem", fontSize: "0.88rem" }}
                />
              </div>

              {/* Loan Term */}
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0f172a", display: "block", marginBottom: "0.3rem" }}>
                  {t("termMonthsLabel")}: <strong style={{ color: "#0f172a" }}>{termMonths} {t("mos")} ({Math.round(termMonths / 12)} {t("perYear").replace("/", "")})</strong>
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={termMonths}
                  min={12}
                  max={360}
                  step={12}
                  onChange={(e) => setTermMonths(Number(e.target.value))}
                  style={{ width: "100%", padding: "0.55rem 0.9rem", fontSize: "0.88rem" }}
                />
              </div>

              {/* Household Monthly Income */}
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0f172a", display: "block", marginBottom: "0.3rem" }}>
                  {t("monthlyIncomeLabel")}: <strong style={{ color: "#0f172a" }}>{formatVnd(baseIncome, t)}</strong>
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={baseIncome}
                  step={1000000}
                  onChange={(e) => setBaseIncome(Number(e.target.value))}
                  style={{ width: "100%", padding: "0.55rem 0.9rem", fontSize: "0.88rem" }}
                />
              </div>

              {/* Household Living Cost */}
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0f172a", display: "block", marginBottom: "0.3rem" }}>
                  {t("livingCostLabel")}: <strong style={{ color: "#0f172a" }}>{formatVnd(baseLivingCost, t)}</strong>
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={baseLivingCost}
                  step={1000000}
                  onChange={(e) => setBaseLivingCost(Number(e.target.value))}
                  style={{ width: "100%", padding: "0.55rem 0.9rem", fontSize: "0.88rem" }}
                />
              </div>

              {/* Initial Emergency Savings */}
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0f172a", display: "block", marginBottom: "0.3rem" }}>
                  {t("initialSavingsLabel")}: <strong style={{ color: "#0f172a" }}>{formatVnd(initialSavings, t)}</strong>
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={initialSavings}
                  step={10000000}
                  onChange={(e) => setInitialSavings(Number(e.target.value))}
                  style={{ width: "100%", padding: "0.55rem 0.9rem", fontSize: "0.88rem" }}
                />
              </div>
            </div>

            {/* Run Simulation Action Button */}
            <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: "0.5rem" }}>
              <button
                className="btn-pill-lime"
                onClick={() => fetchSim()}
                disabled={loading}
                style={{ padding: "0.75rem 1.8rem", fontSize: "0.95rem", fontWeight: 800 }}
              >
                {loading ? t("reRunning") : t("runSimBtn")}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* RENDER SIMULATION RESULTS ONLY AFTER USER HAS SIMULATED */}
      {!hasSimulated ? (
        <section className="payline-card" style={{ background: "#ffffff", padding: "3rem 2rem", textAlign: "center" }}>
          <h3 style={{ fontSize: "1.3rem", fontWeight: 800, color: "#0f172a", marginBottom: "0.5rem" }}>
            {language === "vi" ? "Sẵn sàng chạy mô phỏng dòng tiền cá nhân" : "Ready to Simulate Personal Cashflow"}
          </h3>
          <p style={{ color: "#64748b", fontSize: "0.92rem", maxWidth: "550px", margin: "0 auto 1.5rem" }}>
            {t("presetNotice")}
          </p>
          <button
            className="btn-pill-lime"
            onClick={() => fetchSim()}
            disabled={loading}
            style={{ padding: "0.8rem 2.2rem", fontSize: "1rem", fontWeight: 800 }}
          >
            {loading ? t("reRunning") : t("runSimBtn")}
          </button>
        </section>
      ) : (
        <>
          {/* 2. HERO SCORE CARD (Perfectly Centered, Badge Removed) */}
          {report && (
            <section
              className="payline-card"
              style={{
                background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
                color: "white",
                padding: "3rem 2rem",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
              }}
            >
              <motion.div
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                style={{
                  fontSize: "6rem",
                  fontWeight: 900,
                  lineHeight: 1,
                  letterSpacing: "-0.04em",
                  color: "#c5f82a",
                  marginBottom: "0.8rem",
                }}
              >
                {report.scoreLabel}
              </motion.div>

              <h2 style={{ fontSize: "1.35rem", fontWeight: 800, margin: 0, color: "#f8fafc", letterSpacing: "-0.01em" }}>
                {t("heroCaption").replace("{score}", String(report.score))}
              </h2>
              <p style={{ color: "#94a3b8", fontSize: "0.92rem", marginTop: "0.6rem", maxWidth: "620px", lineHeight: 1.5, margin: "0.6rem auto 0" }}>
                {getTierBadge(report.tier).desc}
              </p>
            </section>
          )}

          {/* 3. MINIMALIST PROFESSIONAL CASHFLOW CHART */}
          {data && (
            <section className="payline-card" style={{ padding: "1.75rem 1.5rem 2rem", background: "#ffffff" }}>
              {/* Header Bar with Primary Cliff Callout Summary (No overlapping text) */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem", marginBottom: "1.25rem" }}>
                <div>
                  <span className="badge-lime-pill">{t("cliffChartBadge")}</span>
                  <h3 style={{ fontSize: "1.35rem", fontWeight: 800, marginTop: "0.25rem", margin: 0, color: "#0f172a" }}>
                    {t("cliffChartTitle")} ({t("monthLabel")} 1 - {termMonths})
                  </h3>
                  <div style={{ fontSize: "0.85rem", color: "#64748b", marginTop: "0.2rem" }}>
                    {t("activeScenarioDisplay")} <strong style={{ color: "#0f172a" }}>{scenarioLabels[activeScenarioId]?.label}</strong> · <strong style={{ color: "#0f172a" }}>{shockLabels[activeShockId]?.label}</strong>
                  </div>
                </div>

                {/* Clean summary badge for primary cliff (Prevents chart label text collisions) */}
                {primaryCliff && (
                  <div style={{ background: "#fef2f2", border: "1px solid #fecaca", padding: "0.5rem 1rem", borderRadius: "12px" }}>
                    <span style={{ fontSize: "0.78rem", color: "#991b1b", fontWeight: 700, textTransform: "uppercase", display: "block" }}>
                      {t("primaryCliffBadge").replace("{month}", String(primaryCliff.month))}
                    </span>
                    <span style={{ fontSize: "0.95rem", fontWeight: 800, color: "#991b1b" }}>
                      {formatVnd(primaryCliff.paymentBefore, t)} ➔ {formatVnd(primaryCliff.paymentAfter, t)}
                    </span>
                  </div>
                )}
              </div>

              {/* Recharts Composed Chart */}
              <div style={{ width: "100%", height: 360, marginTop: "0.5rem" }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 15, right: 30, left: 10, bottom: 10 }}>
                    <defs>
                      <linearGradient id="bufferGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} dy={5} />
                    <YAxis yAxisId="left" orientation="left" stroke="#0f172a" tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => formatVnd(v, t)} width={85} />
                    <YAxis yAxisId="right" orientation="right" stroke="#3b82f6" tick={{ fontSize: 11, fill: "#3b82f6" }} tickFormatter={(v) => formatVnd(v, t)} width={85} />
                    
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <div style={{ background: "#111111", color: "white", padding: "0.8rem 1rem", borderRadius: "12px", fontSize: "0.82rem", boxShadow: "0 10px 25px rgba(0,0,0,0.3)" }}>
                            <div style={{ fontWeight: 800, marginBottom: "0.35rem", color: "#c5f82a" }}>
                              {t("monthLabel")} {d.month}
                            </div>
                            <div>{t("loanPaymentLabel")}: <strong>{formatVnd(d.payment, t)}</strong></div>
                            <div>{t("applicableInterestRate")}: <strong>{d.rateBps}%/{t("perYear")}</strong></div>
                            <div>{t("bufferBalanceLabel")}: <strong>{formatVnd(d.buffer, t)}</strong></div>
                            <div>{t("dtiRatioLabel")}: <strong>{d.dti}%</strong></div>
                          </div>
                        );
                      }}
                    />

                    {/* Grace Period Clean Area */}
                    {(data?.product?.promoMonths ?? 24) > 0 && (
                      <ReferenceArea
                        yAxisId="left"
                        x1={1}
                        x2={data?.product?.promoMonths ?? 24}
                        fill="#f4fdcf"
                        fillOpacity={0.4}
                        stroke="#c5f82a"
                        strokeDasharray="3 3"
                      />
                    )}

                    {/* Primary Cliff Clean Dot */}
                    {primaryCliff && (
                      <ReferenceDot
                        yAxisId="left"
                        x={primaryCliff.month}
                        y={primaryCliff.paymentAfter}
                        r={6}
                        fill="#ef4444"
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    )}

                    {/* Zero Buffer Line */}
                    <ReferenceLine yAxisId="right" y={0} stroke="#ef4444" strokeDasharray="3 3" />

                    {/* Runway Depleted Dot */}
                    {activeRunwayMonth && (
                      <ReferenceDot
                        yAxisId="right"
                        x={activeRunwayMonth}
                        y={0}
                        r={5}
                        fill="#f59e0b"
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    )}

                    <Area yAxisId="right" type="monotone" dataKey="buffer" fill="url(#bufferGradient)" stroke="#3b82f6" strokeWidth={2} name={t("bufferBalanceLabel")} />
                    <Line yAxisId="left" type="monotone" dataKey="payment" stroke="#0f172a" strokeWidth={2.5} dot={false} name={t("loanPaymentLabel")} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* 4. INTERACTIVE 4x4 MATRIX (Click cell to drill down into scenario cashflow) */}
          {report && (
            <section className="payline-card" style={{ padding: "1.5rem", background: "#ffffff" }}>
              <div style={{ marginBottom: "1.25rem" }}>
                <span className="badge-lime-pill">{t("matrixTitle")}</span>
                <h3 style={{ fontSize: "1.35rem", fontWeight: 800, marginTop: "0.2rem", margin: 0, color: "#0f172a" }}>
                  {t("matrixTitle")}
                </h3>
                <p style={{ color: "#64748b", fontSize: "0.88rem", margin: "0.2rem 0 0" }}>
                  {t("matrixDesc")}
                </p>
              </div>

              {/* 4x4 Heatmap Table */}
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0.5rem", minWidth: "650px" }}>
                  <thead>
                    <tr>
                      <th style={{ padding: "0.6rem", fontSize: "0.8rem", color: "#64748b", textTransform: "uppercase" }}>{t("rateVsShock")}</th>
                      {["NONE", "JOB_LOSS_3M", "INCOME_DROP_30", "NEW_CHILD"].map((sId) => (
                        <th key={sId} style={{ padding: "0.6rem", fontSize: "0.82rem", fontWeight: 750, background: "#f8fafc", borderRadius: "10px", textAlign: "center" }}>
                          {shockLabels[sId].label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {["LOW", "BASE", "HIGH", "STRESS"].map((scenId) => (
                      <tr key={scenId}>
                        <td style={{ padding: "0.6rem", fontSize: "0.82rem", fontWeight: 750, background: "#f8fafc", borderRadius: "10px" }}>
                          {scenarioLabels[scenId].label}
                        </td>
                        {["NONE", "JOB_LOSS_3M", "INCOME_DROP_30", "NEW_CHILD"].map((shockId) => {
                          const cell = report.grid.find((c) => c.rateScenarioId === scenId && c.shockId === shockId);
                          if (!cell) return <td key={shockId} />;

                          const isSelected = activeScenarioId === scenId && activeShockId === shockId;
                          const isSafe = cell.status === "SAFE";
                          const isTight = cell.status === "TIGHT";

                          const bgColor = isSafe ? "#d1fae5" : isTight ? "#fef3c7" : "#fee2e2";
                          const textColor = isSafe ? "#065f46" : isTight ? "#92400e" : "#991b1b";

                          return (
                            <td
                              key={shockId}
                              onClick={() => {
                                setActiveScenarioId(scenId);
                                setActiveShockId(shockId);
                              }}
                              style={{
                                background: bgColor,
                                color: textColor,
                                border: isSelected ? "3px solid #0f172a" : "1.5px solid transparent",
                                borderRadius: "12px",
                                padding: "0.9rem 0.5rem",
                                textAlign: "center",
                                cursor: "pointer",
                                transform: isSelected ? "scale(1.03)" : "scale(1)",
                                boxShadow: isSelected ? "0 8px 20px rgba(0,0,0,0.12)" : "none",
                                transition: "all 180ms ease",
                              }}
                            >
                              <div style={{ fontWeight: 800, fontSize: "0.88rem" }}>
                                {isSafe ? t("safeStatus") : isTight ? t("tightStatus") : t("failStatus")}
                              </div>
                              {cell.runwayMonth && (
                                <div style={{ fontSize: "0.75rem", fontWeight: 700, marginTop: "0.15rem" }}>
                                  {t("monthShort")}{cell.runwayMonth}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Selected Scenario Details & AI Analysis trigger */}
              <div style={{ marginTop: "1.5rem", background: "#f8fbfd", borderRadius: "16px", padding: "1.25rem", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "0.75rem" }}>
                  <div>
                    <span className="badge-lime-pill">
                      {scenarioLabels[activeScenarioId]?.label} · {shockLabels[activeShockId]?.label}
                    </span>
                    <h4 style={{ fontSize: "1.1rem", fontWeight: 800, margin: "0.3rem 0 0", color: "#0f172a" }}>
                      {t("selectedScenarioDetails")}
                    </h4>
                  </div>
                  <button className="btn-pill-black" onClick={triggerAiAnalysis} disabled={aiAnalyzing}>
                    {aiAnalyzing ? t("analyzingAi") : t("aiAnalysisBtn")}
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.8rem", fontSize: "0.85rem" }}>
                  <div>
                    <span style={{ color: "#64748b", display: "block" }}>{t("safetyStatusLabel")}</span>
                    <strong style={{ color: activeCell?.survives ? "#065f46" : "#991b1b" }}>
                      {activeCell?.survives ? t("cashflowSafeVal") : t("bufferRiskVal")}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: "#64748b", display: "block" }}>{t("runwayMonthLabel")}</span>
                    <strong style={{ color: "#0f172a" }}>{activeCell?.runwayMonth ? `${t("monthLabel")} ${activeCell.runwayMonth}` : t("bufferIntactVal")}</strong>
                  </div>
                  <div>
                    <span style={{ color: "#64748b", display: "block" }}>{t("minBufferLabel")}</span>
                    <strong style={{ color: "#0f172a" }}>{formatVnd(activeCell?.minBufferVnd ?? 0, t)}</strong>
                  </div>
                  <div>
                    <span style={{ color: "#64748b", display: "block" }}>{t("peakDtiLabel")}</span>
                    <strong style={{ color: "#0f172a" }}>{((activeCell?.peakDtiBps ?? 0) / 100).toFixed(1)}%</strong>
                  </div>
                </div>

                {/* Deterministic Scenario Breakdown Note Card */}
                <div style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid #cbd5e1", fontSize: "0.86rem", color: "#1e293b", lineHeight: 1.6 }}>
                  <div style={{ fontWeight: 800, color: "#0f172a", marginBottom: "0.35rem" }}>
                    {language === "vi" ? "Ghi chú Phân tích Kịch bản & Tác động Thuật toán:" : language === "zh" ? "情景算法分析与影响说明:" : "Scenario Algorithm Breakdown Note:"}
                  </div>
                  <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.35rem" }}>
                    <li>
                      <strong>{language === "vi" ? "Diễn biến Lãi suất:" : language === "zh" ? "利率变动:" : "Rate Trajectory:"}</strong> {getScenarioRateNote(activeScenarioId, language)}
                    </li>
                    <li>
                      <strong>{language === "vi" ? "Cú sốc Thu nhập & Chi phí:" : language === "zh" ? "收入与支出冲击:" : "Income & Cost Shock:"}</strong> {getScenarioShockNote(activeShockId, language)}
                    </li>
                    <li>
                      <strong>{language === "vi" ? "Đánh giá Khả năng Thanh toán:" : language === "zh" ? "偿债能力评估:" : "Solvency Verdict:"}</strong> {getScenarioVerdictNote(activeCell, language)}
                    </li>
                  </ul>
                </div>

                {/* AI Analysis Result Display */}
                {aiAnalysisResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ marginTop: "1rem", background: "#111111", color: "white", padding: "1.25rem", borderRadius: "14px", fontSize: "0.88rem", lineHeight: 1.6 }}
                  >
                    <div style={{ color: "#c5f82a", fontWeight: 800, marginBottom: "0.4rem" }}>
                      {t("aiAnalysisResultTitle")}
                    </div>
                    <div style={{ whiteSpace: "pre-wrap" }}>{aiAnalysisResult}</div>
                  </motion.div>
                )}
              </div>
            </section>
          )}

          {/* 5. QUANTITATIVE IMPROVEMENTS (With Trade-offs, No Emojis) */}
          {report && report.improvementsVi.length > 0 && (
            <section className="payline-card" style={{ padding: "1.5rem", background: "#ffffff" }}>
              <div style={{ marginBottom: "1.25rem" }}>
                <span className="badge-lime-pill">{t("improvementsTitle")}</span>
                <h3 style={{ fontSize: "1.35rem", fontWeight: 800, marginTop: "0.2rem", margin: 0, color: "#0f172a" }}>
                  {t("improvementsTitle")} ({report.scoreLabel} ➔ Max)
                </h3>
              </div>

              <div style={{ display: "grid", gap: "1rem" }}>
                {report.improvementsVi.map((text, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: "#f8fbfd",
                      border: "1px solid #e2e8f0",
                      borderRadius: "16px",
                      padding: "1.25rem",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "1rem",
                    }}
                  >
                    <div style={{ flex: 1, minWidth: "280px" }}>
                      <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#0f172a", marginBottom: "0.35rem" }}>
                        {text}
                      </div>
                      <div style={{ fontSize: "0.82rem", color: "#92400e", background: "#fef3c7", padding: "0.3rem 0.6rem", borderRadius: "8px", display: "inline-block" }}>
                        {t("tradeoffLabel")} {t("defaultTradeoffDesc")}
                      </div>
                    </div>
                    <button
                      className="btn-pill-lime"
                      onClick={() => {
                        if (idx === 0) setTermMonths((t) => Math.min(360, t + 60));
                        if (idx === 1) setLoanAmount((a) => Math.round(a * 0.9));
                        if (idx === 2) setInitialSavings((s) => s + 50_000_000);
                        fetchSim();
                      }}
                      style={{ padding: "0.55rem 1.2rem", fontSize: "0.85rem" }}
                    >
                      {t("tryApply")}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

        </>
      )}
    </main>
  );
}

export default function SurvivabilityPage() {
  return (
    <Suspense fallback={<div style={{ padding: "2rem", textAlign: "center" }}>Loading...</div>}>
      <SurvivabilityPageContent />
    </Suspense>
  );
}
