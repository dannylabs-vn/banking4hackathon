/**
 * Macro interest-rate series shown on the landing page's Market Rates panel.
 * Sourced from FRED (St. Louis Fed). These are DISPLAY-ONLY context indicators —
 * they never feed the Decision Engine, which stays deterministic and offline.
 */
export interface RateSeries {
  /** FRED series identifier */
  id: string;
  /** Human-readable label shown in the UI */
  label: string;
  /** Display unit appended to the value */
  unit: string;
}

export const RATE_SERIES: RateSeries[] = [
  { id: "DFF", label: "Federal Funds Rate", unit: "%" },
  { id: "DGS2", label: "2-Year Treasury Yield", unit: "%" },
  { id: "DGS10", label: "10-Year Treasury Yield", unit: "%" },
  { id: "MORTGAGE30US", label: "30-Year Mortgage Rate", unit: "%" },
];
