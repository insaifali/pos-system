/**
 * Allowed values for the text "enum" columns (SQLite has no enums) and a few
 * shop-wide rules. Change the rules with environment variables in .env.
 */

const ROLES = Object.freeze(["CASHIER", "MANAGER", "ADMIN"]);
const ROLE_RANK = Object.freeze({ CASHIER: 1, MANAGER: 2, ADMIN: 3 });

const PROMOTION_TYPES = Object.freeze(["PERCENT", "AMOUNT"]);
const SALE_STATUSES = Object.freeze(["PAID", "UNPAID", "VOIDED"]);
const PAYMENT_METHODS = Object.freeze(["CASH", "CARD", "QR", "BANK_TRANSFER", "CREDIT"]);

/** Paid at the counter vs. money still to come (settled later by a manager). */
const PAID_NOW_METHODS = Object.freeze(["CASH", "CARD", "QR"]);

const PAYMENT_LABELS = Object.freeze({
  CASH: "Cash",
  CARD: "Card",
  QR: "LankaQR / wallet",
  BANK_TRANSFER: "Bank transfer",
  CREDIT: "Credit (pay later)",
});

/** Reasons a manager can pick when changing stock by hand. */
const MANUAL_STOCK_REASONS = Object.freeze(["RECEIVED", "ADJUSTED", "DAMAGED", "RETURNED"]);

const MAX_CART_LINES = 200;
const MAX_LINE_QTY = 9999;

module.exports = {
  ROLES,
  ROLE_RANK,
  PROMOTION_TYPES,
  SALE_STATUSES,
  PAYMENT_METHODS,
  PAID_NOW_METHODS,
  PAYMENT_LABELS,
  MANUAL_STOCK_REASONS,
  MAX_CART_LINES,
  MAX_LINE_QTY,
};
