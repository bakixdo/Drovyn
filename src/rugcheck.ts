export interface RugCheckReport {
  topHolders: { pct: number }[];
  totalHolders: number;
  risks: { name: string; level: string; description: string }[];
  score: number;
  bundled?: { pct: number; count: number };
  snipers?: { pct: number; count: number };
  devSold: boolean;
  dexPaid: boolean;
  fresh1d: number;
  fresh7d: number;
}

interface RCRisk {
  name: string;
  level: string;
  description: string;
}

interface RCHolder {
  pct: number;
  address: string;
}

interface RCResponse {
  score?: number;
  risks?: RCRisk[];
  topHolders?: RCHolder[];
  totalMarketHolders?: number;
  markets?: { marketType?: string }[];
  [key: string]: unknown;
}

export async function fetchRugCheck(mint: string): Promise<RugCheckReport | null> {
  try {
    const res = await fetch(
      `https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(mint)}/report/summary`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8_000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as RCResponse;

    const topHolders = (data.topHolders ?? [])
      .slice(0, 10)
      .map((h) => ({ pct: h.pct ?? 0 }));

    const risks = (data.risks ?? []).map((r) => ({
      name: r.name,
      level: r.level,
      description: r.description,
    }));

    // Parse specific risks
    let bundled = { pct: 0, count: 0 };
    let snipers = { pct: 0, count: 0 };
    let devSold = false;
    let dexPaid = false;
    let fresh1d = 0;
    let fresh7d = 0;

    for (const r of risks) {
      const desc = r.description.toLowerCase();
      if (r.name.toLowerCase().includes("bundle") || desc.includes("bundle")) {
        const pctMatch = desc.match(/([\d.]+)%/);
        const countMatch = desc.match(/(\d+)\s*wallet/);
        bundled = { pct: pctMatch ? parseFloat(pctMatch[1]!) : 0, count: countMatch ? parseInt(countMatch[1]!) : 0 };
      }
      if (r.name.toLowerCase().includes("snip") || desc.includes("snip")) {
        const pctMatch = desc.match(/([\d.]+)%/);
        const countMatch = desc.match(/(\d+)\s*wallet/);
        snipers = { pct: pctMatch ? parseFloat(pctMatch[1]!) : 0, count: countMatch ? parseInt(countMatch[1]!) : 0 };
      }
      if (desc.includes("dev") && desc.includes("sold")) devSold = true;
      if (desc.includes("dex") && desc.includes("paid")) dexPaid = true;
      if (desc.includes("fresh")) {
        const d1Match = desc.match(/([\d.]+)%\s*1d/i);
        const d7Match = desc.match(/([\d.]+)%\s*7d/i);
        if (d1Match) fresh1d = parseFloat(d1Match[1]!);
        if (d7Match) fresh7d = parseFloat(d7Match[1]!);
      }
    }

    return {
      topHolders,
      totalHolders: data.totalMarketHolders ?? 0,
      risks,
      score: data.score ?? 0,
      bundled,
      snipers,
      devSold,
      dexPaid,
      fresh1d,
      fresh7d,
    };
  } catch {
    return null;
  }
}
