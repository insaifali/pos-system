/**
 * Shop details printed on receipts. Stored as key/value rows in Setting.
 */
const prisma = require("../db");
const { saveChanges } = require("./outbox");
const { httpError, cleanText } = require("../lib/util");

const DEFAULTS = Object.freeze({
  shopName: "Kade General Store",
  address: "No. 42, Main Street, Kandy",
  phone: "081 222 3344",
  receiptFooter: "Thank you! Please come again.",
});
const KEYS = Object.keys(DEFAULTS);

async function getShopProfile() {
  const rows = await prisma.setting.findMany({ where: { key: { in: KEYS } } });
  /** @type {Record<string, string>} */
  const profile = { ...DEFAULTS };
  for (const r of rows) profile[r.key] = r.value;
  return profile;
}

/** @param {Record<string, unknown>} body */
async function saveShopProfile(body) {
  if (Object.prototype.hasOwnProperty.call(body, "shopName") && !cleanText(body.shopName)) {
    throw httpError("Shop name is required");
  }
  await saveChanges(async (tx, track) => {
    for (const key of KEYS) {
      if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
      const value = (cleanText(body[key]) || "").slice(0, 200);
      const row = await tx.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
      track("Setting", "UPDATE", row);
    }
  });
  return getShopProfile();
}

module.exports = { getShopProfile, saveShopProfile, DEFAULTS };
