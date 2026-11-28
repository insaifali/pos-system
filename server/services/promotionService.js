/**
 * Promotions (price cuts on a product).
 * Only one promotion per product is live at a time: starting a new one ends
 * the old one in the same transaction.
 */
const prisma = require("../db");
const { saveChanges } = require("./outbox");
const { promoUnitPrice, promoLabel } = require("./pricing");
const { PROMOTION_TYPES } = require("../lib/constants");
const { httpError, toNumber, cleanText, amount, parseDay, endOfDay } = require("../lib/util");

/** @param {any} promo @param {Date} now */
function isLive(promo, now = new Date()) {
  if (!promo?.active) return false;
  if (promo.startsAt && new Date(promo.startsAt) > now) return false;
  if (promo.endsAt && new Date(promo.endsAt) < now) return false;
  return true;
}

/**
 * Live promotion for each product id (newest wins).
 * @param {string[]} [productIds]  omit for every product
 * @returns {Promise<Map<string, any>>}
 */
async function livePromotions(productIds) {
  const now = new Date();
  const rows = await prisma.promotion.findMany({
    where: {
      active: true,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gte: now } }],
      ...(productIds && { productId: { in: productIds } }),
    },
    orderBy: { createdAt: "desc" },
  });
  const map = new Map();
  for (const p of rows) if (!map.has(p.productId) && isLive(p, now)) map.set(p.productId, p);
  return map;
}

/**
 * Product as the till sees it: list price, sale price and promotion summary.
 * @param {any} product
 * @param {any} [promo]
 */
function withPromotion(product, promo) {
  const listPrice = toNumber(product.priceLKR);
  return {
    ...product,
    priceLKR: listPrice,
    costLKR: product.costLKR === undefined ? undefined : toNumber(product.costLKR),
    salePriceLKR: promoUnitPrice(listPrice, promo),
    promotion: promo
      ? {
          id: promo.id,
          type: promo.type,
          value: toNumber(promo.value),
          label: promo.label,
          text: promoLabel(promo),
          endsAt: promo.endsAt,
        }
      : null,
  };
}

/**
 * @param {{ productId?: string, type?: string, value?: unknown, label?: string, endsOn?: string }} input
 */
async function startPromotion(input) {
  const productId = cleanText(input.productId);
  if (!productId) throw httpError("Choose a product");
  const type = String(input.type || "").toUpperCase();
  if (!PROMOTION_TYPES.includes(type)) throw httpError("Choose percent off or rupees off");
  const value = amount(input.value, "Discount", { positive: true });
  if (type === "PERCENT" && value >= 100) throw httpError("Percent off must be below 100");

  let endsAt = null;
  if (input.endsOn) {
    const day = parseDay(input.endsOn);
    if (!day) throw httpError("End date looks wrong");
    endsAt = endOfDay(day);
    if (endsAt < new Date()) throw httpError("End date is in the past");
  }

  return saveChanges(async (tx, track) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw httpError("Product not found", 404);
    if (type === "AMOUNT" && value >= toNumber(product.priceLKR)) {
      throw httpError(`Rupees off must be less than the price (LKR ${toNumber(product.priceLKR).toLocaleString("en-LK")})`);
    }
    const ended = await tx.promotion.findMany({ where: { productId, active: true } });
    if (ended.length) {
      await tx.promotion.updateMany({ where: { productId, active: true }, data: { active: false } });
      for (const p of ended) track("Promotion", "UPDATE", { ...p, active: false });
    }
    const promo = await tx.promotion.create({
      data: { productId, type, value, label: cleanText(input.label)?.slice(0, 40) || null, endsAt },
    });
    track("Promotion", "INSERT", promo);
    return promo;
  });
}

/** @param {string} id */
async function endPromotion(id) {
  return saveChanges(async (tx, track) => {
    const promo = await tx.promotion.findUnique({ where: { id } });
    if (!promo) throw httpError("Promotion not found", 404);
    if (!promo.active) return promo;
    const updated = await tx.promotion.update({ where: { id }, data: { active: false } });
    track("Promotion", "UPDATE", updated);
    return updated;
  });
}

module.exports = { isLive, livePromotions, withPromotion, startPromotion, endPromotion };
