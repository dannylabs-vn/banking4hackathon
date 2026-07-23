export interface CryptoRate {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  priceVnd: number;
}

export interface CryptoClient {
  fetchCryptoRates(): Promise<CryptoRate[]>;
}

const FALLBACK_CRYPTO: CryptoRate[] = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin", priceUsd: 65392, priceVnd: 1720623985 },
  { id: "ethereum", symbol: "ETH", name: "Ethereum", priceUsd: 1914.09, priceVnd: 50364118 },
  { id: "solana", symbol: "SOL", name: "Solana", priceUsd: 77.11, priceVnd: 2028845 },
  { id: "binancecoin", symbol: "BNB", name: "BNB", priceUsd: 569.25, priceVnd: 14978289 },
  { id: "ripple", symbol: "XRP", name: "XRP", priceUsd: 1.13, priceVnd: 29819 },
  { id: "cardano", symbol: "ADA", name: "Cardano", priceUsd: 0.172, priceVnd: 4546 },
];

export function createCryptoClient(fetchImpl: typeof fetch = fetch): CryptoClient {
  return {
    async fetchCryptoRates() {
      try {
        const res = await fetchImpl(
          "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin,ripple,cardano&vs_currencies=usd,vnd",
        );
        if (!res.ok) return FALLBACK_CRYPTO;

        const body = (await res.json()) as Record<string, { usd?: number; vnd?: number }>;
        
        return [
          { id: "bitcoin", symbol: "BTC", name: "Bitcoin", priceUsd: body.bitcoin?.usd ?? 65392, priceVnd: body.bitcoin?.vnd ?? 1720623985 },
          { id: "ethereum", symbol: "ETH", name: "Ethereum", priceUsd: body.ethereum?.usd ?? 1914.09, priceVnd: body.ethereum?.vnd ?? 50364118 },
          { id: "solana", symbol: "SOL", name: "Solana", priceUsd: body.solana?.usd ?? 77.11, priceVnd: body.solana?.vnd ?? 2028845 },
          { id: "binancecoin", symbol: "BNB", name: "BNB", priceUsd: body.binancecoin?.usd ?? 569.25, priceVnd: body.binancecoin?.vnd ?? 14978289 },
          { id: "ripple", symbol: "XRP", name: "XRP", priceUsd: body.ripple?.usd ?? 1.13, priceVnd: body.ripple?.vnd ?? 29819 },
          { id: "cardano", symbol: "ADA", name: "Cardano", priceUsd: body.cardano?.usd ?? 0.172, priceVnd: body.cardano?.vnd ?? 4546 },
        ];
      } catch {
        return FALLBACK_CRYPTO;
      }
    },
  };
}
