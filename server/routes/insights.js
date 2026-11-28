/**
 * Insights (manager and above).
 *   GET  /api/insights/overview      today, month, trends, best sellers, money owed, restock list
 *   GET  /api/insights/stock         forecast + restock advice for every product
 *   GET  /api/insights/ai-summary    last AI summary (works offline)
 *   POST /api/insights/ai-summary    write a fresh one (needs ANTHROPIC_API_KEY + internet)
 */
const express = require("express");
const { buildOverview } = require("../services/insights");
const { buildStockOutlook } = require("../services/forecast/restock");
const ai = require("../services/aiSummary");
const { route, ok } = require("../lib/util");

const router = express.Router();

router.get("/overview", route(async (_req, res) => ok(res, await buildOverview())));
router.get("/stock", route(async (_req, res) => ok(res, await buildStockOutlook())));
router.get(
  "/ai-summary",
  route(async (_req, res) => ok(res, { configured: ai.isConfigured(), summary: await ai.latestSummary() })),
);
router.post(
  "/ai-summary",
  route(async (_req, res) => ok(res, { configured: true, summary: await ai.writeSummary(await buildOverview()) })),
);

module.exports = router;
