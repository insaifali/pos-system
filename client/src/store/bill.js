import { create } from "zustand";

/**
 * The bill being rung up at the till. Kept in memory, so it survives moving
 * between screens (e.g. checking stock) but not closing the app.
 * Each line keeps a copy of the product so prices show instantly.
 */
export const useBill = create((set, get) => ({
  lines: [], // [{ product, qty }]

  add(product, qty = 1) {
    const lines = get().lines;
    const i = lines.findIndex((l) => l.product.id === product.id);
    if (i === -1) return set({ lines: [...lines, { product, qty }] });
    const next = [...lines];
    next[i] = { product, qty: next[i].qty + qty };
    set({ lines: next });
  },

  setQty(productId, qty) {
    if (qty <= 0) return get().remove(productId);
    set({ lines: get().lines.map((l) => (l.product.id === productId ? { ...l, qty } : l)) });
  },

  remove(productId) {
    set({ lines: get().lines.filter((l) => l.product.id !== productId) });
  },

  /** Refresh product details (price, stock, promotion) after reloading the shelf. */
  refresh(productsById) {
    set({
      lines: get()
        .lines.filter((l) => productsById.has(l.product.id))
        .map((l) => ({ ...l, product: productsById.get(l.product.id) })),
    });
  },

  clear() {
    set({ lines: [] });
  },

  qtyOf(productId) {
    return get().lines.find((l) => l.product.id === productId)?.qty || 0;
  },
}));
