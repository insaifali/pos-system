# Kade POS

**A point-of-sale (till) system for small grocery shops in Sri Lanka.**
Ring up bills, take cash / card / LankaQR / credit, track stock, run offers and see what to restock — and keep selling when the internet is down.

![Till](docs/screenshots/02-till.png)

| | |
|---|---|
| ![Payment](docs/screenshots/03-payment.png) | ![Receipt](docs/screenshots/04-receipt.png) |
| ![Sales history](docs/screenshots/05-sales.png) | ![Products](docs/screenshots/06-products.png) |
| ![Offers](docs/screenshots/07-offers.png) | ![Insights](docs/screenshots/08-insights.png) |

---

## Run it in VS Code (step by step, for beginners)

You only do steps 1–5 **once**. After that, starting the app is just step 6.

### 1. Install the tools (once per computer)

| Tool | Why | Get it |
|---|---|---|
| **Node.js 22 or newer** (LTS) | runs the app | https://nodejs.org → download the **LTS** version and install it |
| **VS Code** | the code editor | https://code.visualstudio.com |

Check Node.js is installed: open a terminal (on Mac: the *Terminal* app) and type

```bash
node -v
```

You should see something like `v22.x.x` or `v24.x.x`. If you see "command not found", restart the computer after installing Node.js and try again.

### 2. Open the project in VS Code

