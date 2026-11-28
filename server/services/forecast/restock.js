/**
 * Restock plan + slow movers, built from the demand forecast.
 *
 *   daysLeft       how long current stock lasts at the forecast pace
 *   reorderQty     enough for the next 14 days + the safety level, minus stock
 *   status         OUT | LOW | OK | SLOW (much more stock than demand)
 */
const prisma = require("../../db");
const { dailyUnitsSold } = require("./salesHistory");
const { forecastDemand } = require("./demand");
const { livePromotions } = require("../promotionService");
const { toNumber, money } = require("../../lib/util");

const HISTORY_DAYS = 56;
const COVER_DAYS = 14;
const SLOW_MOVER_DAYS = 45;

/**
 * Pure maths for one product — unit tested.
 * @param {{ stockQty: number, reorderLevel: number }} product
 * @param {{ expectedUnits: number, horizonDays: number }} forecast
 */
function restockAdvice(product, forecast) {
  const perDay = forecast.expectedUnits / forecast.horizonDays;
  const daysLeft = perDay > 0 ? Math.floor(product.stockQty / perDay) : null;
  const needed = Math.ceil(perDay * COVER_DAYS + product.reorderLevel - product.stockQty);
  const reorderQty = Math.max(0, needed);

  let status = "OK";
  if (product.stockQty <= 0) status = "OUT";
  else if (product.stockQty <= product.reorderLevel || (daysLeft !== null && daysLeft <= 7)) status = "LOW";
  else if (product.stockQty > product.reorderLevel && (daysLeft === null || daysLeft >= SLOW_MOVER_DAYS)) status = "SLOW";

  return { daysLeft, reorderQty: status === "OUT" || status === "LOW" ? Math.max(reorderQty, 1) : reorderQty, status };
}

/** Forecast + advice for every product that is for sale. */
async function buildStockOutlook() {
  const products = await prisma.product.findMany({
    where: { active: true },
    include: { category: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  const ids = products.map((p) => p.id);
  const [history, promos] = await Promise.all([dailyUnitsSold(ids, HISTORY_DAYS), livePromotions(ids)]);

  return products.map((p) => {
    const forecast = forecastDemand(history.get(p.id) || [], { horizonDays: 7 });
    const advice = restockAdvice(p, forecast);
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category?.name || "",
      stockQty: p.stockQty,
      reorderLevel: p.reorderLevel,
      priceLKR: toNumber(p.priceLKR),
      stockValueLKR: money(p.stockQty * (toNumber(p.costLKR) || toNumber(p.priceLKR))),
      hasPromotion: promos.has(p.id),
      forecast,
      ...advice,
    };
  });
}

module.exports = { buildStockOutlook, restockAdvice, COVER_DAYS, SLOW_MOVER_DAYS };
