import { describe, it, expect, vi } from "vitest";
import { createFredClient, type FredClient } from "./fredClient";
import { createFinnhubClient, type FinnhubClient } from "./finnhubClient";
import { createCurrencyClient, type CurrencyClient } from "./currencyClient";
import { createHistoryClient, type HistoryClient } from "./historyClient";
import { createHistoryService } from "./historyService";
import {
  createMarketDataService,
  type MarketDataClients,
} from "./marketData.service";
import { RATE_SERIES } from "./seriesConfig";
import { STOCK_WATCHLIST } from "./finnhubConfig";
import { CURRENCY_BASE, CURRENCY_TARGETS } from "./currencyConfig";

/** Builds a fetch stub that resolves to a JSON body — no real network involved. */
function fetchStub(body: unknown, ok = true) {
  return vi
    .fn()
    .mockResolvedValue({ ok, json: async () => body } as unknown as Response);
}

describe("createFredClient", () => {
  it("parses the latest observation and requests a single descending record", async () => {
    const fetchImpl = fetchStub({
      observations: [{ date: "2026-07-01", value: "4.25" }],
    });
    const client = createFredClient(
      "test-key",
      fetchImpl as unknown as typeof fetch,
    );

    const obs = await client.fetchLatestObservation("DGS10");

    expect(obs).toEqual({ seriesId: "DGS10", value: 4.25, date: "2026-07-01" });
    const requestedUrl = new URL(fetchImpl.mock.calls[0][0] as string);
    expect(requestedUrl.searchParams.get("series_id")).toBe("DGS10");
    expect(requestedUrl.searchParams.get("api_key")).toBe("test-key");
    expect(requestedUrl.searchParams.get("file_type")).toBe("json");
    expect(requestedUrl.searchParams.get("sort_order")).toBe("desc");
    expect(requestedUrl.searchParams.get("limit")).toBe("1");
  });

  it('returns null for the FRED missing-value sentinel "."', async () => {
    const client = createFredClient(
      "k",
      fetchStub({
        observations: [{ date: "2026-07-01", value: "." }],
      }) as unknown as typeof fetch,
    );
    expect(await client.fetchLatestObservation("DFF")).toBeNull();
  });

  it("returns null when the HTTP response is not ok", async () => {
    const client = createFredClient(
      "k",
      fetchStub({ observations: [] }, false) as unknown as typeof fetch,
    );
    expect(await client.fetchLatestObservation("DFF")).toBeNull();
  });

  it("returns null when the value is not numeric", async () => {
    const client = createFredClient(
      "k",
      fetchStub({
        observations: [{ date: "2026-07-01", value: "N/A" }],
      }) as unknown as typeof fetch,
    );
    expect(await client.fetchLatestObservation("DFF")).toBeNull();
  });
});

describe("createFinnhubClient", () => {
  it("parses a quote and passes the symbol and token", async () => {
    const fetchImpl = fetchStub({
      c: 325.89,
      d: -1.85,
      dp: -0.5645,
      pc: 327.74,
      t: 1784750400,
    });
    const client = createFinnhubClient(
      "test-key",
      fetchImpl as unknown as typeof fetch,
    );

    const quote = await client.fetchQuote("AAPL");

    expect(quote).toEqual({
      symbol: "AAPL",
      price: 325.89,
      change: -1.85,
      changePercent: -0.5645,
      previousClose: 327.74,
      timestamp: 1784750400,
    });
    const requestedUrl = new URL(fetchImpl.mock.calls[0][0] as string);
    expect(requestedUrl.searchParams.get("symbol")).toBe("AAPL");
    expect(requestedUrl.searchParams.get("token")).toBe("test-key");
  });

  it("returns null when the HTTP response is not ok", async () => {
    const client = createFinnhubClient(
      "k",
      fetchStub({}, false) as unknown as typeof fetch,
    );
    expect(await client.fetchQuote("VCB.VN")).toBeNull();
  });

  it("returns null for a zero price (Finnhub's unknown-symbol response)", async () => {
    const client = createFinnhubClient(
      "k",
      fetchStub({ c: 0, d: 0, dp: 0, pc: 0, t: 0 }) as unknown as typeof fetch,
    );
    expect(await client.fetchQuote("NOTREAL")).toBeNull();
  });
});

