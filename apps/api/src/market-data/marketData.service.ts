import { RATE_SERIES } from "./seriesConfig";
import { STOCK_WATCHLIST } from "./finnhubConfig";
import { CURRENCY_BASE, CURRENCY_TARGETS } from "./currencyConfig";
import { SPARKLINE_RANGE, SPARKLINE_INTERVAL } from "./historyConfig";
import type { FredClient } from "./fredClient";
import type { FinnhubClient } from "./finnhubClient";
import type { CurrencyClient } from "./currencyClient";
import type { HistoryClient } from "./historyClient";
import { createCryptoClient, type CryptoClient, type CryptoRate } from "./cryptoClient";
export type { CryptoRate };

export interface MarketRate {
  id: string;
  label: string;
  value: number;
  unit: string;
  date: string;
}

export interface StockQuote {
  symbol: string;
  label: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  /** Recent daily closes for the card's mini line chart (may be empty). */
  sparkline: number[];
}

export interface CurrencyRate {
  code: string;
  label: string;
  /** Units of `code` per 1 unit of the base currency (USD). */
  rate: number;
}

export interface MarketRatesResponse {
  available: boolean;
  updatedAt: string | null;
  rates: MarketRate[];
  stocks: StockQuote[];
  currencies: CurrencyRate[];
  crypto: CryptoRate[];
}

/**
 * Per-source clients. A `null` client means that source is not configured
 * (e.g. missing API key) and is skipped gracefully — the other sources still
 * render. The currency source is keyless and normally always provided.
 */
export interface MarketDataClients {
  fred: FredClient | null;
  finnhub: FinnhubClient | null;
  currency: CurrencyClient | null;
  history: HistoryClient | null;
  crypto?: CryptoClient | null;
}

export interface MarketDataService {
  getMarketRates(): Promise<MarketRatesResponse>;
}

const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000;
const EMPTY_RESPONSE: MarketRatesResponse = {
  available: false,
  updatedAt: null,
  rates: [],
  stocks: [],
  currencies: [],
  crypto: [],
};

async function fetchRates(client: FredClient | null): Promise<MarketRate[]> {
  if (!client) return [];
  const results = await Promise.all(
    RATE_SERIES.map(async (series): Promise<MarketRate | null> => {
      try {
        const obs = await client.fetchLatestObservation(series.id);
        if (!obs) return null;
        return {
          id: series.id,
          label: series.label,
          value: obs.value,
          unit: series.unit,
          date: obs.date,
        };
      } catch {
        // One failed series degrades gracefully; the rest still render.
        return null;
      }
    }),
  );
  return results.filter((rate): rate is MarketRate => rate !== null);
}

async function fetchStocks(
  client: FinnhubClient | null,
  history: HistoryClient | null,
): Promise<StockQuote[]> {
  if (!client) return [];
  const results = await Promise.all(
    STOCK_WATCHLIST.map(async (stock): Promise<StockQuote | null> => {
      try {
        const quote = await client.fetchQuote(stock.symbol);
        if (!quote) return null;
        return {
          symbol: stock.symbol,
          label: stock.label,
          price: quote.price,
          change: quote.change,
          changePercent: quote.changePercent,
          currency: stock.currency,
          sparkline: await fetchSparkline(history, stock.symbol),
        };
      } catch {
        // One failed symbol degrades gracefully; the rest still render.
        return null;
      }
    }),
  );
  return results.filter((quote): quote is StockQuote => quote !== null);
}

/** Best-effort short close-price series for a card's mini line chart. */
async function fetchSparkline(
  history: HistoryClient | null,
  symbol: string,
): Promise<number[]> {
  if (!history) return [];
  try {
    const series = await history.fetchHistory(
      symbol,
      SPARKLINE_RANGE,
      SPARKLINE_INTERVAL,
    );
    return series ? series.points.map((point) => point.close) : [];
  } catch {
    // A sparkline failure must not drop the whole stock card.
    return [];
  }
}

async function fetchCurrencies(
  client: CurrencyClient | null,
): Promise<CurrencyRate[]> {
  if (!client) return [];
  try {
    const data = await client.fetchRates(CURRENCY_BASE);
    if (!data) return [];
    return CURRENCY_TARGETS.filter(
      (target) => typeof data.rates[target.code] === "number",
    ).map((target) => ({
      code: target.code,
      label: target.label,
      rate: data.rates[target.code],
    }));
  } catch {
    // Currency source failure degrades gracefully; other sections still render.
    return [];
  }
}

/**
 * Aggregates interest rates (FRED), stocks (Finnhub) and currencies (keyless
 * FX) behind a short TTL cache so the landing page can poll without hammering
 * rate-limited upstreams. Each source is fetched independently and degrades on
 * its own; the response is `available` when any source returns data.
 */
async function fetchCrypto(
  client: CryptoClient | null,
): Promise<CryptoRate[]> {
  if (!client) return [];
  try {
    return await client.fetchCryptoRates();
  } catch {
    return [];
  }
}

export function createMarketDataService(
  clients: MarketDataClients,
  cacheTtlMs: number = DEFAULT_CACHE_TTL_MS,
): MarketDataService {
  let cached: { data: MarketRatesResponse; expiresAt: number } | null = null;
  const cryptoClient = clients.crypto !== undefined ? clients.crypto : (clients.currency ? createCryptoClient() : null);

  async function fetchAll(): Promise<MarketRatesResponse> {
    const [rates, stocks, currencies, crypto] = await Promise.all([
      fetchRates(clients.fred),
      fetchStocks(clients.finnhub, clients.history),
      fetchCurrencies(clients.currency),
      fetchCrypto(cryptoClient),
    ]);

    const available =
      rates.length > 0 || stocks.length > 0 || currencies.length > 0 || crypto.length > 0;
    if (!available) return EMPTY_RESPONSE;

    return {
      available: true,
      updatedAt: new Date().toISOString(),
      rates,
      stocks,
      currencies,
      crypto,
    };
  }

  return {
    async getMarketRates() {
      const now = Date.now();
      if (cached && cached.expiresAt > now) return cached.data;

      const data = await fetchAll();
      // Only cache successful fetches so a transient failure retries next call.
      if (data.available) cached = { data, expiresAt: now + cacheTtlMs };
      return data;
    },
  };
}
