export const ROLE_RANK = { CASHIER: 1, MANAGER: 2, ADMIN: 3 };
export const ROLE_LABELS = { CASHIER: "Cashier", MANAGER: "Manager", ADMIN: "Admin" };

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash", icon: "cash", paidNow: true },
  { value: "CARD", label: "Card", icon: "card", paidNow: true },
  { value: "QR", label: "LankaQR / wallet", icon: "qr", paidNow: true },
  { value: "BANK_TRANSFER", label: "Bank transfer", icon: "bank", paidNow: false },
  { value: "CREDIT", label: "Credit (pay later)", icon: "book", paidNow: false },
];
export const PAYMENT_LABELS = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label]));

export const SALE_STATUS = {
  PAID: { label: "Paid", tone: "green" },
  UNPAID: { label: "Waiting for money", tone: "amber" },
  VOIDED: { label: "Voided", tone: "red" },
};

export const STOCK_REASONS = [
  { value: "RECEIVED", label: "Delivery received", hint: "Adds to stock", verb: "Add" },
  { value: "RETURNED", label: "Customer return", hint: "Adds to stock", verb: "Add" },
  { value: "DAMAGED", label: "Damaged / expired", hint: "Removes from stock", verb: "Remove" },
  { value: "ADJUSTED", label: "Shelf count", hint: "Sets stock to what you counted", verb: "Counted" },
];
export const MOVEMENT_LABELS = {
  SALE: "Sold",
  RECEIVED: "Delivery",
  RETURNED: "Returned",
  DAMAGED: "Damaged / expired",
  ADJUSTED: "Shelf count",
  OPENING: "Opening stock",
};

export const UNITS = ["each", "pack", "bag", "bottle", "kg", "bar", "box", "jar", "loaf", "tray", "carton", "cup"];
