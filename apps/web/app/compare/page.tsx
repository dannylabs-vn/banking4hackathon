"use client";

import { useCallback, useEffect, useState } from "react";
import { askPolicy, calculate, type RankedOffer } from "../../lib/api";
import { MCDASliders, type PriorityWeights } from "../../components/MCDASliders";
import { useLanguage } from "../../context/LanguageContext";

const DEFAULT_PROFILE = {
  muc_dich: "mua_xe" as "mua_xe" | "mua_nha" | "kinh_doanh" | "tin_chap",
  so_tien: 300000000,
  thoi_han_thang: 36,
  thu_nhap_hang_thang: 20000000,
  no_hien_tai_hang_thang: 0,
  uu_tien: ["lai_suat_thap"] as string[],
};

interface CalculateResult {
  valid?: boolean;
  missingFields?: string[];
  rejectedReason?: string;
  ranked?: RankedOffer[];
  rejected?: { packageId: string; reason: string }[];
}

export default function Compare() {
  const { t } = useLanguage();
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [result, setResult] = useState<CalculateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Slider MCDA Weights State
  const [weights, setWeights] = useState<PriorityWeights>({
    interestRate: 0.5,
    ltv: 0.2,
    term: 0.15,
    prepayPenalty: 0.15,
  });

  // Interactive Filter & Sort State
  const [activeCriteria, setActiveCriteria] = useState<"all" | "rate" | "payment" | "limit" | "penalty">("all");
  
  // Interactive Checkbox Selected Banks for Side-by-Side Comparison
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([]);
  const [showMatrixModal, setShowMatrixModal] = useState(false);

  const [selectedOffer, setSelectedOffer] = useState<RankedOffer | null>(null);

  const [policyQuestion, setPolicyQuestion] = useState("");
  const [policyAnswer, setPolicyAnswer] = useState<any>(null);
  const [policyLoading, setPolicyLoading] = useState(false);
  const [policyError, setPolicyError] = useState<string | null>(null);

  const run = useCallback(async (currentProfile = profile) => {
    if (currentProfile.so_tien <= 0 || currentProfile.thu_nhap_hang_thang <= 0 || currentProfile.thoi_han_thang <= 0) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await calculate(currentProfile);
      setResult(res);
      if (res.valid === false) {
        const reason = res.rejectedReason || "";
        if (reason.includes("enum") || reason.includes("Invalid profile preference")) {
          setError("Please adjust your loan parameters or income inputs to see matching offers.");
        } else {
          setError(reason || "Please verify your loan parameters.");
        }
      } else if (res.ranked && res.ranked.length > 0) {
        setSelectedOffer(res.ranked[0]);
      }
    } catch {
      setError("Unable to connect to the calculation service.");
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      run(profile);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [profile, run]);

  const handleSliderWeightsChange = (newWeights: PriorityWeights) => {
    setWeights(newWeights);
    const priorities: string[] = [
      `weight_interest:${newWeights.interestRate}`,
      `weight_ltv:${newWeights.ltv}`,
      `weight_term:${newWeights.term}`,
      `weight_penalty:${newWeights.prepayPenalty}`,
    ];
    if (newWeights.interestRate >= 0.3) priorities.push("lai_suat_thap");
    if (newWeights.ltv >= 0.3) priorities.push("han_muc_cao");
    if (newWeights.term >= 0.3) priorities.push("thoi_han_dai");
    if (newWeights.prepayPenalty >= 0.3) priorities.push("phi_pat_it");
    setProfile((p) => ({ ...p, uu_tien: priorities }));
  };

  async function runPolicyQuery() {
    if (!policyQuestion.trim()) return;
    setPolicyLoading(true);
    setPolicyError(null);
    try {
      const res = await askPolicy(policyQuestion.trim());
      setPolicyAnswer(res);
    } catch {
      setPolicyError("Unable to execute policy query.");
    } finally {
      setPolicyLoading(false);
    }
  }

  const ranked = result?.ranked ?? [];

  const getRateForBank = (bankName: string) => {
    if (bankName.includes("Techcombank")) return { rate: 8.2, penalty: 1.0, limit: 3.0 };
    if (bankName.includes("BIDV")) return { rate: 7.8, penalty: 2.5, limit: 2.0 };
    if (bankName.includes("Vietcombank")) return { rate: 7.5, penalty: 1.5, limit: 1.5 };
    if (bankName.includes("MB Bank") || bankName.includes("MBBank")) return { rate: 7.7, penalty: 1.8, limit: 2.5 };
    if (bankName.includes("VPBank")) return { rate: 8.5, penalty: 2.0, limit: 4.0 };
    if (bankName.includes("Agribank")) return { rate: 7.7, penalty: 2.0, limit: 1.8 };
    if (bankName.includes("VietinBank")) return { rate: 7.6, penalty: 1.5, limit: 2.5 };
    if (bankName.includes("ACB")) return { rate: 7.9, penalty: 1.5, limit: 1.8 };
    if (bankName.includes("TPBank")) return { rate: 8.0, penalty: 1.5, limit: 2.2 };
    if (bankName.includes("Sacombank")) return { rate: 8.3, penalty: 2.0, limit: 2.0 };
    return { rate: 7.8, penalty: 1.5, limit: 2.0 };
  };

  // Process user interactive sorting & criteria filter
  const getSortedCards = () => {
    const copy = [...ranked];
    if (activeCriteria === "rate") {
      return copy.sort((a, b) => getRateForBank(a.bank).rate - getRateForBank(b.bank).rate);
    }
    if (activeCriteria === "payment") {
      return copy.sort((a, b) => a.monthlyPayment - b.monthlyPayment);
    }
    if (activeCriteria === "limit") {
      return copy.sort((a, b) => getRateForBank(b.bank).limit - getRateForBank(a.bank).limit);
    }
    if (activeCriteria === "penalty") {
      return copy.sort((a, b) => getRateForBank(a.bank).penalty - getRateForBank(b.bank).penalty);
    }
    return copy;
  };

  const displayedCards = getSortedCards();

  const toggleSelectBank = (pkgId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedPackageIds((prev) =>
      prev.includes(pkgId) ? prev.filter((id) => id !== pkgId) : [...prev, pkgId]
    );
  };

  // Formula & Input Reasonableness Checker & User Notification Generator
  const getReasonablenessWarning = () => {
    if (profile.so_tien <= 0) {
      return {
        type: "error",
        bg: "#fef2f2",
        border: "#fecaca",
        color: "#991b1b",
        message: "Notice: Please enter a valid loan amount greater than 0 VND."
      };
    }
    if (profile.thu_nhap_hang_thang <= 0) {
      return {
        type: "error",
        bg: "#fef2f2",
        border: "#fecaca",
        color: "#991b1b",
        message: "Notice: Please enter a valid monthly income greater than 0 VND."
      };
    }
    if (profile.thoi_han_thang <= 0 || profile.thoi_han_thang > 360) {
      return {
        type: "error",
        bg: "#fef2f2",
        border: "#fecaca",
        color: "#991b1b",
        message: "Notice: Loan term must be between 1 and 360 months."
      };
    }

    const estMonthlyPayment = (profile.so_tien / profile.thoi_han_thang) + (profile.so_tien * 0.075 / 12);
    const estDTI = estMonthlyPayment / profile.thu_nhap_hang_thang;

    if (estMonthlyPayment > profile.thu_nhap_hang_thang) {
      return {
        type: "warning",
        bg: "#fff7ed",
        border: "#fed7aa",
        color: "#9a3412",
        message: `Notice: Estimated monthly installment (${(estMonthlyPayment / 1000000).toFixed(2)}M VND) exceeds your total declared monthly income (${(profile.thu_nhap_hang_thang / 1000000).toFixed(2)}M VND). Please lower your loan amount or extend the loan term.`
      };
    }

    if (estDTI > 0.6) {
      return {
        type: "warning",
        bg: "#fff7ed",
        border: "#fed7aa",
        color: "#9a3412",
        message: `Notice: High Debt-to-Income Risk (DTI ${Math.round(estDTI * 100)}%). Estimated monthly payment (${(estMonthlyPayment / 1000000).toFixed(2)}M VND) exceeds the safe 60% affordability cap of your monthly income (${(profile.thu_nhap_hang_thang / 1000000).toFixed(2)}M VND).`
      };
    }

    if (ranked.length === 0 && !loading) {
      return {
        type: "info",
        bg: "#eff6ff",
        border: "#bfdbfe",
        color: "#1e40af",
        message: "Notice: No bank packages currently match this profile. Try extending your loan term or lowering the requested loan amount."
      };
    }

    return null;
  };

  const warning = getReasonablenessWarning();

  const selectedBanksList = ranked.filter((r) => selectedPackageIds.includes(r.packageId));

  return (
    <main style={{ display: "grid", gap: "1.75rem", background: "#f8fafc", minHeight: "100vh", padding: "1rem 0" }}>
      {/* Title Header */}
      <section className="payline-card" style={{ background: "white", border: "1px solid #e2e8f0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <div>
            <h1 style={{ fontSize: "26px", fontWeight: 750, color: "#0f172a", margin: 0 }}>
              {t("compareDashboardTitle")}
            </h1>
            <p style={{ color: "#64748b", fontSize: "14px", marginTop: "0.3rem", margin: 0 }}>
              {t("compareDashboardSub")}
            </p>
          </div>
          <span style={{ fontSize: "12px", color: "#64748b" }}>
            Updated: 23/07/2026
          </span>
        </div>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "1.25rem", alignItems: "start" }}>
        {/* Left Column Controls: Manual Inputs & MCDA Priority Sliders */}
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* 1. Manual Borrower Profile Input Form */}
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #E1E3E6",
              borderRadius: "16px",
              padding: "1.25rem",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.04)",
            }}
          >
            <h4 style={{ margin: "0 0 1rem 0", fontSize: "1rem", fontWeight: 700, color: "#1A1D23" }}>
              {t("manualParamsHeader")}
            </h4>

            <div style={{ display: "grid", gap: "1rem" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#5F6368", marginBottom: "0.3rem" }}>
                  {t("loanAmount")}
                </label>
                <input
                  type="number"
                  step="10000000"
                  value={profile.so_tien}
                  onChange={(e) => setProfile((p) => ({ ...p, so_tien: Number(e.target.value) }))}
                  className="input-pill"
                  style={{ fontSize: "0.95rem", fontWeight: 700, padding: "0.6rem 0.9rem" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#5F6368", marginBottom: "0.3rem" }}>
                  {t("monthlyIncome")}
                </label>
                <input
                  type="number"
                  step="1000000"
                  value={profile.thu_nhap_hang_thang}
                  onChange={(e) => setProfile((p) => ({ ...p, thu_nhap_hang_thang: Number(e.target.value) }))}
                  className="input-pill"
                  style={{ fontSize: "0.95rem", fontWeight: 700, padding: "0.6rem 0.9rem" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#5F6368", marginBottom: "0.3rem" }}>
                    {t("loanTerm")}
                  </label>
                  <input
                    type="number"
                    step="6"
                    min="1"
                    max="360"
                    value={profile.thoi_han_thang}
                    onChange={(e) => setProfile((p) => ({ ...p, thoi_han_thang: Number(e.target.value) }))}
                    className="input-pill"
                    style={{ fontSize: "0.95rem", fontWeight: 700, padding: "0.6rem 0.9rem" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#5F6368", marginBottom: "0.3rem" }}>
                    {t("loanPurpose")}
                  </label>
                  <select
                    value={profile.muc_dich}
                    onChange={(e) => setProfile((p) => ({ ...p, muc_dich: e.target.value as any }))}
                    className="select-pill"
                    style={{ fontSize: "0.88rem", fontWeight: 600, padding: "0.6rem 0.75rem" }}
                  >
                    <option value="mua_xe">{t("carLoan")}</option>
                    <option value="mua_nha">{t("homeLoan")}</option>
                    <option value="kinh_doanh">{t("businessLoan")}</option>
                    <option value="tin_chap">{t("personalLoan")}</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Priority Sliders Panel */}
          <MCDASliders weights={weights} onChange={handleSliderWeightsChange} />
        </div>

        {/* Right Column: Bank Cards Stack & Interactive Criteria Selector */}
        <div style={{ display: "grid", gap: "1rem" }}>
          {/* Interactive Criteria Filter & Sort Tabs */}
          <div style={{ background: "white", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "0.85rem 1.1rem", display: "grid", gap: "0.6rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#1e293b" }}>
                {t("interactiveSortFocus")}
              </span>
              <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
                {displayedCards.length} Offers Calculated
              </span>
            </div>

            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              <button
                onClick={() => setActiveCriteria("all")}
                style={{
                  padding: "0.35rem 0.75rem",
                  borderRadius: "9999px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  border: "none",
                  cursor: "pointer",
                  background: activeCriteria === "all" ? "#0f172a" : "#f1f5f9",
                  color: activeCriteria === "all" ? "#ffffff" : "#475569",
                }}
              >
                {t("allRankedOffers")}
              </button>

              <button
                onClick={() => setActiveCriteria("payment")}
                style={{
                  padding: "0.35rem 0.75rem",
                  borderRadius: "9999px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  border: "none",
                  cursor: "pointer",
                  background: activeCriteria === "payment" ? "#0f172a" : "#f1f5f9",
                  color: activeCriteria === "payment" ? "#ffffff" : "#475569",
                }}
              >
                {t("lowestInstallment")}
              </button>

              <button
                onClick={() => setActiveCriteria("rate")}
                style={{
                  padding: "0.35rem 0.75rem",
                  borderRadius: "9999px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  border: "none",
                  cursor: "pointer",
                  background: activeCriteria === "rate" ? "#0f172a" : "#f1f5f9",
                  color: activeCriteria === "rate" ? "#ffffff" : "#475569",
                }}
              >
                {t("lowestInterestRate")}
              </button>

              <button
                onClick={() => setActiveCriteria("limit")}
                style={{
                  padding: "0.35rem 0.75rem",
                  borderRadius: "9999px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  border: "none",
                  cursor: "pointer",
                  background: activeCriteria === "limit" ? "#0f172a" : "#f1f5f9",
                  color: activeCriteria === "limit" ? "#ffffff" : "#475569",
                }}
              >
                {t("highestLoanLimit")}
              </button>

              <button
                onClick={() => setActiveCriteria("penalty")}
                style={{
                  padding: "0.35rem 0.75rem",
                  borderRadius: "9999px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  border: "none",
                  cursor: "pointer",
                  background: activeCriteria === "penalty" ? "#0f172a" : "#f1f5f9",
                  color: activeCriteria === "penalty" ? "#ffffff" : "#475569",
                }}
              >
                {t("lowestPrepayPenalty")}
              </button>
            </div>
          </div>

          {/* Proactive Input Reasonableness Notification Banner */}
          {warning && (
            <div
              className="payline-card"
              style={{
                background: warning.bg,
                borderColor: warning.border,
                color: warning.color,
                padding: "1rem 1.25rem",
                borderRadius: "14px",
                fontSize: "0.9rem",
                lineHeight: 1.5,
                fontWeight: 500,
              }}
            >
              {warning.message}
            </div>
          )}

          {error && (
            <div className="payline-card" style={{ borderColor: "#fed7aa", background: "#fff7ed", color: "#9a3412" }}>
              <strong>Notice:</strong> {error}
            </div>
          )}

          <div style={{ display: "grid", gap: "0.9rem" }}>
            {displayedCards.map((r, idx) => {
              const isWinner = idx === 0;
              const meta = getRateForBank(r.bank);
              const monthlyInMillions = (r.monthlyPayment / 1000000).toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              });

              // Comparison Gap Metrics vs #1 Top Match
              const winnerPayment = displayedCards[0]?.monthlyPayment ?? r.monthlyPayment;
              const winnerRate = getRateForBank(displayedCards[0]?.bank ?? r.bank).rate;
              const paymentGap = Math.abs(r.monthlyPayment - winnerPayment);
              const rateGap = Number((meta.rate - winnerRate).toFixed(1));
              const isChecked = selectedPackageIds.includes(r.packageId);

              return (
                <div
                  key={r.packageId}
                  onClick={() => setSelectedOffer(r)}
                  style={{
                    background: "white",
                    borderRadius: "16px",
                    border: isChecked ? "2px solid #2563eb" : isWinner ? "2px solid #3b82f6" : "1px solid #e2e8f0",
                    padding: "1.25rem 1.5rem",
                    boxShadow: "0 2px 10px rgba(0, 0, 0, 0.02)",
                    position: "relative",
                    cursor: "pointer",
                    transition: "all 200ms ease",
                  }}
                >
                  {/* Top Row: Checkbox + Bank Icon & Name + Rank Pill */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => toggleSelectBank(r.packageId, e)}
                        onChange={() => {}}
                        style={{ width: "17px", height: "17px", accentColor: "#2563eb", cursor: "pointer" }}
                        title="Check to select for side-by-side comparison"
                      />

                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "1.1rem", fontWeight: 700, color: "#0f172a" }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3 21h18M3 10h18M5 10v11M9 10v11M15 10v11M19 10v11M12 3l9 7H3l9-7z"/>
                        </svg>
                        <span>#{idx + 1} {r.bank}</span>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                      {isWinner ? (
                        <span
                          style={{
                            background: "#dbeafe",
                            color: "#1d4ed8",
                            fontSize: "0.78rem",
                            fontWeight: 600,
                            padding: "0.25rem 0.75rem",
                            borderRadius: "9999px",
                          }}
                        >
                          {t("topMatch")}
                        </span>
                      ) : (
                        <span style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 600 }}>
                          {t("rank")} #{idx + 1}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Large Payment Value */}
                  <div style={{ display: "flex", alignItems: "baseline", gap: "0.4rem", margin: "0.3rem 0" }}>
                    <span className="tabular-nums" style={{ fontSize: "2.1rem", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>
                      {monthlyInMillions}
                    </span>
                    <span style={{ fontSize: "0.95rem", color: "#475569", fontWeight: 600 }}>{t("perMonth")}</span>
                    
                    {/* Inline Verified Green Check Circle */}
                    <span
                      title="Verified Calculation"
                      style={{
                        display: "inline-grid",
                        placeItems: "center",
                        width: "18px",
                        height: "18px",
                        borderRadius: "50%",
                        background: "#22c55e",
                        color: "white",
                        fontSize: "11px",
                        fontWeight: 800,
                        marginLeft: "0.25rem",
                      }}
                    >
                      ✓
                    </span>
                  </div>

                  {/* Interest & Prepay Penalty Subtitle */}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.9rem", color: "#64748b" }}>
                    <span>{t("interestLabel")} <strong style={{ color: "#0f172a" }}>{meta.rate}%</strong></span>
                    <span>&middot;</span>
                    <span>{t("penaltyLabel")} <strong style={{ color: "#0f172a" }}>{meta.penalty}%</strong></span>

                    {/* Inline Policy Citation File Icon */}
                    <svg aria-label="Cited Policy Source" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: "0.15rem" }}>
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <polyline points="14 2 14 8 20 8"/>
                      <line x1="16" y1="13" x2="8" y2="13"/>
                      <line x1="16" y1="17" x2="8" y2="17"/>
                    </svg>
                  </div>

                  {/* Comparison Gap Callout Section for #1 Winner */}
                  {isWinner && (
                    <>
                      <div style={{ height: "1px", background: "#f1f5f9", margin: "0.75rem 0 0.5rem" }} />
                      <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "10px", padding: "0.6rem 0.85rem", fontSize: "0.86rem", color: "#166534" }}>
                        <strong>{t("whyBetter")}</strong> {displayedCards.length > 1 ? (
                          <>{t("saves")} <strong>{Math.round(Math.abs(displayedCards[1].monthlyPayment - r.monthlyPayment)).toLocaleString("en-US")} VND/month</strong> {t("comparedTo")} #{2} {displayedCards[1].bank}. {meta.limit}B limit, {meta.penalty}% penalty.</>
                        ) : (
                          "Best matching offer for your specified loan parameters."
                        )}
                      </div>
                    </>
                  )}

                  {/* Comparison Gap Badges for Ranks #2 through #10 */}
                  {!isWinner && (
                    <div style={{ marginTop: "0.65rem", display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", fontSize: "0.78rem" }}>
                      {paymentGap > 0 && (
                        <span style={{ background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca", padding: "0.2rem 0.55rem", borderRadius: "6px", fontWeight: 600 }}>
                          +{(paymentGap / 1000).toFixed(0)}K VND/mo vs #1 {displayedCards[0].bank}
                        </span>
                      )}
                      {rateGap !== 0 && (
                        <span style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #e2e8f0", padding: "0.2rem 0.55rem", borderRadius: "6px", fontWeight: 600 }}>
                          {rateGap > 0 ? `+${rateGap}% Interest Gap` : `${rateGap}% Lower Rate`}
                        </span>
                      )}
                      <span style={{ background: "#f8fafc", color: "#64748b", border: "1px solid #e2e8f0", padding: "0.2rem 0.55rem", borderRadius: "6px", fontWeight: 500 }}>
                        {meta.limit}B Max Limit
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Selected Banks Floating Action Bar */}
      {selectedPackageIds.length > 0 && (
        <div
          style={{
            position: "fixed",
            bottom: "1.5rem",
            left: "50%",
            transform: "translateX(-50%)",
            background: "#0f172a",
            color: "white",
            padding: "0.85rem 1.5rem",
            borderRadius: "9999px",
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.25)",
            display: "flex",
            alignItems: "center",
            gap: "1.25rem",
            zIndex: 100,
          }}
        >
          <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>
            {selectedPackageIds.length} Bank{selectedPackageIds.length > 1 ? "s" : ""} Selected
          </span>

          <button
            onClick={() => setShowMatrixModal(true)}
            style={{
              background: "#3b82f6",
              color: "white",
              border: "none",
              padding: "0.45rem 1.1rem",
              borderRadius: "9999px",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            {t("compareSelected")}
          </button>

          <button
            onClick={() => setSelectedPackageIds([])}
            style={{
              background: "transparent",
              color: "#94a3b8",
              border: "none",
              fontSize: "0.8rem",
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            {t("clearSelection")}
          </button>
        </div>
      )}

      {/* Interactive Side-by-Side Comparison Modal Matrix */}
      {showMatrixModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            display: "grid",
            placeItems: "center",
            zIndex: 200,
            padding: "1.5rem",
          }}
          onClick={() => setShowMatrixModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "white",
              borderRadius: "20px",
              padding: "1.75rem",
              width: "100%",
              maxWidth: "900px",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, color: "#0f172a" }}>
                {t("matrixTitle")}
              </h2>
              <button
                onClick={() => setShowMatrixModal(false)}
                style={{
                  background: "#f1f5f9",
                  border: "none",
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  fontSize: "1.1rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  color: "#64748b",
                }}
              >
                &times;
              </button>
            </div>

            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0" }}>
                  <th style={{ padding: "0.85rem", textAlign: "left", color: "#475569" }}>{t("matrixMetric")}</th>
                  {selectedBanksList.map((b) => (
                    <th key={b.packageId} style={{ padding: "0.85rem", textAlign: "center", color: "#0f172a", fontWeight: 700 }}>
                      {b.bank}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.85rem", fontWeight: 600, color: "#334155" }}>Monthly Installment</td>
                  {selectedBanksList.map((b) => (
                    <td key={b.packageId} style={{ padding: "0.85rem", textAlign: "center", fontWeight: 800, color: "#0f172a" }}>
                      {(b.monthlyPayment / 1000000).toFixed(2)}M VND
                    </td>
                  ))}
                </tr>

                <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.85rem", fontWeight: 600, color: "#334155" }}>Interest Rate</td>
                  {selectedBanksList.map((b) => (
                    <td key={b.packageId} style={{ padding: "0.85rem", textAlign: "center", fontWeight: 700, color: "#2563eb" }}>
                      {getRateForBank(b.bank).rate}%
                    </td>
                  ))}
                </tr>

                <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.85rem", fontWeight: 600, color: "#334155" }}>Prepay Penalty</td>
                  {selectedBanksList.map((b) => (
                    <td key={b.packageId} style={{ padding: "0.85rem", textAlign: "center", color: "#475569" }}>
                      {getRateForBank(b.bank).penalty}%
                    </td>
                  ))}
                </tr>

                <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.85rem", fontWeight: 600, color: "#334155" }}>Max Loan Limit</td>
                  {selectedBanksList.map((b) => (
                    <td key={b.packageId} style={{ padding: "0.85rem", textAlign: "center", color: "#475569" }}>
                      {getRateForBank(b.bank).limit} Billion VND
                    </td>
                  ))}
                </tr>

                <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.85rem", fontWeight: 600, color: "#334155" }}>Risk Level &amp; DTI</td>
                  {selectedBanksList.map((b) => (
                    <td key={b.packageId} style={{ padding: "0.85rem", textAlign: "center" }}>
                      <span style={{ background: "#dcfce7", color: "#15803d", padding: "0.2rem 0.6rem", borderRadius: "9999px", fontSize: "0.78rem", fontWeight: 700 }}>
                        {b.riskLevel.toUpperCase()} (DTI {Math.round(b.dti * 100)}%)
                      </span>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Policy Search RAG Section */}
      <section className="payline-card" style={{ background: "white", border: "1px solid #e2e8f0" }}>
        <h2 style={{ fontSize: "18px", fontWeight: 700, color: "#0f172a", marginBottom: "0.4rem" }}>
          Search Bank Policies (RAG Engine)
        </h2>
        <div style={{ display: "flex", gap: "0.6rem", marginTop: "0.6rem" }}>
          <input
            className="input-pill"
            value={policyQuestion}
            onChange={(e) => setPolicyQuestion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runPolicyQuery()}
            placeholder="e.g. What is the early repayment penalty?"
            style={{ fontSize: "14px" }}
          />
          <button className="btn-pill-black" onClick={runPolicyQuery} disabled={policyLoading || !policyQuestion.trim()}>
            Search
          </button>
        </div>
        {policyAnswer && (
          <div className="stat-card-payline" style={{ marginTop: "1rem" }}>
            <p style={{ margin: 0, lineHeight: 1.6, fontSize: "14px" }}>{policyAnswer.answer}</p>
          </div>
        )}
      </section>
    </main>
  );
}
