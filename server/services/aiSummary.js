/**
 * Optional: a short plain-language summary of the shop's numbers, written by
 * Claude. Needs ANTHROPIC_API_KEY in .env and an internet connection.
 * The last summary is kept in the database so it still shows when offline.
 */
const crypto = require("crypto");
const prisma = require("../db");
const { httpError } = require("../lib/util");

const MODEL = process.env.AI_MODEL || "claude-sonnet-5-5";
const MIN_GAP_MS = 60_000;
let lastRequestAt = 0;

function isConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

async function latestSummary() {
  return prisma.aiSummary.findFirst({ orderBy: { createdAt: "desc" } });
}

/** Only the figures the summary needs — keeps the request small and private. */
function factsFrom(overview) {
  return {
    today: overview.today,
    sameTimeYesterday: overview.yesterdaySoFar,
    thisMonth: overview.month,
    last14Days: overview.dailyRevenue,
    paymentMix: overview.paymentMix,
    bestSellers30Days: overview.topProducts.map((p) => ({ name: p.name, qty: p.qty, revenueLKR: p.revenueLKR })),
    unpaidBills: { count: overview.unpaid.count, totalLKR: overview.unpaid.totalLKR },
    stock: {
      outOfStock: overview.stock.out,
      runningLow: overview.stock.low,
      slowMovers: overview.stock.slow,
      restockFirst: overview.stock.restock.map((p) => ({ name: p.name, stock: p.stockQty, daysLeft: p.daysLeft, reorderQty: p.reorderQty })),
    },
  };
}

/** @param {any} overview  result of insights.buildOverview() */
async function writeSummary(overview) {
  if (!isConfigured()) {
    throw httpError("Add ANTHROPIC_API_KEY to the .env file and restart the app to use AI summaries.");
  }
  const wait = MIN_GAP_MS - (Date.now() - lastRequestAt);
  if (wait > 0) throw httpError(`Please wait ${Math.ceil(wait / 1000)} seconds before asking again.`, 429);
  lastRequestAt = Date.now();

  const facts = factsFrom(overview);
  const inputHash = crypto.createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  const cached = await latestSummary();
  if (cached && cached.inputHash === inputHash) return cached;

  const prompt = [
    "You help the owner of a small grocery shop in Sri Lanka understand their numbers.",
    "Write 3 to 5 short bullet points in plain English (no headings, no jargon).",
    "Cover: how today is going, anything to restock first, money still owed, and one practical idea.",
    "Use LKR with thousands separators. Only use the figures below; do not invent numbers.",
    "",
    JSON.stringify(facts),
  ].join("\n");

  let response;
  try {
    response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": String(process.env.ANTHROPIC_API_KEY),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 600, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw httpError("Couldn't reach the AI service. Check the internet connection and try again.", 503);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw httpError(`AI service error: ${body?.error?.message || response.status}`, 502);
  }
  const text = (body.content || [])
    .filter((c) => c.type === "text")
    .map((c) => c.text)
    .join("\n")
    .trim();
  if (!text) throw httpError("The AI service returned an empty answer. Try again.", 502);

  return prisma.aiSummary.create({ data: { text, model: MODEL, inputHash } });
}

module.exports = { isConfigured, latestSummary, writeSummary };
