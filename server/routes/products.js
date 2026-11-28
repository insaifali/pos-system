/**
 * Products (the shelf).
 *   GET    /api/products                 list: ?search= &categoryId= &stock=low|out &archived=1
 *   GET    /api/products/barcode/:code   find by barcode (scanner at the till)
 *   GET    /api/products/:id             one product + its last 40 stock changes
 *   POST   /api/products                 add                               (manager)
 *   PUT    /api/products/:id             edit                              (manager)
 *   POST   /api/products/:id/stock       receive / count / write off stock (manager)
 *   DELETE /api/products/:id             delete, or archive if it was sold (manager)
 *
 * Cashiers never receive the cost price.
 */
const express = require("express");
const prisma = require("../db");
const { saveChanges } = require("../services/outbox");
const { changeStock } = require("../services/stockService");
const { livePromotions, withPromotion } = require("../services/promotionService");
const { requireRole, hasRole } = require("../middleware/auth");
const { route, ok, httpError, cleanText, amount, wholeNumber, queryText, toNumber, money } = require("../lib/util");

const router = express.Router();

/** Strip cost for cashiers. */
function forViewer(req, product) {
  if (hasRole(req, "MANAGER")) return product;
  const { costLKR: _hidden, ...rest } = product;
  return rest;
}

/**
 * Check the product form. On edit, only the fields sent are changed.
 * @param {any} body
 * @param {boolean} isNew
 */
function readProductForm(body, isNew) {
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
  /** @type {Record<string, any>} */
  const data = {};

  if (isNew || has("name")) {
    data.name = cleanText(body.name)?.slice(0, 80);
    if (!data.name) throw httpError("Product name is required");
  }
  if (has("sku")) {
    const sku = cleanText(body.sku)?.toUpperCase().slice(0, 30);
    if (sku) data.sku = sku;
    else if (!isNew) throw httpError("SKU can't be empty");
  }
  if (has("barcode")) data.barcode = cleanText(body.barcode)?.replace(/\s+/g, "").slice(0, 32) || null;
  if (has("unit")) data.unit = cleanText(body.unit)?.slice(0, 12) || "each";
  if (isNew || has("priceLKR")) data.priceLKR = amount(body.priceLKR, "Selling price", { positive: true });
  if (has("costLKR")) data.costLKR = amount(body.costLKR || 0, "Cost price");
  if (has("reorderLevel")) data.reorderLevel = wholeNumber(body.reorderLevel, "Reorder level", { max: 100000 });
  if (has("active")) data.active = Boolean(body.active);
  if (isNew || has("categoryId")) {
    data.categoryId = cleanText(body.categoryId);
    if (!data.categoryId) throw httpError("Choose a shelf section");
  }
  if (data.costLKR !== undefined && data.priceLKR !== undefined && data.costLKR > data.priceLKR) {
    // Allowed (loss leaders exist) but almost always a typo — make it explicit.
    if (!body.allowBelowCost) throw httpError("Cost is higher than the selling price. Check the prices, or tick “Sell below cost”.");
  }
  return data;
}

/** Next free SKU like P-0042. @param {any} tx */
async function nextSku(tx) {
  const rows = await tx.product.findMany({ where: { sku: { startsWith: "P-" } }, select: { sku: true } });
  const max = rows.reduce((m, r) => Math.max(m, parseInt(r.sku.slice(2), 10) || 0), 0);
  return `P-${String(max + 1).padStart(4, "0")}`;
}

router.get(
  "/",
  route(async (req, res) => {
    const search = queryText(req.query.search);
    const categoryId = queryText(req.query.categoryId);
    const stock = queryText(req.query.stock);
    const archived = queryText(req.query.archived) === "1" && hasRole(req, "MANAGER");

    const where = {
      active: !archived,
      ...(categoryId && { categoryId }),
      ...(search && {
        OR: [{ name: { contains: search } }, { sku: { contains: search.toUpperCase() } }, { barcode: { contains: search } }],
      }),
    };
    let products = await prisma.product.findMany({ where, include: { category: true }, orderBy: { name: "asc" } });

    // SQLite can't compare two columns in `where`, so stock filters run here.
    if (stock === "out") products = products.filter((p) => p.stockQty <= 0);
    if (stock === "low") products = products.filter((p) => p.stockQty <= p.reorderLevel);

    const promos = await livePromotions(products.map((p) => p.id));
    const data = products.map((p) => forViewer(req, withPromotion(p, promos.get(p.id))));

    const summary = {
      count: products.length,
      units: products.reduce((s, p) => s + Math.max(0, p.stockQty), 0),
      low: products.filter((p) => p.stockQty > 0 && p.stockQty <= p.reorderLevel).length,
      out: products.filter((p) => p.stockQty <= 0).length,
      retailValueLKR: money(products.reduce((s, p) => s + Math.max(0, p.stockQty) * toNumber(p.priceLKR), 0)),
      ...(hasRole(req, "MANAGER") && {
        costValueLKR: money(products.reduce((s, p) => s + Math.max(0, p.stockQty) * toNumber(p.costLKR), 0)),
      }),
    };
    ok(res, data, { summary });
  }),
);

