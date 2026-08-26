import { createCanvas } from "@napi-rs/canvas";
import type { TokenInfo } from "./dexscreener.js";
import type { RugCheckReport } from "./rugcheck.js";

function fmt(num: number): string {
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  return `$${num.toFixed(2)}`;
}

function fmtPrice(num: number): string {
  if (num === 0) return "$0";
  if (num < 0.000001) {
    const s = num.toFixed(12).replace(/0+$/, "");
    const match = s.match(/^0\.(0+)/);
    if (match) {
      const zeros = match[1]!.length;
      const sig = s.replace(/^0\.0+/, "").slice(0, 4);
      return `$0.0\u2084${sig}`;
    }
    return `$${num.toExponential(3)}`;
  }
  if (num < 0.01) return `$${num.toFixed(6)}`;
  if (num < 1) return `$${num.toFixed(4)}`;
  return `$${num.toFixed(2)}`;
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return `${n}`;
}

function fmtAge(ms: number): string {
  if (ms <= 0) return "new";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m old`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h old`;
  const days = Math.floor(hours / 24);
  return `${days}d old`;
}

function pctStr(n: number): string {
  return n >= 0 ? `+${n.toFixed(1)}%` : `${n.toFixed(1)}%`;
}

type Ctx = ReturnType<ReturnType<typeof createCanvas>["getContext"]>;

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSep(ctx: Ctx, y: number, w: number): void {
  ctx.strokeStyle = "rgba(139, 92, 246, 0.2)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(50, y); ctx.lineTo(w - 50, y);
  ctx.stroke();
}

function sectionHeader(ctx: Ctx, text: string, y: number): number {
  ctx.font = "bold 16px sans-serif";
  const grad = ctx.createLinearGradient(50, y, 300, y);
  grad.addColorStop(0, "#c084fc");
  grad.addColorStop(1, "#a855f7");
  ctx.fillStyle = grad;
  ctx.fillText(text, 50, y);
  return y + 28;
}

function statRow(ctx: Ctx, icon: string, label: string, value: string, valueColor: string, y: number, extra?: string): number {
  ctx.font = "500 15px sans-serif";
  ctx.fillStyle = "#6b5f9e";
  ctx.fillText(`${icon} ${label}`, 55, y);

  ctx.font = "bold 16px sans-serif";
  ctx.fillStyle = valueColor;
  ctx.fillText(value, 220, y);

  if (extra) {
    const valW = ctx.measureText(value).width;
    ctx.font = "500 13px sans-serif";
    ctx.fillStyle = "#5a5480";
    ctx.fillText(extra, 220 + valW + 10, y);
  }

  return y + 26;
}

export interface ScanCardData {
  token: TokenInfo;
  rug: RugCheckReport | null;
  senderName: string;
  ca: string;
  botName: string;
  callMc?: number;
}

