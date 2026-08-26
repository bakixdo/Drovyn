import { Bot, GrammyError, InlineKeyboard, InputFile } from "grammy";
import { join } from "node:path";
import { detectContractAddress } from "./address.js";
import { loadConfig } from "./config.js";
import { DedupeWindow } from "./dedupe.js";
import { fetchToken } from "./dexscreener.js";
import { generatePnlCard } from "./card.js";
import { generateScanCard } from "./scan_card.js";
import { fetchRugCheck } from "./rugcheck.js";
import type { TokenInfo } from "./dexscreener.js";
import * as db from "./db.js";

const BANNER_PATH = join(process.cwd(), "assets", "banner.png");

const config = loadConfig();
const bot = new Bot(config.botToken);
const dedupe = new DedupeWindow(config.dedupeWindowMs);

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

interface DeliveryResult {
  target: db.GroupInfo;
  ok: boolean;
  error?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function broadcastPhoto(
  userId: number,
  photo: Buffer,
  caption: string,
  excludeChatId?: number,
): Promise<DeliveryResult[]> {
  const groups = db.getGroups(userId).filter((g) => g.chatId !== excludeChatId);
  const results: DeliveryResult[] = [];

  for (const [index, group] of groups.entries()) {
    try {
      await bot.api.sendPhoto(group.chatId, new InputFile(photo, "call.png"), {
        caption,
        parse_mode: "HTML",
      });
      results.push({ target: group, ok: true });
    } catch (error) {
      const errMsg =
        error instanceof GrammyError
          ? error.description.slice(0, 180)
          : String(error).slice(0, 180);
      results.push({ target: group, ok: false, error: errMsg });
    }

    if (index < groups.length - 1) {
      await sleep(config.sendDelayMs);
    }
  }

  return results;
}

async function broadcastText(
  userId: number,
  message: string,
  excludeChatId?: number,
): Promise<DeliveryResult[]> {
  const groups = db.getGroups(userId).filter((g) => g.chatId !== excludeChatId);
  const results: DeliveryResult[] = [];

  for (const [index, group] of groups.entries()) {
    try {
      await bot.api.sendMessage(group.chatId, message, {
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      });
      results.push({ target: group, ok: true });
    } catch (error) {
      const errMsg =
        error instanceof GrammyError
          ? error.description.slice(0, 180)
          : String(error).slice(0, 180);
      results.push({ target: group, ok: false, error: errMsg });
    }

    if (index < groups.length - 1) {
      await sleep(config.sendDelayMs);
    }
  }

  return results;
}

function resultReport(results: DeliveryResult[]): string {
  const sent = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);
  const lines = [`Sent to ${sent.length}/${results.length} groups.`];

  if (failed.length > 0) {
    lines.push("", "Failed:");
    for (const r of failed) lines.push(`• ${r.target.title}: ${r.error ?? "Unknown error"}`);
  }

  return lines.join("\n");
}

function getSenderName(from: { first_name: string; last_name?: string }): string {
  return from.first_name + (from.last_name ? " " + from.last_name : "");
}

// ── Group auto-linking ───────────────────────────────────────────────────────

bot.on("my_chat_member", async (ctx) => {
  const chat = ctx.chat;
  const actor = ctx.from;
  if (chat.type !== "group" && chat.type !== "supergroup") return;

  const oldStatus = ctx.myChatMember.old_chat_member.status;
  const newStatus = ctx.myChatMember.new_chat_member.status;

  const wasAdded =
    (oldStatus === "left" || oldStatus === "kicked") &&
    (newStatus === "member" || newStatus === "administrator");

  const wasRemoved = newStatus === "left" || newStatus === "kicked";

  if (wasAdded) {
    db.ensureUser(actor.id);
    const added = db.addGroup(actor.id, chat.id, chat.title ?? "Untitled");
    if (added) {
      await bot.api
        .sendMessage(
          actor.id,
          `✅ Linked group "${chat.title ?? "Untitled"}" to your account.\n\nSend me a CA here and I'll post it there.`,
        )
        .catch(() => {});
    }
  } else if (wasRemoved) {
    const allUsers = db.getAllUsers();
    for (const user of allUsers) {
      db.removeGroup(user.userId, chat.id);
    }
  }
});

