/**
 * Optional thermal receipt printer (ESC/POS, 58 mm or 80 mm).
 *
 * Set in .env:
 *   PRINTER_TYPE=none        (default) receipts print from the browser only
 *   PRINTER_TYPE=console     prints the receipt text in the server terminal (for testing)
 *   PRINTER_TYPE=escpos      real printer, plus:
 *   PRINTER_INTERFACE=tcp://192.168.1.50:9100   or printer:EPSON_TM_T82 (Windows) or /dev/usb/lp0
 *   PRINTER_WIDTH=48         characters per line (32 for 58 mm paper)
 *   PRINTER_OPEN_DRAWER=true kick the cash drawer after cash sales
 *
 * A printer problem never affects a sale — the sale is already saved.
 */
const { toNumber } = require("../lib/util");
const { PAYMENT_LABELS } = require("../lib/constants");

const config = () => ({
  type: (process.env.PRINTER_TYPE || "none").toLowerCase(),
  iface: process.env.PRINTER_INTERFACE || "",
  width: Math.max(24, parseInt(process.env.PRINTER_WIDTH || "48", 10) || 48),
  openDrawer: String(process.env.PRINTER_OPEN_DRAWER || "").toLowerCase() === "true",
});

const fmt = (n) => toNumber(n).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const center = (s, w) => (s.length >= w ? s.slice(0, w) : " ".repeat(Math.floor((w - s.length) / 2)) + s);
const spread = (l, r, w) => {
  const left = l.slice(0, Math.max(0, w - r.length - 1));
  return left + " ".repeat(Math.max(1, w - left.length - r.length)) + r;
};

/**
 * Receipt as plain text lines — shared by the console and ESC/POS printers.
 * @param {any} sale  sale with lines, payment, cashier
 * @param {any} shop  shop profile from settings
 * @param {number} width
 */
function receiptLines(sale, shop, width = 48) {
  const rule = "-".repeat(width);
  const out = [];
  out.push(center(shop.shopName || "Kade POS", width));
  if (shop.address) out.push(center(shop.address, width));
  if (shop.phone) out.push(center(shop.phone, width));
  out.push(rule);
  out.push(spread("Receipt", sale.receiptNo, width));
  out.push(spread("Date", new Date(sale.createdAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" }), width));
  out.push(spread("Cashier", sale.cashier?.name || "-", width));
  if (sale.customerName) out.push(spread("Customer", sale.customerName, width));
  out.push(rule);
  for (const l of sale.lines || []) {
    out.push(l.productName.slice(0, width));
    out.push(spread(`  ${l.qty} x ${fmt(l.unitPriceLKR)}`, fmt(l.lineTotalLKR), width));
    if (toNumber(l.savingsLKR) > 0) out.push(spread("  you saved", fmt(l.savingsLKR), width));
  }
  out.push(rule);
  if (toNumber(sale.savingsLKR) > 0) out.push(spread("Total savings", fmt(sale.savingsLKR), width));
  out.push(spread("TOTAL LKR", fmt(sale.totalLKR), width));
  const p = sale.payment;
  if (p) {
    out.push(spread("Paid by", PAYMENT_LABELS[p.method] || p.method, width));
    if (p.tenderedLKR != null) out.push(spread("Cash", fmt(p.tenderedLKR), width));
    if (p.changeLKR != null) out.push(spread("Change", fmt(p.changeLKR), width));
    if (p.status === "UNPAID") out.push(center("** NOT PAID YET **", width));
  }
  if (sale.status === "VOIDED") out.push(center("** VOIDED **", width));
  out.push(rule);
  if (shop.receiptFooter) out.push(center(shop.receiptFooter, width));
  return out;
}

/** @type {any} */
let escposPrinter = null;

async function getEscpos(cfg) {
  if (escposPrinter) return escposPrinter;
  const { printer: ThermalPrinter, types } = require("node-thermal-printer");
  escposPrinter = new ThermalPrinter({ type: types.EPSON, interface: cfg.iface, width: cfg.width, removeSpecialCharacters: true });
  return escposPrinter;
}

/** @param {any} sale @param {any} shop */
async function printReceipt(sale, shop) {
  const cfg = config();
  const lines = receiptLines(sale, shop, cfg.width);
  if (cfg.type === "none") {
    return { printed: false, message: "No receipt printer is set up. Use Print in the receipt window instead." };
  }
  if (cfg.type === "console") {
    console.log(`\n${lines.join("\n")}\n`);
    return { printed: true, message: "Receipt sent to the server terminal (test printer)." };
  }
  if (cfg.type !== "escpos") return { printed: false, message: `Unknown PRINTER_TYPE "${cfg.type}"` };
  if (!cfg.iface) return { printed: false, message: "Set PRINTER_INTERFACE in .env" };

  const printer = await getEscpos(cfg);
  if (!(await printer.isPrinterConnected())) {
    return { printed: false, message: `Printer not reachable at ${cfg.iface}` };
  }
  printer.clear();
  for (const line of lines) {
    const isTotal = line.startsWith("TOTAL");
    if (isTotal) printer.bold(true);
    printer.println(line);
    if (isTotal) printer.bold(false);
  }
  printer.cut();
  if (cfg.openDrawer && sale.payment?.method === "CASH") printer.openCashDrawer();
  await printer.execute();
  return { printed: true, message: "Receipt printed." };
}

function printerStatus() {
  const cfg = config();
  return { type: cfg.type, interface: cfg.type === "escpos" ? cfg.iface : null, width: cfg.width };
}

module.exports = { printReceipt, receiptLines, printerStatus };
