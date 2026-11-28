/**
 * Small helpers shared by routes and services.
 */

/**
 * Error with an HTTP status. Throw it anywhere; the error handler turns it
 * into `{ status: "error", message }` with that status code.
 * @param {string} message
 * @param {number} [status]
 */
function httpError(message, status = 400) {
  const error = /** @type {Error & { status: number }} */ (new Error(message));
  error.status = status;
  return error;
}

/**
 * Wrap an async route so thrown errors reach the error handler.
 * (Express 5 already does this, the wrapper keeps routes short and explicit.)
 * @param {(req: any, res: any) => Promise<any>} fn
 */
function route(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
}

/** Send `{ status: "success", data }`. */
function ok(res, data, extra = {}, code = 200) {
  res.status(code).json({ status: "success", data, ...extra });
}

/**
 * Prisma Decimal / string / number → plain number (NaN becomes 0).
 * @param {unknown} value
 */
function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "object" && value && "toNumber" in value) {
    // @ts-ignore Prisma Decimal
    return value.toNumber();
  }
  const n = parseFloat(String(value));
  return Number.isFinite(n) ? n : 0;
}

/** Round money to cents. @param {number} n */
function money(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Trimmed string, or null when empty / not text.
 * @param {unknown} value
 */
function cleanText(value) {
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t === "" ? null : t;
}

/**
 * Whole number in [min, max] or throw a friendly 400.
 * @param {unknown} value
 * @param {string} label
 * @param {{ min?: number, max?: number }} [range]
 */
function wholeNumber(value, label, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const n = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isInteger(n) || n < min || n > max) {
    throw httpError(`${label} must be a whole number${min > 0 ? ` from ${min}` : ""}${max < Number.MAX_SAFE_INTEGER ? ` up to ${max}` : ""}`);
  }
  return n;
}

/**
 * Money amount ≥ 0 (or > 0 when `positive`) or throw a friendly 400.
 * @param {unknown} value
 * @param {string} label
 * @param {{ positive?: boolean }} [opts]
 */
function amount(value, label, { positive = false } = {}) {
  const raw = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(raw) || raw < 0 || (positive && raw <= 0)) {
    throw httpError(`${label} must be ${positive ? "more than 0" : "zero or more"}`);
  }
  return money(raw);
}

/** First string value of a query parameter. @param {unknown} v */
function queryText(v) {
  if (Array.isArray(v)) v = v[0];
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

/** Integer query parameter with a fallback. */
function queryInt(v, fallback, max = 500) {
  const n = parseInt(queryText(v) ?? "", 10);
  return Number.isNaN(n) ? fallback : Math.min(Math.max(n, 0), max);
}

/** Local midnight. @param {Date} d */
function startOfDay(d) {
  const v = new Date(d);
  v.setHours(0, 0, 0, 0);
  return v;
}

/** Local 23:59:59.999. @param {Date} d */
function endOfDay(d) {
  const v = new Date(d);
  v.setHours(23, 59, 59, 999);
  return v;
}

/**
 * Local YYYY-MM-DD. Never use toISOString() for day keys — it is UTC and
 * shifts sales made before 05:30 in Sri Lanka onto the previous day.
 * @param {Date} d
 */
function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Parse "YYYY-MM-DD" as a LOCAL date (new Date("2026-11-27") would be UTC).
 * @param {unknown} v
 */
function parseDay(v) {
  const raw = queryText(v);
  if (!raw) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** "LKR 1,250.00" for messages. @param {number} n */
function lkr(n) {
  return `LKR ${money(n).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

module.exports = {
  httpError,
  route,
  ok,
  toNumber,
  money,
  cleanText,
  wholeNumber,
  amount,
  queryText,
  queryInt,
  startOfDay,
  endOfDay,
  dayKey,
  parseDay,
  lkr,
};
