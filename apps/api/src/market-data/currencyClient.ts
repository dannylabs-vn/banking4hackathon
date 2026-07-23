const CURRENCY_BASE_URL = "https://api.exchangerate-api.com/v4/latest";

export interface CurrencyRates {
  /** Base currency the rates are quoted against. */
  base: string;
  /** Map of target currency code -> units per 1 base unit. */
  rates: Record<string, number>;
}

export interface CurrencyClient {
  /** Returns exchange rates for a base currency, or null if unavailable. */
  fetchRates(base: string): Promise<CurrencyRates | null>;
}

interface CurrencyApiResponse {
  base?: string;
  rates?: Record<string, number>;
}

/**
 * Thin client for a free, keyless exchange-rate API — the only place in the
 * currency feature that touches the network. `fetchImpl` is injectable so tests
 * never hit the real API. No API key is required by this provider.
 */
export function createCurrencyClient(
  fetchImpl: typeof fetch = fetch,
): CurrencyClient {
  return {
    async fetchRates(base) {
      const res = await fetchImpl(`${CURRENCY_BASE_URL}/${base}`);
      if (!res.ok) return null;

      const body = (await res.json()) as CurrencyApiResponse;
      if (!body.rates) return null;

      return { base: body.base ?? base, rates: body.rates };
    },
  };
}
