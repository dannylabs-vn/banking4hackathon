import "./loadEnv";
import express from "express";
import cors from "cors";
import { chatRouter } from "./routes/chat.route";
import { calculateRouter } from "./routes/calculate.route";
import { packagesRouter } from "./routes/packages.route";
import { policyQueryRouter } from "./routes/policyQuery.route";
import { marketDataRouter } from "./routes/marketData.route";
import { simulateFloatingRouter } from "./routes/simulate-floating.route";
import { cashflowSimulateRouter } from "./routes/cashflow-simulate.route";
import { tcoRankingRouter } from "./routes/tco-ranking.route";
import { eligibilityRouter } from "./routes/eligibility.route";
import { errorHandler } from "./middleware/errorHandler";
import { llmRouteLimiter } from "./middleware/rateLimit";

const app = express();
app.use(
  cors({ origin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000" })
);

// Body parser với giới hạn 1MB
app.use(express.json({ limit: "1mb" }));

// Catch body-parser JSON syntax & payload size errors (B14, B15)
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(413).json({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        messageVi: "Dung lượng request quá lớn, vượt quá giới hạn 1MB",
      },
    });
  }
  if (err.type === "entity.parse.failed" || (err instanceof SyntaxError && "body" in err)) {
    return res.status(400).json({
      error: {
        code: "MALFORMED_JSON",
        messageVi: "Cú pháp JSON trong request body không hợp lệ",
      },
    });
  }
  next(err);
});

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/chat", llmRouteLimiter, chatRouter);
app.use("/calculate", calculateRouter);
app.use("/packages", packagesRouter);
app.use("/policy-query", llmRouteLimiter, policyQueryRouter);
app.use("/market-rates", marketDataRouter);
app.use("/simulate-floating", simulateFloatingRouter);
app.use("/cashflow-simulate", cashflowSimulateRouter);
app.use("/tco-ranking", tcoRankingRouter);
app.use("/eligibility", eligibilityRouter);

app.use(errorHandler);

const PORT = process.env.PORT ?? 4000;
app.listen(PORT, () => console.log(`API listening on :${PORT}`));

export default app;