// ── Commands ─────────────────────────────────────────────────────────────────

bot.command("start", async (ctx) => {
  if (ctx.chat.type !== "private") return;
  db.ensureUser(ctx.from!.id);

  const caption =
    `<b>Welcome to Drovyn Bot</b> ⚡\n` +
    `\n` +
    `One CA. Every Group.\n` +
    `\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `\n` +
    `<b>🔧 Setup</b>\n` +
    `1. Add me to your groups\n` +
    `2. Send me a CA here\n` +
    `3. I'll broadcast a token card to all your groups\n` +
    `\n` +
    `<b>📋 Commands</b>\n` +
    `/mygroups — Your linked groups\n` +
    `/removegroup — Remove a group\n` +
    `/pnl &lt;CA&gt; — Flex your call performance\n` +
    `/help — Usage guide\n` +
    `\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>Send a CA to get started</i> 🚀`;

  await ctx.replyWithPhoto(new InputFile(BANNER_PATH), {
    caption,
    parse_mode: "HTML",
  });
});

bot.command("help", async (ctx) => {
  if (ctx.chat.type !== "private") return;

  await ctx.reply(
    `*How to use CA Broadcaster:*\n\n` +
      `*1\\.* Add me to your target groups\n` +
      `*2\\.* Send me a contract address here\n` +
      `*3\\.* I'll broadcast a token info card to all your groups\n\n` +
      `*PNL Flex:*\n` +
      `After you've called a token, use /pnl \\<CA\\> to broadcast a flex card showing your multiplier \\(10x, 20x, etc\\.\\)\\.\n\n` +
      `I accept EVM \\(0x\\.\\.\\.\\) and Solana\\-style addresses\\.`,
    { parse_mode: "MarkdownV2" },
  );
});

bot.command("mygroups", async (ctx) => {
  if (ctx.chat.type !== "private") return;

  const groups = db.getGroups(ctx.from!.id);
  if (groups.length === 0) {
    await ctx.reply("You haven't added me to any groups yet.\n\nAdd me to a group and I'll automatically link it to your account.");
    return;
  }

  const list = groups.map((g, i) => `${i + 1}. ${g.title}`).join("\n");
  await ctx.reply(`Your groups (${groups.length}):\n\n${list}`);
});

bot.command("removegroup", async (ctx) => {
  if (ctx.chat.type !== "private") return;

  const groups = db.getGroups(ctx.from!.id);
  if (groups.length === 0) {
    await ctx.reply("You have no linked groups to remove.");
    return;
  }

  const keyboard = new InlineKeyboard();
  for (const g of groups) {
    keyboard.text(`❌ ${g.title}`, `rm:${g.chatId}`).row();
  }

  await ctx.reply("Tap a group to remove it:", { reply_markup: keyboard });
});

// ── /stats command (admin only) ─────────────────────────────────────────────

bot.command("stats", async (ctx) => {
  if (ctx.chat.type !== "private") return;
  const adminId = Number(process.env.ADMIN_ID ?? "0");
  if (adminId && ctx.from!.id !== adminId) return;

  const allUsers = db.getAllUsers();
  const totalUsers = allUsers.length;
  const totalGroups = new Set(allUsers.flatMap((u) => u.groups.map((g) => g.chatId))).size;
  const totalLinkedGroups = allUsers.reduce((s, u) => s + u.groups.length, 0);

  const dbData = JSON.parse(
    (await import("node:fs")).readFileSync(
      (await import("node:path")).join(process.cwd(), "data", "users.json"),
      "utf-8",
    ),
  ) as { calls?: unknown[] };
  const totalCalls = dbData.calls?.length ?? 0;

  const lines = [
    `🟣 <b>DROVYN STATS</b>`,
    ``,
    `👥 Users: <b>${totalUsers}</b>`,
    `💬 Groups: <b>${totalGroups}</b> unique (${totalLinkedGroups} linked)`,
    `📡 Total calls: <b>${totalCalls}</b>`,
  ];

  // Top users by group count
  const sorted = [...allUsers].sort((a, b) => b.groups.length - a.groups.length).slice(0, 5);
  if (sorted.length > 0) {
    lines.push(``, `🏆 <b>Top Users (by groups)</b>`);
    for (const [i, u] of sorted.entries()) {
      lines.push(`${i + 1}. <code>${u.userId}</code> — ${u.groups.length} groups`);
    }
  }

  await ctx.reply(lines.join("\n"), { parse_mode: "HTML" });
});