describe("createCurrencyClient", () => {
  it("parses rates for a base currency", async () => {
    const fetchImpl = fetchStub({
      base: "USD",
      rates: { VND: 26266.67, EUR: 0.876 },
    });
    const client = createCurrencyClient(fetchImpl as unknown as typeof fetch);

    const data = await client.fetchRates("USD");

    expect(data).toEqual({
      base: "USD",
      rates: { VND: 26266.67, EUR: 0.876 },
    });
    expect(fetchImpl.mock.calls[0][0]).toContain("/latest/USD");
  });

  it("returns null when the HTTP response is not ok", async () => {
    const client = createCurrencyClient(
      fetchStub({}, false) as unknown as typeof fetch,
    );
    expect(await client.fetchRates("USD")).toBeNull();
  });

  it("returns null when the rates map is missing", async () => {
    const client = createCurrencyClient(
      fetchStub({ base: "USD" }) as unknown as typeof fetch,
    );
    expect(await client.fetchRates("USD")).toBeNull();
  });
});

describe("createHistoryClient", () => {
  it("maps timestamps and closes into points and reads meta", async () => {
    const fetchImpl = fetchStub({
      chart: {
        result: [
          {
            meta: {
              symbol: "AAPL",
              regularMarketPrice: 325.89,
              previousClose: 327.74,
            },
            timestamp: [1000, 2000, 3000],
            indicators: { quote: [{ close: [100, 101, 102] }] },
          },
        ],
      },
    });
    const client = createHistoryClient(fetchImpl as unknown as typeof fetch);

    const result = await client.fetchHistory("AAPL", "1mo", "1d");

    expect(result).toEqual({
      symbol: "AAPL",
      points: [
        { t: 1000, close: 100 },
        { t: 2000, close: 101 },
        { t: 3000, close: 102 },
      ],
      currentPrice: 325.89,
      previousClose: 327.74,
    });
    const requestedUrl = new URL(fetchImpl.mock.calls[0][0] as string);
    expect(requestedUrl.pathname).toContain("/AAPL");
    expect(requestedUrl.searchParams.get("range")).toBe("1mo");
    expect(requestedUrl.searchParams.get("interval")).toBe("1d");
  });

  it("drops null close points", async () => {
    const client = createHistoryClient(
      fetchStub({
        chart: {
          result: [
            {
              timestamp: [1, 2, 3],
              indicators: { quote: [{ close: [10, null, 12] }] },
            },
          ],
        },
      }) as unknown as typeof fetch,
    );
    const result = await client.fetchHistory("X", "1mo", "1d");
    expect(result?.points).toEqual([
      { t: 1, close: 10 },
      { t: 3, close: 12 },
    ]);
  });

  it("returns null when the HTTP response is not ok", async () => {
    const client = createHistoryClient(
      fetchStub({}, false) as unknown as typeof fetch,
    );
    expect(await client.fetchHistory("AAPL", "1mo", "1d")).toBeNull();
  });

  it("returns null when there are no usable points", async () => {
    const client = createHistoryClient(
      fetchStub({
        chart: {
          result: [{ timestamp: [], indicators: { quote: [{ close: [] }] } }],
        },
      }) as unknown as typeof fetch,
    );
    expect(await client.fetchHistory("AAPL", "1mo", "1d")).toBeNull();
  });
});

/** A controllable HistoryClient double keyed by symbol close series. */
function fakeHistoryClient(
  seriesBySymbol: Record<string, number[] | null>,
): HistoryClient & { calls: number } {
  const state = { calls: 0 };
  return {
    get calls() {
      return state.calls;
    },
    async fetchHistory(symbol) {
      state.calls += 1;
      const closes = seriesBySymbol[symbol];
      if (!closes || closes.length === 0) return null;
      return {
        symbol,
        points: closes.map((close, i) => ({
          t: 1784750400 + i * 86400,
          close,
        })),
        currentPrice: closes[closes.length - 1],
        previousClose: closes[0],
      };
    },
  };
}

