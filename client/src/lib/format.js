/** Formatting helpers. Money is always shown in LKR with the en-LK locale. */

export function toNum(v) {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

/** 1250 → "1,250.00" */
export function money(v) {
  return toNum(v).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** 1250 → "LKR 1,250.00" */
export function lkr(v) {
  return `LKR ${money(v)}`;
}

/** Whole rupees for tiles and charts: 1250 → "1,250" */
export function rupees(v) {
  return Math.round(toNum(v)).toLocaleString("en-LK");
}

/** Short form for chart labels: 1,161,690 → "1.16M", 12,950 → "13K" */
export function short(v) {
  const n = toNum(v);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (Math.abs(n) >= 1e3) return `${Math.round(n / 1e3)}K`;
  return String(Math.round(n));
}

export function date(v) {
  if (!v) return "—";
  const d = new Date(v);
  return d.toLocaleDateString("en-LK", { day: "numeric", month: "short", year: "numeric" });
}

export function time(v) {
  if (!v) return "";
  return new Date(v).toLocaleTimeString("en-LK", { hour: "2-digit", minute: "2-digit" });
}

export function dateTime(v) {
  if (!v) return "—";
  return `${date(v)}, ${time(v)}`;
}

/** Local YYYY-MM-DD (for date inputs and API filters). */
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

export function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export function plural(n, word, many = `${word}s`) {
  return `${n.toLocaleString("en-LK")} ${n === 1 ? word : many}`;
}
