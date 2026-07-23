/**
 * Time-range presets for the stock price chart. Each preset maps a UI-facing
 * key to the Yahoo Finance `range`/`interval` query parameters that produce a
 * sensible number of points for that horizon.
 *
 * History is DISPLAY-ONLY context — it never feeds the Decision Engine.
 */
export interface RangeOption {
  /** UI-facing key sent by the frontend (e.g. "1M"). */
  key: string;
  /** Human-readable tab label. */
  label: string;
  /** Yahoo Finance `range` query parameter. */
  range: string;
  /** Yahoo Finance `interval` query parameter. */
  interval: string;
}

export const RANGE_OPTIONS: RangeOption[] = [
  { key: "1D", label: "1D", range: "1d", interval: "5m" },
  { key: "5D", label: "5D", range: "5d", interval: "15m" },
  { key: "1M", label: "1M", range: "1mo", interval: "1d" },
  { key: "3M", label: "3M", range: "3mo", interval: "1d" },
  { key: "1Y", label: "1Y", range: "1y", interval: "1d" },
];

/** Range used when the caller omits or sends an unknown range key. */
export const DEFAULT_RANGE_KEY = "3M";

/** Short daily window used to build the mini sparkline shown in each card. */
export const SPARKLINE_RANGE = "1mo";
export const SPARKLINE_INTERVAL = "1d";
