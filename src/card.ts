import { createCanvas } from "@napi-rs/canvas";
import type { TokenInfo } from "./dexscreener.js";
import type { CallRecord } from "./db.js";

function fmt(num: number): string {
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(2)}K`;
  return `$${num.toFixed(2)}`;
}

function fmtPrice(num: number): string {
  if (num < 0.000001) return `$${num.toExponential(4)}`;
  if (num < 0.01) return `$${num.toFixed(8)}`;
  if (num < 1) return `$${num.toFixed(6)}`;
  return `$${num.toFixed(2)}`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

type Ctx2D = ReturnType<ReturnType<typeof createCanvas>["getContext"]>;

function drawBackground(ctx: Ctx2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#0a0a1a");
  bg.addColorStop(0.5, "#0f1628");
  bg.addColorStop(1, "#0a0e1a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Card container
  ctx.fillStyle = "rgba(22, 27, 45, 0.9)";
  ctx.strokeStyle = "#2a2f4a";
  ctx.lineWidth = 2;
  roundRect(ctx as any, 20, 20, w - 40, h - 40, 20);
  ctx.fill();
  ctx.stroke();

  // Top accent bar
  const accent = ctx.createLinearGradient(20, 20, w - 20, 20);
  accent.addColorStop(0, "#6366f1");
  accent.addColorStop(0.5, "#8b5cf6");
  accent.addColorStop(1, "#a78bfa");
  ctx.fillStyle = accent;
  roundRect(ctx as any, 21, 21, w - 42, 4, 0);
  ctx.fill();
}

function drawBranding(ctx: Ctx2D, w: number, h: number, botName: string): void {
  ctx.font = "bold 13px sans-serif";
  ctx.fillStyle = "#4a4f6a";
  const text = `@${botName}`;
  const tw = ctx.measureText(text).width;
  ctx.fillText(text, w - 40 - tw, h - 38);
}

export async function generateInfoCard(
  token: TokenInfo,
  senderName: string,
  ca: string,
  botName: string,
): Promise<Buffer> {
  const W = 1000;
  const H = 560;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // ── Deep purple background ─────────────────────────────────
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#08000f");
  bg.addColorStop(0.4, "#10001e");
  bg.addColorStop(0.7, "#0c0018");
  bg.addColorStop(1, "#06000b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // ── Grid pattern (subtle) ─────────────────────────────────
  ctx.strokeStyle = "rgba(139, 92, 246, 0.04)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 40) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 40) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
  }

  // ── Main card container ────────────────────────────────────
  ctx.fillStyle = "rgba(12, 6, 24, 0.85)";
  ctx.strokeStyle = "#2d1b69";
  ctx.lineWidth = 1.5;
  roundRect(ctx as any, 24, 24, W - 48, H - 48, 18);
  ctx.fill();
  ctx.stroke();

  // Top glow accent
  const topGlow = ctx.createLinearGradient(24, 24, W - 24, 24);
  topGlow.addColorStop(0, "#7c3aed");
  topGlow.addColorStop(0.5, "#a855f7");
  topGlow.addColorStop(1, "#7c3aed");
  ctx.fillStyle = topGlow;
  ctx.fillRect(25, 25, W - 50, 3);

  // ── Header: Logo + Bot name + LIVE indicator ───────────────
  // D circle logo
  ctx.fillStyle = "rgba(124, 58, 237, 0.25)";
  ctx.strokeStyle = "#8b5cf6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(60, 62, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = "bold 20px sans-serif";
  ctx.fillStyle = "#c4b5fd";
  ctx.fillText("D", 52, 69);

  ctx.font = "bold 18px sans-serif";
  ctx.fillStyle = "#e0d4fd";
  ctx.fillText(`@${botName}`, 90, 68);

  // LIVE pulse dot
  const liveX = W - 100;
  ctx.fillStyle = "#22c55e";
  ctx.shadowColor = "#22c55e";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(liveX, 62, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.font = "bold 14px sans-serif";
  ctx.fillStyle = "#22c55e";
  ctx.fillText("LIVE", liveX + 12, 67);

  // ── Separator ──────────────────────────────────────────────
  ctx.strokeStyle = "rgba(139, 92, 246, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(45, 90); ctx.lineTo(W - 45, 90);
  ctx.stroke();

  // ── Token name section ─────────────────────────────────────
  let y = 130;

  // Chain circle badge
  const chainLabel = token.chain === "solana" ? "SOL" : token.chain.slice(0, 3).toUpperCase();
  ctx.fillStyle = "rgba(124, 58, 237, 0.2)";
  ctx.strokeStyle = "#6d28d9";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(70, y - 5, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = "bold 11px sans-serif";
  ctx.fillStyle = "#c4b5fd";
  const clW = ctx.measureText(chainLabel).width;
  ctx.fillText(chainLabel, 70 - clW / 2, y - 1);

  // Token name + symbol
  ctx.font = "bold 36px sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(`$${token.symbol}`, 100, y + 5);
  const symW = ctx.measureText(`$${token.symbol}`).width;
  ctx.font = "400 20px sans-serif";
  ctx.fillStyle = "#8b8fa8";
  ctx.fillText(token.name.slice(0, 20), 100 + symW + 14, y + 3);

  // DEX + Age on right
  const dexCap = token.dex.charAt(0).toUpperCase() + token.dex.slice(1);
  const ageStr = fmtCardAge(token.ageMs);
  ctx.font = "500 16px sans-serif";
  ctx.fillStyle = "#6b5f9e";
  const rightInfo = `${dexCap} \u00b7 ${ageStr}`;
  const riW = ctx.measureText(rightInfo).width;
  ctx.fillText(rightInfo, W - 55 - riW, y + 3);

  // ── Big MC Section ──────────────────────────────────────────
  y += 60;

  // MC background glow
  const priceGlow = ctx.createRadialGradient(250, y - 5, 0, 250, y - 5, 180);
  priceGlow.addColorStop(0, "rgba(139, 92, 246, 0.08)");
  priceGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = priceGlow;
  ctx.fillRect(40, y - 35, 500, 55);

  ctx.font = "bold 44px sans-serif";
  ctx.fillStyle = "#ffffff";
  const mcStr = fmt(token.marketCap);
  ctx.fillText(mcStr, 50, y);

  // 24h change badge
  const priceW = ctx.measureText(mcStr).width;
  const isUp = token.priceChange24h >= 0;
  const changeStr = `${isUp ? "\u25b2" : "\u25bc"} ${Math.abs(token.priceChange24h).toFixed(1)}%`;
  ctx.font = "bold 18px sans-serif";
  const chW = ctx.measureText(changeStr).width + 28;
  const chX = 55 + priceW + 18;
  const chY = y - 30;

  ctx.fillStyle = isUp ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)";
  ctx.strokeStyle = isUp ? "rgba(34,197,94,0.5)" : "rgba(239,68,68,0.5)";
  ctx.lineWidth = 1;
  roundRect(ctx as any, chX, chY, chW, 32, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isUp ? "#4ade80" : "#f87171";
  ctx.fillText(changeStr, chX + 14, chY + 23);

  // ── Mini Timeframe Bars (right side) ───────────────────────
  const barX = 600;
  const barW = 320;
  y += 15;

  const timeframes = [
    { label: "5m", val: token.priceChange5m },
    { label: "1h", val: token.priceChange1h },
    { label: "6h", val: token.priceChange6h },
    { label: "24h", val: token.priceChange24h },
  ];

  for (const [i, tf] of timeframes.entries()) {
    const by = y + i * 28;
    const up = tf.val >= 0;
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = "#6b5f9e";
    ctx.fillText(tf.label.toUpperCase(), barX, by + 12);

    // Bar background
    ctx.fillStyle = "rgba(30, 20, 50, 0.6)";
    roundRect(ctx as any, barX + 40, by, barW - 120, 16, 4);
    ctx.fill();

    // Bar fill (proportional, capped at 100%)
    const pct = Math.min(Math.abs(tf.val) / 100, 1);
    const fillW = (barW - 120) * pct;
    if (fillW > 2) {
      ctx.fillStyle = up ? "rgba(34,197,94,0.5)" : "rgba(239,68,68,0.4)";
      roundRect(ctx as any, barX + 40, by, fillW, 16, 4);
      ctx.fill();
    }

    // Value
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = up ? "#4ade80" : "#f87171";
    const valStr = `${up ? "+" : ""}${tf.val.toFixed(1)}%`;
    const valW = ctx.measureText(valStr).width;
    ctx.fillText(valStr, barX + barW - valW, by + 12);
  }

  // ── Stats Section (horizontal layout) ──────────────────────
  y += 140;

  const stats = [
    { icon: "\ud83d\udcb0", label: "MC", value: fmt(token.marketCap), color: "#e0d4fd" },
    { icon: "\ud83d\udca7", label: "LP", value: fmt(token.liquidity), color: "#a78bfa" },
    { icon: "\ud83d\udcca", label: "VOL", value: fmt(token.volume24h), color: "#818cf8" },
  ];

  const statW = (W - 110 - 30) / 3;
  for (const [i, s] of stats.entries()) {
    const sx = 50 + i * (statW + 15);

    // Stat container
    ctx.fillStyle = "rgba(20, 12, 40, 0.7)";
    ctx.strokeStyle = "rgba(124, 58, 237, 0.2)";
    ctx.lineWidth = 1;
    roundRect(ctx as any, sx, y, statW, 75, 12);
    ctx.fill();
    ctx.stroke();

    // Left accent line
    const accentLine = ctx.createLinearGradient(sx, y, sx, y + 75);
    accentLine.addColorStop(0, "#7c3aed");
    accentLine.addColorStop(1, "rgba(124, 58, 237, 0.1)");
    ctx.fillStyle = accentLine;
    ctx.fillRect(sx + 1, y + 10, 3, 55);

    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = "#6b5f9e";
    ctx.fillText(`${s.icon} ${s.label}`, sx + 16, y + 28);

    ctx.font = "bold 24px sans-serif";
    ctx.fillStyle = s.color;
    ctx.fillText(s.value, sx + 16, y + 58);
  }

  // ── Buy/Sell activity (1H) ─────────────────────────────────
  y += 95;
  ctx.font = "bold 13px sans-serif";
  ctx.fillStyle = "#6b5f9e";
  ctx.fillText("1H ACTIVITY", 50, y);

  const totalTx = token.buys1h + token.sells1h;
  const buyRatio = totalTx > 0 ? token.buys1h / totalTx : 0.5;
  const actBarX = 160;
  const actBarW = W - 250;

  // Buy portion
  ctx.fillStyle = "rgba(34,197,94,0.35)";
  roundRect(ctx as any, actBarX, y - 14, actBarW * buyRatio, 18, 4);
  ctx.fill();

  // Sell portion
  ctx.fillStyle = "rgba(239,68,68,0.3)";
  roundRect(ctx as any, actBarX + actBarW * buyRatio, y - 14, actBarW * (1 - buyRatio), 18, 4);
  ctx.fill();

  // Labels
  ctx.font = "bold 12px sans-serif";
  ctx.fillStyle = "#4ade80";
  ctx.fillText(`B ${fmtCardNum(token.buys1h)}`, actBarX + 6, y - 1);
  ctx.fillStyle = "#f87171";
  const sellStr = `S ${fmtCardNum(token.sells1h)}`;
  const sellW = ctx.measureText(sellStr).width;
  ctx.fillText(sellStr, actBarX + actBarW - sellW - 6, y - 1);

  // ── Footer: Called by + CA ─────────────────────────────────
  y += 30;
  ctx.strokeStyle = "rgba(139, 92, 246, 0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(45, y - 5); ctx.lineTo(W - 45, y - 5);
  ctx.stroke();

  y += 20;
  ctx.font = "bold 16px sans-serif";
  ctx.fillStyle = "#c084fc";
  ctx.fillText(`\u26a1 ${senderName}`, 50, y);

  const atMc = `@ ${fmt(token.marketCap)}`;
  ctx.font = "500 16px sans-serif";
  ctx.fillStyle = "#6b5f9e";
  const nameW = ctx.measureText(`\u26a1 ${senderName}`).width;
  ctx.fillText(atMc, 50 + nameW + 10, y);

  // CA
  ctx.font = "13px monospace";
  ctx.fillStyle = "#3d3566";
  const shortCa = ca.length > 48 ? ca.slice(0, 22) + "..." + ca.slice(-10) : ca;
  const caW = ctx.measureText(shortCa).width;
  ctx.fillText(shortCa, W - 55 - caW, y);

  return Buffer.from(await canvas.encode("png"));
}

function fmtCardAge(ms: number): string {
  if (ms <= 0) return "new";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m old`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h old`;
  const days = Math.floor(hours / 24);
  return `${days}d old`;
}

function fmtCardNum(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return `${num}`;
}

export async function generatePnlCard(
  token: TokenInfo,
  call: CallRecord,
  botName: string,
): Promise<Buffer> {
  const W = 1000;
  const H = 520;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const multiplier = token.priceUsd / call.callPriceUsd;

  // ── Deep purple background ─────────────────────────────────
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0a0012");
  bg.addColorStop(0.3, "#110020");
  bg.addColorStop(0.6, "#0d001a");
  bg.addColorStop(1, "#08000e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // ── Candlestick silhouettes (background decoration) ────────
  ctx.globalAlpha = 0.12;
  const candleColors = ["#7c3aed", "#a855f7", "#6d28d9"];
  const candleData = [
    { x: 520, h: 160, body: 80 }, { x: 555, h: 200, body: 60 },
    { x: 590, h: 140, body: 90 }, { x: 625, h: 220, body: 70 },
    { x: 660, h: 180, body: 100 }, { x: 695, h: 240, body: 50 },
    { x: 730, h: 160, body: 110 }, { x: 765, h: 200, body: 80 },
    { x: 800, h: 260, body: 60 }, { x: 835, h: 190, body: 90 },
    { x: 870, h: 230, body: 70 }, { x: 905, h: 170, body: 100 },
    { x: 940, h: 210, body: 85 },
  ];
  for (const [i, c] of candleData.entries()) {
    const baseY = H - 60 - c.h;
    ctx.fillStyle = candleColors[i % candleColors.length]!;
    // Wick
    ctx.fillRect(c.x + 8, baseY, 4, c.h);
    // Body
    ctx.fillRect(c.x, baseY + (c.h - c.body) / 2, 20, c.body);
  }
  ctx.globalAlpha = 1.0;

  // ── Circuit line decorations ───────────────────────────────
  ctx.strokeStyle = "rgba(139, 92, 246, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 380);
  ctx.lineTo(200, 380);
  ctx.lineTo(230, 350);
  ctx.lineTo(400, 350);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 420);
  ctx.lineTo(150, 420);
  ctx.lineTo(170, 400);
  ctx.lineTo(350, 400);
  ctx.stroke();

  // ── Subtle purple glow in center ───────────────────────────
  const glow = ctx.createRadialGradient(W / 2, H / 2 - 20, 0, W / 2, H / 2 - 20, 300);
  glow.addColorStop(0, "rgba(139, 92, 246, 0.08)");
  glow.addColorStop(0.5, "rgba(88, 28, 205, 0.04)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // ── @DrovynBot branding (top-left) ─────────────────────────
  // Logo circle
  ctx.fillStyle = "rgba(139, 92, 246, 0.3)";
  ctx.strokeStyle = "#8b5cf6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(50, 45, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = "bold 22px sans-serif";
  ctx.fillStyle = "#c4b5fd";
  ctx.fillText("D", 41, 53);

  ctx.font = "bold 20px sans-serif";
  ctx.fillStyle = "#e0d4fd";
  ctx.fillText(`@${botName}`, 82, 52);

  // ── TOKEN @ callMC (top-right area) ────────────────────────
  const callMcStr = fmtMc(call.callPriceUsd * (token.marketCap / token.priceUsd));
  // Actually let's use the call-time marketcap estimate
  const callMc = call.callPriceUsd > 0 ? (token.marketCap / multiplier) : 0;

  ctx.font = "bold 48px sans-serif";
  ctx.fillStyle = "#ffffff";
  const headerText = `${token.symbol.toUpperCase()} @ ${fmtMc(callMc)}`;
  const headerW = ctx.measureText(headerText).width;
  ctx.fillText(headerText, W - headerW - 50, 110);

  // Time since call
  const timeSince = getTimeSince(call.calledAt);
  ctx.font = "500 20px sans-serif";
  ctx.fillStyle = "#a78bfa";
  ctx.fillText(timeSince, W - ctx.measureText(timeSince).width - 50, 145);

  // Username
  ctx.font = "500 20px sans-serif";
  ctx.fillStyle = "#c4b5fd";
  const nameStr = call.senderName;
  ctx.fillText(nameStr, W - ctx.measureText(nameStr).width - 50, 175);

  // ── BIG MULTIPLIER (center) ────────────────────────────────
  const multStr = multiplier >= 1000
    ? `${Math.floor(multiplier)}X`
    : multiplier >= 100
      ? `${Math.floor(multiplier)}X`
      : multiplier >= 10
        ? `${multiplier.toFixed(1)}X`
        : `${multiplier.toFixed(2)}X`;

  // Multiple glow layers for neon effect
  ctx.font = "bold 130px sans-serif";
  const multW = ctx.measureText(multStr).width;
  const multX = (W - multW) / 2 + 80;
  const multY = 340;

  // Outer glow
  ctx.shadowColor = "#8b5cf6";
  ctx.shadowBlur = 60;
  ctx.fillStyle = "rgba(139, 92, 246, 0.3)";
  ctx.fillText(multStr, multX, multY);

  // Mid glow
  ctx.shadowBlur = 30;
  ctx.fillStyle = "rgba(168, 132, 252, 0.6)";
  ctx.fillText(multStr, multX, multY);

  // Core text
  ctx.shadowBlur = 15;
  ctx.shadowColor = "#a78bfa";
  const textGrad = ctx.createLinearGradient(multX, multY - 100, multX, multY);
  textGrad.addColorStop(0, "#e0d4fd");
  textGrad.addColorStop(0.5, "#c084fc");
  textGrad.addColorStop(1, "#a855f7");
  ctx.fillStyle = textGrad;
  ctx.fillText(multStr, multX, multY);
  ctx.shadowBlur = 0;

  // ── Reached currentMC (below multiplier) ───────────────────
  const reachedStr = `Reached ${fmtMc(token.marketCap)}`;
  ctx.font = "bold 38px sans-serif";
  ctx.fillStyle = "#c4b5fd";
  const reachedW = ctx.measureText(reachedStr).width;
  ctx.fillText(reachedStr, W - reachedW - 50, 430);

  // ── Bottom-left: chart icon badge ──────────────────────────
  ctx.fillStyle = "rgba(139, 92, 246, 0.2)";
  ctx.strokeStyle = "#7c3aed";
  ctx.lineWidth = 1.5;
  roundRect(ctx as any, 30, H - 65, 170, 38, 10);
  ctx.fill();
  ctx.stroke();

  // Mini chart icon
  ctx.strokeStyle = "#a78bfa";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(45, H - 38);
  ctx.lineTo(60, H - 52);
  ctx.lineTo(75, H - 44);
  ctx.lineTo(90, H - 56);
  ctx.stroke();

  ctx.font = "bold 14px sans-serif";
  ctx.fillStyle = "#c4b5fd";
  ctx.fillText("DROVYN PNL", 100, H - 40);

  return Buffer.from(await canvas.encode("png"));
}

function fmtMc(num: number): string {
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return `${num.toFixed(0)}`;
}

function getTimeSince(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

