import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DedupeWindow } from "../src/dedupe.js";

describe("DedupeWindow", () => {
  it("blocks rapid duplicate from same user", () => {
    const d = new DedupeWindow(5_000);
    assert.equal(d.accept(1, "hello", 1000), true);
    assert.equal(d.accept(1, "hello", 1500), false);
  });

  it("allows same message from different users", () => {
    const d = new DedupeWindow(5_000);
    assert.equal(d.accept(1, "hello", 1000), true);
    assert.equal(d.accept(2, "hello", 1500), true);
  });

  it("allows repeat after window expires", () => {
    const d = new DedupeWindow(5_000);
    assert.equal(d.accept(1, "hello", 1000), true);
    assert.equal(d.accept(1, "hello", 7000), true);
  });

  it("accepts everything when window is 0", () => {
    const d = new DedupeWindow(0);
    assert.equal(d.accept(1, "a", 1), true);
    assert.equal(d.accept(1, "a", 2), true);
  });
});