1. Unzip `kade-pos.zip` somewhere easy, e.g. your *Documents* folder.
2. Open VS Code → **File → Open Folder…** → choose the `kade-pos` folder (the one that contains `package.json`).
3. If VS Code asks *"Do you trust the authors?"* click **Yes, I trust the authors**.
4. Open the built-in terminal: menu **Terminal → New Terminal** (or press <kbd>Ctrl</kbd>+<kbd>`</kbd>). A panel opens at the bottom — all the commands below are typed there, then press <kbd>Enter</kbd>.

### 3. Install the packages

```bash
npm install
```

This downloads everything the app needs into a `node_modules` folder. It takes 1–3 minutes the first time. Yellow `npm warn` lines are normal; only red `npm error` lines are a problem.

### 4. Set up the database and demo data

```bash
npm run setup
```

This one command:
- creates your `.env` settings file (with a random secret key),
- creates the database file `prisma/kade.db`,
- fills it with demo products and eight weeks of demo sales so every screen has something to show.

### 5. (Optional) Look at the settings

Open the `.env` file in VS Code. You don't need to change anything to get started. Optional extras (AI summaries, cloud backup, receipt printer) are explained inside the file.

### 6. Start the app

```bash
npm run dev
```

Wait until you see both of these lines in the terminal:

```
[api] ✔ Kade POS API ready on http://localhost:3000/api
[web]   ➜  Local:   http://localhost:5173/
```

Then open **http://localhost:5173** in your browser (or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+click the link in the terminal).

**Sign in** with one of the demo accounts (you can also click them on the sign-in screen):

| Account | Password | Can do |
|---|---|---|
| admin@kade.lk | admin123 | everything, incl. staff accounts and shop details |
| manager@kade.lk | manager123 | stock, prices, offers, void bills, Insights |
| cashier@kade.lk | cashier123 | the till and sales history |

**To stop the app:** click in the terminal and press <kbd>Ctrl</kbd>+<kbd>C</kbd>.
**To start it again tomorrow:** open the folder in VS Code, open a terminal, run `npm run dev`.

### Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | start the app (server + screens) with auto-reload when you edit code |
| `npm run db:reset` | ⚠ wipe the database and reload the demo data |
| `npm run db:studio` | open a website to browse/edit the database tables directly |
| `npm test` | run the automatic tests (pricing, payments, forecasts) |
| `npm run lint` | check the code for mistakes |
| `npm run build` then `npm start` | run the finished version on http://localhost:3000 (no auto-reload) |
| `npm run electron` | open the desktop window (run `npm run dev` in another terminal first) |
| `npm run package` | build a desktop installer (`.exe` on Windows, `.dmg` on Mac) into `dist-electron/` |

### If something goes wrong

| You see | Fix |
|---|---|
| `npm: command not found` | Node.js isn't installed, or VS Code was open before you installed it — restart VS Code. |
| `Missing JWT_SECRET … in your .env file` | Run `npm run setup`. |
| `Can't open the database` | Run `npm run db:push` then `npm run db:seed`. |
| `Port 3000 is already in use` | Another copy is running — close other terminals, or set `PORT=3001` in `.env`. |
| `Port 5173 is in use` | Close the other terminal that's running `npm run dev`. |
| Sign-in says *Can't reach the Kade POS server* | The API isn't running — check the terminal for a red error above the `[web]` lines. |
| `@prisma/client did not initialize yet` | Run `npm run db:generate`, then `npm run dev` again. |
| Anything else odd | Stop the app, delete the `node_modules` folder, run `npm install` and `npm run dev` again. |

---

## What it does

**Till (checkout)**
- Scan barcodes (a USB scanner types into the search box) or tap product tiles, by shelf section
- Quantities, remove lines, live total with offer savings; can't sell more than is in stock
- Payment: cash (quick note buttons + change), card, LankaQR / wallet, bank transfer, credit (pay later, with customer name)
- Receipt on screen, browser printing (80 mm layout) or an ESC/POS thermal printer
- Keyboard: <kbd>F2</kbd> scan/search, <kbd>Enter</kbd> add, <kbd>F9</kbd> pay, <kbd>Esc</kbd> close

**Sales history** — filter by date, status, payment type, receipt number, customer or product; reprint; managers mark credit/transfer bills paid or void a bill (items go back into stock).

**Products & stock** — add/edit products with barcode, cost and selling price, margin; receive deliveries, record damaged/expired items, shelf counts — every change is kept in a stock history with the balance after it; archive products that were sold before; shelf sections.

**Offers** — percent-off or rupees-off on a product with an end date; one live offer per product; suggestions for slow-moving stock and items bought together.

**Insights** (managers) — today vs. this time yesterday, month sales and profit after cost of goods, 14-day chart, payment mix, busiest hour, best sellers, money still owed, and a **restock list** that forecasts the next 7 days using the Sri Lankan calendar (Avurudu, Eid, Deepavali, Christmas seasons, salary week, Poya, monsoon). Optional plain-language summary written by Claude.

**Settings** — shop details for receipts, change password, staff accounts and roles (admin), system status (backup, printer).

**Works offline** — everything is saved in a database file on the computer first. With Supabase details in `.env`, changes are also backed up to the cloud automatically whenever the internet is available.

## Tech stack

| Part | Technology |
|---|---|
| Screens | React 19, React Router 7, Zustand 5, Vite 8, plain CSS (no UI framework) |
| Server | Node.js 22+, Express 5, JSON Web Tokens, bcrypt, Helmet, rate limiting |
| Database | SQLite via Prisma 6 (one file, no database server to install) |
| Optional | Supabase cloud backup, Claude API summaries, ESC/POS receipt printers |
| Desktop | Electron 41 + electron-builder |
| Quality | Jest tests, ESLint 9, Prettier |

## How the code is organised

```
kade-pos/
├─ client/                 the screens (React)
│  └─ src/
│     ├─ pages/            one file per screen: Till, Sales, Products, Promotions, Insights, Settings, Help, SignIn
│     ├─ components/       shared pieces: Layout, dialogs, receipt, icons, chart
│     ├─ store/            app state: who is signed in, the current bill, pop-up messages
│     ├─ lib/              api.js (talks to the server), formatting, constants
│     └─ styles.css        the whole design system (colours, buttons, tables…)
├─ server/                 the API (Express)
│  ├─ routes/              URL → code: /api/products, /api/sales, …
│  ├─ services/            the business rules
│  │  ├─ pricing.js        how a bill is priced and paid (unit tested)
│  │  ├─ saleService.js    checkout, mark paid, void — each in one database transaction
│  │  ├─ stockService.js   deliveries, write-offs, shelf counts
│  │  ├─ promotionService.js, insights.js, forecast/ (demand, restock, bought-together)
│  │  └─ outbox.js + cloudSync.js   offline-first saving and cloud backup
│  ├─ middleware/          sign-in checks, error messages
│  └─ index.js             starts the server
├─ prisma/                 schema.prisma (database tables) and seed.js (demo data)
├─ ai/calendar/            Sri Lankan holidays and festival dates used by the forecast
├─ electron/               the desktop app window
├─ tests/                  automatic tests (npm test)
└─ .env.example            settings template (copied to .env by npm run setup)
```

### Rules the code follows

- **The server decides every price.** The till sends only product IDs and quantities; prices, offers, totals and change are recalculated in `server/services/pricing.js`.
- **A sale is all-or-nothing.** Stock, the sale, its lines, the payment and the stock history are saved in one transaction — if anything fails, nothing is saved.
- **Stock can't go below zero**, even with two tills selling the last item at the same moment.
- **Stock is never edited directly** — every change is a stock movement with a reason and the balance after it.
- **Cashiers never see cost prices or profit.**
- **Dates use the shop's local time** (Sri Lanka is UTC+5:30), so early-morning sales land on the right day.

## Optional features

Set these in `.env`, then restart `npm run dev`:

- **AI summaries:** `ANTHROPIC_API_KEY=sk-ant-…` (from https://console.anthropic.com)
- **Cloud backup:** create a free Supabase project, open its **SQL Editor**, paste the whole of `docs/supabase-tables.sql` and press **Run**. Then set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` (Project Settings → API → `service_role` key) in `.env`. Settings → System in the app shows how many changes are waiting and when the last backup ran.
- **Receipt printer:** `PRINTER_TYPE=escpos` and `PRINTER_INTERFACE=tcp://192.168.1.50:9100` (network) or `printer:EPSON_TM_T82` (Windows). Use `PRINTER_TYPE=console` to test without a printer.

## Desktop app

`npm run package` builds an installer. The installed app keeps its database in the user's app-data folder, creates the tables on first start and asks for the owner account (no demo data).

## License

ISC © [Saif Ali](https://github.com/insaifali)
