import { expect } from "@playwright/test";
import { z } from "zod";

/**
 * A2. Helper assertResponseIntegrity(body)
 * Mọi response 200 phải có assumptions[] và asOfDate hợp lệ.
 */
export function assertResponseIntegrity(body: any): void {
  expect(body).toBeDefined();
  expect(body).not.toBeNull();
  expect(Array.isArray(body.assumptions)).toBe(true);
  expect(body.assumptions.length).toBeGreaterThan(0);
  for (const assumption of body.assumptions) {
    expect(typeof assumption).toBe("string");
    expect(assumption.length).toBeGreaterThan(0);
  }

  expect(typeof body.asOfDate).toBe("string");
  const parsedDate = Date.parse(body.asOfDate);
  expect(Number.isNaN(parsedDate)).toBe(false);

  // A3. Kiểm tra không chứa tuyên bố khẳng định khả năng / xác suất duyệt tín dụng
  const jsonStr = JSON.stringify(body);
  const approvalRegex = /\d+\s*%.*(khả năng|xác suất).*(duyệt)/i;
  expect(jsonStr).not.toMatch(approvalRegex);
}

/** Zod Schema xác minh chi tiết response H1 (/cashflow-simulate) */
export const cashflowSimulateResponseSchema = z.object({
  product: z.object({
    productId: z.string(),
    bankId: z.string(),
    bankName: z.string(),
    promoRateBps: z.number(),
    currentBaseRateBps: z.number(),
    floatingMarginBps: z.number(),
    promoMonths: z.number(),
    rateResetIntervalMonths: z.number(),
  }),
  survivability: z.object({
    score: z.number().int().min(0).max(16),
    tier: z.enum(["ROBUST", "ACCEPTABLE", "FRAGILE", "CRITICAL"]),
    grid: z.array(
      z.object({
        rateScenarioId: z.string(),
        shockId: z.string(),
        survives: z.boolean(),
        runwayMonth: z.number().nullable(),
        minBufferVnd: z.number(),
      })
    ).length(16),
    primaryCliff: z.any().nullable().optional(),
    warningsVi: z.array(z.string()),
    improvementsVi: z.array(z.string()),
  }),
  baseSchedule: z.array(
    z.object({
      month: z.number(),
      openingBalance: z.number(),
      annualRateBps: z.number(),
      interest: z.number(),
      principal: z.number(),
      totalPayment: z.number(),
      closingBalance: z.number(),
    })
  ),
  baseCashflow: z.array(z.any()),
  scenarioCashflows: z.record(z.string(), z.any()),
  cliffs: z.array(z.any()),
  assumptions: z.array(z.string()).min(1),
  asOfDate: z.string(),
  disclaimerVi: z.string().min(1),
});
