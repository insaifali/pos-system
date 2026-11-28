/**
 * Pricing rules for the till — the single source of truth for what a
 * customer pays. Pure functions (no database), so they are unit tested in
 * tests/pricing.test.js. The browser shows a preview with the same maths,
 * but the server ALWAYS recalculates: prices sent by the browser are ignored.
 *
 *   unit price   = list price − promotion (never below 0)
 *   line total   = unit price × qty
 *   total        = Σ line totals
 */
const {
  PAYMENT_METHODS,
  PAID_NOW_METHODS,
  MAX_CART_LINES,
  MAX_LINE_QTY,
} = require("../lib/constants");
const { httpError, toNumber, money, cleanText, amount, lkr } = require("../lib/util");

/**
 * Price of one unit after a promotion.
 * @param {number} listPrice
 * @param {{ type: string, value: unknown } | null | undefined} promo
 */
function promoUnitPrice(listPrice, promo) {
  const price = money(listPrice);
  if (!promo) return price;
  const value = toNumber(promo.value);
  if (promo.type === "PERCENT") return Math.max(0, money(price * (1 - value / 100)));
  if (promo.type === "AMOUNT") return Math.max(0, money(price - value));
  return price;
}

/** Short text shown on receipts: "10% off" / "LKR 50 off". */
function promoLabel(promo) {
  if (!promo) return null;
  const value = toNumber(promo.value);
  const base = promo.type === "PERCENT" ? `${value}% off` : `LKR ${value.toLocaleString("en-LK")} off`;
  return promo.label ? `${promo.label} (${base})` : base;
}

/**
 * Turn the basket the browser sent into priced receipt lines.
 *
 * @param {Array<{ productId: string, qty: unknown }>} basket
 * @param {Map<string, any>} productsById   products from the database
 * @param {Map<string, any>} promosByProductId  live promotions
 */
function priceBasket(basket, productsById, promosByProductId = new Map()) {
  if (!Array.isArray(basket) || basket.length === 0) {
    throw httpError("The bill is empty — add at least one item");
  }
  if (basket.length > MAX_CART_LINES) {
    throw httpError(`A bill can have at most ${MAX_CART_LINES} different items`);
  }

  // Same product scanned twice → one line with the combined quantity.
  /** @type {Map<string, number>} */
  const qtyById = new Map();
  for (const item of basket) {
    const productId = cleanText(item?.productId);
    if (!productId) throw httpError("Every item needs a productId");
    const qty = Number(item?.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_LINE_QTY) {
      throw httpError(`Quantity must be a whole number from 1 to ${MAX_LINE_QTY}`);
    }
    qtyById.set(productId, (qtyById.get(productId) || 0) + qty);
  }

  const lines = [];
  for (const [productId, qty] of qtyById) {
    const product = productsById.get(productId);
    if (!product || product.active === false) {
      throw httpError("One of the items is no longer for sale. Remove it and try again.", 409);
    }
    if (qty > MAX_LINE_QTY) throw httpError(`Too many of ${product.name} on one bill`);
    if (product.stockQty < qty) {
      throw httpError(
        product.stockQty <= 0
          ? `${product.name} is out of stock`
          : `Only ${product.stockQty} × ${product.name} left in stock`,
        409,
      );
    }
    const listPrice = money(toNumber(product.priceLKR));
    const promo = promosByProductId.get(productId) || null;
    const unitPrice = promoUnitPrice(listPrice, promo);
    const lineTotal = money(unitPrice * qty);
    lines.push({
      productId,
      productName: product.name,
      qty,
      listPriceLKR: listPrice,
      unitPriceLKR: unitPrice,
      unitCostLKR: money(toNumber(product.costLKR)),
      savingsLKR: money((listPrice - unitPrice) * qty),
      lineTotalLKR: lineTotal,
      promoLabel: unitPrice < listPrice ? promoLabel(promo) : null,
    });
  }

  const subtotal = money(lines.reduce((s, l) => s + l.listPriceLKR * l.qty, 0));
  const total = money(lines.reduce((s, l) => s + l.lineTotalLKR, 0));
  return {
    lines,
    subtotalLKR: subtotal,
    savingsLKR: money(subtotal - total),
    totalLKR: total,
    itemCount: lines.reduce((s, l) => s + l.qty, 0),
  };
}

/**
 * Check the payment details for a bill total and decide its status.
 *
 * @param {number} total
 * @param {{ method?: string, tenderedLKR?: unknown, reference?: unknown }} input
 * @param {string | null} customerName
 */
function takePayment(total, input = {}, customerName = null) {
  const method = String(input.method || "").trim().toUpperCase();
  if (!PAYMENT_METHODS.includes(method)) throw httpError("Choose how the customer is paying");

  const reference = cleanText(input.reference);
  const payment = {
    method,
    status: PAID_NOW_METHODS.includes(method) ? "PAID" : "UNPAID",
    amountLKR: money(total),
    tenderedLKR: /** @type {number | null} */ (null),
    changeLKR: /** @type {number | null} */ (null),
    reference: reference ? reference.slice(0, 80) : null,
  };

  if (method === "CASH") {
    const tendered = amount(input.tenderedLKR, "Cash received");
    if (tendered < payment.amountLKR) {
      throw httpError(`Cash received is ${lkr(payment.amountLKR - tendered)} short`);
    }
    payment.tenderedLKR = tendered;
    payment.changeLKR = money(tendered - payment.amountLKR);
  }
  if (method === "CREDIT" && !customerName) {
    throw httpError("Enter the customer's name for a credit sale");
  }
  return payment;
}

module.exports = { promoUnitPrice, promoLabel, priceBasket, takePayment };
