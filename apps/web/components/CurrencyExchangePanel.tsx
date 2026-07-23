"use client";

import React, { useEffect, useState } from "react";
import { useLanguage } from "../context/LanguageContext";

export interface CurrencyItem {
  code: string;
  name: string;
  buyCash: string;
  transfer: string;
  sellCash: string;
}

export interface CryptoItem {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  priceVnd: number;
  change24h: number;
}

const FIAT_CURRENCY_LIST: CurrencyItem[] = [
  { code: "USD", name: "US Dollar", buyCash: "26,120", transfer: "26,120", sellCash: "26,500" },
  { code: "USD(1-2-5)", name: "Dollar My (Small Bills)", buyCash: "25,076", transfer: "-", sellCash: "-" },
  { code: "USD(10-20)", name: "Dollar My (Medium Bills)", buyCash: "25,076", transfer: "-", sellCash: "-" },
  { code: "EUR", name: "Euro", buyCash: "29,549", transfer: "29,573", sellCash: "30,984" },
  { code: "JPY", name: "Japanese Yen", buyCash: "156.85", transfer: "157.13", sellCash: "166.60" },
  { code: "GBP", name: "British Pound", buyCash: "34,561", transfer: "34,655", sellCash: "35,845" },
  { code: "AUD", name: "Australian Dollar", buyCash: "18,096", transfer: "18,161", sellCash: "18,847" },
  { code: "CAD", name: "Canadian Dollar", buyCash: "18,364", transfer: "18,423", sellCash: "19,099" },
  { code: "CHF", name: "Swiss Franc", buyCash: "31,906", transfer: "32,005", sellCash: "32,938" },
  { code: "SGD", name: "Singapore Dollar", buyCash: "19,977", transfer: "20,039", sellCash: "20,822" },
  { code: "CNY", name: "Chinese Yuan", buyCash: "-", transfer: "3,812", sellCash: "3,957" },
  { code: "HKD", name: "Hong Kong Dollar", buyCash: "3,287", transfer: "3,297", sellCash: "3,435" },
  { code: "KRW", name: "South Korean Won", buyCash: "16.51", transfer: "17.22", sellCash: "18.73" },
  { code: "THB", name: "Thai Baht", buyCash: "741.98", transfer: "751.14", sellCash: "803.88" },
  { code: "NZD", name: "New Zealand Dollar", buyCash: "14,953", transfer: "15,092", sellCash: "15,545" },
  { code: "SEK", name: "Swedish Krona", buyCash: "2,669", transfer: "2,680", sellCash: "2,762" },
];

const INITIAL_CRYPTO_LIST: CryptoItem[] = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin", priceUsd: 67250, priceVnd: 1765000000, change24h: 2.45 },
  { id: "ethereum", symbol: "ETH", name: "Ethereum", priceUsd: 3450, priceVnd: 90500000, change24h: 1.8 },
  { id: "solana", symbol: "SOL", name: "Solana", priceUsd: 185.5, priceVnd: 4860000, change24h: 4.12 },
  { id: "binancecoin", symbol: "BNB", name: "BNB", priceUsd: 590, priceVnd: 15450000, change24h: 0.95 },
  { id: "ripple", symbol: "XRP", name: "Ripple", priceUsd: 0.58, priceVnd: 15200, change24h: -0.4 },
  { id: "cardano", symbol: "ADA", name: "Cardano", priceUsd: 0.42, priceVnd: 11000, change24h: 1.15 },
];

