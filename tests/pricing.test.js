const { promoUnitPrice, priceBasket, takePayment } = require("../server/services/pricing");

const products = new Map([
  ["rice", { id: "rice", name: "Nadu rice 5 kg", priceLKR: 1450, costLKR: 1310, stockQty: 10, active: true }],
  ["milk", { id: "milk", name: "Fresh milk 1 L", priceLKR: 480, costLKR: 415, stockQty: 2, active: true }],
  ["old", { id: "old", name: "Old item", priceLKR: 100, stockQty: 50, active: false }],
]);

describe("promoUnitPrice", () => {
  test("no promotion keeps the list price", () => expect(promoUnitPrice(480, null)).toBe(480));
  test("percent off rounds to cents", () => expect(promoUnitPrice(333.33, { type: "PERCENT", value: 10 })).toBe(300));
  test("amount off", () => expect(promoUnitPrice(480, { type: "AMOUNT", value: 40 })).toBe(440));
  test("never below zero", () => expect(promoUnitPrice(100, { type: "AMOUNT", value: 500 })).toBe(0));
});

describe("priceBasket", () => {
  test("merges repeated scans and totals correctly", () => {
    const bill = priceBasket(
      [
        { productId: "rice", qty: 1 },
        { productId: "milk", qty: 1 },
        { productId: "rice", qty: 2 },
      ],
      products,
    );
    expect(bill.lines).toHaveLength(2);
    expect(bill.lines.find((l) => l.productId === "rice").qty).toBe(3);
    expect(bill.totalLKR).toBe(1450 * 3 + 480);
    expect(bill.itemCount).toBe(4);
    expect(bill.savingsLKR).toBe(0);
  });

  test("applies promotions and reports savings", () => {
    const promos = new Map([["rice", { type: "PERCENT", value: 10, label: "Weekend deal" }]]);
    const bill = priceBasket([{ productId: "rice", qty: 2 }], products, promos);
    expect(bill.lines[0].unitPriceLKR).toBe(1305);
    expect(bill.subtotalLKR).toBe(2900);
    expect(bill.savingsLKR).toBe(290);
    expect(bill.totalLKR).toBe(2610);
    expect(bill.lines[0].promoLabel).toBe("Weekend deal (10% off)");
  });

  test("ignores any price sent by the browser", () => {
    const bill = priceBasket([{ productId: "milk", qty: 1, unitPriceLKR: 1 }], products);
    expect(bill.totalLKR).toBe(480);
  });

  test("rejects more than the stock on hand", () => {
    expect(() => priceBasket([{ productId: "milk", qty: 3 }], products)).toThrow("Only 2");
  });

  test("rejects archived products and bad quantities", () => {
    expect(() => priceBasket([{ productId: "old", qty: 1 }], products)).toThrow("no longer for sale");
    expect(() => priceBasket([{ productId: "rice", qty: 0 }], products)).toThrow("Quantity");
    expect(() => priceBasket([{ productId: "rice", qty: 1.5 }], products)).toThrow("Quantity");
    expect(() => priceBasket([], products)).toThrow("empty");
  });
});

describe("takePayment", () => {
  test("cash works out the change", () => {
    const p = takePayment(1930, { method: "cash", tenderedLKR: "2000" });
    expect(p).toMatchObject({ method: "CASH", status: "PAID", tenderedLKR: 2000, changeLKR: 70 });
  });
  test("cash short is refused", () => {
    expect(() => takePayment(1930, { method: "CASH", tenderedLKR: 1000 })).toThrow("short");
  });
  test("card and QR are paid at once", () => {
    expect(takePayment(500, { method: "CARD", reference: "123456" }).status).toBe("PAID");
    expect(takePayment(500, { method: "QR" }).status).toBe("PAID");
  });
  test("bank transfer and credit wait for a manager", () => {
    expect(takePayment(500, { method: "BANK_TRANSFER" }).status).toBe("UNPAID");
    expect(takePayment(500, { method: "CREDIT" }, "Mrs. Perera").status).toBe("UNPAID");
  });
  test("credit needs a customer name", () => {
    expect(() => takePayment(500, { method: "CREDIT" }, null)).toThrow("customer");
  });
  test("unknown method", () => {
    expect(() => takePayment(500, { method: "BITCOIN" })).toThrow("Choose how");
  });
});
