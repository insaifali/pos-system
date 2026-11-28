// Vite settings for the screens (React).
//   npm run dev  → http://localhost:5173, API calls to /api go to the server on PORT (3000)
//   npm run build → client/dist (used by "npm start" and the desktop app)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Read PORT from the project's .env so the proxy follows it.
function apiPort() {
  try {
    const env = readFileSync(fileURLToPath(new URL("../.env", import.meta.url)), "utf8");
    const m = env.match(/^PORT\s*=\s*"?(\d+)"?/m);
    return m ? m[1] : "3000";
  } catch {
    return "3000";
  }
}

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": `http://localhost:${apiPort()}` },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
