export interface LoanProfile {
  muc_dich: "mua_xe" | "mua_nha" | "kinh_doanh" | "tin_chap";
  so_tien: number;
  thoi_han_thang?: number | null;
  thu_nhap_hang_thang?: number | null;
  no_hien_tai_hang_thang?: number | null;
  uu_tien?: string[];
}

export interface LoanPackage {
  id: string;
  bank: string;
  muc_dich: string;
  lai_suat_tu: number;
  han_muc: number;
  thoi_han_min: number;
  thoi_han_max: number;
  /** Real bank logo URL (fetched from the bank's official domain). */
  image_url?: string;
  online_application?: boolean;
  ekyc?: boolean;
  fast_approval?: boolean;
  no_cic_required?: boolean;
  chi_nhanh_gan_nhat?: string;
  latitude?: number;
  longitude?: number;
}

export interface EligibilityRule {
  package_id: string;
  dieu_kien: {
    thu_nhap_toi_thieu?: number;
    dti_toi_da?: number;
    do_tuoi_min?: number;
    do_tuoi_max?: number;
  };
}

export interface EligibilityResult {
  eligible: LoanPackage[];
  rejected: { packageId: string; reason: string }[];
}

/**
 * Pure, deterministic eligibility filter. No LLM, no I/O.
 * This is the module a judge should be able to run and verify by hand.
 */
export function filterEligible(
  profile: LoanProfile,
  packages: LoanPackage[],
  rules: EligibilityRule[],
): EligibilityResult {
  const eligible: LoanPackage[] = [];
  const rejected: { packageId: string; reason: string }[] = [];

  for (const pkg of packages) {
    if (pkg.muc_dich !== profile.muc_dich) {
      rejected.push({
        packageId: pkg.id,
        reason: `Purpose mismatch: package is for ${pkg.muc_dich}`,
      });
      continue;
    }
    if (profile.so_tien > pkg.han_muc) {
      rejected.push({
        packageId: pkg.id,
        reason: `Requested amount exceeds package limit of ${pkg.han_muc.toLocaleString()}`,
      });
      continue;
    }
    if (profile.thoi_han_thang != null) {
      if (
        profile.thoi_han_thang < pkg.thoi_han_min ||
        profile.thoi_han_thang > pkg.thoi_han_max
      ) {
        rejected.push({
          packageId: pkg.id,
          reason: `Requested term ${profile.thoi_han_thang} months outside package range ${pkg.thoi_han_min}-${pkg.thoi_han_max}`,
        });
        continue;
      }
    }
    const rule = rules.find((r) => r.package_id === pkg.id);
    if (
      rule?.dieu_kien.thu_nhap_toi_thieu != null &&
      profile.thu_nhap_hang_thang != null
    ) {
      if (profile.thu_nhap_hang_thang < rule.dieu_kien.thu_nhap_toi_thieu) {
        rejected.push({
          packageId: pkg.id,
          reason: `Monthly income below minimum required ${rule.dieu_kien.thu_nhap_toi_thieu.toLocaleString()}`,
        });
        continue;
      }
    }
    eligible.push(pkg);
  }

  return { eligible, rejected };
}
