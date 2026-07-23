import "./loadEnv";
import express from "express";
import cors from "cors";
import { chatRouter } from "./routes/chat.route";
import { calculateRouter } from "./routes/calculate.route";
import { packagesRouter } from "./routes/packages.route";
import { policyQueryRouter } from "./routes/policyQuery.route";
import { marketDataRouter } from "./routes/marketData.route";
import { errorHandler } from "./middleware/errorHandler";
import { llmRouteLimiter } from "./middleware/rateLimit";

const app = express();
app.use(
  cors({ origin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000" }),
);
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/chat", llmRouteLimiter, chatRouter);
app.use("/calculate", calculateRouter);
app.use("/packages", packagesRouter);
app.use("/policy-query", llmRouteLimiter, policyQueryRouter);
app.use("/market-rates", marketDataRouter);

app.use(errorHandler);

const PORT = process.env.PORT ?? 4000;
app.listen(PORT, () => console.log(`API listening on :${PORT}`));
