import { describe, expect, it } from "vitest";
import { getAllProducts } from "./registry";
import { parseLoanProduct } from "./schema";

const product = getAllProducts()[0];

describe("loanProductSchema", () => {
  it("validates bundled bank products", () => {
    expect(getAllProducts()).toHaveLength(3);
    expect(getAllProducts().every((item) => item.provenance.confidence === "LOW")).toBe(true);
  });

  it("rejects missing provenance", () => {
    const { provenance: _provenance, ...raw } = product as any;
    expect(() => parseLoanProduct(raw)).toThrow(/provenance/);
  });

  it("rejects negative bps", () => {
    expect(() => parseLoanProduct({ ...product, promoRateBps: -1 })).toThrow(/promoRateBps/);
  });

  it("rejects promoMonths greater than maxTermMonths", () => {
    const raw = {
      ...product,
      promoTiers: [{ ...product.promoTiers[0], promoMonths: product.maxTermMonths + 1 }],
    };
    expect(() => parseLoanProduct(raw)).toThrow(/promoMonths/);
  });

  it("rejects prepayment fee tier gaps", () => {
    const raw = {
      ...product,
      prepaymentFeeTiers: [
        { ...product.prepaymentFeeTiers[0], fromMonth: 1, toMonth: 12 },
        { ...product.prepaymentFeeTiers[1], fromMonth: 14, toMonth: 24 },
      ],
    };
    expect(() => parseLoanProduct(raw)).toThrow(/contiguous/);
  });
});