export async function generateScanCard(data: ScanCardData): Promise<Buffer> {
  const { token: t, rug, senderName, ca, botName } = data;
  const W = 800;

  // Pre-calculate height
  let totalH = 100;  // header
  totalH += 30;      // token name
  totalH += 25;      // chain/age
  totalH += 25;      // separator
  totalH += 25;      // MARKET PULSE header
  totalH += 26 * 4;  // price, mc, vol, liq
  totalH += 35;      // 1H flow
  totalH += 30;      // buys/sells bar
  totalH += 25;      // separator

  if (rug) {
    totalH += 25;    // HOLDER INTEL header
    totalH += 26 * 4; // fresh, top10, total, top holders
    totalH += 25;    // separator
    totalH += 25;    // RISK SCAN header
    totalH += 26 * 4; // bundled, snipers, dev, dex
    totalH += 25;    // separator
  }

  totalH += 25;      // CALL TRACKER header
  totalH += 26 * 3;  // caller info
  totalH += 25;      // separator
  totalH += 30;      // CA
  totalH += 30;      // footer
  totalH += 30;      // padding

  const H = Math.max(totalH, 600);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // ── Background ──────────────────────────────────────────────
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#08000f");
  bg.addColorStop(0.3, "#0e001c");
  bg.addColorStop(0.6, "#0b0016");
  bg.addColorStop(1, "#06000b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Grid
  ctx.strokeStyle = "rgba(139, 92, 246, 0.03)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 40) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
  for (let gy = 0; gy < H; gy += 40) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

  // Card frame
  ctx.fillStyle = "rgba(10, 5, 20, 0.7)";
  ctx.strokeStyle = "#2d1b69";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 20, 20, W - 40, H - 40, 16);
  ctx.fill();
  ctx.stroke();

  // Top accent
  const topGlow = ctx.createLinearGradient(20, 20, W - 20, 20);
  topGlow.addColorStop(0, "#7c3aed");
  topGlow.addColorStop(0.5, "#a855f7");
  topGlow.addColorStop(1, "#7c3aed");
  ctx.fillStyle = topGlow;
  ctx.fillRect(21, 21, W - 42, 3);

  let y = 55;

  // ── Header ──────────────────────────────────────────────────
  // D logo
  ctx.fillStyle = "rgba(124, 58, 237, 0.25)";
  ctx.strokeStyle = "#8b5cf6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(55, y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = "bold 16px sans-serif";
  ctx.fillStyle = "#c4b5fd";
  ctx.fillText("D", 49, y + 5);

  ctx.font = "bold 14px sans-serif";
  ctx.fillStyle = "#a78bfa";
  ctx.fillText("DROVYN", 80, y - 3);
  ctx.fillStyle = "#6b5f9e";
  ctx.fillText("//", 142, y - 3);
  ctx.fillStyle = "#e0d4fd";
  ctx.fillText("LIVE SCAN", 160, y - 3);

  // LIVE dot
  ctx.fillStyle = "#22c55e";
  ctx.shadowColor = "#22c55e";
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.arc(W - 80, y - 3, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.font = "bold 12px sans-serif";
  ctx.fillStyle = "#22c55e";
  ctx.fillText("LIVE", W - 70, y + 1);

  y += 40;

  // ── Token Name ──────────────────────────────────────────────
  ctx.font = "bold 26px sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(`$${t.symbol}`, 50, y);
  const symW = ctx.measureText(`$${t.symbol}`).width;
  ctx.font = "400 18px sans-serif";
  ctx.fillStyle = "#8b8fa8";
  ctx.fillText(t.name.slice(0, 24), 50 + symW + 12, y);

  y += 26;
  const chain = t.chain === "solana" ? "SOL" : t.chain.toUpperCase().slice(0, 4);
  const dexCap = t.dex.charAt(0).toUpperCase() + t.dex.slice(1);
  ctx.font = "500 14px sans-serif";
  ctx.fillStyle = "#6b5f9e";
  ctx.fillText(`${chain} · ${dexCap} · ${fmtAge(t.ageMs)}`, 50, y);

  y += 22;
  drawSep(ctx, y, W);
  y += 22;

  // ── MARKET PULSE ────────────────────────────────────────────
  y = sectionHeader(ctx, "MARKET PULSE", y);

  const isUp24 = t.priceChange24h >= 0;
  y = statRow(ctx, "💵", "Price", fmtPrice(t.priceUsd), "#ffffff", y, pctStr(t.priceChange24h));
  y = statRow(ctx, "💎", "Market Cap", fmt(t.marketCap), "#e0d4fd", y);
  y = statRow(ctx, "📊", "Volume", fmt(t.volume24h), "#a78bfa", y);
  y = statRow(ctx, "💧", "Liquidity", fmt(t.liquidity), "#818cf8", y);

  // Supply estimate
  const supply = t.priceUsd > 0 ? t.marketCap / t.priceUsd : 0;
  if (supply > 0) {
    y = statRow(ctx, "🪙", "Supply", `${fmtNum(supply)}`, "#6b5f9e", y);
  }

  y += 8;

  // 1H Flow bar
  ctx.font = "bold 15px sans-serif";
  ctx.fillStyle = "#c084fc";
  ctx.fillText("1H FLOW", 55, y);
  ctx.fillStyle = isUp24 ? "#4ade80" : "#f87171";
  ctx.fillText(pctStr(t.priceChange1h), 145, y);
  y += 22;

  const totalTx = t.buys1h + t.sells1h;
  const buyRatio = totalTx > 0 ? t.buys1h / totalTx : 0.5;
  const barX = 55;
  const barW = W - 110;

  // Buy bar
  ctx.fillStyle = "rgba(34,197,94,0.4)";
  roundRect(ctx, barX, y - 10, barW * buyRatio, 18, 4);
  ctx.fill();
  // Sell bar
  ctx.fillStyle = "rgba(239,68,68,0.35)";
  roundRect(ctx, barX + barW * buyRatio, y - 10, barW * (1 - buyRatio), 18, 4);
  ctx.fill();

  ctx.font = "bold 11px sans-serif";
  ctx.fillStyle = "#4ade80";
  ctx.fillText(`B ${fmtNum(t.buys1h)}`, barX + 6, y + 3);
  ctx.fillStyle = "#f87171";
  const sellStr = `S ${fmtNum(t.sells1h)}`;
  ctx.fillText(sellStr, barX + barW - ctx.measureText(sellStr).width - 6, y + 3);

  y += 22;
  drawSep(ctx, y, W);
  y += 22;

  // ── HOLDER INTEL (if RugCheck data available) ───────────────
  if (rug) {
    y = sectionHeader(ctx, "HOLDER INTEL", y);

    if (rug.fresh1d > 0 || rug.fresh7d > 0) {
      y = statRow(ctx, "🆕", "Fresh", `${rug.fresh1d.toFixed(0)}% 1D · ${rug.fresh7d.toFixed(0)}% 7D`, "#e0d4fd", y);
    }

    const top10pct = rug.topHolders.slice(0, 10).reduce((s, h) => s + h.pct, 0);
    y = statRow(ctx, "🏆", "Top 10", `${top10pct.toFixed(0)}%`, "#e0d4fd", y, `· ${fmtNum(rug.totalHolders)} total`);

    // Top holder percentages
    if (rug.topHolders.length >= 5) {
      ctx.font = "500 13px sans-serif";
      ctx.fillStyle = "#5a5480";
      const top5 = rug.topHolders.slice(0, 5).map((h) => h.pct.toFixed(1)).join(" · ");
      ctx.fillText(`Top 5: ${top5}`, 75, y);
      y += 22;
    }

    y += 4;
    drawSep(ctx, y, W);
    y += 22;

    // ── RISK SCAN ─────────────────────────────────────────────
    y = sectionHeader(ctx, "RISK SCAN", y);

    // Bundled
    const bundleEmoji = rug.bundled && rug.bundled.pct > 10 ? "🟠" : "🟢";
    y = statRow(ctx, bundleEmoji, "Bundled", `${rug.bundled?.pct.toFixed(1) ?? 0}%`, "#e0d4fd", y,
      rug.bundled?.count ? `· ${rug.bundled.count} wallets` : "");

    // Snipers
    const snipeEmoji = rug.snipers && rug.snipers.pct > 5 ? "🟠" : "🟢";
    y = statRow(ctx, snipeEmoji, "Snipers", `${rug.snipers?.pct.toFixed(1) ?? 0}%`, "#e0d4fd", y,
      rug.snipers?.count ? `· ${rug.snipers.count} wallets` : "");

    y = statRow(ctx, rug.devSold ? "🔴" : "🟢", "Dev", rug.devSold ? "Sold" : "Holding", rug.devSold ? "#f87171" : "#4ade80", y);
    y = statRow(ctx, rug.dexPaid ? "🟢" : "🟠", "DEX Paid", rug.dexPaid ? "Yes" : "No", rug.dexPaid ? "#4ade80" : "#fbbf24", y);

    y += 4;
    drawSep(ctx, y, W);
    y += 22;
  }

  // ── CALL TRACKER ────────────────────────────────────────────
  y = sectionHeader(ctx, "CALL TRACKER", y);

  ctx.font = "bold 16px sans-serif";
  ctx.fillStyle = "#c084fc";
  ctx.fillText(`⚡ ${senderName}`, 55, y);
  y += 24;

  ctx.font = "500 14px sans-serif";
  ctx.fillStyle = "#6b5f9e";
  ctx.fillText("Entry", 55, y);
  ctx.font = "bold 14px sans-serif";
  ctx.fillStyle = "#e0d4fd";
  ctx.fillText(fmt(t.marketCap), 120, y);
  y += 22;

  drawSep(ctx, y, W);
  y += 22;

  // ── CA ──────────────────────────────────────────────────────
  ctx.font = "bold 13px sans-serif";
  ctx.fillStyle = "#6b5f9e";
  ctx.fillText("CA", 50, y);
  y += 20;
  ctx.font = "13px monospace";
  ctx.fillStyle = "#5a5480";
  const displayCa = ca.length > 60 ? ca.slice(0, 28) + "..." + ca.slice(-12) : ca;
  ctx.fillText(displayCa, 50, y);
  y += 25;

  // ── Footer ──────────────────────────────────────────────────
  ctx.font = "italic 12px sans-serif";
  ctx.fillStyle = "#3d3566";
  ctx.fillText(`One CA. Every group. Powered by @${botName}`, 50, y);

  return Buffer.from(await canvas.encode("png"));
}
