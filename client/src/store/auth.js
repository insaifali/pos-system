import { create } from "zustand";
import { api, getToken, setToken, whenSessionEnds } from "../lib/api";
import { ROLE_RANK } from "../lib/constants";

/** Who is signed in. */
export const useAuth = create((set, get) => ({
  user: null,
  ready: false,
  notice: null,

  async restore() {
    if (!getToken()) return set({ ready: true });
    try {
      set({ user: await api.me(), ready: true });
    } catch {
      setToken(null);
      set({ user: null, ready: true });
    }
  },

  async signIn(email, password) {
    const { token, user } = await api.login(email, password);
    setToken(token);
    set({ user, notice: null });
    return user;
  },

  async createOwner(details) {
    const { token, user } = await api.createOwner(details);
    setToken(token);
    set({ user, notice: null });
    return user;
  },

  signOut(notice = null) {
    setToken(null);
    set({ user: null, notice });
  },

  can(minRole) {
    const u = get().user;
    return !!u && (ROLE_RANK[u.role] || 0) >= ROLE_RANK[minRole];
  },
}));

whenSessionEnds((message) => useAuth.getState().signOut(message || "Please sign in again."));
