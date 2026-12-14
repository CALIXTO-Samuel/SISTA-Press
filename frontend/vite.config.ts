import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages uses a project subpath; the desktop build uses relative assets.
  base: process.env.VITE_DESKTOP_BUILD === "1" ? "./" : "/SISTA-Press/",
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
});
