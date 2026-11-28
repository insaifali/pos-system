/**
 * Numbers for the Insights screen. Grocery shops have a few thousand bills a
 * month at most, so we load the last 31 days and add them up in JavaScript —
 * simple to read and the same rules in one place.
 */
const prisma = require("../db");
const { buildStockOutlook } = require("./forecast/restock");
const { toNumber, money, startOfDay, dayKey } = require("../lib/util");

const DAY_MS = 86_400_000;

/** @param {any[]} sales */
function totals(sales) {
  const revenue = money(sales.reduce((s, x) => s + toNumber(x.totalLKR), 0));
  return {
    bills: sales.length,
    revenueLKR: revenue,
    avgBillLKR: sales.length ? money(revenue / sales.length) : 0,
    items: sales.reduce((s, x) => s + x.itemCount, 0),
  };
}

/** Profit = what customers paid − what the goods cost us. @param {any[]} sales */
function grossProfit(sales) {
  let p = 0;
  for (const s of sales) {
    for (const l of s.lines) p += toNumber(l.lineTotalLKR) - toNumber(l.unitCostLKR) * l.qty;
  }
  return money(p);
}

async function buildOverview() {
  const now = new Date();
  const today = startOfDay(now);
  const yesterday = new Date(today.getTime() - DAY_MS);
  const fourteenDaysAgo = new Date(today);
  fourteenDaysAgo.setDate(today.getDate() - 13);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const since = new Date(Math.min(fourteenDaysAgo.getTime(), monthStart.getTime(), today.getTime() - 30 * DAY_MS));

  const sales = await prisma.sale.findMany({
    where: { createdAt: { gte: since }, status: { not: "VOIDED" } },
    include: {
      lines: { select: { productId: true, productName: true, qty: true, lineTotalLKR: true, unitCostLKR: true } },
      payment: { select: { method: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const todaySales = sales.filter((s) => s.createdAt >= today);
  const yesterdaySales = sales.filter((s) => s.createdAt >= yesterday && s.createdAt < today);
  // Same time yesterday, so the comparison is fair in the middle of the day.
  const yesterdaySoFar = yesterdaySales.filter((s) => s.createdAt.getTime() - yesterday.getTime() <= now.getTime() - today.getTime());
  const monthSales = sales.filter((s) => s.createdAt >= monthStart);

  // Last 14 days, one bar per local day.
  const byDay = new Map();
  for (const s of sales) {
    if (s.createdAt < fourteenDaysAgo) continue;
    const k = dayKey(s.createdAt);
    const cur = byDay.get(k) || { revenueLKR: 0, bills: 0 };
    cur.revenueLKR += toNumber(s.totalLKR);
    cur.bills += 1;
    byDay.set(k, cur);
  }
  const dailyRevenue = [];
  for (let i = 0; i < 14; i += 1) {
    const d = new Date(fourteenDaysAgo);
    d.setDate(fourteenDaysAgo.getDate() + i);
    const cur = byDay.get(dayKey(d)) || { revenueLKR: 0, bills: 0 };
    dailyRevenue.push({ date: dayKey(d), revenueLKR: money(cur.revenueLKR), bills: cur.bills });
  }

  // Busiest hours over the last 30 days.
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, bills: 0 }));
  for (const s of sales) if (s.createdAt >= today.getTime() - 29 * DAY_MS) hours[s.createdAt.getHours()].bills += 1;

  // How customers paid this month.
  const mix = new Map();
  for (const s of monthSales) {
    const m = s.payment?.method || "OTHER";
    const cur = mix.get(m) || { method: m, bills: 0, revenueLKR: 0 };
    cur.bills += 1;
    cur.revenueLKR += toNumber(s.totalLKR);
    mix.set(m, cur);
  }
  const monthRevenue = [...mix.values()].reduce((s, m) => s + m.revenueLKR, 0);
  const paymentMix = [...mix.values()]
    .map((m) => ({ ...m, revenueLKR: money(m.revenueLKR), share: monthRevenue ? Math.round((m.revenueLKR / monthRevenue) * 100) : 0 }))
    .sort((a, b) => b.revenueLKR - a.revenueLKR);

  // Best sellers, last 30 days.
  const prodMap = new Map();
  for (const s of sales) {
    if (s.createdAt < today.getTime() - 29 * DAY_MS) continue;
    for (const l of s.lines) {
      const cur = prodMap.get(l.productId) || { productId: l.productId, name: l.productName, qty: 0, revenueLKR: 0 };
      cur.qty += l.qty;
      cur.revenueLKR += toNumber(l.lineTotalLKR);
      prodMap.set(l.productId, cur);
    }
  }
  const topProducts = [...prodMap.values()]
    .map((p) => ({ ...p, revenueLKR: money(p.revenueLKR) }))
    .sort((a, b) => b.revenueLKR - a.revenueLKR)
    .slice(0, 6);

  // Money still owed (credit / bank transfer).
  const unpaid = await prisma.sale.findMany({
    where: { status: "UNPAID" },
    include: { payment: { select: { method: true } } },
    orderBy: { createdAt: "asc" },
  });

  const outlook = await buildStockOutlook();
  const restock = outlook
    .filter((p) => p.status === "OUT" || p.status === "LOW")
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || a.stockQty - b.stockQty);

  return {
    generatedAt: now,
    today: { ...totals(todaySales), grossProfitLKR: grossProfit(todaySales) },
    yesterdaySoFar: totals(yesterdaySoFar),
    month: { ...totals(monthSales), grossProfitLKR: grossProfit(monthSales) },
    dailyRevenue,
    busyHours: hours.filter((h) => h.hour >= 6 && h.hour <= 22),
    paymentMix,
    topProducts,
    unpaid: {
      count: unpaid.length,
      totalLKR: money(unpaid.reduce((s, x) => s + toNumber(x.totalLKR), 0)),
      items: unpaid.slice(0, 6).map((s) => ({
        id: s.id,
        receiptNo: s.receiptNo,
        customerName: s.customerName,
        method: s.payment?.method,
        totalLKR: toNumber(s.totalLKR),
        daysWaiting: Math.floor((today.getTime() - startOfDay(s.createdAt).getTime()) / DAY_MS),
      })),
    },
    stock: {
      out: outlook.filter((p) => p.status === "OUT").length,
      low: outlook.filter((p) => p.status === "LOW").length,
      slow: outlook.filter((p) => p.status === "SLOW").length,
      restock: restock.slice(0, 8),
    },
  };
}

module.exports = { buildOverview, grossProfit };
