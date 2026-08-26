import { createHash } from "node:crypto";

export class DedupeWindow {
  private readonly seen = new Map<string, number>();

  constructor(private readonly windowMs: number) {}

  accept(userId: number, text: string, now = Date.now()): boolean {
    if (this.windowMs === 0) return true;
    const key = createHash("sha256").update(`${userId}:${text}`).digest("hex");
    const lastSeen = this.seen.get(key);
    this.seen.set(key, now);

    for (const [hash, timestamp] of this.seen) {
      if (now - timestamp > this.windowMs) this.seen.delete(hash);
    }

    return lastSeen === undefined || now - lastSeen > this.windowMs;
  }
}
