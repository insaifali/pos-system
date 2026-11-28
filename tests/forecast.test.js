const { forecastDemand, demandLevel } = require("../server/services/forecast/demand");
const { findPairs } = require("../server/services/forecast/basket");
const { restockAdvice } = require("../server/services/forecast/restock");

describe("forecastDemand", () => {
  test("no history means no expected sales", () => {
    const f = forecastDemand([], { horizonDays: 7 });
    expect(f.expectedUnits).toBe(0);
    expect(f.level).toBe("very_low");
  });

  test("steady 4 a day is roughly 28 a week (calendar effects stay modest)", () => {
    const f = forecastDemand(new Array(28).fill(4), { horizonDays: 7, asOf: new Date(2026, 6, 8) });
    expect(f.expectedUnits).toBeGreaterThan(20);
    expect(f.expectedUnits).toBeLessThan(45);
    expect(f.low).toBeLessThanOrEqual(f.expectedUnits);
    expect(f.high).toBeGreaterThanOrEqual(f.expectedUnits);
  });

  test("demand levels", () => {
    expect(demandLevel(1)).toBe("very_low");
    expect(demandLevel(10)).toBe("medium");
    expect(demandLevel(40)).toBe("very_high");
  });
});

describe("restockAdvice", () => {
  test("out of stock always suggests an order", () => {
    const a = restockAdvice({ stockQty: 0, reorderLevel: 10 }, { expectedUnits: 14, horizonDays: 7 });
    expect(a.status).toBe("OUT");
    expect(a.reorderQty).toBe(38); // 2/day × 14 days + 10 safety − 0
  });
  test("low when below reorder level", () => {
    expect(restockAdvice({ stockQty: 5, reorderLevel: 10 }, { expectedUnits: 1, horizonDays: 7 }).status).toBe("LOW");
  });
  test("slow mover when stock lasts very long", () => {
    const a = restockAdvice({ stockQty: 48, reorderLevel: 6 }, { expectedUnits: 1.75, horizonDays: 7 });
    expect(a.status).toBe("SLOW");
    expect(a.daysLeft).toBe(192);
    expect(a.reorderQty).toBe(0);
  });
});

describe("findPairs", () => {
  test("finds items bought together", () => {
    const lines = [
      { saleId: "1", productId: "bread" }, { saleId: "1", productId: "eggs" },
      { saleId: "2", productId: "bread" }, { saleId: "2", productId: "eggs" },
      { saleId: "3", productId: "rice" },
      { saleId: "4", productId: "bread" },
    ];
    const pairs = findPairs(lines);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ a: "bread", b: "eggs", bills: 2 });
    expect(pairs[0].lift).toBeGreaterThan(1);
  });
});