// ── /pnl command ─────────────────────────────────────────────────────────────

bot.command("pnl", async (ctx) => {
  if (ctx.chat.type !== "private") return;
  const userId = ctx.from!.id;
  const ca = ctx.match?.trim();

  if (!ca) {
    await ctx.reply("Usage: /pnl <CA>\n\nExample: /pnl 2M7nsQPaUH4iCLxwoRkAmaBN7yqnbAm1hw139pXqpump");
    return;
  }

  const call = db.getCall(userId, ca);
  if (!call) {
    await ctx.reply("❌ You haven't called this CA yet.\n\nSend the CA first to track it, then use /pnl to flex later.");
    return;
  }

  const groups = db.getGroups(userId);
  if (groups.length === 0) {
    await ctx.reply("You don't have any groups set up yet.\n\nAdd me to a group first.");
    return;
  }

  await ctx.reply("⏳ Generating PNL card...");

  try {
    const token = await fetchToken(ca);
    if (!token) {
      await ctx.reply("❌ Token not found on DexScreener.");
      return;
    }

    const botInfo = await bot.api.getMe();
    const card = await generatePnlCard(token, call, botInfo.username ?? "DrovynBot");
    const multiplier = token.priceUsd / call.callPriceUsd;
    const multStr = multiplier >= 100 ? `${Math.floor(multiplier)}x` : `${multiplier.toFixed(2)}x`;

    const caption =
      `🏆 <b>${call.senderName}'s Call — ${multStr}</b>\n` +
      `\n` +
      `🪙 <b>$${escapeHtml(token.symbol)}</b> (${escapeHtml(token.name)})\n` +
      `📍 Called at ${fmtPrice(call.callPriceUsd)} → Now ${fmtPrice(token.priceUsd)}\n` +
      `\n` +
      `<code>${ca}</code>`;

    const results = await broadcastPhoto(userId, card, caption);
    await ctx.reply(resultReport(results));
  } catch (error) {
    console.error("PNL card error:", error);
    await ctx.reply(`⚠️ Error: ${error instanceof Error ? error.message : "Failed to generate card"}`);
  }
});

function fmtPrice(num: number): string {
  if (num < 0.000001) return `$${num.toExponential(4)}`;
  if (num < 0.01) return `$${num.toFixed(8)}`;
  if (num < 1) return `$${num.toFixed(6)}`;
  return `$${num.toFixed(2)}`;
}

// ── Callback: remove group ───────────────────────────────────────────────────

bot.on("callback_query:data", async (ctx) => {
  const data = ctx.callbackQuery.data;
  if (!data.startsWith("rm:")) return;

  const chatId = Number(data.slice(3));
  if (Number.isNaN(chatId)) return;

  const removed = db.removeGroup(ctx.from.id, chatId);
  await ctx.answerCallbackQuery(removed ? "Group removed." : "Group not found.");

  const groups = db.getGroups(ctx.from.id);
  if (groups.length === 0) {
    await ctx.editMessageText("All groups removed. Add me to new groups to get started again.");
  } else {
    const keyboard = new InlineKeyboard();
    for (const g of groups) {
      keyboard.text(`❌ ${g.title}`, `rm:${g.chatId}`).row();
    }
    await ctx.editMessageText("Tap a group to remove it:", { reply_markup: keyboard });
  }
});