describe("createHistoryService", () => {
  const allowed = ["AAPL", "MSFT"];

  it("returns a series for an allowed symbol and valid range", async () => {
    const service = createHistoryService(
      fakeHistoryClient({ AAPL: [1, 2, 3] }),
      allowed,
    );
    const res = await service.getHistory("AAPL", "1M");
    expect(res.available).toBe(true);
    expect(res.symbol).toBe("AAPL");
    expect(res.range).toBe("1M");
    expect(res.points).toHaveLength(3);
  });

  it("falls back to the default range for an unknown range key", async () => {
    const service = createHistoryService(
      fakeHistoryClient({ AAPL: [1, 2] }),
      allowed,
    );
    const res = await service.getHistory("AAPL", "BOGUS");
    expect(res.range).toBe("3M");
  });

  it("returns empty for a symbol outside the allowlist", async () => {
    const service = createHistoryService(
      fakeHistoryClient({ EVIL: [1] }),
      allowed,
    );
    const res = await service.getHistory("EVIL", "1M");
    expect(res.available).toBe(false);
    expect(res.points).toHaveLength(0);
  });

  it("returns empty when no client is configured", async () => {
    const service = createHistoryService(null, allowed);
    const res = await service.getHistory("AAPL", "1M");
    expect(res.available).toBe(false);
  });

  it("caches per symbol+range within the TTL", async () => {
    const client = fakeHistoryClient({ AAPL: [1, 2, 3] });
    const service = createHistoryService(client, allowed, 60_000);
    await service.getHistory("AAPL", "1M");
    const callsAfterFirst = client.calls;
    await service.getHistory("AAPL", "1M");
    expect(client.calls).toBe(callsAfterFirst);
  });
});

/** A controllable FredClient double for service-level tests. */
function fakeFredClient(
  values: Record<string, number | null>,
): FredClient & { calls: number } {
  const state = { calls: 0 };
  return {
    get calls() {
      return state.calls;
    },
    async fetchLatestObservation(seriesId) {
      state.calls += 1;
      const value = values[seriesId];
      if (value == null) return null;
      return { seriesId, value, date: "2026-07-01" };
    },
  };
}

/** A controllable FinnhubClient double keyed by symbol price (null = no data). */
function fakeFinnhubClient(
  prices: Record<string, number | null>,
): FinnhubClient {
  return {
    async fetchQuote(symbol) {
      const price = prices[symbol];
      if (price == null) return null;
      return {
        symbol,
        price,
        change: 1,
        changePercent: 0.5,
        previousClose: price - 1,
        timestamp: 1784750400,
      };
    },
  };
}

/** A controllable CurrencyClient double (null rates = source unavailable). */
function fakeCurrencyClient(
  rates: Record<string, number> | null,
): CurrencyClient {
  return {
    async fetchRates() {
      if (!rates) return null;
      return { base: CURRENCY_BASE, rates };
    },
  };
}

/** Builds a clients bundle; every source defaults to null (not configured). */
function clients(
  overrides: Partial<MarketDataClients> = {},
): MarketDataClients {
  return {
    fred: null,
    finnhub: null,
    currency: null,
    history: null,
    ...overrides,
  };
}

