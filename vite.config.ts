import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, /api is proxied to the Flask backend so the browser needs no CORS rules.
const backend = process.env.JARVIS_BACKEND || "http://localhost:5050";
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, proxy: { "/api": { target: backend, changeOrigin: true } } },
});
