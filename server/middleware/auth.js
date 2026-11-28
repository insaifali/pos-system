/**
 * Sign-in checks.
 *
 *   requireLogin   needs a valid "Authorization: Bearer <token>" header.
 *                  The user is re-read from the database on every request,
 *                  so a disabled account or changed role takes effect at once.
 *   requireRole    needs at least that role: CASHIER < MANAGER < ADMIN.
 */
const jwt = require("jsonwebtoken");
const prisma = require("../db");
const { ROLE_RANK } = require("../lib/constants");
const { httpError } = require("../lib/util");

const TOKEN_HOURS = 12;

/** @param {{ id: string, role: string }} user */
function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, String(process.env.JWT_SECRET), { expiresIn: `${TOKEN_HOURS}h` });
}

async function requireLogin(req, _res, next) {
  try {
    const [scheme, token] = String(req.headers.authorization || "").split(" ");
    if (scheme !== "Bearer" || !token) throw httpError("Please sign in", 401);
    let payload;
    try {
      payload = /** @type {any} */ (jwt.verify(token, String(process.env.JWT_SECRET)));
    } catch {
      throw httpError("Your session has ended. Please sign in again.", 401);
    }
    const user = await prisma.user.findUnique({
      where: { id: String(payload.sub) },
      select: { id: true, name: true, email: true, role: true, active: true },
    });
    if (!user || !user.active) throw httpError("This account is disabled. Ask the shop admin.", 401);
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** @param {"CASHIER"|"MANAGER"|"ADMIN"} minRole */
function requireRole(minRole) {
  return (req, _res, next) => {
    const rank = ROLE_RANK[req.user?.role] || 0;
    if (rank < ROLE_RANK[minRole]) {
      return next(httpError(minRole === "ADMIN" ? "Only an admin can do this" : "Only a manager can do this", 403));
    }
    next();
  };
}

/** True when the signed-in user has at least this role. */
function hasRole(req, minRole) {
  return (ROLE_RANK[req.user?.role] || 0) >= ROLE_RANK[minRole];
}

module.exports = { signToken, requireLogin, requireRole, hasRole };
