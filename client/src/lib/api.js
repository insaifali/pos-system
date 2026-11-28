/**
 * Every call to the Kade POS server goes through here.
 * It adds the sign-in token and turns server errors into normal JavaScript
 * errors carrying the server's message, so screens can show it directly.
 */

// In the desktop app the screens are loaded from a file, so the full server
// address is needed. In the browser, Vite (dev) or Express (npm start) serve
// the screens and /api on the same address.
const API_BASE =
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined" && window.location.protocol === "file:" ? "http://localhost:3000/api" : "/api");

const TOKEN_KEY = "kade.token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Called when the server says the session has ended (set by the auth store). */
let onSessionEnded = () => {};
export function whenSessionEnds(fn) {
  onSessionEnded = fn;
}

/**
 * @param {string} path  e.g. "/products"
 * @param {{ method?: string, body?: any, query?: Record<string, any> }} [opts]
 * @returns {Promise<any>} the whole JSON response ({ data, ... })
 */
export async function request(path, { method = "GET", body, query } = {}) {
  let url = API_BASE + path;
  if (query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    if (params.size) url += `?${params}`;
  }
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach the Kade POS server. Is it running? (npm run dev)");
  }
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && token) onSessionEnded(json.message);
  if (!res.ok) {
    const err = new Error(json.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return json;
}

const get = async (p, query) => (await request(p, { query })).data;
const post = async (p, body = {}) => (await request(p, { method: "POST", body })).data;
const put = async (p, body) => (await request(p, { method: "PUT", body })).data;
const del = async (p) => (await request(p, { method: "DELETE" })).data;

export const api = {
  // Sign in
  firstRun: () => get("/auth/first-run"),
  createOwner: (body) => post("/auth/first-run", body),
  login: (email, password) => post("/auth/login", { email, password }),
  me: () => get("/auth/me"),
  changePassword: (currentPassword, newPassword) => post("/auth/change-password", { currentPassword, newPassword }),

  // Shelf
  products: (query) => request("/products", { query }),
  product: (id) => get(`/products/${id}`),
  productByBarcode: (code) => get(`/products/barcode/${encodeURIComponent(code)}`),
  addProduct: (body) => post("/products", body),
  updateProduct: (id, body) => put(`/products/${id}`, body),
  changeStock: (id, body) => post(`/products/${id}/stock`, body),
  removeProduct: (id) => del(`/products/${id}`),

  sections: () => get("/categories"),
  addSection: (name) => post("/categories", { name }),
  renameSection: (id, name) => put(`/categories/${id}`, { name }),
  removeSection: (id) => del(`/categories/${id}`),

  // Till and bills
  checkout: (body) => post("/sales", body),
  sales: (query) => request("/sales", { query }),
  sale: (id) => get(`/sales/${id}`),
  markPaid: (id, reference) => post(`/sales/${id}/mark-paid`, { reference }),
  voidSale: (id, reason) => post(`/sales/${id}/void`, { reason }),
  printReceipt: (id) => post(`/sales/${id}/print`),

  // Promotions
  promotions: () => get("/promotions"),
  startPromotion: (body) => post("/promotions", body),
  endPromotion: (id) => post(`/promotions/${id}/end`),
  promotionIdeas: () => get("/promotions/suggestions"),

  // Insights
  overview: () => get("/insights/overview"),
  stockOutlook: () => get("/insights/stock"),
  aiSummary: () => get("/insights/ai-summary"),
  writeAiSummary: () => post("/insights/ai-summary"),

  // Settings
  shop: () => get("/settings/shop"),
  saveShop: (body) => put("/settings/shop", body),
  system: () => get("/settings/system"),
  syncNow: () => post("/settings/sync-now"),
  users: () => get("/users"),
  addUser: (body) => post("/users", body),
  updateUser: (id, body) => put(`/users/${id}`, body),
  resetPassword: (id, newPassword) => post(`/users/${id}/reset-password`, { newPassword }),
};
