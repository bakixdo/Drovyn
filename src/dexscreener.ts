export interface TokenInfo {
  name: string;
  symbol: string;
  priceUsd: number;
  marketCap: number;
  liquidity: number;
  volume24h: number;
  priceChange5m: number;
  priceChange1h: number;
  priceChange6h: number;
  priceChange24h: number;
  buys1h: number;
  sells1h: number;
  buys24h: number;
  sells24h: number;
  chain: string;
  dex: string;
  pairUrl: string;
  pairAddress: string;
  ageMs: number;
  imageUrl?: string;
  socials: { type: string; url: string }[];
  websites: { label: string; url: string }[];
}

interface DexPair {
  chainId: string;
  dexId: string;
  url: string;
  pairAddress: string;
  baseToken: { address: string; name: string; symbol: string };
  quoteToken: { address: string; name: string; symbol: string };
  priceUsd: string;
  priceChange?: { m5?: number; h1?: number; h6?: number; h24?: number };
  txns?: {
    m5?: { buys: number; sells: number };
    h1?: { buys: number; sells: number };
    h24?: { buys: number; sells: number };
  };
  volume?: { m5?: number; h1?: number; h6?: number; h24?: number };
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
  pairCreatedAt?: number;
  info?: {
    imageUrl?: string;
    socials?: { type: string; url: string }[];
    websites?: { label: string; url: string }[];
  };
}

interface DexResponse {
  pairs: DexPair[] | null;
}

export async function fetchToken(contractAddress: string): Promise<TokenInfo | null> {
  const url = `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(contractAddress)}`;

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    if (res.status === 429) throw new Error("DexScreener rate limit hit. Try again shortly.");
    throw new Error(`DexScreener API error: ${res.status}`);
  }

  const data = (await res.json()) as DexResponse;
  if (!data.pairs || data.pairs.length === 0) return null;

  // Pick the pair with highest liquidity
  const pair = [...data.pairs].sort(
    (a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0),
  )[0]!;

  const now = Date.now();
  const ageMs = pair.pairCreatedAt ? now - pair.pairCreatedAt : 0;

  return {
    name: pair.baseToken.name,
    symbol: pair.baseToken.symbol,
    priceUsd: parseFloat(pair.priceUsd),
    marketCap: Math.max(pair.fdv ?? 0, pair.marketCap ?? 0),
    liquidity: pair.liquidity?.usd ?? 0,
    volume24h: pair.volume?.h24 ?? 0,
    priceChange5m: pair.priceChange?.m5 ?? 0,
    priceChange1h: pair.priceChange?.h1 ?? 0,
    priceChange6h: pair.priceChange?.h6 ?? 0,
    priceChange24h: pair.priceChange?.h24 ?? 0,
    buys1h: pair.txns?.h1?.buys ?? 0,
    sells1h: pair.txns?.h1?.sells ?? 0,
    buys24h: pair.txns?.h24?.buys ?? 0,
    sells24h: pair.txns?.h24?.sells ?? 0,
    chain: pair.chainId,
    dex: pair.dexId,
    pairUrl: pair.url,
    pairAddress: pair.pairAddress,
    ageMs,
    imageUrl: pair.info?.imageUrl,
    socials: pair.info?.socials ?? [],
    websites: pair.info?.websites ?? [],
  };
}
