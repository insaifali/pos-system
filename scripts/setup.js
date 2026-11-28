/**
 * First-time setup — run once after "npm install":
 *
 *   npm run setup
 *
 *   1. creates .env from .env.example with a random JWT_SECRET (if missing)
 *   2. builds the database client (prisma generate)
 *   3. creates the database file prisma/kade.db with all tables (prisma db push)
 *   4. loads demo data — only when the database is new
 *      (to wipe and reload demo data later: npm run db:reset)
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const root = path.join(__dirname, "..");
const envPath = path.join(root, ".env");

function step(title, command) {
  console.log(`\n▶ ${title}`);
  execSync(command, { cwd: root, stdio: "inherit" });
}

if (!fs.existsSync(path.join(root, "node_modules"))) {
  console.error('✖ Packages are not installed yet. Run "npm install" first, then "npm run setup".');
  process.exit(1);
}

if (!fs.existsSync(envPath)) {
  const example = fs.readFileSync(path.join(root, ".env.example"), "utf8");
  const secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(envPath, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`));
  console.log("✔ Created .env with a random JWT_SECRET");
} else {
  console.log("✔ .env already exists — keeping it");
}

const dbFile = path.join(root, "prisma", "kade.db");
const isNewDatabase = !fs.existsSync(dbFile);

try {
  step("Building the database client", "npx prisma generate");
  step("Creating / updating database tables", "npx prisma db push --skip-generate");
  if (isNewDatabase) step("Loading demo data", "node prisma/seed.js");
  else console.log("\n✔ Database already has data — skipped demo data (use \"npm run db:reset\" to reload it)");

  console.log("\n✅ Setup finished. Start the app with:\n\n     npm run dev\n");
  console.log("   Then open http://localhost:5173 and sign in as admin@kade.lk / admin123\n");
} catch {
  console.error("\n✖ Setup stopped because a step failed (see the message above).");
  console.error("  Common fixes: check you are using Node.js 22 or newer (node -v),");
  console.error('  or delete prisma/kade.db and run "npm run setup" again.\n');
  process.exit(1);
}
