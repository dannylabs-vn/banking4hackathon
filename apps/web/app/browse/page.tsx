"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useCallback } from "react";
import {
  getPackages,
  getMatchScores,
  type LoanPackageFull,
} from "../../lib/api";
import { useLanguage } from "../../context/LanguageContext";

const PURPOSE_LABEL_KEY: Record<string, string> = {
  mua_xe: "carLoan",
  mua_nha: "homeLoan",
  kinh_doanh: "businessLoan",
  tin_chap: "personalLoan",
};

const GOALS = [
  {
    id: "mua_nha",
    titleKey: "buyHouse",
    descKey: "buyHouseDesc",
    tagKey: "homeLoan",
  },
  {
    id: "mua_xe",
    titleKey: "buyCar",
    descKey: "buyCarDesc",
    tagKey: "carLoan",
  },
  {
    id: "tin_chap",
    titleKey: "personalLoanTitle",
    descKey: "personalLoanDesc",
    tagKey: "personalLoan",
  },
  {
    id: "kinh_doanh",
    titleKey: "businessLoanTitle",
    descKey: "businessLoanDesc",
    tagKey: "businessLoan",
  },
];

const POLL_INTERVAL_MS = 10000;

function formatVnd(amount: number, t: (key: string) => string): string {
  if (amount >= 1_000_000_000)
    return `${(amount / 1_000_000_000).toFixed(1)} ${t("moneyBillion")}`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(0)} ${t("moneyMillion")}`;
  return amount.toLocaleString("en-US");
}

function calcMonthlyPayment(
  rate: number,
  amount: number,
  termMonths: number,
): number {
  const monthlyRate = rate / 100 / 12;
  const principal = amount / termMonths;
  const firstInterest = amount * monthlyRate;
  return Math.round(principal + firstInterest);
}

export default function Browse() {
  const { t } = useLanguage();
  const [packages, setPackages] = useState<LoanPackageFull[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [purposeFilter, setPurposeFilter] = useState("all");
  const [selectedBank, setSelectedBank] = useState("all");
  const [maxInterestRate, setMaxInterestRate] = useState<number>(16);
  const [quickChip, setQuickChip] = useState("all");
  const [sortOption, setSortOption] = useState("ai_recommended");

  // Comparison & Drawer state
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [activeDrawerPackage, setActiveDrawerPackage] =
    useState<LoanPackageFull | null>(null);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Drawer calculator state
  const [drawerLoanAmount, setDrawerLoanAmount] = useState<number>(300000000);
  const [drawerTerm, setDrawerTerm] = useState<number>(36);

  const getPurposeLabel = (purpose: string) => {
    const key = PURPOSE_LABEL_KEY[purpose];
    return key ? t(key) : purpose;
  };

  // AI Match Scores from Decision Engine
  const [matchScores, setMatchScores] = useState<Map<string, number>>(
    new Map(),
  );

  // Poll packages for live rate updates
  useEffect(() => {
    let active = true;
    const load = () => {
      getPackages()
        .then((data) => {
          if (!active) return;
          const next = data.packages ?? [];
          setPackages((prev) =>
            JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
          );
          setLoading(false);
          setError(null);
        })
        .catch(() => {
          if (!active) return;
          setError(t("browseLoadError"));
          setLoading(false);
        });
    };
    load();
    const timer = window.setInterval(load, POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [t]);

  // Fetch real AI Match Scores from the Decision Engine
  const fetchMatchScores = useCallback(async () => {
    const purpose = purposeFilter === "all" ? "mua_xe" : purposeFilter;
    try {
      const scores = await getMatchScores({
        muc_dich: purpose,
        so_tien: 300000000,
        thoi_han_thang: 36,
        thu_nhap_hang_thang: 20000000,
        no_hien_tai_hang_thang: 0,
        uu_tien: ["lai_suat_thap"],
      });
      setMatchScores(scores);
    } catch {
      // Graceful fallback
    }
  }, [purposeFilter]);

  useEffect(() => {
    const timer = window.setTimeout(fetchMatchScores, 300);
    return () => window.clearTimeout(timer);
  }, [fetchMatchScores, packages]);

  useEffect(() => {
    if (!showCompareModal && !activeDrawerPackage) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setShowCompareModal(false);
      setActiveDrawerPackage(null);
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [showCompareModal, activeDrawerPackage]);

  // Compute available banks
  const uniqueBanks = useMemo(
    () => Array.from(new Set(packages.map((p) => p.bank))),
    [packages],
  );

  // Filter & Sort packages
  const filteredPackages = useMemo(() => {
    return packages
      .filter((pkg) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchBank = pkg.bank.toLowerCase().includes(q);
          const matchPurpose = getPurposeLabel(pkg.muc_dich)
            .toLowerCase()
            .includes(q);
          const matchId = pkg.id.toLowerCase().includes(q);
          if (!matchBank && !matchPurpose && !matchId) return false;
        }
        if (purposeFilter !== "all" && pkg.muc_dich !== purposeFilter)
          return false;
        if (
          selectedBank !== "all" &&
          pkg.bank.toLowerCase() !== selectedBank.toLowerCase()
        )
          return false;
        if (pkg.lai_suat_tu > maxInterestRate) return false;
        if (quickChip === "lowest_interest" && pkg.lai_suat_tu > 7.8)
          return false;
        if (quickChip === "fast_approval" && !pkg.fast_approval) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortOption === "lowest_rate") return a.lai_suat_tu - b.lai_suat_tu;
        if (sortOption === "max_limit") return b.han_muc - a.han_muc;
        if (sortOption === "bank_name") return a.bank.localeCompare(b.bank);
        // AI Recommendation: sort by match score
        return (matchScores.get(b.id) ?? 0) - (matchScores.get(a.id) ?? 0);
      });
  }, [
    packages,
    searchQuery,
    purposeFilter,
    selectedBank,
    maxInterestRate,
    quickChip,
    sortOption,
    matchScores,
    t,
  ]);

  function toggleCompare(id: string) {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 3
          ? [...prev, id]
          : prev,
    );
  }

  function resetFilters() {
    setSearchQuery("");
    setPurposeFilter("all");
    setSelectedBank("all");
    setMaxInterestRate(16);
    setQuickChip("all");
    setSortOption("ai_recommended");
  }

  const comparedPackages = packages.filter((p) => compareIds.includes(p.id));

  return (
    <main style={{ display: "grid", gap: "1.25rem", position: "relative" }}>
      {/* 1. HERO SECTION & INTENT SEARCH */}
      <section
        className="payline-card"
        style={{ padding: "1.5rem 1.5rem", background: "#ffffff" }}
      >
        <div style={{ maxWidth: "780px" }}>
          <span className="badge-lime-pill">{t("browseHeroBadge")}</span>
          <h1
            style={{
              fontSize: "1.9rem",
              fontWeight: 800,
              marginTop: "0.4rem",
              marginBottom: "0.4rem",
              letterSpacing: "-0.03em",
            }}
          >
            {t("browseHeroTitle")}
          </h1>
          <p
            style={{
              color: "#64748b",
              fontSize: "0.95rem",
              lineHeight: 1.5,
              marginBottom: "1rem",
            }}
          >
            {t("browseHeroDesc")}
          </p>

          {/* Large Intent Search Bar */}
          <div
            style={{
              display: "flex",
              gap: "0.6rem",
              marginBottom: "1.25rem",
              position: "relative",
            }}
          >
            <input
              type="text"
              className="input-pill"
              style={{
                padding: "0.85rem 1.4rem",
                fontSize: "0.98rem",
                flex: 1,
                boxShadow: "0 4px 14px rgba(0,0,0,0.04)",
              }}
              placeholder={t("browseSearchPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                className="btn-pill-white"
                style={{
                  position: "absolute",
                  right: "120px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  padding: "0.3rem 0.7rem",
                  fontSize: "0.75rem",
                }}
                onClick={() => setSearchQuery("")}
              >
                {t("clear")}
              </button>
            )}
            <button
              className="btn-pill-black"
              style={{ padding: "0.85rem 1.6rem" }}
            >
              {t("searchLoans")}
            </button>
          </div>

          {/* Quick Suggestion Chips */}
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <span
              style={{
                fontSize: "0.82rem",
                fontWeight: 700,
                color: "#64748b",
                marginRight: "0.25rem",
              }}
            >
              {t("quickFilters")}
            </span>
            {[
              { id: "all", labelKey: "allPackagesFull" },
              { id: "mua_nha", labelKey: "homeLoans" },
              { id: "mua_xe", labelKey: "carLoans" },
              { id: "tin_chap", labelKey: "personalLoans" },
              { id: "kinh_doanh", labelKey: "businessLoans" },
              { id: "lowest_interest", labelKey: "lowestInterest" },
              { id: "fast_approval", labelKey: "fastApproval" },
            ].map((chip) => {
              const active =
                chip.id === "lowest_interest" || chip.id === "fast_approval"
                  ? quickChip === chip.id
                  : purposeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  onClick={() => {
                    if (
                      chip.id === "lowest_interest" ||
                      chip.id === "fast_approval"
                    ) {
                      setQuickChip(quickChip === chip.id ? "all" : chip.id);
                    } else {
                      setPurposeFilter(chip.id);
                    }
                  }}
                  className={active ? "btn-pill-lime" : "btn-pill-white"}
                  style={{ padding: "0.4rem 0.9rem", fontSize: "0.82rem" }}
                >
                  {t(chip.labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. BROWSE BY LIFE GOAL */}
      <section>
        <div style={{ marginBottom: "1rem" }}>
          <h2
            style={{
              fontSize: "1.35rem",
              fontWeight: 750,
              marginBottom: "0.25rem",
            }}
          >
            {t("browseByGoal")}
          </h2>
          <p style={{ fontSize: "0.9rem", color: "#64748b", margin: 0 }}>
            {t("browseByGoalDesc")}
          </p>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: "1rem",
          }}
        >
          {GOALS.map((goal) => {
            const isSelected = purposeFilter === goal.id;
            return (
              <div
                key={goal.id}
                onClick={() => setPurposeFilter(isSelected ? "all" : goal.id)}
                className="payline-card"
                style={{
                  cursor: "pointer",
                  border: isSelected
                    ? "2px solid #c5f82a"
                    : "1px solid #e2e8f0",
                  background: isSelected ? "#f4fdcf" : "#ffffff",
                  transition: "transform 150ms ease, box-shadow 150ms ease",
                }}
              >
                <span
                  className={isSelected ? "badge-lime-pill" : "badge-gray-pill"}
                  style={{ marginBottom: "0.6rem" }}
                >
                  {t(goal.tagKey)}
                </span>
                <h3
                  style={{
                    fontSize: "1.1rem",
                    fontWeight: 750,
                    marginBottom: "0.35rem",
                  }}
                >
                  {t(goal.titleKey)}
                </h3>
                <p
                  style={{
                    fontSize: "0.85rem",
                    color: "#64748b",
                    margin: 0,
                    lineHeight: 1.5,
                  }}
                >
                  {t(goal.descKey)}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. AI RECOMMENDATION BANNER */}
      <section
        className="payline-card"
        style={{
          background: "#111111",
          color: "white",
          padding: "1.75rem 2rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1.25rem",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <span className="badge-lime-pill" style={{ color: "#111111" }}>
              {t("aiSmartAnalysisActive")}
            </span>
            <h2
              style={{
                fontSize: "1.5rem",
                fontWeight: 750,
                marginTop: "0.4rem",
                marginBottom: 0,
                color: "white",
              }}
            >
              {t("topAiRecommendedOffers")}
            </h2>
          </div>
          <span style={{ fontSize: "0.85rem", color: "#94a3b8" }}>
            {t("matchedBasedOnDti")}
          </span>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "1rem",
          }}
        >
          {packages.slice(0, 3).map((pkg, idx) => {
            const score = matchScores.get(pkg.id) ?? 0;
            return (
              <div
                key={pkg.id}
                style={{
                  background: "#1e293b",
                  padding: "1.25rem",
                  borderRadius: "18px",
                  border: "1px solid #334155",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "0.75rem",
                  }}
                >
                  <span
                    style={{
                      fontWeight: 800,
                      fontSize: "1.1rem",
                      color: "white",
                    }}
                  >
                    {pkg.bank}
                  </span>
                  <span
                    className="badge-lime-pill"
                    style={{ color: "#111111" }}
                  >
                    #{idx + 1} • {score}% {t("match")}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: "0.88rem",
                    color: "#cbd5e1",
                    marginBottom: "0.8rem",
                  }}
                >
                  {t("startingFrom")}{" "}
                  <strong style={{ color: "#c5f82a", fontSize: "1.1rem" }}>
                    {pkg.lai_suat_tu}% {t("perYear")}
                  </strong>
                </div>
                <div
                  style={{
                    fontSize: "0.82rem",
                    color: "#94a3b8",
                    marginBottom: "1rem",
                    lineHeight: 1.5,
                  }}
                >
                  {t("optimalOptionFor")}{" "}
                  {getPurposeLabel(pkg.muc_dich)} {t("withLimitUpTo")}{" "}
                  {formatVnd(pkg.han_muc, t)} VND.
                </div>
                <button
                  className="btn-pill-lime"
                  style={{
                    width: "100%",
                    justifyContent: "center",
                    padding: "0.55rem",
                  }}
                  onClick={() => setActiveDrawerPackage(pkg)}
                >
                  {t("viewAiBreakdown")}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. MAIN DISCOVERY CATALOG: FILTER SIDEBAR + CARD GRID */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "230px 1fr",
          gap: "1rem",
          alignItems: "start",
        }}
      >
        {/* Sticky Filter Sidebar */}
        <aside
          className="payline-card"
          style={{ position: "sticky", top: "1rem", padding: "1.25rem" }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1.25rem",
            }}
          >
            <h3 style={{ fontSize: "1.1rem", fontWeight: 750, margin: 0 }}>
              {t("filters")}
            </h3>
            <button
              onClick={resetFilters}
              style={{
                background: "none",
                border: "none",
                color: "#64748b",
                fontSize: "0.8rem",
                fontWeight: 600,
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              {t("resetAll")}
            </button>
          </div>

          <div style={{ marginBottom: "1.25rem" }}>
            <label
              style={{
                display: "block",
                fontSize: "0.82rem",
                fontWeight: 700,
                color: "#0f172a",
                marginBottom: "0.4rem",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              {t("commercialBank")}
            </label>
            <select
              className="select-pill"
              value={selectedBank}
              onChange={(e) => setSelectedBank(e.target.value)}
              style={{ width: "100%", padding: "0.55rem 0.8rem" }}
            >
              <option value="all">{t("allBanks")} ({uniqueBanks.length})</option>
              {uniqueBanks.map((bank) => (
                <option key={bank} value={bank}>
                  {bank}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: "1.25rem" }}>
            <label
              style={{
                display: "block",
                fontSize: "0.82rem",
                fontWeight: 700,
                color: "#0f172a",
                marginBottom: "0.4rem",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              {t("loanPurpose")}
            </label>
            <select
              className="select-pill"
              value={purposeFilter}
              onChange={(e) => setPurposeFilter(e.target.value)}
              style={{ width: "100%", padding: "0.55rem 0.8rem" }}
            >
              <option value="all">{t("allLoanPurposes")}</option>
              {Object.keys(PURPOSE_LABEL_KEY).map((val) => (
                <option key={val} value={val}>
                  {getPurposeLabel(val)}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: "1.25rem" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: "0.35rem",
              }}
            >
              <label
                style={{
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  color: "#0f172a",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                {t("maxInterestRate")}
              </label>
              <span
                style={{
                  fontSize: "0.85rem",
                  fontWeight: 700,
                  color: "#0f172a",
                }}
              >
                {maxInterestRate}%
              </span>
            </div>
            <input
              type="range"
              min="6"
              max="16"
              step="0.1"
              value={maxInterestRate}
              onChange={(e) => setMaxInterestRate(Number(e.target.value))}
              style={{
                width: "100%",
                accentColor: "#c5f82a",
                cursor: "pointer",
              }}
            />
          </div>

          <div
            style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "0.85rem",
                cursor: "pointer",
                fontWeight: 500,
              }}
            >
              <input type="checkbox" defaultChecked /> {t("onlineApplication")}
            </label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "0.85rem",
                cursor: "pointer",
                fontWeight: 500,
              }}
            >
              <input type="checkbox" defaultChecked /> {t("decliningBalanceCalc")}
            </label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "0.85rem",
                cursor: "pointer",
                fontWeight: 500,
              }}
            >
              <input type="checkbox" /> {t("noCicBadDebtRecord")}
            </label>
          </div>
        </aside>

        {/* Loan Package Cards Area */}
        <div>
          {/* Sort Bar & Count */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1.25rem",
              flexWrap: "wrap",
              gap: "0.8rem",
            }}
          >
            <div style={{ fontSize: "0.95rem", color: "#64748b" }}>
              {t("showing")}{" "}
              <strong style={{ color: "#0f172a" }}>
                {filteredPackages.length}
              </strong>{" "}
              {t("availableLoanPackages")}
            </div>
            <div
              style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}
            >
              <span
                style={{
                  fontSize: "0.85rem",
                  fontWeight: 600,
                  color: "#64748b",
                }}
              >
                {t("sortBy")}:
              </span>
              <select
                className="select-pill"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value)}
                style={{ padding: "0.45rem 1rem", fontSize: "0.85rem" }}
              >
                <option value="ai_recommended">{t("aiMatchScoreHighest")}</option>
                <option value="lowest_rate">{t("lowestInterestRate")}</option>
                <option value="max_limit">{t("maximumCreditLimit")}</option>
                <option value="bank_name">{t("bankNameAz")}</option>
              </select>
            </div>
          </div>

          {/* Loading Skeletons */}
          {loading && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                gap: "0.85rem",
              }}
            >
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="payline-card"
                  style={{
                    height: "300px",
                    background: "#f1f5f9",
                    opacity: 0.6,
                  }}
                />
              ))}
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div
              className="payline-card"
              style={{
                borderColor: "#fecaca",
                color: "#b91c1c",
                background: "#fef2f2",
              }}
            >
              {error}
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && filteredPackages.length === 0 && (
            <div
              className="payline-card"
              style={{ textAlign: "center", padding: "3rem 1.5rem" }}
            >
              <h3
                style={{
                  fontSize: "1.3rem",
                  fontWeight: 750,
                  marginBottom: "0.5rem",
                }}
              >
                {t("noLoanPackagesMatch")}
              </h3>
              <p
                style={{
                  color: "#64748b",
                  fontSize: "0.95rem",
                  marginBottom: "1.25rem",
                }}
              >
                {t("tryRelaxingFilters")}
              </p>
              <button className="btn-pill-black" onClick={resetFilters}>
                {t("resetAllFilters")}
              </button>
            </div>
          )}

          {/* Package Cards Grid with Bank Images */}
          {!loading && !error && filteredPackages.length > 0 && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                gap: "0.85rem",
              }}
            >
              {filteredPackages.map((pkg) => {
                const matchScore = matchScores.get(pkg.id) ?? 0;
                const isCompared = compareIds.includes(pkg.id);
                const estPayment = calcMonthlyPayment(
                  pkg.lai_suat_tu,
                  300000000,
                  36,
                );

                return (
                  <div
                    key={pkg.id}
                    className="loan-card"
                    style={{
                      border: isCompared
                        ? "2px solid #c5f82a"
                        : "1px solid #e2e8f0",
                    }}
                  >
                    {/* Bank Image Header */}
                    <div
                      className="loan-card__image"
                      style={{
                        background:
                          "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      {pkg.image_url ? (
                        <img
                          src={pkg.image_url}
                          alt={pkg.bank}
                          style={{
                            width: "80px",
                            height: "80px",
                            objectFit: "contain",
                            padding: "1rem",
                          }}
                        />
                      ) : (
                        <span
                          style={{
                            fontSize: "2.5rem",
                            fontWeight: 900,
                            color: "#94a3b8",
                          }}
                        >
                          {pkg.bank.slice(0, 2)}
                        </span>
                      )}
                      <span className="loan-card__badge">
                        {getPurposeLabel(pkg.muc_dich)}
                      </span>
                    </div>

                    {/* Card Body */}
                    <div className="loan-card__body">
                      {/* Header: Bank + Match */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "0.6rem",
                        }}
                      >
                        <h3
                          style={{
                            fontSize: "1.3rem",
                            fontWeight: 800,
                            margin: 0,
                            color: "#0f172a",
                          }}
                        >
                          {pkg.bank}
                        </h3>
                        {matchScore > 0 && (
                          <span className="match-pill">
                            {matchScore}% {t("match")}
                          </span>
                        )}
                      </div>

                      {/* Rate & Payment */}
                      <div
                        style={{
                          background: "#f8fbfd",
                          padding: "1rem",
                          borderRadius: "14px",
                          border: "1px solid #e2e8f0",
                          marginBottom: "1rem",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "baseline",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.8rem",
                              color: "#64748b",
                              fontWeight: 600,
                            }}
                          >
                            {t("interestRate")}
                          </span>
                          <span
                            style={{
                              fontSize: "1.35rem",
                              fontWeight: 800,
                              color: "#0f172a",
                            }}
                          >
                            {pkg.lai_suat_tu}%{" "}
                            <span
                              style={{
                                fontSize: "0.8rem",
                                fontWeight: 500,
                                color: "#64748b",
                              }}
                            >
                              {t("perYear")}
                            </span>
                          </span>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "baseline",
                            marginTop: "0.4rem",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.8rem",
                              color: "#64748b",
                              fontWeight: 600,
                            }}
                          >
                            {t("estMonthlyPayment")}
                          </span>
                          <span
                            style={{
                              fontSize: "0.95rem",
                              fontWeight: 750,
                              color: "#0f172a",
                            }}
                          >
                            ~{estPayment.toLocaleString("en-US")} VND
                          </span>
                        </div>
                      </div>

                      {/* Meta Info */}
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "0.6rem",
                          marginBottom: "1rem",
                          fontSize: "0.84rem",
                        }}
                      >
                        <div>
                          <span style={{ color: "#64748b", display: "block" }}>
                            {t("maxCreditLimit")}
                          </span>
                          <strong style={{ color: "#0f172a" }}>
                            {formatVnd(pkg.han_muc, t)} VND
                          </strong>
                        </div>
                        <div>
                          <span style={{ color: "#64748b", display: "block" }}>
                            {t("termRange")}
                          </span>
                          <strong style={{ color: "#0f172a" }}>
                            {pkg.thoi_han_min} - {pkg.thoi_han_max} {t("mos")}
                          </strong>
                        </div>
                      </div>

                      {/* Branch Address */}
                      {pkg.chi_nhanh_gan_nhat && (
                        <div
                          style={{
                            fontSize: "0.78rem",
                            color: "#64748b",
                            marginBottom: "0.6rem",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.3rem",
                          }}
                        >
                          <span>{t("location")}:</span>
                          <span
                            style={{
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {pkg.chi_nhanh_gan_nhat}
                          </span>
                        </div>
                      )}

                      {/* Feature Tags */}
                      <div
                        style={{
                          display: "flex",
                          gap: "0.4rem",
                          flexWrap: "wrap",
                          marginBottom: "1.25rem",
                        }}
                      >
                        {pkg.fast_approval && (
                          <span className="feature-tag">✓ {t("fastApproval")}</span>
                        )}
                        {pkg.online_application && (
                          <span className="feature-tag">✓ {t("onlineApp")}</span>
                        )}
                        {pkg.ekyc && (
                          <span className="feature-tag">✓ eKYC</span>
                        )}
                        {pkg.no_cic_required && (
                          <span className="feature-tag">✓ {t("noCic")}</span>
                        )}
                      </div>

                      {/* Card Actions */}
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "0.6rem",
                          paddingTop: "0.8rem",
                          borderTop: "1px solid #f1f5f9",
                          marginTop: "auto",
                        }}
                      >
                        <button
                          className="btn-pill-black"
                          style={{
                            padding: "0.55rem",
                            fontSize: "0.82rem",
                            justifyContent: "center",
                          }}
                          onClick={() => setActiveDrawerPackage(pkg)}
                        >
                          {t("viewDetails")}
                        </button>
                        <button
                          className={
                            isCompared ? "btn-pill-lime" : "btn-pill-white"
                          }
                          style={{
                            padding: "0.55rem",
                            fontSize: "0.82rem",
                            justifyContent: "center",
                          }}
                          onClick={() => toggleCompare(pkg.id)}
                        >
                          {isCompared ? t("added") : `+ ${t("compareBtn")}`}
                        </button>
                        <Link
                          href={`/survivability?package=${encodeURIComponent(pkg.id)}`}
                          className="btn-pill-lime"
                          style={{
                            gridColumn: "span 2",
                            justifyContent: "center",
                            fontSize: "0.82rem",
                            padding: "0.5rem",
                            marginTop: "0.2rem",
                          }}
                        >
                          {t("simulateCashflowSafety")} →
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 5. FLOATING COMPARE BAR */}
      {compareIds.length > 0 && (
        <div
          style={{
            position: "fixed",
            bottom: "2rem",
            left: "50%",
            transform: "translateX(-50%)",
            background: "#111111",
            color: "white",
            padding: "0.8rem 1.6rem",
            borderRadius: "9999px",
            boxShadow: "0 20px 40px rgba(0,0,0,0.3)",
            display: "flex",
            alignItems: "center",
            gap: "1.25rem",
            zIndex: 90,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <span className="badge-lime-pill" style={{ color: "#111111" }}>
              {compareIds.length} {t("selected")}
            </span>
            <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>
              {t("compareSelectedLoanPackages")}
            </span>
          </div>
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <button
              className="btn-pill-lime"
              style={{ padding: "0.5rem 1.2rem", fontSize: "0.85rem" }}
              onClick={() => setShowCompareModal(true)}
            >
              {t("compareNow")}
            </button>
            <button
              className="btn-pill-dark"
              style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}
              onClick={() => setCompareIds([])}
            >
              {t("clear")}
            </button>
          </div>
        </div>
      )}

      {/* 6. COMPARISON MODAL */}
      {showCompareModal && (
        <div
          onClick={() => setShowCompareModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            backdropFilter: "blur(4px)",
            display: "grid",
            placeItems: "center",
            zIndex: 100,
            padding: "1.5rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "white",
              width: "min(900px, 100%)",
              borderRadius: "24px",
              padding: "2rem",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "1.5rem",
              }}
            >
              <div>
                <span className="badge-lime-pill">{t("comparisonMatrix")}</span>
                <h2
                  style={{
                    fontSize: "1.6rem",
                    fontWeight: 800,
                    marginTop: "0.3rem",
                    margin: 0,
                  }}
                >
                  {t("comparing")} {comparedPackages.length} {t("loanPackages")}
                </h2>
              </div>
              <button
                className="btn-pill-dark"
                onClick={() => setShowCompareModal(false)}
              >
                {t("close")}
              </button>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${comparedPackages.length}, 1fr)`,
                gap: "1rem",
              }}
            >
              {comparedPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="payline-card"
                  style={{ background: "#f8fbfd" }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      marginBottom: "0.5rem",
                    }}
                  >
                    {pkg.image_url && (
                      <img
                        src={pkg.image_url}
                        alt={pkg.bank}
                        style={{
                          width: "28px",
                          height: "28px",
                          objectFit: "contain",
                        }}
                      />
                    )}
                    <span className="badge-lime-pill">{pkg.bank}</span>
                  </div>
                  <h3
                    style={{
                      fontSize: "1.2rem",
                      fontWeight: 800,
                      marginTop: "0.4rem",
                    }}
                  >
                    {pkg.lai_suat_tu}% {t("perYear")}
                  </h3>
                  <div
                    style={{
                      fontSize: "0.85rem",
                      color: "#64748b",
                      marginBottom: "1rem",
                    }}
                  >
                    {t("limit")}: {formatVnd(pkg.han_muc, t)} VND
                  </div>
                  <div
                    style={{
                      fontSize: "0.85rem",
                      borderTop: "1px solid #e2e8f0",
                      paddingTop: "0.8rem",
                    }}
                  >
                    <div>
                      <strong>{t("term")}:</strong> {pkg.thoi_han_min} -{" "}
                      {pkg.thoi_han_max} {t("mos")}
                    </div>
                    <div>
                      <strong>{t("purpose")}:</strong>{" "}
                      {getPurposeLabel(pkg.muc_dich)}
                    </div>
                    <div>
                      <strong>{t("estPayment")}:</strong>{" "}
                      {calcMonthlyPayment(
                        pkg.lai_suat_tu,
                        300000000,
                        36,
                      ).toLocaleString("en-US")}{" "}
                      VND
                    </div>
                    <div>
                      <strong>{t("match")}:</strong> {matchScores.get(pkg.id) ?? "—"}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: "1.5rem", textAlign: "right" }}>
              <Link
                href="/compare"
                className="btn-pill-black"
                onClick={() => setShowCompareModal(false)}
              >
                {t("openAdvancedCompare")} →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 7. SLIDE-OVER DETAIL DRAWER */}
      {activeDrawerPackage && (
        <div
          onClick={() => setActiveDrawerPackage(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            backdropFilter: "blur(4px)",
            display: "flex",
            justifyContent: "flex-end",
            zIndex: 100,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(500px, 100%)",
              height: "100%",
              background: "white",
              padding: "2rem",
              overflowY: "auto",
              boxShadow: "-10px 0 40px rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1.5rem",
                }}
              >
                <span className="badge-lime-pill">{t("packageSpecification")}</span>
                <button
                  className="btn-pill-dark"
                  onClick={() => setActiveDrawerPackage(null)}
                  style={{ padding: "0.4rem 0.9rem" }}
                >
                  ✕ {t("close")}
                </button>
              </div>

              {/* Bank image in drawer */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  marginBottom: "1rem",
                }}
              >
                {activeDrawerPackage.image_url && (
                  <img
                    src={activeDrawerPackage.image_url}
                    alt={activeDrawerPackage.bank}
                    style={{
                      width: "48px",
                      height: "48px",
                      objectFit: "contain",
                    }}
                  />
                )}
                <div>
                  <h2
                    style={{
                      fontSize: "1.8rem",
                      fontWeight: 800,
                      margin: 0,
                      color: "#0f172a",
                    }}
                  >
                    {activeDrawerPackage.bank}
                  </h2>
                  <div style={{ color: "#64748b", fontSize: "0.95rem" }}>
                    {getPurposeLabel(activeDrawerPackage.muc_dich)}{" "}
                    · {matchScores.get(activeDrawerPackage.id) ?? "—"}% {t("aiMatch")}
                  </div>
                </div>
              </div>

              {/* Rate & Limit Stats */}
              <div
                style={{
                  background: "#f8fbfd",
                  padding: "1.25rem",
                  borderRadius: "18px",
                  border: "1px solid #e2e8f0",
                  marginBottom: "1.5rem",
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "1rem",
                  }}
                >
                  <div>
                    <span
                      style={{
                        fontSize: "0.8rem",
                        color: "#64748b",
                        display: "block",
                      }}
                    >
                      {t("minInterestRate")}
                    </span>
                    <strong
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 800,
                        color: "#0f172a",
                      }}
                    >
                      {activeDrawerPackage.lai_suat_tu}% {t("perYr")}
                    </strong>
                  </div>
                  <div>
                    <span
                      style={{
                        fontSize: "0.8rem",
                        color: "#64748b",
                        display: "block",
                      }}
                    >
                      {t("maxBorrowLimit")}
                    </span>
                    <strong
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 800,
                        color: "#0f172a",
                      }}
                    >
                      {formatVnd(activeDrawerPackage.han_muc, t)} VND
                    </strong>
                  </div>
                </div>
              </div>

              {/* Interactive Drawer Monthly Calculator */}
              <div className="payline-card" style={{ marginBottom: "1.5rem" }}>
                <h3
                  style={{
                    fontSize: "1.1rem",
                    fontWeight: 750,
                    marginBottom: "0.8rem",
                  }}
                >
                  {t("interactivePaymentCalculator")}
                </h3>
                <div style={{ marginBottom: "0.8rem" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      color: "#64748b",
                      marginBottom: "0.25rem",
                    }}
                  >
                    {t("desiredAmount")}: {drawerLoanAmount.toLocaleString("en-US")}{" "}
                    VND
                  </label>
                  <input
                    type="range"
                    min="50000000"
                    max={activeDrawerPackage.han_muc}
                    step="10000000"
                    value={drawerLoanAmount}
                    onChange={(e) =>
                      setDrawerLoanAmount(Number(e.target.value))
                    }
                    style={{ width: "100%", accentColor: "#c5f82a" }}
                  />
                </div>
                <div style={{ marginBottom: "1rem" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      color: "#64748b",
                      marginBottom: "0.25rem",
                    }}
                  >
                    {t("loanTerm")}: {drawerTerm} {t("months")}
                  </label>
                  <input
                    type="range"
                    min={activeDrawerPackage.thoi_han_min}
                    max={activeDrawerPackage.thoi_han_max}
                    step="6"
                    value={drawerTerm}
                    onChange={(e) => setDrawerTerm(Number(e.target.value))}
                    style={{ width: "100%", accentColor: "#c5f82a" }}
                  />
                </div>
                <div
                  style={{
                    background: "#fafdf0",
                    padding: "0.8rem 1rem",
                    borderRadius: "12px",
                    border: "1px solid #c5f82a",
                  }}
                >
                  <span style={{ fontSize: "0.8rem", color: "#64748b" }}>
                    {t("estimatedFirstMonthPayment")}:
                  </span>
                  <div
                    style={{
                      fontSize: "1.3rem",
                      fontWeight: 800,
                      color: "#0f172a",
                    }}
                  >
                    {calcMonthlyPayment(
                      activeDrawerPackage.lai_suat_tu,
                      drawerLoanAmount,
                      drawerTerm,
                    ).toLocaleString("en-US")}{" "}
                    VND
                  </div>
                </div>
              </div>

              {/* Branch info */}
              {activeDrawerPackage.chi_nhanh_gan_nhat && (
                <div
                  style={{
                    fontSize: "0.88rem",
                    color: "#64748b",
                    marginBottom: "1rem",
                  }}
                >
                  <strong style={{ color: "#0f172a" }}>
                    {t("nearestBranch")}:
                  </strong>{" "}
                  {activeDrawerPackage.chi_nhanh_gan_nhat}
                </div>
              )}

              {/* Eligibility */}
              <div style={{ marginBottom: "1.5rem" }}>
                <h3
                  style={{
                    fontSize: "1.1rem",
                    fontWeight: 750,
                    marginBottom: "0.6rem",
                  }}
                >
                  {t("eligibilityDocumentChecklist")}
                </h3>
                <ul
                  style={{
                    paddingLeft: "1.2rem",
                    margin: 0,
                    fontSize: "0.88rem",
                    color: "#475569",
                    lineHeight: 1.7,
                  }}
                >
                  <li>{t("eligibilityCitizen")}</li>
                  <li>{t("eligibilityIncome")}</li>
                  <li>{t("eligibilityNoCic")}</li>
                  <li>{t("eligibilityProof")}</li>
                </ul>
              </div>
            </div>

            <div
              style={{
                paddingTop: "1rem",
                borderTop: "1px solid #e2e8f0",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0.8rem",
              }}
            >
              <Link
                href={`/survivability?package=${encodeURIComponent(activeDrawerPackage.id)}`}
                className="btn-pill-lime"
                style={{ justifyContent: "center" }}
                onClick={() => setActiveDrawerPackage(null)}
              >
                {t("simulateCashflowSafety")} →
              </Link>
              <button
                className="btn-pill-white"
                style={{ justifyContent: "center" }}
                onClick={() => {
                  toggleCompare(activeDrawerPackage.id);
                  setActiveDrawerPackage(null);
                }}
              >
                + {t("comparePackage")}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
