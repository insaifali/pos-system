/**
 * Starts the Kade POS API server.
 *   npm run dev   → this file (with auto-restart) + the Vite screens
 *   Desktop app   → electron/main.js sets the environment and starts this file
 */
require("dotenv").config({ quiet: true });

const REQUIRED = ["DATABASE_URL", "JWT_SECRET"];
const missing = REQUIRED.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`\n✖ Missing ${missing.join(" and ")} in your .env file.\n  Fix: run "npm run setup" (it creates .env for you), then "npm run dev" again.\n`);
  process.exit(1);
}
if (String(process.env.JWT_SECRET).length < 32) {
  console.warn("⚠ JWT_SECRET is shorter than 32 characters. Run \"npm run setup\" to generate a strong one.");
}

const prisma = require("./db");
const { createApp } = require("./app");
const { startCloudSync, stopCloudSync } = require("./services/cloudSync");

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error(
      "\n✖ Can't open the database.\n  Fix: run \"npm run db:push\" then \"npm run db:seed\".\n  Details:",
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  }

  const server = createApp().listen(PORT, () => {
    console.log(`✔ Kade POS API ready on http://localhost:${PORT}/api`);
  });
  server.on("error", (err) => {
    if (/** @type {any} */ (err).code === "EADDRINUSE") {
      console.error(`\n✖ Port ${PORT} is already in use. Close the other copy of the app, or set PORT=3001 in .env.\n`);
    } else console.error(err);
    process.exit(1);
  });

  startCloudSync();

  const shutdown = async () => {
    stopCloudSync();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start();
