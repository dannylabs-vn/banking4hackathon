import { test, expect } from "@playwright/test";

const endpoints = [
  "/cashflow-simulate",
  "/simulate-floating",
  "/calculate",
  "/eligibility",
  "/tco-ranking",
] as const;

test.describe("BAD CASES — Kiểm thử xử lý lỗi ngặt nghèo của toàn bộ API Endpoints", () => {

  test("B1. Thiếu field bắt buộc => 400, field chỉ đúng tên field thiếu", async ({ request }) => {
    // /cashflow-simulate thiếu termMonths bắt buộc
    const res1 = await request.post("/cashflow-simulate", {
      data: { loanAmount: 2_000_000_000 },
    });
    expect(res1.status()).toBe(400);
    const b1 = await res1.json();
    expect(b1.error).toBeDefined();
    expect(b1.error.code).toBeDefined();
    expect(b1.error.field).toBe("termMonths");

    // /calculate thiếu muc_dich
    const res2 = await request.post("/calculate", {
      data: { so_tien: 1_000_000_000, thoi_han_thang: 120, thu_nhap_hang_thang: 30_000_000 },
    });
    expect(res2.status()).toBe(400);
    const b2 = await res2.json();
    expect(b2.error.field).toBe("muc_dich");
  });

  test("B2. loanAmount = 0 => 400", async ({ request }) => {
    for (const ep of ["/cashflow-simulate", "/simulate-floating", "/tco-ranking"]) {
      const res = await request.post(ep, {
        data: { loanAmount: 0, termMonths: 120, monthlyIncome: 30_000_000, exitMonthCandidates: [12] },
      });
      expect(res.status(), `Endpoint ${ep} phải trả 400 khi loanAmount = 0`).toBe(400);
      const b = await res.json();
      expect(b.error.code).toBeDefined();
    }
  });

  test("B3. loanAmount âm => 400", async ({ request }) => {
    for (const ep of ["/cashflow-simulate", "/simulate-floating", "/tco-ranking"]) {
      const res = await request.post(ep, {
        data: { loanAmount: -1_000_000, termMonths: 120, monthlyIncome: 30_000_000, exitMonthCandidates: [12] },
      });
      expect(res.status(), `Endpoint ${ep} phải trả 400 khi loanAmount âm`).toBe(400);
    }
  });

  test("B4. loanAmount = '2000000000' (string) => 400 hoặc coerce có kiểm soát, KHÔNG được NaN", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      data: { loanAmount: "2000000000", termMonths: 240 },
    });
    expect([400, 200]).toContain(res.status());
    const b = await res.json();
    if (res.status() === 200) {
      expect(Number.isNaN(b.baseSchedule[0].totalPayment)).toBe(false);
    } else {
      expect(b.error).toBeDefined();
    }
  });

  test("B5. loanAmount = 1e20 (vượt MAX_SAFE_INTEGER) => 400", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      data: { loanAmount: 1e20, termMonths: 240 },
    });
    expect(res.status()).toBe(400);
    const b = await res.json();
    expect(b.error).toBeDefined();
  });

  test("B6. loanAmount = 1.5 (không nguyên) => 400", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      data: { loanAmount: 1.5, termMonths: 240 },
    });
    expect(res.status()).toBe(400);
  });

  test("B7. termMonths = 0 / âm / 1000 / 12.5 => 400 mỗi case", async ({ request }) => {
    const badTerms = [0, -10, 1000, 12.5];
    for (const term of badTerms) {
      const res = await request.post("/cashflow-simulate", {
        data: { loanAmount: 2_000_000_000, termMonths: term },
      });
      expect(res.status(), `termMonths = ${term} phải trả về 400`).toBe(400);
    }
  });

  test("B8. monthlyIncome = 0 => 400 hoặc trả INSUFFICIENT_DATA, TUYỆT ĐỐI không trả Infinity/NaN/null im lặng", async ({ request }) => {
    const res = await request.post("/simulate-floating", {
      data: { loanAmount: 1_000_000_000, termMonths: 120, monthlyIncome: 0 },
    });
    expect(res.status()).toBe(400);
    const b = await res.json();
    expect(b.error).toBeDefined();
    expect(b.error.code).toMatch(/(INSUFFICIENT_DATA|INVALID_INPUT)/);
  });

  test("B9. productId không tồn tại => 404 với message rõ", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      data: { productId: "non-existent-bank-xyz-999", loanAmount: 1_000_000_000, termMonths: 120 },
    });
    expect(res.status()).toBe(404);
    const b = await res.json();
    expect(b.error).toBeDefined();
    expect(b.error.code).toBe("NOT_FOUND");
    expect(b.error.messageVi).toContain("Không tìm thấy");
  });

  test("B10. graceMonths >= termMonths => 400", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      data: {
        loanAmount: 1_000_000_000,
        termMonths: 24,
        grace: { developerSubsidyMonths: 24, principalGraceMonths: 24 },
      },
    });
    expect(res.status()).toBe(400);
    const b = await res.json();
    expect(b.error.code).toBe("INVALID_GRACE_PERIOD");
  });

  test("B11. rateBps âm => 400", async ({ request }) => {
    const res = await request.patch("/packages/vietcombank-home-standard", {
      data: { lai_suat_tu: -5 },
    });
    expect(res.status()).toBe(400);
  });

  test("B12. body rỗng {} => 400", async ({ request }) => {
    for (const ep of endpoints) {
      const res = await request.post(ep, { data: {} });
      expect(res.status(), `Endpoint ${ep} với body {} phải trả 400`).toBe(400);
    }
  });

  test("B13. body không phải JSON (text/plain) => 400", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      headers: { "Content-Type": "text/plain" },
      data: "This is raw plain text payload",
    });
    expect([400, 415]).toContain(res.status());
  });

  test("B14. JSON malformed => 400, không crash server", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      headers: { "Content-Type": "application/json" },
      data: "{ loanAmount: 2000000000, termMonths: ", // Bị hỏng cú pháp
    });
    expect(res.status()).toBe(400);
    const b = await res.json();
    expect(b.error.code).toBe("MALFORMED_JSON");
  });

  test("B15. payload 10MB => 413 hoặc 400, không treo", async ({ request }) => {
    const hugeString = "A".repeat(10 * 1024 * 1024); // 10MB
    const res = await request.post("/cashflow-simulate", {
      data: { loanAmount: 2_000_000_000, termMonths: 240, extraData: hugeString },
    });
    expect([413, 400]).toContain(res.status());
  });

  test("B16. field thừa không có trong schema => bỏ qua HOẶC 400, phải NHẤT QUÁN giữa các endpoint", async ({ request }) => {
    const payload1 = { loanAmount: 2_000_000_000, termMonths: 240, unknownExtraField: "abcxyz" };
    const payload2 = { loanAmount: 2_000_000_000, termMonths: 240, exitMonthCandidates: [12], unknownExtraField: "abcxyz" };

    const res1 = await request.post("/cashflow-simulate", { data: payload1 });
    const res2 = await request.post("/tco-ranking", { data: payload2 });

    expect(res1.status()).toBe(res2.status()); // Bắt buộc nhất quán
  });

  test("B17. Unicode/emoji trong string field => không crash", async ({ request }) => {
    const res = await request.post("/calculate", {
      data: {
        muc_dich: "mua_nha",
        so_tien: 1_000_000_000,
        thoi_han_thang: 120,
        thu_nhap_hang_thang: 30_000_000,
        uu_tien: ["lãi_suất_thấp_🏦_🔥", "giải_ngân_nhanh_⚡"],
      },
    });
    expect(res.status()).toBe(200);
  });

  test("B18. SQL injection string trong productId => 404/400, không lỗi 500", async ({ request }) => {
    const sqlPayload = "vietcombank' OR '1'='1'; DROP TABLE packages; --";
    const res = await request.post("/cashflow-simulate", {
      data: { productId: sqlPayload, loanAmount: 2_000_000_000, termMonths: 240 },
    });
    expect([404, 400]).toContain(res.status());
    expect(res.status()).not.toBe(500);
  });

  test("B19. Nested object thay vì number => 400", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      data: { loanAmount: { nested: 2000000000 }, termMonths: 240 },
    });
    expect(res.status()).toBe(400);
  });

  test("B20. null cho field bắt buộc => 400", async ({ request }) => {
    const res = await request.post("/cashflow-simulate", {
      data: { loanAmount: null, termMonths: 240 },
    });
    expect(res.status()).toBe(400);
    const b = await res.json();
    expect(b.error.code).toBe("MISSING_REQUIRED_FIELD");
  });

});
