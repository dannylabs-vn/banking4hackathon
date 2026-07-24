import { test, expect } from "@playwright/test";
import { assertResponseIntegrity } from "./testUtils";

test.describe("INVARIANT Ở TẦNG API — Bất biến tối thượng đảm bảo tính toàn vẹn hệ thống", () => {

  test("A1. Với 50 payload ngẫu nhiên hợp lệ, response luôn thoả sum(principal) === loanAmount và closingBalance[last] === 0", async ({ request }) => {
    for (let i = 0; i < 50; i++) {
      // Sinh tham số ngẫu nhiên hợp lệ trong khoảng thực tế
      const loanAmount = Math.floor(Math.random() * (10_000_000_000 - 100_000_000) + 100_000_000); // 100tr .. 10tỷ
      const termMonths = Math.floor(Math.random() * (360 - 12) + 12);                               // 12 .. 360 tháng
      const method = i % 2 === 0 ? "ANNUITY" : "EQUAL_PRINCIPAL";

      const payload = {
        loanAmount,
        termMonths,
        method,
        household: {
          baseMonthlyIncomeVnd: 50_000_000,
        },
      };

      const response = await request.post("/cashflow-simulate", { data: payload });
      expect(response.status(), `Lần thử ${i + 1} với loanAmount=${loanAmount}, termMonths=${termMonths}`).toBe(200);

      const body = await response.json();
      assertResponseIntegrity(body);

      const baseSchedule = body.baseSchedule;
      expect(baseSchedule.length).toBe(termMonths);

      // Bất biến 1: Tổng nợ gốc đã trả đúng bằng số tiền vay ban đầu
      const sumPrincipal = baseSchedule.reduce((sum: number, row: any) => sum + row.principal, 0);
      expect(sumPrincipal).toBe(loanAmount);

      // Bất biến 2: Dư nợ kỳ cuối cùng bằng 0 tuyệt đối
      const lastRow = baseSchedule[baseSchedule.length - 1];
      expect(lastRow.closingBalance).toBe(0);
    }
  });

  test("A2. Mọi response 200 từ các endpoint tính toán đều phải có assumptions[] và asOfDate", async ({ request }) => {
    const endpoints = [
      { path: "/cashflow-simulate", payload: { loanAmount: 2e9, termMonths: 240 } },
      { path: "/simulate-floating", payload: { loanAmount: 1e9, termMonths: 120, monthlyIncome: 3e7 } },
      { path: "/calculate", payload: { muc_dich: "mua_nha", so_tien: 2e9, thoi_han_thang: 240, thu_nhap_hang_thang: 4e7 } },
      { path: "/eligibility", payload: { muc_dich: "mua_nha", so_tien: 1e9, thoi_han_thang: 120, thu_nhap_hang_thang: 3e7 } },
      { path: "/tco-ranking", payload: { loanAmount: 2e9, termMonths: 240, exitMonthCandidates: [12, 36] } },
    ];

    for (const ep of endpoints) {
      const res = await request.post(ep.path, { data: ep.payload });
      expect(res.status()).toBe(200);
      const body = await res.json();
      assertResponseIntegrity(body);
    }

    const pkgRes = await request.get("/packages");
    expect(pkgRes.status()).toBe(200);
    assertResponseIntegrity(await pkgRes.json());

    const mktRes = await request.get("/market-rates");
    expect(mktRes.status()).toBe(200);
    assertResponseIntegrity(await mktRes.json());
  });

  test("A3. Không response nào chứa string khẳng định xác suất / khả năng duyệt tín dụng", async ({ request }) => {
    const approvalRegex = /\d+\s*%.*(khả năng|xác suất).*(duyệt)/i;

    const res1 = await request.post("/cashflow-simulate", { data: { loanAmount: 2e9, termMonths: 240 } });
    const text1 = await res1.text();
    expect(text1).not.toMatch(approvalRegex);

    const res2 = await request.post("/simulate-floating", { data: { loanAmount: 1e9, termMonths: 120, monthlyIncome: 3e7 } });
    const text2 = await res2.text();
    expect(text2).not.toMatch(approvalRegex);
  });

});
