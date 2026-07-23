const YAHOO_BASE_URL = "https://query1.finance.yahoo.com/v8/finance/chart";
/** Yahoo rejects requests without a browser-like User-Agent. */
const YAHOO_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";

export interface HistoryPoint {
  /** UNIX timestamp in seconds. */
  t: number;
  /** Closing price at that timestamp. */
  close: number;
}

export interface HistoryResult {
  symbol: string;
  /** Ordered close-price series (null/NaN points already removed). */
  points: HistoryPoint[];
  currentPrice: number | null;
  previousClose: number | null;
}

export interface HistoryClient {
  /** Returns a close-price series for a symbol/range, or null if unavailable. */
  fetchHistory(
    symbol: string,
    range: string,
    interval: string,
  ): Promise<HistoryResult | null>;
}

interface YahooChartResult {
  meta?: {
    symbol?: string;
    regularMarketPrice?: number;
    previousClose?: number;
    chartPreviousClose?: number;
  };
  timestamp?: number[];
  indicators?: { quote?: Array<{ close?: Array<number | null> }> };
}

interface YahooChartResponse {
  chart?: { result?: YahooChartResult[]; error?: unknown };
}

/**
 * Thin Yahoo Finance chart client — the only place in the history feature that
 * touches the network. Keyless. `fetchImpl` is injectable so tests never hit
 * the real API.
 */
export function createHistoryClient(
  fetchImpl: typeof fetch = fetch,
): HistoryClient {
  return {
    async fetchHistory(symbol, range, interval) {
      const url = new URL(`${YAHOO_BASE_URL}/${encodeURIComponent(symbol)}`);
      url.searchParams.set("range", range);
      url.searchParams.set("interval", interval);

      const res = await fetchImpl(url.toString(), {
        headers: { "User-Agent": YAHOO_USER_AGENT },
      });
      if (!res.ok) return null;

      const body = (await res.json()) as YahooChartResponse;
      const result = body.chart?.result?.[0];
      if (!result) return null;

      const timestamps = result.timestamp ?? [];
      const closes = result.indicators?.quote?.[0]?.close ?? [];
      const points: HistoryPoint[] = [];
      const length = Math.min(timestamps.length, closes.length);
      for (let i = 0; i < length; i += 1) {
        const close = closes[i];
        // Yahoo emits null for sessions with no data; drop those points.
        if (typeof close === "number" && !Number.isNaN(close)) {
          points.push({ t: timestamps[i], close });
        }
      }
      if (points.length === 0) return null;

      const meta = result.meta ?? {};
      const previousClose =
        typeof meta.previousClose === "number"
          ? meta.previousClose
          : typeof meta.chartPreviousClose === "number"
            ? meta.chartPreviousClose
            : null;

      return {
        symbol: meta.symbol ?? symbol,
        points,
        currentPrice:
          typeof meta.regularMarketPrice === "number"
            ? meta.regularMarketPrice
            : null,
        previousClose,
      };
    },
  };
}
