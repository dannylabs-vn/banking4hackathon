import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { simulateFloatingRouter } from "./simulate-floating.route";

const servers: Server[] = [];

async function startServer(): Promise<string> {
  const app = express();
  app.use(express.json());
  app.use("/simulate-floating", simulateFloatingRouter);
  const server = app.listen(0);
  servers.push(server);
  await new Promise<void>((resolve) => server.on("listening", resolve));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(() => {
  while (servers.length) {
    const server = servers.pop()!;
    server.closeAllConnections();
    server.close();
  }
});

describe("POST /simulate-floating", () => {
  it("returns 4 scenarios and assumptions without an LLM provider", async () => {
    const baseUrl = await startServer();
    const res = await fetch(`${baseUrl}/simulate-floating`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        loanAmount: 2_000_000_000,
        termMonths: 240,
        monthlyIncome: 60_000_000,
        otherMonthlyDebt: 0,
        productIds: ["vietcombank-home-standard"],
        method: "ANNUITY",
      }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.products).toHaveLength(1);
    expect(json.products[0].scenarios).toHaveLength(4);
    expect(json.products[0].scenarios.map((item: any) => item.scenarioId)).toEqual([
      "LOW",
      "BASE",
      "HIGH",
      "STRESS",
    ]);
    expect(json.assumptions.length).toBeGreaterThan(0);
    expect(json.assumptions.join(" ")).toContain("LOW");
  });

  it("validates bad input", async () => {
    const baseUrl = await startServer();
    const res = await fetch(`${baseUrl}/simulate-floating`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ loanAmount: -1, termMonths: 0, monthlyIncome: 0 }),
    });

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_INPUT");
  });
});
