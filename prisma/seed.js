/**
 * Demo data for Kade POS: staff accounts, ~35 grocery products and about
 * eight weeks of realistic sales, so every screen has something to show.
 *
 *   npm run db:seed     ⚠ replaces ALL data in the database
 *
 * Sign-in accounts it creates:
 *   admin@kade.lk    / admin123     (Admin — everything)
 *   manager@kade.lk  / manager123   (Manager — stock, promotions, insights)
 *   cashier@kade.lk  / cashier123   (Cashier — till and sales only)
 */
require("dotenv").config({ quiet: true });
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const DAYS = 56;

// Same random numbers every run, so the demo always looks the same.
let seedState = 20261127;
function rand() {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

/** Sri Lankan-style EAN-13 (479 prefix) with a valid check digit. */
function ean13(n) {
  const body = `479${String(1000000 + n * 7919).padStart(9, "0").slice(-9)}`;
  const sum = body.split("").reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}

// [name, section, price, cost, unit, stock left at the end, reorder level, avg sold per day]
const PRODUCTS = [
  ["Nadu rice 5 kg", "Rice & grains", 1450, 1310, "bag", 22, 10, 3.2],
  ["Samba rice 5 kg", "Rice & grains", 1650, 1480, "bag", 6, 8, 2.1],
  ["Red raw rice 5 kg", "Rice & grains", 1520, 1370, "bag", 14, 6, 1.0],
  ["Mysoor dhal 1 kg", "Rice & grains", 380, 330, "pack", 41, 15, 3.6],
  ["Wheat flour 1 kg", "Rice & grains", 210, 184, "pack", 9, 15, 2.8],
  ["White sugar 1 kg", "Rice & grains", 265, 232, "pack", 52, 20, 4.4],
  ["Full cream milk powder 400 g", "Dairy & eggs", 1150, 1045, "pack", 18, 12, 2.6],
  ["Fresh milk 1 L", "Dairy & eggs", 480, 415, "carton", 0, 10, 1.9],
  ["Eggs (10)", "Dairy & eggs", 460, 400, "tray", 12, 10, 3.0],
  ["Set yoghurt 80 g", "Dairy & eggs", 90, 70, "cup", 34, 20, 4.8],
  ["Ceylon black tea 200 g", "Beverages", 520, 445, "pack", 27, 10, 1.8],
  ["Instant coffee 50 g", "Beverages", 690, 600, "jar", 48, 6, 0.25],
  ["Ginger beer 400 ml", "Beverages", 180, 140, "bottle", 36, 24, 3.1],
  ["Mineral water 1.5 L", "Beverages", 130, 95, "bottle", 60, 24, 4.0],
  ["Orange cordial 750 ml", "Beverages", 620, 540, "bottle", 31, 5, 0.2],
  ["Sandwich bread 450 g", "Bakery & snacks", 160, 135, "loaf", 7, 10, 5.5],
  ["Marie biscuits 400 g", "Bakery & snacks", 360, 310, "pack", 23, 12, 2.0],
  ["Cream crackers 490 g", "Bakery & snacks", 470, 405, "pack", 19, 8, 1.3],
  ["Potato chips 100 g", "Bakery & snacks", 250, 195, "pack", 40, 10, 0.4],
  ["Milk chocolate 100 g", "Bakery & snacks", 450, 370, "bar", 28, 10, 1.1],
  ["Chilli powder 100 g", "Spices & oil", 220, 180, "pack", 25, 10, 1.4],
  ["Turmeric powder 50 g", "Spices & oil", 110, 85, "pack", 30, 10, 0.9],
  ["Roasted curry powder 100 g", "Spices & oil", 240, 195, "pack", 3, 10, 1.6],
  ["Cinnamon sticks 50 g", "Spices & oil", 380, 300, "pack", 44, 5, 0.15],
  ["Coconut oil 1 L", "Spices & oil", 780, 700, "bottle", 16, 8, 1.7],
  ["Coconut milk powder 300 g", "Spices & oil", 520, 455, "pack", 21, 8, 1.2],
  ["Laundry soap bar", "Household", 125, 100, "bar", 38, 15, 2.2],
  ["Dishwash liquid 500 ml", "Household", 390, 330, "bottle", 13, 6, 0.8],
  ["Toilet tissue 4 rolls", "Household", 560, 480, "pack", 17, 6, 0.9],
  ["Mosquito coils (10)", "Household", 280, 230, "box", 26, 8, 1.0],
  ["Bath soap 90 g", "Household", 170, 138, "bar", 33, 12, 1.5],
  ["Big onions 1 kg", "Fresh produce", 420, 350, "kg", 11, 10, 3.4],
  ["Potatoes 1 kg", "Fresh produce", 380, 320, "kg", 15, 10, 2.9],
  ["Coconut", "Fresh produce", 180, 140, "each", 24, 15, 4.2],
  ["Lime (250 g)", "Fresh produce", 150, 110, "pack", 9, 8, 1.1],
];

const METHODS = [...Array(11).fill("CASH"), "CARD", "CARD", "CARD", "QR", "QR", "QR", "QR", "BANK_TRANSFER", "CREDIT"];
const CUSTOMERS = ["Mrs. Perera", "Nimal (No. 12)", "Fathima R.", "Kumar Stores", "Saman Silva"];

function money(n) {
  return Math.round(n * 100) / 100;
}

async function wipe() {
  // Children first, then parents.
  await prisma.outbox.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.aiSummary.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.saleLine.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.promotion.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.setting.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  console.log("Seeding Kade POS demo data (this replaces existing data)…");
  await wipe();

  const [admin, manager, cashier] = await Promise.all(
    [
      ["Shaif Ali", "admin@kade.lk", "ADMIN", "admin123"],
      ["Dilani Fernando", "manager@kade.lk", "MANAGER", "manager123"],
      ["Ravi Kumar", "cashier@kade.lk", "CASHIER", "cashier123"],
    ].map(async ([name, email, role, pw]) =>
      prisma.user.create({ data: { name, email, role, passwordHash: await bcrypt.hash(pw, 10) } }),
    ),
  );
  const cashiers = [cashier, cashier, manager];

  const sections = [...new Set(PRODUCTS.map((p) => p[1]))];
  const sectionId = {};
  for (const name of sections) sectionId[name] = (await prisma.category.create({ data: { name } })).id;

  // 1) Plan the sales first, so we know how much stock each product needed.
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS);
  const bills = [];
  const soldTotal = new Array(PRODUCTS.length).fill(0);

  for (let d = 0; d <= DAYS; d += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + d);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    const payday = day.getDate() >= 25 || day.getDate() <= 2;
    // Bills later than "now" today are skipped below, so today fills up during the day.
    const billCount = Math.round((weekend ? 34 : 26) * (payday ? 1.2 : 1) * (0.85 + rand() * 0.3));

    for (let b = 0; b < billCount; b += 1) {
      const hour = pick([7, 8, 8, 9, 10, 11, 12, 12, 13, 16, 17, 17, 18, 18, 18, 19, 19, 20]);
      const at = new Date(day);
      at.setHours(hour, Math.floor(rand() * 60), Math.floor(rand() * 60));
      if (at > now) continue;

      const lines = new Map();
      const size = 1 + Math.floor(rand() * 5);
      for (let i = 0; i < size; i += 1) {
        // Busy products show up on more bills.
        const weights = PRODUCTS.map((p) => p[7]);
        let r = rand() * weights.reduce((s, w) => s + w, 0);
        let idx = 0;
        while (idx < weights.length - 1 && r > weights[idx]) r -= weights[idx++];
        lines.set(idx, (lines.get(idx) || 0) + (rand() < 0.2 ? 2 : 1));
      }
      // Bread + eggs and rice + dhal are often bought together.
      if (lines.has(15) && rand() < 0.5) lines.set(8, (lines.get(8) || 0) + 1);
      if (lines.has(0) && rand() < 0.6) lines.set(3, (lines.get(3) || 0) + 1);

      for (const [idx, qty] of lines) soldTotal[idx] += qty;
      bills.push({ at, lines, method: pick(METHODS) });
    }
  }

  // 2) Products, with opening stock = everything sold + what's left today.
  const products = [];
  for (let i = 0; i < PRODUCTS.length; i += 1) {
    const [name, section, price, cost, unit, left, reorderLevel] = PRODUCTS[i];
    const opening = soldTotal[i] + left;
    const p = await prisma.product.create({
      data: {
        name,
        sku: `P-${String(i + 1).padStart(4, "0")}`,
        barcode: ean13(i + 1),
        categoryId: sectionId[section],
        priceLKR: price,
        costLKR: cost,
        unit,
        stockQty: opening,
        reorderLevel,
        createdAt: start,
      },
    });
    await prisma.stockMovement.create({
      data: { productId: p.id, change: opening, balance: opening, reason: "OPENING", userId: admin.id, createdAt: start },
    });
    products.push(p);
  }
  const balance = products.map((p) => p.stockQty);

  // 3) Save the bills in time order.
  bills.sort((a, b) => a.at - b.at);
  const perDayCounter = new Map();
  let voided = false;
  const movements = [];
  // One transaction for all bills: much faster on SQLite than ~2,000 separate writes.
  await prisma.$transaction(async (tx) => {
  for (const bill of bills) {
    const key = `${bill.at.getFullYear()}${String(bill.at.getMonth() + 1).padStart(2, "0")}${String(bill.at.getDate()).padStart(2, "0")}`;
    const n = (perDayCounter.get(key) || 0) + 1;
    perDayCounter.set(key, n);

    const lines = [...bill.lines].map(([idx, qty]) => {
      const p = PRODUCTS[idx];
      return {
        idx,
        productId: products[idx].id,
        productName: p[0],
        qty,
        listPriceLKR: p[2],
        unitPriceLKR: p[2],
        unitCostLKR: p[3],
        savingsLKR: 0,
        lineTotalLKR: money(p[2] * qty),
      };
    });
    const total = money(lines.reduce((s, l) => s + l.lineTotalLKR, 0));
    const ageDays = (now - bill.at) / 86_400_000;
    // Older credit / transfer bills have been settled; recent ones are still open.
    const unpaid = (bill.method === "CREDIT" || bill.method === "BANK_TRANSFER") && ageDays < 2.5;
    const tendered = bill.method === "CASH" ? Math.ceil(total / 500) * 500 + (rand() < 0.3 ? 500 : 0) : null;
    const isVoid = !voided && ageDays < 3 && ageDays > 1 && rand() < 0.05;
    if (isVoid) voided = true;

    const sale = await tx.sale.create({
      data: {
        receiptNo: `R-${key}-${String(n).padStart(4, "0")}`,
        cashierId: pick(cashiers).id,
        subtotalLKR: total,
        totalLKR: total,
        itemCount: lines.reduce((s, l) => s + l.qty, 0),
        status: isVoid ? "VOIDED" : unpaid ? "UNPAID" : "PAID",
        customerName: bill.method === "CREDIT" ? pick(CUSTOMERS) : null,
        createdAt: bill.at,
        voidReason: isVoid ? "Customer changed their mind" : null,
        voidedAt: isVoid ? new Date(bill.at.getTime() + 600_000) : null,
        voidedById: isVoid ? manager.id : null,
        lines: { create: lines.map(({ idx: _i, ...l }) => l) },
        payment: {
          create: {
            method: bill.method,
            status: isVoid ? "REFUNDED" : unpaid ? "UNPAID" : "PAID",
            amountLKR: total,
            tenderedLKR: tendered,
            changeLKR: tendered === null ? null : money(tendered - total),
            reference: bill.method === "CARD" ? String(100000 + Math.floor(rand() * 899999)) : null,
            createdAt: bill.at,
            settledAt: unpaid ? null : bill.at,
          },
        },
      },
    });

    for (const l of lines) {
      balance[l.idx] -= l.qty;
      movements.push({ productId: l.productId, change: -l.qty, balance: balance[l.idx], reason: "SALE", note: sale.receiptNo, createdAt: bill.at });
      if (isVoid) {
        balance[l.idx] += l.qty;
        movements.push({ productId: l.productId, change: l.qty, balance: balance[l.idx], reason: "RETURNED", note: `Void ${sale.receiptNo}`, userId: manager.id, createdAt: new Date(bill.at.getTime() + 600_000) });
      }
    }
  }
  await tx.stockMovement.createMany({ data: movements });
  }, { timeout: 180_000, maxWait: 20_000 });
  for (let i = 0; i < products.length; i += 1) {
    await prisma.product.update({ where: { id: products[i].id }, data: { stockQty: balance[i] } });
  }

  // 4) Two live promotions.
  const in10Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 10, 23, 59, 59);
  await prisma.promotion.create({ data: { productId: products[9].id, type: "PERCENT", value: 10, label: "Weekend deal", endsAt: in10Days } });
  await prisma.promotion.create({ data: { productId: products[16].id, type: "AMOUNT", value: 40, label: "Tea-time offer" } });

  const settings = {
    shopName: "Kade General Store",
    address: "No. 42, Peradeniya Road, Kandy",
    phone: "081 222 3344",
    receiptFooter: "Thank you! Please come again.",
  };
  for (const [key, value] of Object.entries(settings)) await prisma.setting.create({ data: { key, value } });

  console.log(`✔ ${products.length} products, ${bills.length} sales over ${DAYS} days.`);
  console.log("  Sign in with admin@kade.lk / admin123  (or manager@kade.lk / manager123, cashier@kade.lk / cashier123)");
}

main()
  .catch((e) => {
    console.error("✖ Seeding failed:", e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