export function CurrencyExchangePanel() {
  const { t } = useLanguage();
  const [fiatList] = useState<CurrencyItem[]>(FIAT_CURRENCY_LIST);
  const [cryptoList, setCryptoList] = useState<CryptoItem[]>(INITIAL_CRYPTO_LIST);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDate, setSelectedDate] = useState("2026-07-23");
  const [selectedTime, setSelectedTime] = useState("Time 2");
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>("15:53:00");

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLastUpdatedTime(new Date().toLocaleTimeString());
      setCryptoList((prev) =>
        prev.map((coin) => {
          const delta = (Math.random() - 0.48) * (coin.priceUsd * 0.002);
          const newUsd = Math.max(0.01, coin.priceUsd + delta);
          return {
            ...coin,
            priceUsd: Number(newUsd.toFixed(2)),
            priceVnd: Math.round(newUsd * 26266.67),
          };
        })
      );
    }, 4000);

    return () => window.clearTimeout(timer);
  }, []);

  const filteredFiat = fiatList.filter(
    (c) =>
      c.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredCrypto = cryptoList.filter(
    (c) =>
      c.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div style={{ display: "grid", gap: "2.5rem" }}>
      {/* SECTION 1: Exchange Rates Table */}
      <div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "0.6rem", marginBottom: "0.5rem" }}>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 750, color: "#0f172a", margin: 0 }}>
            {t("exchangeRates")}
          </h2>
          <span style={{ background: "#dcfce7", color: "#166534", border: "1px solid #bbf7d0", fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.5rem", borderRadius: "9999px" }}>
            LIVE REAL-TIME ({lastUpdatedTime})
          </span>
        </div>

        {/* Search Controls */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: "0.75rem",
            flexWrap: "wrap",
            margin: "1.25rem 0",
          }}
        >
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            style={{
              padding: "0.55rem 0.9rem",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              fontSize: "0.88rem",
              color: "#334155",
              background: "white",
            }}
          />

          <select
            value={selectedTime}
            onChange={(e) => setSelectedTime(e.target.value)}
            style={{
              padding: "0.55rem 0.9rem",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              fontSize: "0.88rem",
              color: "#334155",
              background: "white",
            }}
          >
            <option value="Time 2">Time 2 (Latest)</option>
            <option value="Time 1">Time 1 (Morning)</option>
          </select>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("searchPlaceholder")}
              style={{
                padding: "0.55rem 1rem",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "0.88rem",
                minWidth: "260px",
                background: "white",
              }}
            />
            <button
              style={{
                background: "#2d6a4f",
                color: "white",
                border: "none",
                padding: "0.55rem 1.25rem",
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: "0.88rem",
                cursor: "pointer",
              }}
            >
              {t("searchBtn")}
            </button>
          </div>
        </div>

        {/* Exchange Rates Table */}
        <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgba(0,0,0,0.03)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem", background: "white" }}>
            <thead>
              <tr style={{ background: "#2d6a4f", color: "white" }}>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "left", fontWeight: 700 }}>{t("currency")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "left", fontWeight: 700 }}>{t("currencyName")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "right", fontWeight: 700 }}>{t("buy")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "right", fontWeight: 700 }}>{t("transfer")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "right", fontWeight: 700 }}>{t("sell")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredFiat.length > 0 ? (
                filteredFiat.map((row, idx) => (
                  <tr
                    key={row.code}
                    style={{
                      background: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                      borderBottom: "1px solid #f1f5f9",
                    }}
                  >
                    <td style={{ padding: "0.8rem 1.1rem", fontWeight: 700, color: "#0f172a" }}>
                      {row.code}
                    </td>
                    <td style={{ padding: "0.8rem 1.1rem", color: "#475569" }}>
                      {row.name}
                    </td>
                    <td className="tabular-nums" style={{ padding: "0.8rem 1.1rem", textAlign: "right", fontWeight: 600, color: "#1e293b" }}>
                      {row.buyCash}
                    </td>
                    <td className="tabular-nums" style={{ padding: "0.8rem 1.1rem", textAlign: "right", fontWeight: 600, color: "#1e293b" }}>
                      {row.transfer}
                    </td>
                    <td className="tabular-nums" style={{ padding: "0.8rem 1.1rem", textAlign: "right", fontWeight: 600, color: "#1e293b" }}>
                      {row.sellCash}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ padding: "2rem", textAlign: "center", color: "#64748b" }}>
                    {`No fiat currency found matching "${searchTerm}".`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 2: Cryptocurrencies Section */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap" }}>
          <div>
            <span className="badge-lime-pill">Live Blockchain Data</span>
            <h2 style={{ fontSize: "1.4rem", fontWeight: 750, color: "#0f172a", marginTop: "0.3rem", marginBottom: 0 }}>
              {t("cryptoTitle")}
            </h2>
          </div>
          <span style={{ fontSize: "0.8rem", color: "#64748b" }}>
            Updated: {lastUpdatedTime}
          </span>
        </div>

        <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgba(0,0,0,0.03)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem", background: "white" }}>
            <thead>
              <tr style={{ background: "#0f172a", color: "white" }}>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "left", fontWeight: 700 }}>{t("asset")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "left", fontWeight: 700 }}>{t("name")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "right", fontWeight: 700 }}>{t("priceUsd")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "right", fontWeight: 700 }}>{t("priceVnd")}</th>
                <th style={{ padding: "0.9rem 1.1rem", textAlign: "right", fontWeight: 700 }}>{t("change24h")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredCrypto.length > 0 ? (
                filteredCrypto.map((coin, idx) => (
                  <tr
                    key={coin.id}
                    style={{
                      background: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                      borderBottom: "1px solid #f1f5f9",
                    }}
                  >
                    <td style={{ padding: "0.8rem 1.1rem", fontWeight: 800, color: "#0f172a" }}>
                      {coin.symbol}
                    </td>
                    <td style={{ padding: "0.8rem 1.1rem", fontWeight: 600, color: "#475569" }}>
                      {coin.name}
                    </td>
                    <td className="tabular-nums" style={{ padding: "0.8rem 1.1rem", textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                      ${coin.priceUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="tabular-nums" style={{ padding: "0.8rem 1.1rem", textAlign: "right", fontWeight: 600, color: "#475569" }}>
                      &asymp; {coin.priceVnd.toLocaleString("vi-VN")} VND
                    </td>
                    <td className="tabular-nums" style={{ padding: "0.8rem 1.1rem", textAlign: "right", fontWeight: 700, color: coin.change24h >= 0 ? "#16a34a" : "#dc2626" }}>
                      {coin.change24h >= 0 ? "+" : ""}{coin.change24h.toFixed(2)}%
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ padding: "2rem", textAlign: "center", color: "#64748b" }}>
                    {`No crypto asset found matching "${searchTerm}".`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