// ── CA broadcasting (with token info card) ───────────────────────────────────

bot.on("message:text", async (ctx) => {
  const isPrivate = ctx.chat.type === "private";
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isPrivate && !isGroup) return;

  const message = ctx.message.text.trim();
  if (!message || message.startsWith("/")) return;

  const userId = ctx.from!.id;
  const senderName = getSenderName(ctx.from!);

  // For group messages: only process if user has the bot set up AND this is one of their groups
  if (isGroup) {
    const user = db.getUser(userId);
    if (!user) return; // user never started the bot
    const groups = db.getGroups(userId);
    if (!groups.some((g) => g.chatId === ctx.chat.id)) return; // bot not linked by this user in this group
  }

  db.ensureUser(userId);
  const detected = detectContractAddress(message);

  // In groups, only react to actual CAs (not random text)
  if (!detected) {
    if (isPrivate && config.broadcastMode === "address_only") {
      await ctx.reply("⚠️ Not sent: I couldn't find a valid EVM or Solana contract address.");
    }
    return;
  }

  const groups = db.getGroups(userId);
  // excludeChatId: if sent from a group, don't re-send to that same group
  const excludeChatId = isGroup ? ctx.chat.id : undefined;
  const targetCount = groups.filter((g) => g.chatId !== excludeChatId).length;

  if (targetCount === 0) {
    if (isPrivate) {
      await ctx.reply("You don't have any groups set up yet.\n\nAdd me to a group first, then send your CA.");
    }
    return;
  }

  if (!dedupe.accept(userId, message)) {
    if (isPrivate) {
      await ctx.reply("⏳ Duplicate ignored. Send again after the short safety window if intentional.");
    }
    return;
  }

  const ca = detected.address;

  // Try to fetch token data
  try {
    const token = await fetchToken(ca);

    if (token) {
      // Save the call for later /pnl
      db.saveCall({
        ca,
        userId,
        senderName,
        callPriceUsd: token.priceUsd,
        calledAt: new Date().toISOString(),
        chain: token.chain,
        tokenSymbol: token.symbol,
        tokenName: token.name,
      });

      // Fetch RugCheck for Solana tokens
      const rug = token.chain === "solana" ? await fetchRugCheck(ca).catch(() => null) : null;

      // Generate compact purple card image
      const botInfo = await bot.api.getMe();
      const { generateInfoCard } = await import("./card.js");
      const card = await generateInfoCard(token, senderName, ca, botInfo.username ?? "DrovynBot");

      // Build scan text
      const scanText = buildScanText(token, rug, ca, userId, senderName, botInfo.username ?? "DrovynBot");

      // Broadcast image + scan text to all groups
      const results = await broadcastScan(userId, card, scanText, excludeChatId);
      if (isPrivate) await ctx.reply(resultReport(results));
      return;
    }
  } catch (error) {
    console.error("DexScreener error, falling back to text:", error);
  }

  // Fallback: text-only broadcast
  const fallbackMsg =
    `${message}\n\n📢 Shared by <a href="tg://user?id=${userId}">${escapeHtml(senderName)}</a>`;
  const results = await broadcastText(userId, fallbackMsg, excludeChatId);
  if (isPrivate) await ctx.reply(resultReport(results));
});

// ── Scan broadcast (image + text) ────────────────────────────────────────────

async function broadcastScan(
  userId: number,
  photo: Buffer,
  scanText: string,
  excludeChatId?: number,
): Promise<DeliveryResult[]> {
  const groups = db.getGroups(userId).filter((g) => g.chatId !== excludeChatId);
  const results: DeliveryResult[] = [];

  for (const [index, group] of groups.entries()) {
    try {
      // Send image first
      await bot.api.sendPhoto(group.chatId, new InputFile(photo, "call.png"));
      // Then send the scan text
      await bot.api.sendMessage(group.chatId, scanText, {
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      });
      results.push({ target: group, ok: true });
    } catch (error) {
      const errMsg =
        error instanceof GrammyError
          ? error.description.slice(0, 180)
          : String(error).slice(0, 180);
      results.push({ target: group, ok: false, error: errMsg });
    }

    if (index < groups.length - 1) {
      await sleep(config.sendDelayMs);
    }
  }

  return results;
}

