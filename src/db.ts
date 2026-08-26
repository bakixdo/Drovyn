import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface GroupInfo {
  chatId: number;
  title: string;
}

export interface UserData {
  userId: number;
  groups: GroupInfo[];
  createdAt: string;
}

export interface CallRecord {
  ca: string;
  userId: number;
  senderName: string;
  callPriceUsd: number;
  calledAt: string;
  chain: string;
  tokenSymbol: string;
  tokenName: string;
}

interface DbData {
  users: Record<string, UserData>;
  pendingLinks: Record<string, number>;
  calls: CallRecord[];
}

const DATA_DIR = join(process.cwd(), "data");
const DB_PATH = join(DATA_DIR, "users.json");

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function read(): DbData {
  ensureDir();
  if (!existsSync(DB_PATH)) return { users: {}, pendingLinks: {}, calls: [] };
  const raw = readFileSync(DB_PATH, "utf-8");
  return JSON.parse(raw) as DbData;
}

function write(data: DbData): void {
  ensureDir();
  writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

export function getUser(userId: number): UserData | undefined {
  return read().users[String(userId)];
}

export function ensureUser(userId: number): UserData {
  const db = read();
  const key = String(userId);
  if (!db.users[key]) {
    db.users[key] = { userId, groups: [], createdAt: new Date().toISOString() };
    write(db);
  }
  return db.users[key]!;
}

export function getGroups(userId: number): GroupInfo[] {
  return getUser(userId)?.groups ?? [];
}

export function addGroup(userId: number, chatId: number, title: string): boolean {
  const db = read();
  const user = db.users[String(userId)];
  if (!user) return false;
  if (user.groups.some((g) => g.chatId === chatId)) return false;
  user.groups.push({ chatId, title });
  write(db);
  return true;
}

export function removeGroup(userId: number, chatId: number): boolean {
  const db = read();
  const user = db.users[String(userId)];
  if (!user) return false;
  const before = user.groups.length;
  user.groups = user.groups.filter((g) => g.chatId !== chatId);
  if (user.groups.length === before) return false;
  write(db);
  return true;
}

export function getAllUsers(): UserData[] {
  return Object.values(read().users);
}

export function setPendingLink(chatId: number, userId: number): void {
  const db = read();
  db.pendingLinks[String(chatId)] = userId;
  write(db);
}

export function consumePendingLink(chatId: number): number | undefined {
  const db = read();
  const userId = db.pendingLinks[String(chatId)];
  if (userId !== undefined) {
    delete db.pendingLinks[String(chatId)];
    write(db);
  }
  return userId;
}

export function saveCall(record: CallRecord): void {
  const db = read();
  if (!db.calls) db.calls = [];
  // Only save the FIRST call — preserve original price for PNL tracking
  const exists = db.calls.some((c) => c.userId === record.userId && c.ca.toLowerCase() === record.ca.toLowerCase());
  if (exists) return;
  db.calls.push(record);
  write(db);
}

export function getCall(userId: number, ca: string): CallRecord | undefined {
  const db = read();
  if (!db.calls) return undefined;
  return db.calls.find((c) => c.userId === userId && c.ca.toLowerCase() === ca.toLowerCase());
}
