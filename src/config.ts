import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  BOT_TOKEN: z.string().min(20),
  BROADCAST_MODE: z.enum(["address_only", "text"]).default("address_only"),
  SEND_DELAY_MS: z.coerce.number().int().min(250).max(10_000).default(900),
  DEDUPE_WINDOW_SECONDS: z.coerce.number().int().min(0).max(300).default(5),
});

export interface AppConfig {
  botToken: string;
  broadcastMode: "address_only" | "text";
  sendDelayMs: number;
  dedupeWindowMs: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = schema.parse(env);
  return {
    botToken: parsed.BOT_TOKEN,
    broadcastMode: parsed.BROADCAST_MODE,
    sendDelayMs: parsed.SEND_DELAY_MS,
    dedupeWindowMs: parsed.DEDUPE_WINDOW_SECONDS * 1_000,
  };
}