describe("createMarketDataService", () => {
  it("maps every configured FRED series into a display rate", async () => {
    const values = Object.fromEntries(RATE_SERIES.map((s) => [s.id, 5]));
    const service = createMarketDataService(
      clients({ fred: fakeFredClient(values) }),
    );

    const res = await service.getMarketRates();

    expect(res.available).toBe(true);
    expect(res.rates).toHaveLength(RATE_SERIES.length);
    expect(res.rates[0]).toMatchObject({
      id: RATE_SERIES[0].id,
      label: RATE_SERIES[0].label,
      value: 5,
      unit: "%",
    });
    expect(res.updatedAt).toBeTruthy();
  });

  it("maps the watchlist into stock quotes", async () => {
    const prices = Object.fromEntries(
      STOCK_WATCHLIST.map((s) => [s.symbol, 100]),
    );
    const service = createMarketDataService(
      clients({ finnhub: fakeFinnhubClient(prices) }),
    );

    const res = await service.getMarketRates();

    expect(res.available).toBe(true);
    expect(res.stocks).toHaveLength(STOCK_WATCHLIST.length);
    expect(res.stocks[0]).toMatchObject({
      symbol: STOCK_WATCHLIST[0].symbol,
      label: STOCK_WATCHLIST[0].label,
      price: 100,
    });
  });

  it("attaches a sparkline series to each stock when history is available", async () => {
    const prices = Object.fromEntries(
      STOCK_WATCHLIST.map((s) => [s.symbol, 100]),
    );
    const history = fakeHistoryClient(
      Object.fromEntries(STOCK_WATCHLIST.map((s) => [s.symbol, [1, 2, 3]])),
    );
    const service = createMarketDataService(
      clients({ finnhub: fakeFinnhubClient(prices), history }),
    );

    const res = await service.getMarketRates();

    expect(res.stocks[0].sparkline).toEqual([1, 2, 3]);
  });

  it("maps configured currency targets into rates", async () => {
    const rates = Object.fromEntries(
      CURRENCY_TARGETS.map((t) => [t.code, 25000]),
    );
    const service = createMarketDataService(
      clients({ currency: fakeCurrencyClient(rates) }),
    );

    const res = await service.getMarketRates();

    expect(res.currencies).toHaveLength(CURRENCY_TARGETS.length);
    expect(res.currencies[0]).toMatchObject({
      code: CURRENCY_TARGETS[0].code,
      label: CURRENCY_TARGETS[0].label,
      rate: 25000,
    });
  });

  it("degrades to available:false when no clients are configured", async () => {
    const service = createMarketDataService(clients());
    const res = await service.getMarketRates();
    expect(res).toEqual({
      available: false,
      updatedAt: null,
      rates: [],
      stocks: [],
      currencies: [],
      crypto: [],
    });
  });

  it("is available when only a single source has data", async () => {
    const service = createMarketDataService(
      clients({ currency: fakeCurrencyClient({ VND: 26000 }) }),
    );

    const res = await service.getMarketRates();

    expect(res.available).toBe(true);
    expect(res.rates).toHaveLength(0);
    expect(res.stocks).toHaveLength(0);
    expect(res.currencies).toHaveLength(1);
  });

  it("serves cached data within the TTL without re-fetching", async () => {
    const fred = fakeFredClient(
      Object.fromEntries(RATE_SERIES.map((s) => [s.id, 3])),
    );
    const service = createMarketDataService(clients({ fred }), 60_000);

    await service.getMarketRates();
    const callsAfterFirst = fred.calls;
    await service.getMarketRates();

    expect(fred.calls).toBe(callsAfterFirst);
  });

  it("keeps the remaining rates when a single series fails", async () => {
    const failing: FredClient = {
      async fetchLatestObservation(seriesId) {
        if (seriesId === RATE_SERIES[0].id) throw new Error("upstream timeout");
        return { seriesId, value: 2, date: "2026-07-01" };
      },
    };
    const service = createMarketDataService(clients({ fred: failing }));

    const res = await service.getMarketRates();

    expect(res.available).toBe(true);
    expect(res.rates).toHaveLength(RATE_SERIES.length - 1);
    expect(res.rates.find((r) => r.id === RATE_SERIES[0].id)).toBeUndefined();
  });

  it("keeps the remaining stocks when a single symbol fails", async () => {
    const failing: FinnhubClient = {
      async fetchQuote(symbol) {
        if (symbol === STOCK_WATCHLIST[0].symbol)
          throw new Error("upstream timeout");
        return {
          symbol,
          price: 50,
          change: 0,
          changePercent: 0,
          previousClose: 50,
          timestamp: 0,
        };
      },
    };
    const service = createMarketDataService(clients({ finnhub: failing }));

    const res = await service.getMarketRates();

    expect(res.available).toBe(true);
    expect(res.stocks).toHaveLength(STOCK_WATCHLIST.length - 1);
  });
});
