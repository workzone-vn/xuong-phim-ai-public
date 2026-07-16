/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const API = "http://localhost:7777";

export default defineConfig({
  root: path.resolve(__dirname),
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": API,
      "/public": API,
      "/out": API,
      // Remotion staticFile("audio/x.mp3") → "/audio/x.mp3"; map media roots to backend /public.
      "/audio": { target: API, rewrite: (p) => "/public" + p },
      "/images": { target: API, rewrite: (p) => "/public" + p },
      "/anim": { target: API, rewrite: (p) => "/public" + p },
      "/sfx": { target: API, rewrite: (p) => "/public" + p },
      "/music": { target: API, rewrite: (p) => "/public" + p },
      "/assets": { target: API, rewrite: (p) => "/public" + p },
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
