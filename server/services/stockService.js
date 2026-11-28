/**
 * Manual stock changes (anything that is not a sale).
 *
 *   RECEIVED  delivery arrived           → adds qty
 *   RETURNED  customer brought it back   → adds qty
 *   DAMAGED   expired / broken / lost    → removes qty
 *   ADJUSTED  shelf count                → sets stock TO qty
 *
 * Each change writes a StockMovement row with the new balance.
 */
const { saveChanges } = require("./outbox");
const { MANUAL_STOCK_REASONS } = require("../lib/constants");
const { httpError, cleanText, wholeNumber } = require("../lib/util");

/**
 * @param {string} productId
 * @param {{ reason?: string, qty?: unknown, note?: string }} input
 * @param {{ id: string }} user
 */
async function changeStock(productId, input, user) {
  const reason = String(input?.reason || "").toUpperCase();
  if (!MANUAL_STOCK_REASONS.includes(reason)) throw httpError("Choose why the stock is changing");
  const qty = wholeNumber(input?.qty, reason === "ADJUSTED" ? "Counted quantity" : "Quantity", {
    min: reason === "ADJUSTED" ? 0 : 1,
    max: 100000,
  });
  const note = cleanText(input?.note)?.slice(0, 200) || null;

  return saveChanges(async (tx, track) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw httpError("Product not found", 404);

    let change;
    if (reason === "ADJUSTED") change = qty - product.stockQty;
    else if (reason === "DAMAGED") change = -qty;
    else change = qty;

    if (change === 0) throw httpError("The count matches the current stock — nothing to change");
    if (product.stockQty + change < 0) {
      throw httpError(`Only ${product.stockQty} in stock — you can't remove ${-change}`);
    }

    // Relative update so a sale happening at the same moment isn't lost.
    const updated = await tx.product.update({
      where: { id: productId },
      data: { stockQty: { increment: change } },
      include: { category: true },
    });
    if (updated.stockQty < 0) throw httpError("Stock changed while you were editing — try again", 409);

    const movement = await tx.stockMovement.create({
      data: { productId, change, balance: updated.stockQty, reason, note, userId: user.id },
    });
    track("Product", "UPDATE", updated);
    track("StockMovement", "INSERT", movement);
    return updated;
  });
}

module.exports = { changeStock };
