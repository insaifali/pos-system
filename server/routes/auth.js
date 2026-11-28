/**
 *   POST /api/auth/login            { email, password } → { token, user }
 *   GET  /api/auth/me               who is signed in
 *   POST /api/auth/change-password  { currentPassword, newPassword }
 */
const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const prisma = require("../db");
const { signToken, requireLogin } = require("../middleware/auth");
const { route, ok, httpError, cleanText } = require("../lib/util");

const router = express.Router();

// Slow down password guessing: 10 tries per 5 minutes per computer.
const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { status: "error", message: "Too many sign-in attempts. Wait 5 minutes and try again." },
});

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post(
  "/login",
  loginLimiter,
  route(async (req, res) => {
    const email = cleanText(req.body?.email)?.toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || !password) throw httpError("Enter your email and password");

    const user = await prisma.user.findUnique({ where: { email } });
    // Same message for wrong email and wrong password — don't reveal which.
    const valid = user && (await bcrypt.compare(password, user.passwordHash));
    if (!valid) throw httpError("Email or password is incorrect", 401);
    if (!user.active) throw httpError("This account is disabled. Ask the shop admin.", 403);

    ok(res, { token: signToken(user), user: publicUser(user) });
  }),
);

// Brand-new database (e.g. the installed desktop app's first start): no users
// yet, so the sign-in screen offers to create the owner's admin account.
router.get(
  "/first-run",
  route(async (_req, res) => ok(res, { needsOwner: (await prisma.user.count()) === 0 })),
);

router.post(
  "/first-run",
  loginLimiter,
  route(async (req, res) => {
    const name = cleanText(req.body?.name)?.slice(0, 60);
    const email = cleanText(req.body?.email)?.toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!name) throw httpError("Enter your name");
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw httpError("Enter a valid email address");
    if (password.length < 8) throw httpError("Password must be at least 8 characters");
    const passwordHash = await bcrypt.hash(password, 10);

    // Inside a transaction so two clicks can't create two owners.
    const user = await prisma.$transaction(async (tx) => {
      if ((await tx.user.count()) > 0) throw httpError("The owner account already exists. Please sign in.", 409);
      return tx.user.create({ data: { name, email, passwordHash, role: "ADMIN" } });
    });
    ok(res, { token: signToken(user), user: publicUser(user) }, {}, 201);
  }),
);

router.get("/me", requireLogin, (req, res) => ok(res, publicUser(req.user)));

router.post(
  "/change-password",
  requireLogin,
  route(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== "string" || newPassword.length < 8) {
      throw httpError("New password must be at least 8 characters");
    }
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!(await bcrypt.compare(String(currentPassword || ""), user.passwordHash))) {
      throw httpError("Current password is incorrect");
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      throw httpError("New password must be different from the current one");
    }
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(newPassword, 10) } });
    ok(res, { changed: true });
  }),
);

module.exports = router;
