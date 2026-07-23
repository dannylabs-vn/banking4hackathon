const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";

export interface FinnhubQuote {
  symbol: string;
  /** Latest trade price (field `c`). */
  price: number;
  /** Absolute change vs previous close (field `d`). */
  change: number;
  /** Percent change vs previous close (field `dp`). */
  changePercent: number;
  /** Previous close (field `pc`). */
  previousClose: number;
  /** Quote UNIX timestamp in seconds (field `t`). */
  timestamp: number;
}

export interface FinnhubClient {
  /** Returns the latest quote for a symbol, or null if unavailable/invalid. */
  fetchQuote(symbol: string): Promise<FinnhubQuote | null>;
}

interface FinnhubQuoteResponse {
  c?: number;
  d?: number;
  dp?: number;
  pc?: number;
  t?: number;
}

/**
 * Thin Finnhub API client — the only place in the stocks feature that touches
 * the network. `fetchImpl` is injectable so tests never hit the real API.
 */
export function createFinnhubClient(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): FinnhubClient {
  return {
    async fetchQuote(symbol) {
      const url = new URL(`${FINNHUB_BASE_URL}/quote`);
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("token", apiKey);

      const res = await fetchImpl(url.toString());
      if (!res.ok) return null;

      const body = (await res.json()) as FinnhubQuoteResponse;
      // Finnhub returns c === 0 (HTTP 200) for unknown/invalid symbols, so a
      // non-positive price is treated as "no data" rather than a real quote.
      if (body.c == null || body.c <= 0) return null;

      return {
        symbol,
        price: body.c,
        change: body.d ?? 0,
        changePercent: body.dp ?? 0,
        previousClose: body.pc ?? 0,
        timestamp: body.t ?? 0,
      };
    },
  };
}
