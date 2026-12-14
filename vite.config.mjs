import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { api } from "./server/api.mjs";
function setup(server) {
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
