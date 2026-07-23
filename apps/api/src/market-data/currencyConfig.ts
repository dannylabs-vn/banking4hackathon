/**
 * Currency pairs shown on the landing page's Market panel.
 * Sourced from a free, keyless exchange-rate API (exchangerate-api.com).
 * DISPLAY-ONLY context indicators — never fed into the Decision Engine.
 *
 * Rates are quoted as "1 BASE = <rate> TARGET". USD/VND is included because it
 * is the reference pair for this Vietnamese loan product.
 */
export interface CurrencyTarget {
  /** ISO 4217 currency code */
  code: string;
  /** Human-readable pair label shown in the UI */
  label: string;
}

/** Base currency all displayed rates are quoted against. */
export const CURRENCY_BASE = "USD";

export const CURRENCY_TARGETS: CurrencyTarget[] = [
  { code: "VND", label: "USD/VND" },
  { code: "EUR", label: "USD/EUR" },
  { code: "JPY", label: "USD/JPY" },
  { code: "GBP", label: "USD/GBP" },
  { code: "AUD", label: "USD/AUD" },
  { code: "CAD", label: "USD/CAD" },
  { code: "CHF", label: "USD/CHF" },
  { code: "CNY", label: "USD/CNY" },
  { code: "SGD", label: "USD/SGD" },
  { code: "KRW", label: "USD/KRW" },
  { code: "THB", label: "USD/THB" },
  { code: "HKD", label: "USD/HKD" },
];
