
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ["react", "react-dom", "three"]
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true
  }
});