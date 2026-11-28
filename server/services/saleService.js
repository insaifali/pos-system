/**
 * Everything that moves money or stock at the till lives here.
 *
 *   checkout()     one transaction: price the bill → take stock off the
 *                  shelves → save sale, receipt lines, payment, stock history.
 *                  If any step fails, nothing is saved.
 *   markPaid()     a manager confirms money for a credit / bank-transfer sale.
 *   voidSale()     a manager cancels a sale: items go back into stock.
 */
const prisma = require("../db");
const { saveChanges } = require("./outbox");
const { priceBasket, takePayment } = require("./pricing");
const { livePromotions } = require("./promotionService");
const { httpError, cleanText, dayKey } = require("../lib/util");

const SALE_DETAILS = {
  lines: { orderBy: { productName: "asc" } },
  payment: true,
  cashier: { select: { id: true, name: true } },
  voidedBy: { select: { id: true, name: true } },
};

/**
 * Next receipt number for today: R-20261127-0001, R-20261127-0002 …
 * @param {any} tx
 */
async function nextReceiptNo(tx) {
  const prefix = `R-${dayKey(new Date()).replace(/-/g, "")}-`;
  const last = await tx.sale.findFirst({
    where: { receiptNo: { startsWith: prefix } },
    orderBy: { receiptNo: "desc" },
    select: { receiptNo: true },
  });
  const n = last ? parseInt(last.receiptNo.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(n + 1).padStart(4, "0")}`;
}

/**
 * @param {{ items?: Array<{ productId: string, qty: number }>, payment?: any, customerName?: string, note?: string }} body
 * @param {{ id: string }} user
 */
async function checkout(body, user) {
  const basket = Array.isArray(body?.items) ? body.items : [];
  const customerName = cleanText(body?.customerName)?.slice(0, 80) || null;
  const note = cleanText(body?.note)?.slice(0, 200) || null;

  const productIds = [...new Set(basket.map((i) => String(i?.productId || "")))].filter(Boolean);
  const promos = await livePromotions(productIds);

  const attempt = () =>
    saveChanges(async (tx, track) => {
      const products = await tx.product.findMany({ where: { id: { in: productIds } } });
      const bill = priceBasket(basket, new Map(products.map((p) => [p.id, p])), promos);
      const payment = takePayment(bill.totalLKR, body?.payment, customerName);

      // Take stock off the shelf. The `stockQty >= qty` condition means two
      // tills can never sell the same last packet: only one update matches.
      const balances = new Map();
      for (const line of bill.lines) {
        const res = await tx.product.updateMany({
          where: { id: line.productId, stockQty: { gte: line.qty } },
          data: { stockQty: { decrement: line.qty } },
        });
        if (res.count === 0) throw httpError(`${line.productName} just sold out. Check the quantity and try again.`, 409);
        const fresh = await tx.product.findUnique({ where: { id: line.productId } });
        balances.set(line.productId, fresh.stockQty);
        track("Product", "UPDATE", fresh);
      }

      const receiptNo = await nextReceiptNo(tx);
      const sale = await tx.sale.create({
        data: {
          receiptNo,
          cashierId: user.id,
          subtotalLKR: bill.subtotalLKR,
          savingsLKR: bill.savingsLKR,
          totalLKR: bill.totalLKR,
          itemCount: bill.itemCount,
          status: payment.status === "PAID" ? "PAID" : "UNPAID",
          customerName,
          note,
          lines: { create: bill.lines },
          payment: { create: { ...payment, settledAt: payment.status === "PAID" ? new Date() : null } },
        },
        include: SALE_DETAILS,
      });

      for (const line of bill.lines) {
        const movement = await tx.stockMovement.create({
          data: {
            productId: line.productId,
            change: -line.qty,
            balance: balances.get(line.productId),
            reason: "SALE",
            note: receiptNo,
            userId: user.id,
          },
        });
        track("StockMovement", "INSERT", movement);
      }
      track("Sale", "INSERT", sale);
      for (const l of sale.lines) track("SaleLine", "INSERT", l);
      track("Payment", "INSERT", sale.payment);
      return sale;
    });

  try {
    return await attempt();
  } catch (error) {
    // Two tills created the same receipt number at the same instant — the
    // unique index rejected one of them. Try once more with the next number.
    if (/** @type {any} */ (error)?.code === "P2002") return attempt();
    throw error;
  }
}

/**
 * @param {string} saleId
 * @param {{ reference?: string }} body
 * @param {{ id: string }} user
 */
async function markPaid(saleId, body, user) {
  return saveChanges(async (tx, track) => {
    const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { payment: true } });
    if (!sale || !sale.payment) throw httpError("Sale not found", 404);
    if (sale.status === "VOIDED") throw httpError("This sale was voided", 409);
    if (sale.payment.status === "PAID") throw httpError("This sale is already paid", 409);

    const reference = cleanText(body?.reference)?.slice(0, 80);
    const payment = await tx.payment.update({
      where: { id: sale.payment.id },
      data: { status: "PAID", settledAt: new Date(), ...(reference && { reference }) },
    });
    const updated = await tx.sale.update({ where: { id: saleId }, data: { status: "PAID" }, include: SALE_DETAILS });
    await tx.auditLog.create({
      data: { userId: user.id, action: "SALE_MARKED_PAID", details: JSON.stringify({ receiptNo: sale.receiptNo }) },
    });
    track("Payment", "UPDATE", payment);
    track("Sale", "UPDATE", updated);
    return updated;
  });
}

/**
 * @param {string} saleId
 * @param {{ reason?: string }} body
 * @param {{ id: string }} user
 */
async function voidSale(saleId, body, user) {
  const reason = cleanText(body?.reason)?.slice(0, 200);
  if (!reason) throw httpError("Give a reason for voiding this sale");

  return saveChanges(async (tx, track) => {
    const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { lines: true, payment: true } });
    if (!sale) throw httpError("Sale not found", 404);
    if (sale.status === "VOIDED") throw httpError("This sale is already voided", 409);

    // Put every item back on the shelf.
    for (const line of sale.lines) {
      const product = await tx.product.update({
        where: { id: line.productId },
        data: { stockQty: { increment: line.qty } },
      });
      const movement = await tx.stockMovement.create({
        data: {
          productId: line.productId,
          change: line.qty,
          balance: product.stockQty,
          reason: "RETURNED",
          note: `Void ${sale.receiptNo}`,
          userId: user.id,
        },
      });
      track("Product", "UPDATE", product);
      track("StockMovement", "INSERT", movement);
    }

    if (sale.payment) {
      const payment = await tx.payment.update({
        where: { id: sale.payment.id },
        // Money that was taken goes back to the customer; money never
        // received is simply cancelled.
        data: { status: sale.payment.status === "PAID" ? "REFUNDED" : "CANCELLED" },
      });
      track("Payment", "UPDATE", payment);
    }

    const updated = await tx.sale.update({
      where: { id: saleId },
      data: { status: "VOIDED", voidReason: reason, voidedAt: new Date(), voidedById: user.id },
      include: SALE_DETAILS,
    });
    await tx.auditLog.create({
      data: { userId: user.id, action: "SALE_VOIDED", details: JSON.stringify({ receiptNo: sale.receiptNo, reason }) },
    });
    track("Sale", "UPDATE", updated);
    return updated;
  });
}

/** @param {string} id */
async function getSale(id) {
  const sale = await prisma.sale.findUnique({ where: { id }, include: SALE_DETAILS });
  if (!sale) throw httpError("Sale not found", 404);
  return sale;
}

module.exports = { checkout, markPaid, voidSale, getSale, nextReceiptNo, SALE_DETAILS };
