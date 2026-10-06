import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // Permette di aprire l'app tramite un tunnel Cloudflare (indirizzi *.trycloudflare.com).
    allowedHosts: [".trycloudflare.com"],
    // Le chiamate /api vengono inoltrate al server locale: da fuori si vede solo il frontend,
    // il server (e OmniRoute) restano raggiungibili solo dal tuo PC.
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
      },
    },
  },
});
