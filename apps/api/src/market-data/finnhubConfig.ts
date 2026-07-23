/**
 * Stock watchlist shown on the landing page's Market panel.
 * Sourced from Finnhub. These are DISPLAY-ONLY context indicators — they never
 * feed the Decision Engine, which stays deterministic and offline.
 *
 * Note: Finnhub's free tier serves US-listed equities only; Vietnamese tickers
 * (e.g. VCB.VN) require a paid plan and are intentionally excluded here.
 */
export interface StockSymbol {
  /** Finnhub ticker symbol */
  symbol: string;
  /** Human-readable label shown in the UI */
  label: string;
  /** Display currency for the quoted price */
  currency: string;
}

export const STOCK_WATCHLIST: StockSymbol[] = [
  { symbol: "AAPL", label: "Apple", currency: "USD" },
  { symbol: "MSFT", label: "Microsoft", currency: "USD" },
  { symbol: "GOOGL", label: "Alphabet", currency: "USD" },
  { symbol: "AMZN", label: "Amazon", currency: "USD" },
  { symbol: "NVDA", label: "NVIDIA", currency: "USD" },
  { symbol: "TSLA", label: "Tesla", currency: "USD" },
];
