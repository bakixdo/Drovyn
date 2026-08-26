import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("parses minimal valid env", () => {
    const config = loadConfig({ BOT_TOKEN: "123456:ABCDEFGHIJKLMNOPQRS" });
    assert.equal(config.botToken, "123456:ABCDEFGHIJKLMNOPQRS");
    assert.equal(config.broadcastMode, "address_only");
    assert.equal(config.sendDelayMs, 900);
    assert.equal(config.dedupeWindowMs, 5_000);
  });

  it("rejects missing bot token", () => {
    assert.throws(() => loadConfig({}));
  });
});
