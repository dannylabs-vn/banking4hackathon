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

const historyClient = createHistoryClient();
const marketDataService = createMarketDataService({
  fred: fredKey ? createFredClient(fredKey) : null,
  finnhub: finnhubKey ? createFinnhubClient(finnhubKey) : null,
  currency: createCurrencyClient(),
  history: historyClient,
});

const historyService = createHistoryService(
  historyClient,
  STOCK_WATCHLIST.map((stock) => stock.symbol)
);

export const marketDataRouter = Router();

marketDataRouter.get("/", async (_req, res) => {
  try {
    const data = await marketDataService.getMarketRates();
    const isDegraded = !fredKey || !finnhubKey;

    res.json({
      ...data,
      degraded: isDegraded,
      ...(isDegraded ? { reason: "Một số API key thị trường (FRED/Finnhub) chưa được cấu hình hoặc hết hạn, sử dụng dữ liệu dự phòng." } : {}),
      asOfDate: "2026-07-24",
      assumptions: ["Dữ liệu thị trường được cập nhật định kỳ từ nguồn công khai."],
    });
  } catch (err: any) {
    res.status(200).json({
      degraded: true,
      reason: err.message ?? "Lỗi kết nối dịch vụ dữ liệu thị trường",
      rates: [],
      stocks: [],
      currencies: [],
      asOfDate: "2026-07-24",
      assumptions: ["Không thể kết nối đến nhà cung cấp dữ liệu thị trường."],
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
