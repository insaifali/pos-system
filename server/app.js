/**
 * Builds the Express app (kept separate from index.js so tests can use it
 * without opening a port).
 */
const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const { requireLogin, requireRole } = require("./middleware/auth");
const { notFound, errorHandler } = require("./middleware/errors");

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok", time: new Date() }));

  // Public
  app.use("/api/auth", require("./routes/auth"));

  // Everyone signed in (cashier and up). Some routes tighten this further.
  app.use("/api/products", requireLogin, require("./routes/products"));
  app.use("/api/categories", requireLogin, require("./routes/categories"));
  app.use("/api/sales", requireLogin, require("./routes/sales"));
  app.use("/api/settings", requireLogin, require("./routes/settings"));

  // Managers and admins
  app.use("/api/promotions", requireLogin, requireRole("MANAGER"), require("./routes/promotions"));
  app.use("/api/insights", requireLogin, requireRole("MANAGER"), require("./routes/insights"));

  // Admins
  app.use("/api/users", requireLogin, requireRole("ADMIN"), require("./routes/users"));

  app.use("/api", notFound);

  // `npm start` after `npm run build`: serve the screens from the same port.
  const dist = path.join(__dirname, "..", "client", "dist");
  if (fs.existsSync(path.join(dist, "index.html"))) {
    app.use(express.static(dist));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
