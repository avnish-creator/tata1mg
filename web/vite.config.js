import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const webDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: webDir,
  plugins: [react(), tailwindcss()],
  resolve: {
    // The UI imports "@hub-service"; the full-stack build points it at the API client.
    alias: { "@hub-service": path.join(webDir, "src/services/apiService.js") },
  },
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8080" },
    fs: { allow: [path.resolve(webDir, "..")] }, // ../shared is imported by the UI
  },
  build: { outDir: path.join(webDir, "dist"), emptyOutDir: true },
});
