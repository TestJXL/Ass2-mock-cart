import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Proxies /api/* to FastAPI on :8000 so the frontend can call same-origin URLs.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
