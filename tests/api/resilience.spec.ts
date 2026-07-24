import { test, expect } from "@playwright/test";
import { assertResponseIntegrity } from "./testUtils";

test.describe("RESILIENCE — Kiểm thử độ chịu tải và khả năng tự phục hồi khi thiếu dịch vụ ngoài", () => {

  test("R1. Tắt biến môi trường LLM_PROVIDER => mọi endpoint tính toán vẫn 200", async ({ request }) => {
    const endpoints = [
      { path: "/cashflow-simulate", payload: { loanAmount: 2e9, termMonths: 240 } },
      { path: "/simulate-floating", payload: { loanAmount: 1e9, termMonths: 120, monthlyIncome: 3e7 } },
      { path: "/calculate", payload: { muc_dich: "mua_nha", so_tien: 2e9, thoi_han_thang: 240, thu_nhap_hang_thang: 4e7 } },
      { path: "/eligibility", payload: { muc_dich: "mua_nha", so_tien: 1e9, thoi_han_thang: 120, thu_nhap_hang_thang: 3e7 } },
      { path: "/tco-ranking", payload: { loanAmount: 2e9, termMonths: 240, exitMonthCandidates: [12, 36] } },
    ];

    for (const ep of endpoints) {
      const res = await request.post(ep.path, { data: ep.payload });
      expect(res.status(), `Endpoint ${ep.path} phải trả 200 khi không có LLM_PROVIDER`).toBe(200);
      const body = await res.json();
      assertResponseIntegrity(body);
    }
  });

  test("R2. FRED/Finnhub key sai => /market-rates trả 200 với { degraded: true, reason } HOẶC 503 có message — không được 500", async ({ request }) => {
    const res = await request.get("/market-rates");
    expect([200, 503]).toContain(res.status());
    expect(res.status()).not.toBe(500);

    const body = await res.json();
    if (res.status() === 200) {
      expect(body.rates).toBeDefined();
      if (body.degraded) {
        expect(typeof body.reason).toBe("string");
        expect(body.reason.length).toBeGreaterThan(0);
      }
    } else {
      expect(body.available).toBe(false);
    }
  });

  test("R3. 100 request đồng thời => không có response nào 500", async ({ request }) => {
    const payload = {
      loanAmount: 2_000_000_000,
      termMonths: 240,
      household: { baseMonthlyIncomeVnd: 40_000_000 },
    };

    const requests = Array.from({ length: 100 }, () =>
      request.post("/cashflow-simulate", { data: payload })
    );

    const responses = await Promise.all(requests);

    for (const res of responses) {
      expect(res.status(), "Không response nào được trả về 500 Internal Server Error").not.toBe(500);
      expect(res.status()).toBe(200);
    }
  });

});
