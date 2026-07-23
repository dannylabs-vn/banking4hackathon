import { filterEligible } from "../decision-engine/filterEligible";
import { calcMonthlyPayment } from "../decision-engine/calcMonthlyPayment";
import { calcDTI } from "../decision-engine/calcDTI";
import { scoreRisk } from "../decision-engine/scoreRisk";
import { rankMCDA } from "../decision-engine/rankMCDA";
import type { LoanProfileInput } from "../validation/profileSchema";
import { getLoanPackages, getEligibilityRules } from "../data/packageStore";

export interface RankedOffer {
  packageId: string;
  bank: string;
  score: number;
  monthlyPayment: number;
  dti: number;
  riskLevel: string;
  breakdown: {
    lai_suat_thap: number;
    giai_ngan_nhanh: number;
    do_an_toan: number;
  };
}

export interface RejectedOffer {
  packageId: string;
  reason: string;
}

/**
 * The full score log for one calculation. This is the single source of truth:
 * /calculate returns it to the client, and /chat passes it to llm.explainResult().
 * The LLM narrates this object but its narration never flows back into it.
 */
export interface ScoreLog {
  profile: LoanProfileInput;
  ranked: RankedOffer[];
  rejected: RejectedOffer[];
}

/**
 * Runs the whole deterministic Decision Engine pipeline for an already-validated
 * profile: eligibility filter -> monthly payment -> DTI cap -> risk score -> MCDA rank.
 * No LLM, no network, no I/O beyond the bundled package/rule data files.
 */
export function runCalculation(profile: LoanProfileInput): ScoreLog {
  // Read the current (possibly admin-updated) rates from the live store so a
  // rate change takes effect on the very next calculation.
  const loanPackages = getLoanPackages();
  const eligibilityRules = getEligibilityRules();

  const { eligible, rejected } = filterEligible(
    profile,
    loanPackages,
    eligibilityRules,
  );

  const candidates = eligible.map((pkg) => {
    const payment = calcMonthlyPayment(
      profile.so_tien,
      pkg.lai_suat_tu,
      profile.thoi_han_thang!,
    );
    const { dti, withinLimit } = calcDTI(
      payment.tongThangDau,
      profile.thu_nhap_hang_thang!,
      profile.no_hien_tai_hang_thang ?? 0,
    );
    const risk = scoreRisk(dti, profile.thoi_han_thang!);
    return { pkg, payment, dti, withinLimit, risk };
  });

  const dtiRejected = candidates.filter((c) => !c.withinLimit);
  const dtiEligible = candidates.filter((c) => c.withinLimit);

  const ranked = rankMCDA(
    dtiEligible.map((c) => ({
      packageId: c.pkg.id,
      laiSuat: c.pkg.lai_suat_tu,
      riskScore: c.risk.score,
      hanMuc: c.pkg.han_muc,
      thoiHanMax: c.pkg.thoi_han_max,
      phiPat: (c.pkg as any).phi_pat ?? 1.5,
    })),
    profile.uu_tien,
  ).map((r) => {
    const c = dtiEligible.find((x) => x.pkg.id === r.packageId)!;
    return {
      packageId: r.packageId,
      bank: c.pkg.bank,
      score: r.score,
      monthlyPayment: c.payment.tongThangDau,
      dti: c.dti,
      riskLevel: c.risk.level,
      breakdown: r.breakdown,
    };
  });

  return {
    profile,
    ranked,
    rejected: [
      ...rejected.map((r) => ({ packageId: r.packageId, reason: r.reason })),
      ...dtiRejected.map((c) => ({
        packageId: c.pkg.id,
        reason: `DTI ${c.dti} exceeds affordability cap`,
      })),
    ],
  };
}
