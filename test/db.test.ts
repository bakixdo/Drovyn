import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const DB_PATH = join(process.cwd(), "data", "users.json");

describe("db", () => {
  beforeEach(() => {
    if (existsSync(DB_PATH)) rmSync(DB_PATH);
  });

  it("ensureUser creates a new user", async () => {
    const { ensureUser, getUser } = await import("../src/db.js");
    const user = ensureUser(111);
    assert.equal(user.userId, 111);
    assert.deepEqual(user.groups, []);
    assert.ok(getUser(111));
  });

  it("addGroup links a group to a user", async () => {
    const { ensureUser, addGroup, getGroups } = await import("../src/db.js");
    ensureUser(222);
    const added = addGroup(222, -1001234, "Test Group");
    assert.equal(added, true);
    const groups = getGroups(222);
    assert.equal(groups.length, 1);
    assert.equal(groups[0]!.chatId, -1001234);
  });

  it("addGroup rejects duplicates", async () => {
    const { ensureUser, addGroup } = await import("../src/db.js");
    ensureUser(333);
    addGroup(333, -1001234, "Test Group");
    const duplicate = addGroup(333, -1001234, "Test Group");
    assert.equal(duplicate, false);
  });

  it("removeGroup removes a group", async () => {
    const { ensureUser, addGroup, removeGroup, getGroups } = await import("../src/db.js");
    ensureUser(444);
    addGroup(444, -1001234, "Test Group");
    const removed = removeGroup(444, -1001234);
    assert.equal(removed, true);
    assert.equal(getGroups(444).length, 0);
  });

  it("pending link workflow", async () => {
    const { setPendingLink, consumePendingLink } = await import("../src/db.js");
    setPendingLink(-1009999, 555);
    const userId = consumePendingLink(-1009999);
    assert.equal(userId, 555);
    assert.equal(consumePendingLink(-1009999), undefined);
  });
});
