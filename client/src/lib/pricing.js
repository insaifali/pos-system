/**
 * Bill preview maths for the till — mirrors server/services/pricing.js.
 * Only a preview: the server recalculates every price when the sale is saved.
 */
import { toNum } from "./format";

const cents = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** @param {Array<{ product: any, qty: number }>} lines */
export function billTotals(lines) {
  let subtotal = 0;
  let total = 0;
  let items = 0;
  for (const { product, qty } of lines) {
    subtotal += toNum(product.priceLKR) * qty;
    total += cents(toNum(product.salePriceLKR ?? product.priceLKR) * qty);
    items += qty;
  }
  return { subtotal: cents(subtotal), savings: cents(subtotal - total), total: cents(total), items };
}
