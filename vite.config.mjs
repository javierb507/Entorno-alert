import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { api } from "./server/api.mjs";
function setup(server) {
  server.middlewares.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    );
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "geolocation=(self), camera=(), microphone=()",
    );
    next();
  });
  server.middlewares.use("/api", api);
}
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: { municipios: ["./data/towns.json"], mapa: ["leaflet"] },
      },
    },
  },
  plugins: [
    react(),
    { name: "avisos", configureServer: setup, configurePreviewServer: setup },
  ],
});
