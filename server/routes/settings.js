/**
 *   GET /api/settings/shop     shop details for receipts   (everyone)
 *   PUT /api/settings/shop     change them                 (admin)
 *   GET /api/settings/system   sync, printer and AI status (manager)
 */
const express = require("express");
const { getShopProfile, saveShopProfile } = require("../services/shopProfile");
const { syncStatus, syncNow } = require("../services/cloudSync");
const { printerStatus } = require("../services/receiptPrinter");
const ai = require("../services/aiSummary");
const { requireRole } = require("../middleware/auth");
const { route, ok } = require("../lib/util");

const router = express.Router();

router.get("/shop", route(async (_req, res) => ok(res, await getShopProfile())));
router.put("/shop", requireRole("ADMIN"), route(async (req, res) => ok(res, await saveShopProfile(req.body || {}))));

router.get(
  "/system",
  requireRole("MANAGER"),
  route(async (_req, res) =>
    ok(res, {
      version: require("../../package.json").version,
      node: process.version,
      database: "SQLite (on this computer)",
      sync: await syncStatus(),
      printer: printerStatus(),
      aiSummaries: ai.isConfigured(),
    }),
  ),
);

router.post("/sync-now", requireRole("MANAGER"), route(async (_req, res) => ok(res, await syncNow())));

module.exports = router;
