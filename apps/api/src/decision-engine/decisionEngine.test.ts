import { describe, it, expect } from "vitest";
import { filterEligible } from "./filterEligible";
import { calcMonthlyPayment } from "./calcMonthlyPayment";
import { calcDTI } from "./calcDTI";
import { scoreRisk } from "./scoreRisk";
import { rankMCDA } from "./rankMCDA";

describe("calcMonthlyPayment", () => {
  it("computes declining-balance first-month payment", () => {
    const result = calcMonthlyPayment(300_000_000, 7.5, 36);
    expect(result.goc).toBe(8_333_333);
    expect(result.laiThangDau).toBe(1_875_000);
    expect(result.tongThangDau).toBe(10_208_333);
  });

  it("throws on non-positive term", () => {
    expect(() => calcMonthlyPayment(100, 5, 0)).toThrow();
  });
});

describe("calcDTI", () => {
  it("flags DTI over the 0.6 cap", () => {
    const { dti, withinLimit } = calcDTI(10_000_000, 15_000_000, 0);
    expect(dti).toBeCloseTo(0.667, 2);
    expect(withinLimit).toBe(false);
  });

  it("passes DTI within cap", () => {
    const { withinLimit } = calcDTI(9_166_667, 20_000_000, 0);
    expect(withinLimit).toBe(true);
  });
});

describe("scoreRisk", () => {
  it("rates a low-DTI short-term loan as low risk", () => {
    const { level } = scoreRisk(0.3, 24);
    expect(level).toBe("low");
  });

  it("rates a high-DTI long-term loan as high risk", () => {
    const { level } = scoreRisk(0.58, 84);
    expect(level).toBe("high");
  });
});

describe("filterEligible", () => {
  const packages = [
    {
      id: "p1",
      bank: "Bank A",
      muc_dich: "mua_xe",
      lai_suat_tu: 7.5,
      han_muc: 1_500_000_000,
      thoi_han_min: 12,
      thoi_han_max: 84,
    },
  ];
  const rules = [
    {
      package_id: "p1",
      dieu_kien: { thu_nhap_toi_thieu: 10_000_000, dti_toi_da: 0.6 },
    },
  ];

  it("rejects amount above package limit", () => {
    const { rejected } = filterEligible(
      { muc_dich: "mua_xe", so_tien: 2_000_000_000 },
      packages as any,
      rules,
    );
    expect(rejected).toHaveLength(1);
  });

  it("accepts a matching profile", () => {
    const { eligible } = filterEligible(
      {
        muc_dich: "mua_xe",
        so_tien: 300_000_000,
        thoi_han_thang: 36,
        thu_nhap_hang_thang: 20_000_000,
      },
      packages as any,
      rules,
    );
    expect(eligible).toHaveLength(1);
  });
});

describe("rankMCDA", () => {
  it("ranks the lower-rate package higher when prioritizing low interest", () => {
    const ranked = rankMCDA(
      [
        { packageId: "a", laiSuat: 7.5, riskScore: 0.3 },
        { packageId: "b", laiSuat: 9.0, riskScore: 0.3 },
      ],
      ["lai_suat_thap"],
    );
    expect(ranked[0].packageId).toBe("a");
  });

  it("applies both priority weights at once and renormalizes them", () => {
    const ranked = rankMCDA(
      [
        { packageId: "fast", laiSuat: 7.5, riskScore: 0.3, giaiNganNhanh: 1.0 },
        { packageId: "slow", laiSuat: 7.5, riskScore: 0.3, giaiNganNhanh: 0.0 },
      ],
      ["lai_suat_thap", "giai_ngan_nhanh"],
    );
    // Weights: (0.5+0.2, 0.3, 0.2+0.2) / 1.4 => rate weight = 0.5, speed weight ~0.286.
    expect(ranked[0].packageId).toBe("fast");
    expect(ranked[0].breakdown.lai_suat_thap).toBeCloseTo(0.5 / 7.5, 2);
    expect(ranked[0].breakdown.giai_ngan_nhanh).toBeGreaterThan(
      ranked[1].breakdown.giai_ngan_nhanh,
    );
    // Score must equal the sum of its breakdown components (within float tolerance).
    const b = ranked[0].breakdown;
    expect(ranked[0].score).toBeCloseTo(
      b.lai_suat_thap + b.giai_ngan_nhanh + b.do_an_toan,
      2,
    );
  });
});

describe("edge cases", () => {
  it("handles a zero-interest-rate loan without NaN", () => {
    const result = calcMonthlyPayment(120_000_000, 0, 24);
    expect(result.goc).toBe(5_000_000);
    expect(result.laiThangDau).toBe(0);
    expect(result.tongThangDau).toBe(5_000_000);
  });

  it("returns an empty eligible list when no package matches the profile", () => {
    const packages = [
      {
        id: "p1",
        bank: "Bank A",
        muc_dich: "mua_xe",
        lai_suat_tu: 7.5,
        han_muc: 1_500_000_000,
        thoi_han_min: 12,
        thoi_han_max: 84,
      },
      {
        id: "p2",
        bank: "Bank B",
        muc_dich: "mua_xe",
        lai_suat_tu: 8.0,
        han_muc: 2_000_000_000,
        thoi_han_min: 12,
        thoi_han_max: 96,
      },
    ];
    const { eligible, rejected } = filterEligible(
      { muc_dich: "mua_nha", so_tien: 300_000_000 },
      packages as any,
      [],
    );
    expect(eligible).toHaveLength(0);
    expect(rejected).toHaveLength(2);
  });

  it("does not crash when a package has no eligibility rule", () => {
    const packages = [
      {
        id: "p-no-rule",
        bank: "Bank C",
        muc_dich: "mua_xe",
        lai_suat_tu: 7.5,
        han_muc: 1_500_000_000,
        thoi_han_min: 12,
        thoi_han_max: 84,
      },
    ];
    const { eligible } = filterEligible(
      {
        muc_dich: "mua_xe",
        so_tien: 300_000_000,
        thoi_han_thang: 36,
        thu_nhap_hang_thang: 20_000_000,
      },
      packages as any,
      [], // no rules at all — lookup must miss gracefully
    );
    expect(eligible).toHaveLength(1);
    expect(eligible[0].id).toBe("p-no-rule");
  });
});
