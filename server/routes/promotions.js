/**
 * Promotions (manager and above).
 *   GET  /api/promotions               live + scheduled + recently ended
 *   POST /api/promotions               { productId, type: PERCENT|AMOUNT, value, label?, endsOn? }
 *   POST /api/promotions/:id/end       stop a promotion now
 *   GET  /api/promotions/suggestions   slow movers to clear + products bought together
 */
const express = require("express");
const prisma = require("../db");
const { startPromotion, endPromotion, isLive } = require("../services/promotionService");
const { promoUnitPrice, promoLabel } = require("../services/pricing");
const { buildStockOutlook } = require("../services/forecast/restock");
const { boughtTogether } = require("../services/forecast/basket");
const { route, ok, toNumber } = require("../lib/util");

const router = express.Router();

router.get(
  "/",
  route(async (_req, res) => {
    const monthAgo = new Date(Date.now() - 30 * 86_400_000);
    const rows = await prisma.promotion.findMany({
      where: { OR: [{ active: true }, { createdAt: { gte: monthAgo } }] },
      include: { product: { select: { id: true, name: true, sku: true, priceLKR: true, stockQty: true } } },
      orderBy: { createdAt: "desc" },
    });
    const now = new Date();
    ok(
      res,
      rows.map((p) => {
        const price = toNumber(p.product.priceLKR);
        let state = "ENDED";
        if (isLive(p, now)) state = "LIVE";
        else if (p.active && p.startsAt > now) state = "SCHEDULED";
        return {
          id: p.id,
          type: p.type,
          value: toNumber(p.value),
          label: p.label,
          text: promoLabel(p),
          startsAt: p.startsAt,
          endsAt: p.endsAt,
          state,
          product: { ...p.product, priceLKR: price },
          salePriceLKR: promoUnitPrice(price, p),
        };
      }),
    );
  }),
);

router.post(
  "/",
  route(async (req, res) => ok(res, await startPromotion(req.body || {}), {}, 201)),
);

router.post(
  "/:id/end",
  route(async (req, res) => ok(res, await endPromotion(req.params.id))),
);

router.get(
  "/suggestions",
  route(async (_req, res) => {
    const [outlook, pairs] = await Promise.all([buildStockOutlook(), boughtTogether()]);
    const slowMovers = outlook
      .filter((p) => p.status === "SLOW" && !p.hasPromotion && p.stockQty > 0)
      .sort((a, b) => b.stockValueLKR - a.stockValueLKR)
      .slice(0, 8)
      .map((p) => ({
        id: p.id,
        name: p.name,
        stockQty: p.stockQty,
        priceLKR: p.priceLKR,
        avgPerDay: p.forecast.avgPerDay,
        daysLeft: p.daysLeft,
        stockValueLKR: p.stockValueLKR,
      }));
    ok(res, { slowMovers, boughtTogether: pairs });
  }),
);

module.exports = router;