// ── Scan text formatter ──────────────────────────────────────────────────────

function buildScanText(
  t: TokenInfo,
  rug: import("./rugcheck.js").RugCheckReport | null,
  ca: string,
  userId: number,
  senderName: string,
  botName: string,
): string {
  const chain = t.chain === "solana" ? "#SOL" : t.chain === "ethereum" ? "#ETH" : `#${t.chain.toUpperCase()}`;
  const dexCap = capitalise(t.dex);
  const age = fmtAge(t.ageMs);
  const pct = (n: number) => n >= 0 ? `+${n.toFixed(1)}%` : `${n.toFixed(1)}%`;

  // Supply estimate
  const supply = t.priceUsd > 0 ? t.marketCap / t.priceUsd : 0;
  const supplyStr = supply > 0 ? fmtNum(supply) : "—";

  const lines: string[] = [];

  // Header
  lines.push(`🟣 <b>DROVYN // LIVE SCAN</b>`);
  lines.push(``);
  lines.push(`🪙 <b>${escapeHtml(t.name)}</b>`);
  lines.push(`<b>$${escapeHtml(t.symbol)}</b> · <code>${chain.replace("#", "")}</code>`);
  lines.push(``);
  lines.push(`<code>${age}</code>  ·  <code>${dexCap}</code>`);
  lines.push(``);
  lines.push(`━━━━━━━━━━━━━━━━━━`);

  // Market Pulse
  lines.push(``);
  lines.push(`<b>MARKET PULSE</b>`);
  lines.push(``);
  lines.push(`💵 Price  <b>${fmtPrice(t.priceUsd)}</b> <code>${pct(t.priceChange24h)}</code>`);
  lines.push(`💎 Market Cap <b>${fmtShort(t.marketCap)}</b>`);
  lines.push(`📊 Volume  <b>${fmtShort(t.volume24h)}</b>`);
  lines.push(`💧 Liquidity  <b>${fmtShort(t.liquidity)}</b>`);
  lines.push(`🪙 Supply   <b>${supplyStr}</b>`);

  // 1H Flow
  const isUp = t.priceChange1h >= 0;
  lines.push(``);
  lines.push(`<b>1H FLOW</b> ${isUp ? "🟢" : "🔴"} <b>${pct(t.priceChange1h)}</b>`);
  lines.push(`Buys <b>${fmtNum(t.buys1h)}</b> · Sells <b>${fmtNum(t.sells1h)}</b>`);

  lines.push(``);
  lines.push(`━━━━━━━━━━━━━━━━━━`);

  // Holder Intel (if RugCheck)
  if (rug) {
    const top10pct = rug.topHolders.slice(0, 10).reduce((s, h) => s + h.pct, 0);
    lines.push(``);
    lines.push(`<b>HOLDER INTEL</b>`);
    lines.push(``);
    if (rug.fresh1d > 0 || rug.fresh7d > 0) {
      lines.push(`Fresh wallets <b>${rug.fresh1d.toFixed(0)}% 1D</b> · <b>${rug.fresh7d.toFixed(0)}% 7D</b>`);
    }
    lines.push(`Top 10    <b>${top10pct.toFixed(0)}%</b>`);
    lines.push(`Total holders <b>${fmtNum(rug.totalHolders)}</b>`);
    if (rug.topHolders.length >= 5) {
      const top5 = rug.topHolders.slice(0, 5).map((h) => h.pct.toFixed(1)).join(" · ");
      lines.push(``);
      lines.push(`Top holders`);
      lines.push(`<code>${top5}</code>`);
    }

    lines.push(``);
    lines.push(`━━━━━━━━━━━━━━━━━━`);

    // Risk Scan
    const bundleEmoji = rug.bundled && rug.bundled.pct > 10 ? "🟠" : "🟢";
    const snipeEmoji = rug.snipers && rug.snipers.pct > 5 ? "🟠" : "🟢";
    const devEmoji = rug.devSold ? "🔴" : "🟢";
    const dexEmoji = rug.dexPaid ? "🟢" : "🟠";

    lines.push(``);
    lines.push(`<b>RISK SCAN</b>`);
    lines.push(``);
    lines.push(`${bundleEmoji} Bundled <b>${rug.bundled?.pct.toFixed(1) ?? 0}%</b> · ${rug.bundled?.count ?? 0} wallets`);
    lines.push(`${snipeEmoji} Snipers  <b>${rug.snipers?.pct.toFixed(1) ?? 0}%</b> · ${rug.snipers?.count ?? 0} wallets`);
    lines.push(`${devEmoji} Dev ${rug.devSold ? "sold" : "holding"}`);
    lines.push(`${dexEmoji} DEX ${rug.dexPaid ? "paid" : "not paid"}`);

    lines.push(``);
    lines.push(`━━━━━━━━━━━━━━━━━━`);
  }

  // Call Tracker
  lines.push(``);
  lines.push(`<b>CALL TRACKER</b>`);
  lines.push(``);
  lines.push(`😈 <b><a href="tg://user?id=${userId}">${escapeHtml(senderName)}</a></b>`);
  lines.push(`Entry <b>${fmtShort(t.marketCap)}</b>`);
  lines.push(``);
  lines.push(`━━━━━━━━━━━━━━━━━━`);

  // Socials
  const socialLinks: string[] = [];
  for (const s of t.socials) {
    if (s.type === "twitter") socialLinks.push(`<a href="${s.url}">𝕏</a>`);
    else if (s.type === "telegram") socialLinks.push(`<a href="${s.url}">TG</a>`);
    else socialLinks.push(`<a href="${s.url}">${escapeHtml(s.type)}</a>`);
  }
  for (const w of t.websites) {
    socialLinks.push(`<a href="${w.url}">WEBSITE</a>`);
  }
  if (socialLinks.length > 0) {
    lines.push(``);
    lines.push(`🔗 <b>${socialLinks.join(" · ")}</b>`);
  }

  // DEX links
  const dexLinks = [
    `<a href="https://gmgn.ai/sol/token/${ca}">GM</a>`,
    `<a href="https://dextools.io/app/en/${t.chain}/pair-explorer/${t.pairAddress}">DT</a>`,
    `<a href="https://www.geckoterminal.com/${t.chain}/pools/${t.pairAddress}">GT</a>`,
    `<a href="${t.pairUrl}">DEX</a>`,
  ];
  if (t.chain === "solana") {
    dexLinks.push(`<a href="https://t.me/MaestroSniperBot?start=${ca}">MAE</a>`);
    dexLinks.push(`<a href="https://t.me/SolTradingBot?start=ref_drovyn-${ca}">TRO</a>`);
  }
  lines.push(`⚡ <b>${dexLinks.join(" · ")}</b>`);

  // CA
  lines.push(``);
  lines.push(`<b>CA</b>`);
  lines.push(`<code>${ca}</code>`);

  // Footer
  lines.push(``);
  lines.push(`<i>One CA. Every group. Powered by @${botName}.</i>`);

  return lines.join("\n");
}

function fmtShort(num: number): string {
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  return `$${num.toFixed(2)}`;
}

function fmtNum(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return `${num}`;
}

function fmtAge(ms: number): string {
  if (ms <= 0) return "new";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── Startup & shutdown ───────────────────────────────────────────────────────

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}; shutting down.`);
  bot.stop();
  process.exit(0);
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

await bot.init();
console.log(`Bot @${bot.botInfo.username} is ready.`);
await bot.start({
  allowed_updates: ["message", "my_chat_member", "callback_query"],
  onStart: () => console.log("Listening for users..."),
});
