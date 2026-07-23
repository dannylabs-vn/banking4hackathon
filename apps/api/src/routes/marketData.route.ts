import { Router } from "express";
import { createFredClient } from "../market-data/fredClient";
import { createFinnhubClient } from "../market-data/finnhubClient";
import { createCurrencyClient } from "../market-data/currencyClient";
import { createHistoryClient } from "../market-data/historyClient";
import { createMarketDataService } from "../market-data/marketData.service";
import { createHistoryService } from "../market-data/historyService";
import { STOCK_WATCHLIST } from "../market-data/finnhubConfig";

const fredKey = process.env.FRED_API_KEY ?? "";
const finnhubKey = process.env.FINNHUB_API_KEY ?? "";

// A missing key yields a null client -> that source degrades to empty while the
// others still render. Currency and history sources are keyless and always on.
const historyClient = createHistoryClient();
const marketDataService = createMarketDataService({
  fred: fredKey ? createFredClient(fredKey) : null,
  finnhub: finnhubKey ? createFinnhubClient(finnhubKey) : null,
  currency: createCurrencyClient(),
  history: historyClient,
});

// Detail-chart history is restricted to the watchlist symbols (validated inside).
const historyService = createHistoryService(
  historyClient,
  STOCK_WATCHLIST.map((stock) => stock.symbol),
);

export const marketDataRouter = Router();

marketDataRouter.get("/", async (_req, res) => {
  try {
    const data = await marketDataService.getMarketRates();
    res.json(data);
  } catch {
    res
      .status(503)
      .json({
        available: false,
        updatedAt: null,
        rates: [],
        stocks: [],
        currencies: [],
      });
  }
});

marketDataRouter.get("/history", async (req, res) => {
  const symbol = typeof req.query.symbol === "string" ? req.query.symbol : "";
  const range = typeof req.query.range === "string" ? req.query.range : "";
  try {
    const data = await historyService.getHistory(symbol, range);
    res.json(data);
  } catch {
    res.status(503).json({
      available: false,
      symbol,
      range,
      points: [],
      currentPrice: null,
      previousClose: null,
    });
  }
});
