import { defineConfig } from "vite";

export default defineConfig({
  base: "/living-cathedral-of-coral/",
  build: {
    outDir: "dist",
    sourcemap: false,
    target: "es2022"
  }
});
