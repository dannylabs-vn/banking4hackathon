"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useCallback } from "react";
import {
  getPackages,
  getMatchScores,
  type LoanPackageFull,
} from "../../lib/api";

const PURPOSE_LABEL: Record<string, string> = {
  mua_xe: "Car Loan",
  mua_nha: "Home Loan",
  kinh_doanh: "Business Loan",
  tin_chap: "Personal Loan",
};

const GOALS = [
  {
    id: "mua_nha",
    title: "Buy a House",
    desc: "Long-term mortgages with low starting interest rates.",
    tag: "Home Loan",
  },
  {
    id: "mua_xe",
    title: "Buy a Car",
    desc: "Up to 80% vehicle value financing with fast approval.",
    tag: "Car Loan",
  },
  {
    id: "tin_chap",
    title: "Personal Loan",
    desc: "Unsecured personal credit with zero collateral required.",
    tag: "Personal Loan",
  },
  {
    id: "kinh_doanh",
    title: "Business Loan",
    desc: "Working capital loans for enterprise growth.",
    tag: "Business Loan",
  },
];

const POLL_INTERVAL_MS = 10000;

function formatVnd(amount: number): string {
  if (amount >= 1_000_000_000)
    return `${(amount / 1_000_000_000).toFixed(1)} Billion`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(0)} Million`;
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
          setError(
            "Unable to load loan packages. Please check API connectivity.",
          );
          setLoading(false);
        });
    };
    load();
    const timer = window.setInterval(load, POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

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
          const matchPurpose = (PURPOSE_LABEL[pkg.muc_dich] ?? pkg.muc_dich)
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
          <span className="badge-lime-pill">AI Loan Marketplace</span>
          <h1
            style={{
              fontSize: "1.9rem",
              fontWeight: 800,
              marginTop: "0.4rem",
              marginBottom: "0.4rem",
              letterSpacing: "-0.03em",
            }}
          >
            Find the perfect loan package for your financial goals.
          </h1>
          <p
            style={{
              color: "#64748b",
              fontSize: "0.95rem",
              lineHeight: 1.5,
              marginBottom: "1rem",
            }}
          >
            Don&apos;t know which bank to choose? Simply describe your loan
            amount, purpose, or preferences. Our AI engine evaluates
            deterministic interest rates, approval limits, and policy compliance
            instantly.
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
              placeholder="Search by bank (Vietcombank, BIDV...), purpose, interest rate, or loan type..."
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
                Clear
              </button>
            )}
            <button
              className="btn-pill-black"
              style={{ padding: "0.85rem 1.6rem" }}
            >
              Search Loans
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
              Quick Filters:
            </span>
            {[
              { id: "all", label: "All Packages" },
              { id: "mua_nha", label: "Home Loans" },
              { id: "mua_xe", label: "Car Loans" },
              { id: "tin_chap", label: "Personal Loans" },
              { id: "kinh_doanh", label: "Business Loans" },
              { id: "lowest_interest", label: "Lowest Interest" },
              { id: "fast_approval", label: "Fast Approval" },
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
                  {chip.label}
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
            Browse by Financial Goal
          </h2>
          <p style={{ fontSize: "0.9rem", color: "#64748b", margin: 0 }}>
            Select your target life goal to view pre-calculated bank rates.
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
                  {goal.tag}
                </span>
                <h3
                  style={{
                    fontSize: "1.1rem",
                    fontWeight: 750,
                    marginBottom: "0.35rem",
                  }}
                >
                  {goal.title}
                </h3>
                <p
                  style={{
                    fontSize: "0.85rem",
                    color: "#64748b",
                    margin: 0,
                    lineHeight: 1.5,
                  }}
                >
                  {goal.desc}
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
              AI Smart Analysis Active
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
              Top AI Recommended Bank Offers
            </h2>
          </div>
          <span style={{ fontSize: "0.85rem", color: "#94a3b8" }}>
            Matched based on DTI limit ≤60% & declining balance interest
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
                    #{idx + 1} • {score}% Match
                  </span>
                </div>
                <div
                  style={{
                    fontSize: "0.88rem",
                    color: "#cbd5e1",
                    marginBottom: "0.8rem",
                  }}
                >
                  Starting from{" "}
                  <strong style={{ color: "#c5f82a", fontSize: "1.1rem" }}>
                    {pkg.lai_suat_tu}% / year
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
                  Optimal option for{" "}
                  {PURPOSE_LABEL[pkg.muc_dich] ?? pkg.muc_dich} with limit up to{" "}
                  {formatVnd(pkg.han_muc)} VND.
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
                  View AI Breakdown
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
              Filters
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
              Reset All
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
              Commercial Bank
            </label>
            <select
              className="select-pill"
              value={selectedBank}
              onChange={(e) => setSelectedBank(e.target.value)}
              style={{ width: "100%", padding: "0.55rem 0.8rem" }}
            >
              <option value="all">All Banks ({uniqueBanks.length})</option>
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
              Loan Purpose
            </label>
            <select
              className="select-pill"
              value={purposeFilter}
              onChange={(e) => setPurposeFilter(e.target.value)}
              style={{ width: "100%", padding: "0.55rem 0.8rem" }}
            >
              <option value="all">All Loan Purposes</option>
              {Object.entries(PURPOSE_LABEL).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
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
                Max Interest Rate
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
              <input type="checkbox" defaultChecked /> Online Application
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
              <input type="checkbox" defaultChecked /> Declining Balance Calc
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
              <input type="checkbox" /> No CIC Bad Debt Record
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
              Showing{" "}
              <strong style={{ color: "#0f172a" }}>
                {filteredPackages.length}
              </strong>{" "}
              available loan packages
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
                Sort by:
              </span>
              <select
                className="select-pill"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value)}
                style={{ padding: "0.45rem 1rem", fontSize: "0.85rem" }}
              >
                <option value="ai_recommended">AI Match Score (Highest)</option>
                <option value="lowest_rate">Lowest Interest Rate</option>
                <option value="max_limit">Maximum Credit Limit</option>
                <option value="bank_name">Bank Name (A-Z)</option>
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
                No loan packages match your filters
              </h3>
              <p
                style={{
                  color: "#64748b",
                  fontSize: "0.95rem",
                  marginBottom: "1.25rem",
                }}
              >
                Try relaxing your search query or interest rate criteria.
              </p>
              <button className="btn-pill-black" onClick={resetFilters}>
                Reset All Filters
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
                        {PURPOSE_LABEL[pkg.muc_dich] ?? pkg.muc_dich}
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
                            {matchScore}% Match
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
                            Interest Rate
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
                              / year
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
                            Est. Monthly Payment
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
                            Max Credit Limit
                          </span>
                          <strong style={{ color: "#0f172a" }}>
                            {formatVnd(pkg.han_muc)} VND
                          </strong>
                        </div>
                        <div>
                          <span style={{ color: "#64748b", display: "block" }}>
                            Term Range
                          </span>
                          <strong style={{ color: "#0f172a" }}>
                            {pkg.thoi_han_min} - {pkg.thoi_han_max} mos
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
                          <span>Location:</span>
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
                          <span className="feature-tag">✓ Fast Approval</span>
                        )}
                        {pkg.online_application && (
                          <span className="feature-tag">✓ Online App</span>
                        )}
                        {pkg.ekyc && (
                          <span className="feature-tag">✓ eKYC</span>
                        )}
                        {pkg.no_cic_required && (
                          <span className="feature-tag">✓ No CIC</span>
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
                          View Details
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
                          {isCompared ? "Added" : "+ Compare"}
                        </button>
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
              {compareIds.length} Selected
            </span>
            <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>
              Compare Selected Loan Packages
            </span>
          </div>
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <button
              className="btn-pill-lime"
              style={{ padding: "0.5rem 1.2rem", fontSize: "0.85rem" }}
              onClick={() => setShowCompareModal(true)}
            >
              Compare Now
            </button>
            <button
              className="btn-pill-dark"
              style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}
              onClick={() => setCompareIds([])}
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* 6. COMPARISON MODAL */}
      {showCompareModal && (
        <div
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
                <span className="badge-lime-pill">Comparison Matrix</span>
                <h2
                  style={{
                    fontSize: "1.6rem",
                    fontWeight: 800,
                    marginTop: "0.3rem",
                    margin: 0,
                  }}
                >
                  Comparing {comparedPackages.length} Loan Packages
                </h2>
              </div>
              <button
                className="btn-pill-dark"
                onClick={() => setShowCompareModal(false)}
              >
                Close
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
                    {pkg.lai_suat_tu}% / year
                  </h3>
                  <div
                    style={{
                      fontSize: "0.85rem",
                      color: "#64748b",
                      marginBottom: "1rem",
                    }}
                  >
                    Limit: {formatVnd(pkg.han_muc)} VND
                  </div>
                  <div
                    style={{
                      fontSize: "0.85rem",
                      borderTop: "1px solid #e2e8f0",
                      paddingTop: "0.8rem",
                    }}
                  >
                    <div>
                      <strong>Term:</strong> {pkg.thoi_han_min} -{" "}
                      {pkg.thoi_han_max} mos
                    </div>
                    <div>
                      <strong>Purpose:</strong>{" "}
                      {PURPOSE_LABEL[pkg.muc_dich] ?? pkg.muc_dich}
                    </div>
                    <div>
                      <strong>Est Payment:</strong>{" "}
                      {calcMonthlyPayment(
                        pkg.lai_suat_tu,
                        300000000,
                        36,
                      ).toLocaleString("en-US")}{" "}
                      VND
                    </div>
                    <div>
                      <strong>Match:</strong> {matchScores.get(pkg.id) ?? "—"}%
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
                Open Advanced MCDA Compare Dashboard →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 7. SLIDE-OVER DETAIL DRAWER */}
      {activeDrawerPackage && (
        <div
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
                <span className="badge-lime-pill">Package Specification</span>
                <button
                  className="btn-pill-dark"
                  onClick={() => setActiveDrawerPackage(null)}
                  style={{ padding: "0.4rem 0.9rem" }}
                >
                  ✕ Close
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
                    {PURPOSE_LABEL[activeDrawerPackage.muc_dich] ??
                      activeDrawerPackage.muc_dich}{" "}
                    · {matchScores.get(activeDrawerPackage.id) ?? "—"}% AI Match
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
                      Min Interest Rate
                    </span>
                    <strong
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 800,
                        color: "#0f172a",
                      }}
                    >
                      {activeDrawerPackage.lai_suat_tu}% / yr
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
                      Max Borrow Limit
                    </span>
                    <strong
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 800,
                        color: "#0f172a",
                      }}
                    >
                      {formatVnd(activeDrawerPackage.han_muc)} VND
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
                  Interactive Payment Calculator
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
                    Desired Amount: {drawerLoanAmount.toLocaleString("en-US")}{" "}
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
                    Loan Term: {drawerTerm} Months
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
                    Estimated First Month Payment:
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
                    Nearest Branch:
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
                  Eligibility & Document Checklist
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
                  <li>
                    Vietnamese Citizen aged 18 - 65 with valid National ID card
                  </li>
                  <li>Stable monthly income &gt; 8,000,000 VND</li>
                  <li>No CIC Bad Debt record across credit institutions</li>
                  <li>Proof of income (Bank statement / Labor Contract)</li>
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
                href="/advisor"
                className="btn-pill-black"
                style={{ justifyContent: "center" }}
                onClick={() => setActiveDrawerPackage(null)}
              >
                Apply via AI Advisor
              </Link>
              <button
                className="btn-pill-lime"
                style={{ justifyContent: "center" }}
                onClick={() => {
                  toggleCompare(activeDrawerPackage.id);
                  setActiveDrawerPackage(null);
                }}
              >
                + Compare Package
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
