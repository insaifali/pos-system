/**
 * Optional cloud backup to Supabase.
 *
 * The till never waits for the internet: changes are saved locally and queued
 * in the Outbox table (see outbox.js). Every 30 seconds, when the internet is
 * up and SUPABASE_URL + SUPABASE_SERVICE_KEY are set, queued rows are copied
 * to Supabase tables of the same shape (snake_case table names below).
 * Without those settings the app simply works offline and the queue waits.
 */
const prisma = require("../db");

const TABLES = Object.freeze({
  Product: "products",
  Category: "categories",
  Promotion: "promotions",
  Sale: "sales",
  SaleLine: "sale_lines",
  Payment: "payments",
  StockMovement: "stock_movements",
  Setting: "settings",
});
const MAX_RETRIES = 8;

/** @type {any} */
let supabase = null;
let online = false;
let lastSyncAt = /** @type {Date | null} */ (null);
let lastError = /** @type {string | null} */ (null);
/** @type {NodeJS.Timeout[]} */
let timers = [];
let busy = false;

function isConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
}

function client() {
  if (supabase || !isConfigured()) return supabase;
  const { createClient } = require("@supabase/supabase-js");
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return supabase;
}

async function checkInternet() {
  const url = process.env.SUPABASE_URL || "https://www.google.com";
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(4000) });
    return res.status < 500;
  } catch {
    return false;
  }
}

/** @param {any} entry Outbox row */
async function pushEntry(entry) {
  const table = TABLES[entry.entity];
  if (!table) return; // entity not backed up — just mark it done
  const payload = JSON.parse(entry.payload || "{}");
  const db = client();
  const key = entry.entity === "Setting" ? "key" : "id";
  const result =
    entry.operation === "DELETE"
      ? await db.from(table).delete().eq(key, entry.entityId)
      : await db.from(table).upsert({ ...payload, synced_at: new Date().toISOString() }, { onConflict: key });
  // supabase-js reports problems in `error` instead of throwing.
  if (result.error) throw new Error(result.error.message);
}

async function syncNow() {
  if (!isConfigured() || busy) return { synced: 0, failed: 0 };
  busy = true;
  let synced = 0;
  let failed = 0;
  try {
    const pending = await prisma.outbox.findMany({
      where: { synced: false, retries: { lt: MAX_RETRIES } },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    for (const entry of pending) {
      try {
        await pushEntry(entry);
        await prisma.outbox.update({ where: { id: entry.id }, data: { synced: true, lastError: null } });
        synced += 1;
      } catch (err) {
        failed += 1;
        lastError = err instanceof Error ? err.message : String(err);
        await prisma.outbox.update({
          where: { id: entry.id },
          data: { retries: { increment: 1 }, lastError: lastError.slice(0, 300) },
        });
        // Keep the original order: stop at the first failure and retry later.
        break;
      }
    }
    if (failed === 0) lastError = null;
    lastSyncAt = new Date();
  } finally {
    busy = false;
  }
  return { synced, failed };
}

function startCloudSync() {
  if (timers.length) return;
  const tick = async () => {
    online = await checkInternet();
    if (online) {
      syncNow().catch((e) => console.warn("[sync]", e.message));
    }
  };
  tick();
  timers.push(setInterval(tick, 30_000));
  if (!isConfigured()) console.log("[sync] Cloud backup is off (no SUPABASE_URL). Everything is saved on this computer.");
}

function stopCloudSync() {
  timers.forEach(clearInterval);
  timers = [];
}

async function syncStatus() {
  const waiting = await prisma.outbox.count({ where: { synced: false } });
  return { configured: isConfigured(), online, waiting, lastSyncAt, lastError };
}

module.exports = { startCloudSync, stopCloudSync, syncNow, syncStatus };
