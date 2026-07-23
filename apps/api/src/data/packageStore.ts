import loanPackagesSeed from "./loanPackages.json";
import eligibilityRulesSeed from "./eligibilityRules.json";
import type {
  LoanPackage,
  EligibilityRule,
} from "../decision-engine/filterEligible";

/**
 * Runtime-mutable loan package store, seeded from the bundled JSON. The Decision
 * Engine reads the current values here on every calculation, so an admin rate
 * update (PATCH /packages/:id) takes effect immediately without a redeploy.
 *
 * In-memory only: updates reset to the seed on restart. The engine itself stays
 * pure and deterministic — it simply receives these current values as input.
 */
let packages: LoanPackage[] = cloneSeed();
const eligibilityRules = eligibilityRulesSeed as EligibilityRule[];

function cloneSeed(): LoanPackage[] {
  return (loanPackagesSeed as LoanPackage[]).map((pkg) => ({ ...pkg }));
}

/** Returns a snapshot copy so callers can never mutate the store directly. */
export function getLoanPackages(): LoanPackage[] {
  return packages.map((pkg) => ({ ...pkg }));
}

export function getEligibilityRules(): EligibilityRule[] {
  return eligibilityRules;
}

/**
 * Updates a package's annual interest rate by id.
 * Returns the updated package, or null when the id is unknown.
 */
export function updatePackageRate(
  id: string,
  laiSuatTu: number,
): LoanPackage | null {
  const target = packages.find((pkg) => pkg.id === id);
  if (!target) return null;
  target.lai_suat_tu = laiSuatTu;
  return { ...target };
}

/** Restores the seed data (used by tests to isolate mutable state). */
export function resetPackages(): void {
  packages = cloneSeed();
}
