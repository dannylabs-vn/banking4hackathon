import { describe, expect, it } from "vitest";
import { getAllProducts } from "../data/registry";
import { buildRateSchedule } from "./rate-schedule";
import { getScenario } from "./scenarios";

describe("buildRateSchedule", () => {
  const product = getAllProducts()[0];

  it("creates a promo period for months 1..12", () => {
    const schedule = buildRateSchedule({
      product,
      promoTier: product.promoTiers[0],
      termMonths: 240,
      scenario: getScenario("BASE"),
    });
    expect(schedule[0]).toMatchObject({ fromMonth: 1, toMonth: 12, kind: "PROMO" });
  });

  it("applies floor rate", () => {
    const lowBaseProduct = { ...product, currentBaseRateBps: 100, floorRateBps: 900 };
    const schedule = buildRateSchedule({
      product: lowBaseProduct,
      promoTier: product.promoTiers[0],
      termMonths: 24,
      scenario: getScenario("LOW"),
    });
    expect(schedule.find((period) => period.kind === "FLOATING")?.annualRateBps).toBe(900);
  });

  it("cuts floating stage by reset interval", () => {
    const schedule = buildRateSchedule({
      product: { ...product, rateResetIntervalMonths: 6 },
      promoTier: product.promoTiers[0],
      termMonths: 25,
      scenario: getScenario("BASE"),
    });
    expect(schedule.map((period) => [period.fromMonth, period.toMonth])).toEqual([
      [1, 12],
      [13, 18],
      [19, 24],
      [25, 25],
    ]);
  });

  it("returns one promo period when promoMonths >= termMonths", () => {
    const schedule = buildRateSchedule({
      product,
      promoTier: { ...product.promoTiers[0], promoMonths: 36 },
      termMonths: 24,
      scenario: getScenario("BASE"),
    });
    expect(schedule).toEqual([{ fromMonth: 1, toMonth: 24, annualRateBps: product.promoRateBps, kind: "PROMO" }]);
  });
});
