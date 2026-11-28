/**
 * Offline-first writes.
 *
 * Every change to the database goes through saveChanges(). It runs your code
 * inside ONE database transaction and, in that same transaction, records each
 * changed row in the Outbox table. The cloud backup (services/cloudSync.js)
 * later copies Outbox rows to Supabase when the internet is available.
 * If anything throws, nothing is saved — not the change, not the outbox row.
 *
 *   const sale = await saveChanges(async (tx, track) => {
 *     const sale = await tx.sale.create({ ... });
 *     track("Sale", "INSERT", sale);
 *     return sale;
 *   });
 */
const prisma = require("../db");

/**
 * Plain copy of a database row: drops nested relations, Decimal → string.
 * @param {any} row
 */
function plainRow(row) {
  if (!row || typeof row !== "object") return row;
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (value === null || value instanceof Date || typeof value !== "object") out[key] = value;
    else if ("toNumber" in value) out[key] = value.toString();
  }
  return out;
}

/**
 * @template T
 * @param {(tx: any, track: (entity: string, operation: "INSERT"|"UPDATE"|"DELETE", row: any) => void) => Promise<T>} work
 * @returns {Promise<T>}
 */
async function saveChanges(work) {
  return prisma.$transaction(async (tx) => {
    /** @type {Array<{ entity: string, operation: string, row: any }>} */
    const changes = [];
    const track = (entity, operation, row) => changes.push({ entity, operation, row });

    const result = await work(tx, track);

    for (const c of changes) {
      const payload = plainRow(c.row);
      if (!payload?.id && !payload?.key) continue;
      await tx.outbox.create({
        data: {
          entity: c.entity,
          entityId: String(payload.id ?? payload.key),
          operation: c.operation,
          payload: JSON.stringify(payload),
        },
      });
    }
    return result;
  }, { timeout: 15000, maxWait: 10000 });
}

module.exports = { saveChanges, plainRow };
