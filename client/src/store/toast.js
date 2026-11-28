import { create } from "zustand";

export const useToasts = create((set) => ({
  items: [],
  push(message, tone = "ok") {
    const id = Math.random().toString(36).slice(2);
    set((s) => ({ items: [...s.items, { id, message, tone }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((t) => t.id !== id) })), tone === "error" ? 6000 : 3800);
  },
}));

export const toast = {
  ok: (m) => useToasts.getState().push(m, "ok"),
  error: (m) => useToasts.getState().push(m, "error"),
};