router.get(
  "/barcode/:code",
  route(async (req, res) => {
    const code = String(req.params.code || "").trim();
    const product = await prisma.product.findUnique({ where: { barcode: code }, include: { category: true } });
    if (!product || !product.active) throw httpError(`No product with barcode ${code}`, 404);
    const promos = await livePromotions([product.id]);
    ok(res, forViewer(req, withPromotion(product, promos.get(product.id))));
  }),
);

router.get(
  "/:id",
  route(async (req, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: {
        category: true,
        movements: { orderBy: { createdAt: "desc" }, take: 40, include: { user: { select: { name: true } } } },
      },
    });
    if (!product) throw httpError("Product not found", 404);
    const promos = await livePromotions([product.id]);
    ok(res, forViewer(req, withPromotion(product, promos.get(product.id))));
  }),
);

router.post(
  "/",
  requireRole("MANAGER"),
  route(async (req, res) => {
    const data = readProductForm(req.body || {}, true);
    const openingStock = wholeNumber(req.body?.stockQty ?? 0, "Opening stock", { max: 100000 });
    const product = await saveChanges(async (tx, track) => {
      if (!(await tx.category.findUnique({ where: { id: data.categoryId } }))) throw httpError("Shelf section not found");
      if (!data.sku) data.sku = await nextSku(tx);
      const created = await tx.product.create({
        data: /** @type {any} */ ({ ...data, stockQty: openingStock }),
        include: { category: true },
      });
      track("Product", "INSERT", created);
      if (openingStock > 0) {
        const m = await tx.stockMovement.create({
          data: { productId: created.id, change: openingStock, balance: openingStock, reason: "OPENING", userId: req.user.id },
        });
        track("StockMovement", "INSERT", m);
      }
      return created;
    });
    ok(res, withPromotion(product, null), {}, 201);
  }),
);

router.put(
  "/:id",
  requireRole("MANAGER"),
  route(async (req, res) => {
    // Stock is never edited here — use POST /:id/stock so every change is logged.
    const { stockQty: _ignored, ...body } = req.body || {};
    const data = readProductForm(body, false);
    const product = await saveChanges(async (tx, track) => {
      const current = await tx.product.findUnique({ where: { id: req.params.id } });
      if (!current) throw httpError("Product not found", 404);
      const price = data.priceLKR ?? toNumber(current.priceLKR);
      const cost = data.costLKR ?? toNumber(current.costLKR);
      if (cost > price && !body.allowBelowCost && (data.priceLKR !== undefined || data.costLKR !== undefined)) {
        throw httpError("Cost is higher than the selling price. Check the prices, or tick “Sell below cost”.");
      }
      const updated = await tx.product.update({ where: { id: current.id }, data, include: { category: true } });
      track("Product", "UPDATE", updated);
      return updated;
    });
    const promos = await livePromotions([product.id]);
    ok(res, withPromotion(product, promos.get(product.id)));
  }),
);

router.post(
  "/:id/stock",
  requireRole("MANAGER"),
  route(async (req, res) => {
    const product = await changeStock(req.params.id, req.body || {}, req.user);
    const promos = await livePromotions([product.id]);
    ok(res, withPromotion(product, promos.get(product.id)));
  }),
);

router.delete(
  "/:id",
  requireRole("MANAGER"),
  route(async (req, res) => {
    const result = await saveChanges(async (tx, track) => {
      const product = await tx.product.findUnique({ where: { id: req.params.id } });
      if (!product) throw httpError("Product not found", 404);
      const sold = await tx.saleLine.count({ where: { productId: product.id } });
      if (sold > 0) {
        // Old receipts point at it, so keep it but hide it from the till.
        const archived = await tx.product.update({ where: { id: product.id }, data: { active: false } });
        await tx.promotion.updateMany({ where: { productId: product.id, active: true }, data: { active: false } });
        track("Product", "UPDATE", archived);
        return { archived: true };
      }
      await tx.stockMovement.deleteMany({ where: { productId: product.id } });
      await tx.promotion.deleteMany({ where: { productId: product.id } });
      await tx.product.delete({ where: { id: product.id } });
      track("Product", "DELETE", product);
      return { deleted: true };
    });
    ok(res, result);
  }),
);

module.exports = router;
