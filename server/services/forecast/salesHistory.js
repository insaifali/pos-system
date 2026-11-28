/**
 * Daily units sold per product, oldest day first, for the last `days` days.
 * Voided sales are ignored. Days are LOCAL dates (see dayKey in lib/util.js).
 */
const prisma = require("../../db");
const { dayKey, startOfDay } = require("../../lib/util");

/**
 * @param {string[]} productIds
 * @param {number} days
 * @returns {Promise<Map<string, number[]>>}
 */
async function dailyUnitsSold(productIds, days) {
  const result = new Map();
  if (productIds.length === 0) return result;

  const since = startOfDay(new Date());
  since.setDate(since.getDate() - days);

  const lines = await prisma.saleLine.findMany({
    where: {
      productId: { in: productIds },
      sale: { createdAt: { gte: since }, status: { not: "VOIDED" } },
    },
    select: { productId: true, qty: true, sale: { select: { createdAt: true } } },
  });

  /** @type {Map<string, Map<string, number>>} */
  const buckets = new Map(productIds.map((id) => [id, new Map()]));
  for (const line of lines) {
    const bucket = buckets.get(line.productId);
    if (!bucket) continue;
    const key = dayKey(line.sale.createdAt);
    bucket.set(key, (bucket.get(key) || 0) + line.qty);
  }

  for (const id of productIds) {
    const bucket = buckets.get(id) || new Map();
    const series = [];
    const cursor = new Date(since);
    for (let i = 0; i < days; i += 1) {
      series.push(bucket.get(dayKey(cursor)) || 0);
      cursor.setDate(cursor.getDate() + 1);
    }
    result.set(id, series);
  }
  return result;
}

module.exports = { dailyUnitsSold };
