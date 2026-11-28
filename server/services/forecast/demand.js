/**
 * Demand forecast — how many units of a product will sell in the next N days.
 *
 * A transparent "heuristic" model (no training needed, works offline):
 *   1. average daily sales over the last 28 days
 *   2. × Sri Lankan calendar effects for each upcoming day
 *      (festival days and the weeks before them, salary week, Poya, monsoon)
 *   3. a P10–P90 range from how much daily sales jump around
 *
 * Pure function — unit tested in tests/demand.test.js.
 */
const calendar = require("../../../ai/calendar/sriLankaCalendar");

const MODEL_VERSION = "kade-heuristic-2.0";
const EFFECT = Object.freeze({
  festivalDay: 1.6,
  festivalSeason: 1.25,
  salaryWeek: 1.15,
  poya: 1.1,
  monsoon: 0.92,
});
const Z_P90 = 1.2815515655446004;

/** @param {number[]} a */
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
/** @param {number[]} a */
function stdDev(a) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}

/** Multiplier for one future day. @param {any} f calendar features */
function calendarEffect(f) {
  let m = 1;
  if (f.isFestivalDay) m *= EFFECT.festivalDay;
  else if (f.inSinhalaTamilNewYearWindow || f.inEidAlFitrWindow || f.inDeepavaliWindow || f.inChristmasWindow) {
    m *= EFFECT.festivalSeason;
  }
  if (f.inSalaryWindow) m *= EFFECT.salaryWeek;
  if (f.isPoyaDay) m *= EFFECT.poya;
  if (f.inMonsoonYala || f.inMonsoonMaha) m *= EFFECT.monsoon;
  return m;
}

/** @param {number} units expected units in the horizon */
function demandLevel(units) {
  if (units < 2) return "very_low";
  if (units < 5) return "low";
  if (units < 15) return "medium";
  if (units < 30) return "high";
  return "very_high";
}

/**
 * @param {number[]} dailyHistory  units per day, oldest first
 * @param {{ horizonDays?: number, asOf?: Date }} [options]
 */
function forecastDemand(dailyHistory, { horizonDays = 7, asOf = new Date() } = {}) {
  const recent = (Array.isArray(dailyHistory) ? dailyHistory : []).slice(-28);
  const perDay = mean(recent);
  const spread = stdDev(recent);

  let effect = 0;
  const reasons = new Set();
  for (let i = 1; i <= horizonDays; i += 1) {
    const day = new Date(asOf);
    day.setDate(day.getDate() + i);
    const f = calendar.getCalendarFeatures(day);
    effect += calendarEffect(f);
    if (f.isFestivalDay || f.inSinhalaTamilNewYearWindow || f.inEidAlFitrWindow || f.inDeepavaliWindow || f.inChristmasWindow) reasons.add("festival season");
    if (f.inSalaryWindow) reasons.add("salary week");
    if (f.isPoyaDay) reasons.add("Poya day");
  }

  const expected = Math.max(0, perDay * effect);
  const range = spread * Math.sqrt(horizonDays) * Z_P90;
  const baseline = perDay * horizonDays;
  let trend = "steady";
  if (baseline > 0 && expected / baseline > 1.1) trend = "rising";
  if (baseline > 0 && expected / baseline < 0.9) trend = "falling";

  return {
    horizonDays,
    expectedUnits: Math.round(expected * 10) / 10,
    low: Math.max(0, Math.round((expected - range) * 10) / 10),
    high: Math.round(Math.max(expected, expected + range) * 10) / 10,
    avgPerDay: Math.round(perDay * 100) / 100,
    confidence: Math.round(Math.min(0.9, 0.4 + recent.filter((x) => x > 0).length / 56) * 100) / 100,
    level: demandLevel(expected),
    trend,
    reasons: [...reasons],
    model: MODEL_VERSION,
  };
}

module.exports = { forecastDemand, calendarEffect, demandLevel, MODEL_VERSION };
