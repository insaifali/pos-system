/**
 * Staff accounts (admin only).
 *   GET  /api/users                       list
 *   POST /api/users                       { name, email, role, password }
 *   PUT  /api/users/:id                   { name?, email?, role?, active? }
 *   POST /api/users/:id/reset-password    { newPassword }
 *
 * Accounts are disabled rather than deleted, so old receipts keep the
 * cashier's name. The shop always keeps at least one active admin.
 */
const express = require("express");
const bcrypt = require("bcryptjs");
const prisma = require("../db");
const { ROLES } = require("../lib/constants");
const { route, ok, httpError, cleanText } = require("../lib/util");

const router = express.Router();
const SAFE = { id: true, name: true, email: true, role: true, active: true, createdAt: true };

function checkPassword(p) {
  if (typeof p !== "string" || p.length < 8) throw httpError("Password must be at least 8 characters");
  return p;
}

/** Would this change leave the shop with no active admin? */
async function wouldRemoveLastAdmin(target, nextRole, nextActive) {
  const stillAdmin = nextRole === "ADMIN" && nextActive;
  if (target.role !== "ADMIN" || !target.active || stillAdmin) return false;
  const others = await prisma.user.count({ where: { role: "ADMIN", active: true, id: { not: target.id } } });
  return others === 0;
}

router.get(
  "/",
  route(async (_req, res) => {
    ok(res, await prisma.user.findMany({ select: SAFE, orderBy: [{ active: "desc" }, { name: "asc" }] }));
  }),
);

router.post(
  "/",
  route(async (req, res) => {
    const name = cleanText(req.body?.name)?.slice(0, 60);
    const email = cleanText(req.body?.email)?.toLowerCase();
    const role = String(req.body?.role || "CASHIER").toUpperCase();
    if (!name) throw httpError("Name is required");
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw httpError("Enter a valid email address");
    if (!ROLES.includes(role)) throw httpError("Choose a role");
    const passwordHash = await bcrypt.hash(checkPassword(req.body?.password), 10);
    const user = await prisma.user.create({ data: { name, email, role, passwordHash }, select: SAFE });
    ok(res, user, {}, 201);
  }),
);

router.put(
  "/:id",
  route(async (req, res) => {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw httpError("User not found", 404);
    const body = req.body || {};
    /** @type {Record<string, any>} */
    const data = {};
    if ("name" in body) {
      data.name = cleanText(body.name)?.slice(0, 60);
      if (!data.name) throw httpError("Name is required");
    }
    if ("email" in body) {
      data.email = cleanText(body.email)?.toLowerCase();
      if (!data.email || !/^\S+@\S+\.\S+$/.test(data.email)) throw httpError("Enter a valid email address");
    }
    if ("role" in body) {
      data.role = String(body.role).toUpperCase();
      if (!ROLES.includes(data.role)) throw httpError("Choose a role");
    }
    if ("active" in body) data.active = Boolean(body.active);

    const nextRole = data.role ?? target.role;
    const nextActive = data.active ?? target.active;
    if (target.id === req.user.id && (!nextActive || nextRole !== "ADMIN")) {
      throw httpError("You can't remove your own admin access. Ask another admin.", 409);
    }
    if (await wouldRemoveLastAdmin(target, nextRole, nextActive)) {
      throw httpError("The shop needs at least one active admin", 409);
    }
    ok(res, await prisma.user.update({ where: { id: target.id }, data, select: SAFE }));
  }),
);

router.post(
  "/:id/reset-password",
  route(async (req, res) => {
    const passwordHash = await bcrypt.hash(checkPassword(req.body?.newPassword), 10);
    await prisma.user.update({ where: { id: req.params.id }, data: { passwordHash } });
    ok(res, { reset: true });
  }),
);

module.exports = router;
