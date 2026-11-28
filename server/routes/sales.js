/**
 * Sales (bills).
 *   POST /api/sales                 checkout: { items:[{productId, qty}], payment:{method, tenderedLKR?, reference?}, customerName?, note? }
 *   GET  /api/sales                 history: ?from=YYYY-MM-DD &to= &status= &method= &search= &skip= &take=
 *   GET  /api/sales/:id             one bill with its lines
 *   POST /api/sales/:id/mark-paid   money received for a credit / bank-transfer bill (manager)
 *   POST /api/sales/:id/void        cancel a bill, items go back to stock     (manager)
 *   POST /api/sales/:id/print       send to the thermal printer
 */
const express = require("express");
const prisma = require("../db");
const { checkout, markPaid, voidSale, getSale } = require("../services/saleService");
const { printReceipt } = require("../services/receiptPrinter");
const { getShopProfile } = require("../services/shopProfile");
const { requireRole } = require("../middleware/auth");
const { SALE_STATUSES, PAYMENT_METHODS } = require("../lib/constants");
const { route, ok, queryText, queryInt, parseDay, startOfDay, endOfDay, toNumber, money } = require("../lib/util");

const router = express.Router();

/** Remove cost figures from receipt lines (cashiers don't see margins). */
function hideCosts(req, sale) {
  if (req.user.role !== "CASHIER") return sale;
  return { ...sale, lines: sale.lines?.map(({ unitCostLKR: _c, ...l }) => l) };
}

router.post(
  "/",
  route(async (req, res) => {
    // The cashier is always the signed-in user, never a value from the browser.
    const sale = await checkout(req.body || {}, req.user);
    ok(res, hideCosts(req, sale), {}, 201);
  }),
);

router.get(
  "/",
  route(async (req, res) => {
    const from = parseDay(req.query.from);
    const to = parseDay(req.query.to);
    const status = queryText(req.query.status);
    const method = queryText(req.query.method);
    const search = queryText(req.query.search);
    const skip = queryInt(req.query.skip, 0, 100000);
    const take = queryInt(req.query.take, 30, 200);

    const and = [];
    if (from || to) and.push({ createdAt: { ...(from && { gte: startOfDay(from) }), ...(to && { lte: endOfDay(to) }) } });
    if (status && SALE_STATUSES.includes(status)) and.push({ status });
    if (method && PAYMENT_METHODS.includes(method)) and.push({ payment: { method } });
    if (search) {
      and.push({
        OR: [
          { receiptNo: { contains: search } },
          { customerName: { contains: search } },
          { lines: { some: { productName: { contains: search } } } },
        ],
      });
    }
    const where = and.length ? { AND: and } : {};

    const [rows, count, sums] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: { payment: { select: { method: true, status: true } }, cashier: { select: { name: true } } },
      }),
      prisma.sale.count({ where }),
      prisma.sale.findMany({ where: { AND: [...and, { status: { not: "VOIDED" } }] }, select: { totalLKR: true, status: true } }),
    ]);

    ok(res, rows, {
      pagination: { skip, take, total: count },
      totals: {
        bills: sums.length,
        revenueLKR: money(sums.reduce((s, x) => s + toNumber(x.totalLKR), 0)),
        unpaidLKR: money(sums.filter((x) => x.status === "UNPAID").reduce((s, x) => s + toNumber(x.totalLKR), 0)),
      },
    });
  }),
);

router.get(
  "/:id",
  route(async (req, res) => ok(res, hideCosts(req, await getSale(req.params.id)))),
);

router.post(
  "/:id/mark-paid",
  requireRole("MANAGER"),
  route(async (req, res) => ok(res, await markPaid(req.params.id, req.body || {}, req.user))),
);

router.post(
  "/:id/void",
  requireRole("MANAGER"),
  route(async (req, res) => ok(res, await voidSale(req.params.id, req.body || {}, req.user))),
);

router.post(
  "/:id/print",
  route(async (req, res) => {
    const sale = await getSale(req.params.id);
    try {
      ok(res, await printReceipt(sale, await getShopProfile()));
    } catch (err) {
      ok(res, { printed: false, message: `Printer error: ${err instanceof Error ? err.message : err}` });
    }
  }),
);

module.exports = router;
