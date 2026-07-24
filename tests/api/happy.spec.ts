import { test, expect } from "@playwright/test";
import { assertResponseIntegrity, cashflowSimulateResponseSchema } from "./testUtils";

test.describe("HAPPY CASES — Kiểm thử kịch bản thành công của toàn bộ API Endpoints", () => {

  test("H1. POST /cashflow-simulate với payload hợp lệ đầy đủ", async ({ request }) => {
    const payload = {
      productId: "vietcombank-home-standard",
      loanAmount: 2_000_000_000,
      termMonths: 240,
      method: "ANNUITY",
      grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      household: {
        initialSavingsVnd: 200_000_000,
        baseMonthlyIncomeVnd: 45_000_000,
        baseMonthlyLivingCostVnd: 15_000_000,
        otherMonthlyDebtVnd: 0,
        incomeGrowthBps: 500,
        inflationBps: 400,
      },
    };

    const response = await request.post("/cashflow-simulate", { data: payload });
    expect(response.status()).toBe(200);

    const body = await response.json();

    // 1. Validate bằng Zod schema
    const parseResult = cashflowSimulateResponseSchema.safeParse(body);
    expect(parseResult.success, parseResult.error?.message).toBe(true);

    // 2. Kiểm tra chi tiết các bất biến H1
    expect(body.survivability.grid.length).toBe(16);
    expect(body.survivability.score).toBeGreaterThanOrEqual(0);
    expect(body.survivability.score).toBeLessThanOrEqual(16);
    expect(body.assumptions.length).toBeGreaterThan(0);
    expect(typeof body.disclaimerVi).toBe("string");
    expect(body.disclaimerVi.trim().length).toBeGreaterThan(0);

    const parsedDate = Date.parse(body.asOfDate);
    expect(Number.isNaN(parsedDate)).toBe(false);

    // Kiểm tra tính toàn vẹn của response 200
    assertResponseIntegrity(body);
  });

  test("H2. POST /simulate-floating => 4 scenario, mỗi scenario có dtiByMonth độ dài === termMonths", async ({ request }) => {
    const termMonths = 120;
    const payload = {
      loanAmount: 1_500_000_000,
      termMonths,
      monthlyIncome: 40_000_000,
      otherMonthlyDebt: 2_000_000,
      method: "ANNUITY",
    };

    const response = await request.post("/simulate-floating", { data: payload });
    expect(response.status()).toBe(200);

    const body = await response.json();
    assertResponseIntegrity(body);

    expect(Array.isArray(body.products)).toBe(true);
    expect(body.products.length).toBeGreaterThan(0);

    for (const product of body.products) {
      expect(product.scenarios.length).toBe(4);
      for (const scenario of product.scenarios) {
        expect(Array.isArray(scenario.dtiByMonth)).toBe(true);
        expect(scenario.dtiByMonth.length).toBe(termMonths);
      }
    }
  });

  test("H3. POST /tco-ranking với exitMonthCandidates [12,36,60] => ma trận đủ ô", async ({ request }) => {
    const exitMonthCandidates = [12, 36, 60];
    const payload = {
      loanAmount: 2_000_000_000,
      termMonths: 240,
      exitMonthCandidates,
    };

    const response = await request.post("/tco-ranking", { data: payload });
    expect(response.status()).toBe(200);

    const body = await response.json();
    assertResponseIntegrity(body);

    expect(Array.isArray(body.matrix)).toBe(true);
    expect(body.matrix.length).toBeGreaterThan(0);

    for (const item of body.matrix) {
      expect(item.exitMonthDetails.length).toBe(exitMonthCandidates.length);
      const exitMonthsInItem = item.exitMonthDetails.map((d: any) => d.exitMonth);
      expect(exitMonthsInItem).toEqual(exitMonthCandidates);
    }
  });

  test("H4. GET /packages => mọi product có provenance với sourceUrl và asOfDate", async ({ request }) => {
    const response = await request.get("/packages");
    expect(response.status()).toBe(200);

    const body = await response.json();
    assertResponseIntegrity(body);

    expect(Array.isArray(body.packages)).toBe(true);
    expect(body.packages.length).toBeGreaterThan(0);

    for (const pkg of body.packages) {
      expect(pkg.provenance).toBeDefined();
      expect(typeof pkg.provenance.sourceUrl).toBe("string");
      expect(pkg.provenance.sourceUrl.length).toBeGreaterThan(0);

      expect(typeof pkg.provenance.asOfDate).toBe("string");
      expect(Number.isNaN(Date.parse(pkg.provenance.asOfDate))).toBe(false);
    }
  });

  test("H5. Hiệu năng: /cashflow-simulate với term 360 phản hồi < 500ms", async ({ request }) => {
    const payload = {
      loanAmount: 3_000_000_000,
      termMonths: 360,
      method: "ANNUITY",
      household: {
        baseMonthlyIncomeVnd: 50_000_000,
      },
    };

    const startTime = Date.now();
    const response = await request.post("/cashflow-simulate", { data: payload });
    const durationMs = Date.now() - startTime;

    expect(response.status()).toBe(200);
    expect(durationMs).toBeLessThan(500);
  });

  test("H6. Idempotent: gọi cùng payload 20 lần => response body giống hệt nhau (HTTP Determinism)", async ({ request }) => {
    const payload = {
      loanAmount: 2_500_000_000,
      termMonths: 240,
      method: "ANNUITY",
      household: {
        baseMonthlyIncomeVnd: 40_000_000,
      },
    };

    const firstResponse = await request.post("/cashflow-simulate", { data: payload });
    expect(firstResponse.status()).toBe(200);
    const firstBodyText = await firstResponse.text();

    for (let i = 0; i < 20; i++) {
      const res = await request.post("/cashflow-simulate", { data: payload });
      expect(res.status()).toBe(200);
      const text = await res.text();
      expect(text).toBe(firstBodyText);
    }
  });

});
