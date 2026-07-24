"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { calculate, getPackages, getMarketRates, getHistory, HISTORY_RANGES, type RankedOffer, type MarketRatesResponse, type HistoryRange, type HistoryResponse } from "../lib/api";
import { InteractiveChart } from "../components/InteractiveChart";
import { CurrencyExchangePanel } from "../components/CurrencyExchangePanel";
import { useLanguage } from "../context/LanguageContext";

interface LoanPackage {
  id: string;
  bank: string;
  muc_dich: string;
  lai_suat_tu: number;
}

/** Mini price line drawn inside each stock card. */
function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const w = 100;
  const h = 28;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((v - min) / span) * h;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  const color = positive ? "#16a34a" : "#dc2626";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ width: "100%", height: "28px", marginTop: "0.4rem" }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** How often the landing page re-fetches bank packages to reflect live rate edits. */
const PACKAGES_POLL_INTERVAL_MS = 10000;

/* HERO_TEXT is now sourced from translation context */
const TYPING_SPEED_MS = 45;
const DELETING_SPEED_MS = 25;
const PAUSE_DURATION_MS = 2500;
const TARGET_TYPING_DURATION_MS = 2800;

export default function Landing() {
  const { t } = useLanguage();
  const heroText = t("heroTitle");
  const typingSpeedMs = Math.max(
    TYPING_SPEED_MS,
    Math.round(TARGET_TYPING_DURATION_MS / Math.max(heroText.length, 1)),
  );
  const [typedCount, setTypedCount] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  useEffect(() => {
    setTypedCount(0);
    setIsDeleting(false);
  }, [heroText]);

  // Repetitive looping typing & untyping animation for hero title
  useEffect(() => {
    let timer: number;

    if (!isDeleting && typedCount < heroText.length) {
      timer = window.setTimeout(() => setTypedCount((c) => c + 1), typingSpeedMs);
    } else if (!isDeleting && typedCount === heroText.length) {
      timer = window.setTimeout(() => setIsDeleting(true), PAUSE_DURATION_MS);
    } else if (isDeleting && typedCount > 0) {
      timer = window.setTimeout(() => setTypedCount((c) => c - 1), DELETING_SPEED_MS);
    } else if (isDeleting && typedCount === 0) {
      timer = window.setTimeout(() => setIsDeleting(false), 500);
    }

    return () => window.clearTimeout(timer);
  }, [typedCount, isDeleting, heroText, typingSpeedMs]);

  const [soTien, setSoTien] = useState<number>(300000000);
  const [thuNhap, setThuNhap] = useState<number>(20000000);
  const [thoiHan, setThoiHan] = useState<number>(36);
  const [mucDich, setMucDich] = useState<string>("mua_xe");
  const [selectedBank, setSelectedBank] = useState<string>("all");

  const [packages, setPackages] = useState<LoanPackage[]>([]);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [marketRates, setMarketRates] = useState<MarketRatesResponse>({ available: false, updatedAt: null, rates: [], stocks: [], currencies: [] });
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [historyRange, setHistoryRange] = useState<HistoryRange>("3M");
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  // Poll the bank packages so an admin rate edit (PATCH /packages/:id) shows up
  // here in real time. State is only replaced when the data actually changed,
  // which in turn re-triggers the calculation below.
  useEffect(() => {
    let active = true;
    const loadPackages = () => {
      getPackages()
        .then((data) => {
          if (!active) return;
          const next: LoanPackage[] = data.packages ?? [];
          setPackages((prev) =>
            JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
          );
        })
        .catch(() => {});
    };
    loadPackages();
    const timer = window.setInterval(loadPackages, PACKAGES_POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    getMarketRates()
      .then(setMarketRates)
      .catch(() => setMarketRates({ available: false, updatedAt: null, rates: [], stocks: [], currencies: [] }));
  }, []);

  // Default the chart to the first stock once the watchlist loads.
  useEffect(() => {
    if (!selectedSymbol && marketRates.stocks.length > 0) {
      setSelectedSymbol(marketRates.stocks[0].symbol);
    }
  }, [marketRates.stocks, selectedSymbol]);

  // Fetch detail history whenever the selected stock or range changes.
  useEffect(() => {
    if (!selectedSymbol) return;
    let active = true;
    setHistoryLoading(true);
    getHistory(selectedSymbol, historyRange)
      .then((data) => { if (active) setHistory(data); })
      .catch(() => { if (active) setHistory(null); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [selectedSymbol, historyRange]);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await calculate({
          muc_dich: mucDich,
          so_tien: Number(soTien) || 0,
          thoi_han_thang: Number(thoiHan) || 12,
          thu_nhap_hang_thang: Number(thuNhap) || 0,
          no_hien_tai_hang_thang: 0,
          uu_tien: ["lai_suat_thap"],
        });
        setResult(res);
      } catch {
        // Fallback calculation handling
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [soTien, thuNhap, thoiHan, mucDich, packages]);

  const ranked: RankedOffer[] = result?.ranked ?? [];
  const selectedOffer = selectedBank === "all"
    ? ranked[0]
    : ranked.find((r) => r.bank.toLowerCase() === selectedBank.toLowerCase()) ?? ranked[0];

  const uniqueBanks = Array.from(new Set(packages.map((p) => p.bank)));

  const selectedStock = marketRates.stocks.find((s) => s.symbol === selectedSymbol) ?? null;
  const detailPositive = history && history.points.length >= 2
    ? history.points[history.points.length - 1].close >= history.points[0].close
    : (selectedStock?.changePercent ?? 0) >= 0;

  return (
    <main>
      <section className="hero-center">
        <h1 className="hero-title">
          {(() => {
            const visibleText = heroText.slice(0, typedCount);
            const lines = visibleText.split("\n");

            return lines.map((line, lineIdx) => {
              const words = line.split(" ");
              const isActiveLine = lineIdx === lines.length - 1;

              return (
                <span key={lineIdx} className="hero-title-line">
                  {words.map((word, wIdx) => (
                    <span key={wIdx} style={{ whiteSpace: "nowrap" }}>
                      {word.split("").map((char, cIdx) => (
                        <span key={cIdx} className="typed-char">{char}</span>
                      ))}
                      {wIdx < words.length - 1 && <span className="typed-char">{"\u00A0"}</span>}
                    </span>
                  ))}
                  {isActiveLine && <span className="typing-cursor">|</span>}
                </span>
              );
            });
          })()}
        </h1>
        <p className="hero-sub">
          {t("heroSubtitle")}
        </p>
        <div className="hero-ctas">
          <Link href="/advisor" className="btn-pill-black">
            {t("getStarted")}
          </Link>
          <Link href="/browse" className="btn-pill-white">
            {t("learnMore")}
          </Link>
        </div>
      </section>

      <section className="showcase-frame">
        <div className="showcase-inner">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <span className="badge-lime-pill">{t("realtimeEstimator")}</span>
              <h2 style={{ fontSize: "1.6rem", fontWeight: 700, marginTop: "0.4rem", marginBottom: 0 }}>
                {t("welcomeUser")}
              </h2>
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <span className="badge-gray-pill">{t("liveFormulas")}</span>
              <span className="badge-lime-soft">{loading ? t("calculating") : t("realDecisionEngine")}</span>
            </div>
          </div>

          {/* Interactive Calculator Controls */}
          <div style={{ background: "#f8fbfd", borderRadius: "18px", padding: "1.25rem", border: "1px solid #e2e8f0", marginBottom: "1.5rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#64748b", marginBottom: "0.35rem" }}>
                  {t("loanAmount")}
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={soTien}
                  onChange={(e) => setSoTien(Number(e.target.value))}
                  placeholder="300000000"
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#64748b", marginBottom: "0.35rem" }}>
                  {t("monthlyIncome")}
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={thuNhap}
                  onChange={(e) => setThuNhap(Number(e.target.value))}
                  placeholder="20000000"
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#64748b", marginBottom: "0.35rem" }}>
                  {t("loanTerm")}
                </label>
                <input
                  type="number"
                  className="input-pill"
                  value={thoiHan}
                  onChange={(e) => setThoiHan(Number(e.target.value))}
                  placeholder="36"
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "#64748b", marginBottom: "0.35rem" }}>
                  {t("selectBank")}
                </label>
                <select className="select-pill" value={selectedBank} onChange={(e) => setSelectedBank(e.target.value)}>
                  <option value="all">{t("bestBankRec")}</option>
                  {uniqueBanks.map((bank) => (
                    <option key={bank} value={bank}>{bank}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Real Calculated Stat Cards */}
          <div className="stat-grid">
            <div className="stat-card-payline">
              <div className="stat-header">
                <span>{t("firstMonthPayment")}</span>
                <span className="badge-lime-pill">{t("decliningBalance")}</span>
              </div>
              <div className="stat-value">
                {selectedOffer ? `${selectedOffer.monthlyPayment.toLocaleString("en-US")} VND` : "N/A"}
              </div>
              <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: "0.3rem" }}>
                {t("estInstallment")}
              </div>
            </div>

            <div className="stat-card-payline">
              <div className="stat-header">
                <span>{t("calculatedDti")}</span>
                <span className={selectedOffer && selectedOffer.dti <= 0.6 ? "badge-lime-soft" : "badge-gray-pill"}>
                  {selectedOffer && selectedOffer.dti <= 0.6 ? t("withinCap") : t("highDti")}
                </span>
              </div>
              <div className="stat-value">
                {selectedOffer ? `${Math.round(selectedOffer.dti * 100)}%` : "N/A"}
              </div>
              <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: "0.3rem" }}>
                {t("dtiDesc")}
              </div>
            </div>

            <div className="stat-card-payline">
              <div className="stat-header">
                <span>{t("bankAndRisk")}</span>
                <span className="badge-lime-pill">{selectedOffer ? selectedOffer.riskLevel.toUpperCase() : "N/A"}</span>
              </div>
              <div className="stat-value" style={{ fontSize: "1.4rem" }}>
                {selectedOffer ? selectedOffer.bank : "N/A"}
              </div>
              <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: "0.3rem" }}>
                {t("mcdaMatchScore")}: {selectedOffer ? selectedOffer.score : "N/A"}
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.25rem", marginTop: "1rem" }}>
            <div className="payline-card">
              <span className="badge-lime-pill" style={{ marginBottom: "0.75rem" }}>{t("deterministicEngine")}</span>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.4rem" }}>{t("realBankFormulas")}</h3>
              <p style={{ color: "#64748b", fontSize: "0.9rem", lineHeight: 1.6, margin: 0 }}>
                {t("realBankFormulasDesc")}
              </p>
            </div>

            <div className="payline-card">
              <span className="badge-lime-pill" style={{ marginBottom: "0.75rem" }}>{t("fullComparison")}</span>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.4rem" }}>{t("compareAllPackages")}</h3>
              <p style={{ color: "#64748b", fontSize: "0.9rem", lineHeight: 1.6, margin: 0 }}>
                {t("compareAllPackagesDesc")} <Link href="/compare" style={{ color: "#0f172a", fontWeight: 700, textDecoration: "underline" }}>{t("comparisonDashboardLink")}</Link>.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="showcase-frame" style={{ marginTop: "1.5rem" }}>
        <div className="showcase-inner">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.5rem" }}>
            <div>
              <span className="badge-lime-pill">{t("liveMarketIndicators")}</span>
              <h2 style={{ fontSize: "1.3rem", fontWeight: 700, marginTop: "0.4rem", marginBottom: 0 }}>
                {t("liveMarketIndicators")}
              </h2>
            </div>
            <span className="badge-gray-pill">
              {marketRates.available && marketRates.updatedAt
                ? `Updated ${new Date(marketRates.updatedAt).toLocaleTimeString()}`
                : "Sources: Finnhub · FRED · exchangerate-api"}
            </span>
          </div>

          {marketRates.available ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              {marketRates.stocks.length > 0 && (
                <div>
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 700, color: "#334155", margin: "0 0 0.6rem" }}>{t("stocks")}</h3>
                  <div className="stat-grid">
                    {marketRates.stocks.map((stock) => (
                      <div
                        className="stat-card-payline"
                        key={stock.symbol}
                        onClick={() => setSelectedSymbol(stock.symbol)}
                        style={{ cursor: "pointer", outline: selectedSymbol === stock.symbol ? "2px solid #0f172a" : "none" }}
                      >
                        <div className="stat-header">
                          <span>{stock.label}</span>
                          <span className={stock.changePercent >= 0 ? "badge-lime-soft" : "badge-gray-pill"}>
                            {stock.changePercent >= 0 ? "+" : ""}
                            {stock.changePercent.toFixed(2)}%
                          </span>
                        </div>
                        <div className="stat-value">
                          ${stock.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <Sparkline data={stock.sparkline} positive={stock.changePercent >= 0} />
                        <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: "0.3rem" }}>{stock.symbol}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedStock && (
                <div style={{ background: "#f8fbfd", borderRadius: "18px", padding: "1.25rem", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.75rem", marginBottom: "0.75rem" }}>
                    <div>
                      <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#64748b" }}>
                        {selectedStock.label} ({selectedStock.symbol})
                      </div>
                      <div style={{ fontSize: "1.8rem", fontWeight: 700, lineHeight: 1.2 }}>
                        ${(history?.currentPrice ?? selectedStock.price).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ fontSize: "0.85rem", fontWeight: 600, color: selectedStock.changePercent >= 0 ? "#16a34a" : "#dc2626" }}>
                        {selectedStock.changePercent >= 0 ? "+" : ""}{selectedStock.changePercent.toFixed(2)}% today
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                      {HISTORY_RANGES.map((r) => (
                        <button
                          key={r}
                          onClick={() => setHistoryRange(r)}
                          style={{
                            padding: "0.3rem 0.75rem",
                            borderRadius: "999px",
                            border: "1px solid #e2e8f0",
                            background: historyRange === r ? "#0f172a" : "#ffffff",
                            color: historyRange === r ? "#ffffff" : "#334155",
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  {historyLoading ? (
                    <div style={{ color: "#64748b", fontSize: "0.9rem", padding: "2rem 0", textAlign: "center" }}>Loading chart…</div>
                  ) : (
                    <InteractiveChart data={history?.points ?? []} positive={detailPositive} previousClose={history?.previousClose ?? null} />
                  )}
                  {history && history.previousClose != null && (
                    <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", marginTop: "0.75rem", fontSize: "0.82rem", color: "#64748b" }}>
                      <span>Prev Close: <strong style={{ color: "#0f172a" }}>{history.previousClose.toLocaleString("en-US", { maximumFractionDigits: 2 })}</strong></span>
                      <span>Data Points: <strong style={{ color: "#0f172a" }}>{history.points.length}</strong></span>
                      <span>Range: <strong style={{ color: "#0f172a" }}>{history.range}</strong></span>
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Currency & Gold Price Exchange Rates Panel matching user screenshots */}
              <div style={{ marginTop: "1rem" }}>
                <CurrencyExchangePanel />
              </div>
            </div>
          ) : (
            <div style={{ marginTop: "1rem" }}>
              <CurrencyExchangePanel />
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
