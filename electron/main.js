/**
 * Kade POS desktop window (Electron).
 *
 *   Development:  run "npm run dev" in one terminal, then "npm run electron"
 *                 in another — the window shows http://localhost:5173.
 *   Installed app: this file prepares the database in the user's app-data
 *                 folder, starts the API server and opens client/dist.
 */
const { app, BrowserWindow, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn } = require("child_process");

const PORT = Number(process.env.PORT) || 3000;
const isDev = !app.isPackaged;
let serverProcess = null;

function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.join(" ")}\n`;
  try {
    fs.appendFileSync(path.join(app.getPath("userData"), "kade.log"), line);
  } catch {
    /* ignore */
  }
  console.log(...args);
}

/** Run a Node script with Electron's built-in Node. */
function runNode(script, args, env) {
  return spawn(process.execPath, [script, ...args], {
    cwd: app.getAppPath(),
    env: { ...process.env, ...env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function prepareEnvironment() {
  const dataDir = path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dataDir, { recursive: true });

  const secretFile = path.join(app.getPath("userData"), "jwt-secret.txt");
  if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString("hex"));

  return {
    NODE_ENV: "production",
    PORT: String(PORT),
    DATABASE_URL: `file:${path.join(dataDir, "kade.db").replace(/\\/g, "/")}`,
    JWT_SECRET: fs.readFileSync(secretFile, "utf8").trim(),
  };
}

/** Create or update the database tables (safe to run every start). */
function updateDatabase(env) {
  const cli = path.join(app.getAppPath(), "node_modules", "prisma", "build", "index.js");
  return new Promise((resolve, reject) => {
    const child = runNode(cli, ["db", "push", "--skip-generate"], env);
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(output || `prisma exited with ${code}`))));
  });
}

function startServer(env) {
  serverProcess = runNode(path.join(app.getAppPath(), "server", "index.js"), [], env);
  serverProcess.stdout.on("data", (d) => log("[api]", String(d).trim()));
  serverProcess.stderr.on("data", (d) => log("[api:error]", String(d).trim()));
}

async function waitForServer(timeoutMs = 30_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const res = await fetch(`http://localhost:${PORT}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("The API server did not start in time");
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: "Kade POS",
    backgroundColor: "#eef3f0",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  // Links to websites open in the normal browser, not inside the till.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  if (isDev) win.loadURL("http://localhost:5173");
  else win.loadFile(path.join(app.getAppPath(), "client", "dist", "index.html"));
}

app.whenReady().then(async () => {
  try {
    if (!isDev) {
      const env = prepareEnvironment();
      await updateDatabase(env);
      startServer(env);
      await waitForServer();
    }
    createWindow();
  } catch (err) {
    log("Startup failed:", err instanceof Error ? err.stack : err);
    dialog.showErrorBox("Kade POS couldn't start", `${err instanceof Error ? err.message : err}\n\nLog file: ${path.join(app.getPath("userData"), "kade.log")}`);
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => serverProcess?.kill());
