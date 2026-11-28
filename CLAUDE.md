# Kade POS — notes for AI coding assistants

Grocery-shop point of sale for Sri Lanka. Offline-first is a hard requirement.

## Stack
- `server/` Node 22+, Express 5, CommonJS. Prisma 6 + SQLite (`prisma/kade.db`).
- `client/` React 19 + React Router 7 (HashRouter) + Zustand 5, Vite 8, plain CSS in `client/src/styles.css`.
- `electron/` desktop shell. `ai/calendar/` Sri Lankan calendar features for forecasting.

## Commands
`npm run setup` (first time) · `npm run dev` · `npm test` · `npm run lint` · `npm run db:reset`

## Rules
- SQLite has no enums: allowed values live in `server/lib/constants.js`.
- Every write goes through `saveChanges()` in `server/services/outbox.js` (one transaction + outbox rows for cloud backup).
- Prices are computed only in `server/services/pricing.js`; never trust prices from the client.
- Money/stock changes live in services (`saleService`, `stockService`, `promotionService`); routes validate and call them.
- Throw `httpError(message, status)` from `server/lib/util.js`; messages are shown to users, so write them in plain English.
- Day keys use `dayKey()` (local time), never `toISOString()`.
- Cashiers must never receive `costLKR` / `unitCostLKR`.
- Roles: CASHIER < MANAGER < ADMIN (`requireRole` server-side, `useAuth().can()` client-side).
- UI copy: sentence case, plain verbs, LKR with `en-LK` formatting.
