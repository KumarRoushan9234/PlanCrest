import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const api = process.env.API_URL || "http://localhost:8000";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // As in production, the API answers at the same address as the app
  server: { port: 5173, strictPort: true, proxy: { "/api": api } },
  preview: { proxy: { "/api": api } },
});
