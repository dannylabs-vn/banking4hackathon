import { RANGE_OPTIONS, DEFAULT_RANGE_KEY } from "./historyConfig";
import type { HistoryClient, HistoryPoint } from "./historyClient";

export interface HistoryResponse {
  available: boolean;
  symbol: string;
  /** The resolved range key actually served (defaults applied for bad input). */
  range: string;
  points: HistoryPoint[];
  currentPrice: number | null;
  previousClose: number | null;
}

export interface HistoryService {
  getHistory(symbol: string, rangeKey: string): Promise<HistoryResponse>;
}

const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000;
const RANGE_BY_KEY = new Map(
  RANGE_OPTIONS.map((option) => [option.key, option]),
);

/**
 * Serves on-demand price history for the detail chart. The symbol must be in
 * the supplied allowlist (the stock watchlist) and the range key must be a
 * known preset — anything else degrades to a safe default rather than reaching
 * the network with attacker-controlled input. Results are cached per
 * symbol+range behind a short TTL.
 */
export function createHistoryService(
  client: HistoryClient | null,
  allowedSymbols: string[],
  cacheTtlMs: number = DEFAULT_CACHE_TTL_MS,
): HistoryService {
  const cache = new Map<string, { data: HistoryResponse; expiresAt: number }>();
  const symbols = new Set(allowedSymbols);

  return {
    async getHistory(symbol, rangeKey) {
      const safeSymbol = symbols.has(symbol) ? symbol : "";
      const safeRange = RANGE_BY_KEY.has(rangeKey)
        ? rangeKey
        : DEFAULT_RANGE_KEY;

      const empty: HistoryResponse = {
        available: false,
        symbol: safeSymbol,
        range: safeRange,
        points: [],
        currentPrice: null,
        previousClose: null,
      };
      if (!client || !safeSymbol) return empty;

      const cacheKey = `${safeSymbol}:${safeRange}`;
      const now = Date.now();
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > now) return cached.data;

      const option = RANGE_BY_KEY.get(safeRange);
      if (!option) return empty;

      try {
        const result = await client.fetchHistory(
          safeSymbol,
          option.range,
          option.interval,
        );
        if (!result) return empty;

        const data: HistoryResponse = {
          available: true,
          symbol: result.symbol,
          range: safeRange,
          points: result.points,
          currentPrice: result.currentPrice,
          previousClose: result.previousClose,
        };
        cache.set(cacheKey, { data, expiresAt: now + cacheTtlMs });
        return data;
      } catch {
        // Upstream failure degrades to an empty (available:false) response.
        return empty;
      }
    },
  };
}
