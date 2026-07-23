const FRED_BASE_URL = "https://api.stlouisfed.org/fred/series/observations";
/** FRED uses "." as the sentinel for a missing observation value. */
const FRED_MISSING_VALUE = ".";

export interface FredObservation {
  seriesId: string;
  value: number;
  date: string;
}

export interface FredClient {
  /** Returns the most recent numeric observation for a series, or null if unavailable. */
  fetchLatestObservation(seriesId: string): Promise<FredObservation | null>;
}

interface FredApiObservation {
  date: string;
  value: string;
}

interface FredApiResponse {
  observations?: FredApiObservation[];
}

/**
 * Thin FRED API client — the only place in this feature that touches the network.
 * `fetchImpl` is injectable so tests never hit the real API.
 */
export function createFredClient(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): FredClient {
  return {
    async fetchLatestObservation(seriesId) {
      const url = new URL(FRED_BASE_URL);
      url.searchParams.set("series_id", seriesId);
      url.searchParams.set("api_key", apiKey);
      url.searchParams.set("file_type", "json");
      url.searchParams.set("sort_order", "desc");
      url.searchParams.set("limit", "1");

      const res = await fetchImpl(url.toString());
      if (!res.ok) return null;

      const body = (await res.json()) as FredApiResponse;
      const latest = body.observations?.[0];
      if (!latest || latest.value === FRED_MISSING_VALUE) return null;

      const value = Number(latest.value);
      if (Number.isNaN(value)) return null;

      return { seriesId, value, date: latest.date };
    },
  };
}
