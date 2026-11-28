/**
 * Shelf sections.
 *   GET    /api/categories        list with product counts   (everyone)
 *   POST   /api/categories        { name }                   (manager)
 *   PUT    /api/categories/:id    { name }                   (manager)
 *   DELETE /api/categories/:id    only when empty            (manager)
 */
const express = require("express");
const prisma = require("../db");
const { saveChanges } = require("../services/outbox");
const { requireRole } = require("../middleware/auth");
const { route, ok, httpError, cleanText } = require("../lib/util");

const router = express.Router();

const nameFrom = (body) => {
  const name = cleanText(body?.name)?.slice(0, 40);
  if (!name) throw httpError("Section name is required");
  return name;
};

router.get(
  "/",
  route(async (_req, res) => {
    const rows = await prisma.category.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { products: { where: { active: true } } } } },
    });
    ok(res, rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })));
  }),
);

router.post(
  "/",
  requireRole("MANAGER"),
  route(async (req, res) => {
    const name = nameFrom(req.body);
    const category = await saveChanges(async (tx, track) => {
      const c = await tx.category.create({ data: { name } });
      track("Category", "INSERT", c);
      return c;
    });
    ok(res, { ...category, productCount: 0 }, {}, 201);
  }),
);

router.put(
  "/:id",
  requireRole("MANAGER"),
  route(async (req, res) => {
    const name = nameFrom(req.body);
    const category = await saveChanges(async (tx, track) => {
      const c = await tx.category.update({ where: { id: req.params.id }, data: { name } });
      track("Category", "UPDATE", c);
      return c;
    });
    ok(res, category);
  }),
);

router.delete(
  "/:id",
  requireRole("MANAGER"),
  route(async (req, res) => {
    await saveChanges(async (tx, track) => {
      const count = await tx.product.count({ where: { categoryId: req.params.id } });
      if (count > 0) throw httpError(`Move or delete its ${count} product${count === 1 ? "" : "s"} first`, 409);
      const c = await tx.category.delete({ where: { id: req.params.id } });
      track("Category", "DELETE", c);
    });
    ok(res, { deleted: true });
  }),
);

module.exports = router;
