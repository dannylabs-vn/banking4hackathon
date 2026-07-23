const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:4000";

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

export interface ChatResponse {
  reply: string;
  stage:
    | "adaptive_followup"
    | "fallback_to_manual_form"
    | "results"
    | "policy_answer"
    | string;
  profile?: Record<string, unknown>;
  missingFields?: string[];
  rejectedReason?: string;
  ranked?: RankedOffer[];
  rejected?: { packageId: string; reason: string }[];
  explanation?: string;
  explanationError?: string;
  error?: boolean;
  citations?: { bank: string; section: string }[];
}

export interface ChatStreamHandlers {
  /** Fired once when the ranked results arrive (start of the SSE stream). */
  onResults?: (results: ChatResponse) => void;
  /** Fired repeatedly with the full explanation text accumulated so far. */
  onExplanation?: (partialText: string) => void;
}

export interface MarketRate {
  id: string;
  label: string;
  value: number;
  unit: string;
  date: string;
}

export interface StockQuote {
  symbol: string;
  label: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  /** Recent daily closes for the card's mini line chart (may be empty). */
  sparkline: number[];
}

export interface CurrencyRate {
  code: string;
  label: string;
  rate: number;
}

export interface CryptoRate {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  priceVnd: number;
}

export interface MarketRatesResponse {
  available: boolean;
  updatedAt: string | null;
  rates: MarketRate[];
  stocks: StockQuote[];
  currencies: CurrencyRate[];
  crypto?: CryptoRate[];
}

export interface LoanPackageFull {
  id: string;
  bank: string;
  muc_dich: string;
  lai_suat_tu: number;
  han_muc: number;
  thoi_han_min: number;
  thoi_han_max: number;
  image_url?: string;
  online_application?: boolean;
  ekyc?: boolean;
  fast_approval?: boolean;
  no_cic_required?: boolean;
  chi_nhanh_gan_nhat?: string;
  latitude?: number;
  longitude?: number;
}

export async function getPackages(): Promise<{
  packages: LoanPackageFull[];
  eligibilityRules: unknown[];
}> {
  const res = await fetch(`${API_BASE}/packages`);
  return res.json();
}

/**
 * Calls the Decision Engine and normalizes MCDA scores to 0-100% match per package.
 * Returns a map of packageId -> matchPercent.
 */
export async function getMatchScores(
  profile: Record<string, unknown>,
): Promise<Map<string, number>> {
  const res = await fetch(`${API_BASE}/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  const data = await res.json();
  const ranked: RankedOffer[] = data.ranked ?? [];
  const maxScore =
    ranked.length > 0 ? Math.max(...ranked.map((r) => r.score)) : 1;
  const map = new Map<string, number>();
  for (const r of ranked) {
    map.set(r.packageId, Math.round((r.score / maxScore) * 100));
  }
  return map;
}

/** Admin: update a bank package's annual interest rate live (in-memory on the server). */
export async function updateBankRate(id: string, laiSuatTu: number) {
  const res = await fetch(`${API_BASE}/packages/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lai_suat_tu: laiSuatTu }),
  });
  return res.json();
}

/** Display-only macro interest rates (FRED). Never used in loan calculations. */
export async function getMarketRates(): Promise<MarketRatesResponse> {
  const res = await fetch(`${API_BASE}/market-rates`);
  return res.json();
}

export interface HistoryPoint {
  /** UNIX timestamp in seconds. */
  t: number;
  close: number;
}

export interface HistoryResponse {
  available: boolean;
  symbol: string;
  range: string;
  points: HistoryPoint[];
  currentPrice: number | null;
  previousClose: number | null;
}

/** Time-range tabs offered on the detail chart (must match the API presets). */
export const HISTORY_RANGES = ["1D", "5D", "1M", "3M", "1Y"] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

/** Display-only price history for the detail chart (Yahoo Finance via the API). */
export async function getHistory(
  symbol: string,
  range: HistoryRange,
): Promise<HistoryResponse> {
  const res = await fetch(
    `${API_BASE}/market-rates/history?symbol=${encodeURIComponent(symbol)}&range=${range}`,
  );
  return res.json();
}

export async function calculate(profile: Record<string, unknown>) {
  const res = await fetch(`${API_BASE}/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  return res.json();
}

/**
 * Sends a chat message. Follow-up and fallback turns come back as plain JSON.
 * A completed profile comes back as an SSE stream: a `results` event with the
 * authoritative numbers, then `explanation` deltas (reported incrementally via
 * handlers.onExplanation), then `done`.
 */
export async function sendChatMessage(
  sessionId: string,
  message: string,
  handlers: ChatStreamHandlers = {},
): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, message }),
  });

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    return res.json();
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let results: ChatResponse | null = null;
  let explanation = "";
  let explanationError: string | undefined;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const event = block.match(/^event: (.+)$/m)?.[1];
      const data = block.match(/^data: (.*)$/m)?.[1];
      if (!event || !data) continue;
      const payload = JSON.parse(data);
      if (event === "results") {
        results = payload;
        handlers.onResults?.(payload);
      } else if (event === "explanation") {
        explanation += payload.delta;
        handlers.onExplanation?.(explanation);
      } else if (event === "explanation_error") {
        explanationError = payload.message;
      }
    }
  }

  return {
    ...(results ?? { reply: "", stage: "results" }),
    explanation: explanation || undefined,
    explanationError,
  };
}

export async function askPolicy(question: string) {
  const res = await fetch(`${API_BASE}/policy-query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  return res.json();
}
