import { defineConfig } from "vite";
import { resolve } from "path";
export default defineConfig({
  clearScreen: false,
  build: {
    outDir: "dist-diag",
    emptyOutDir: true,
    rollupOptions: {
      input: { main: resolve(__dirname, "index-diag.html") },
    },
  },
});
