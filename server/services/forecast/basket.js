/**
 * "Bought together" pairs — products that often end up on the same bill.
 * lift > 1 means they appear together more often than chance.
 */
const prisma = require("../../db");

/**
 * Pure part — unit tested.
 * @param {Array<{ saleId: string, productId: string }>} lines
 * @param {{ minBills?: number, limit?: number }} [opts]
 */
function findPairs(lines, { minBills, limit = 8 } = {}) {
  /** @type {Map<string, Set<string>>} */
  const bills = new Map();
  for (const l of lines) {
    if (!bills.has(l.saleId)) bills.set(l.saleId, new Set());
    bills.get(l.saleId).add(l.productId);
  }
  const totalBills = bills.size;
  if (totalBills === 0) return [];
  // A pair must appear on at least 1% of bills (and 2 bills) to count — fewer is just chance.
  const minimum = minBills ?? Math.max(2, Math.ceil(totalBills * 0.01));

  const single = new Map();
  const pairs = new Map();
  for (const set of bills.values()) {
    const ids = [...set].sort();
    for (const id of ids) single.set(id, (single.get(id) || 0) + 1);
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const key = `${ids[i]}|${ids[j]}`;
        pairs.set(key, (pairs.get(key) || 0) + 1);
      }
    }
  }

  const out = [];
  for (const [key, together] of pairs) {
    if (together < minimum) continue;
    const [a, b] = key.split("|");
    const lift = (together / totalBills) / ((single.get(a) / totalBills) * (single.get(b) / totalBills));
    out.push({ a, b, bills: together, lift: Math.round(lift * 100) / 100, share: Math.round((together / totalBills) * 1000) / 10 });
  }
  return out.sort((x, y) => y.lift - x.lift || y.bills - x.bills).slice(0, limit);
}

async function boughtTogether(days = 90) {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const lines = await prisma.saleLine.findMany({
    where: { sale: { createdAt: { gte: since }, status: { not: "VOIDED" } } },
    select: { saleId: true, productId: true },
  });
  const pairs = findPairs(lines);
  if (pairs.length === 0) return [];
  const ids = [...new Set(pairs.flatMap((p) => [p.a, p.b]))];
  const products = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const names = new Map(products.map((p) => [p.id, p.name]));
  return pairs.map((p) => ({
    productA: { id: p.a, name: names.get(p.a) || "Removed product" },
    productB: { id: p.b, name: names.get(p.b) || "Removed product" },
    bills: p.bills,
    share: p.share,
    lift: p.lift,
  }));
}

module.exports = { findPairs, boughtTogether };
