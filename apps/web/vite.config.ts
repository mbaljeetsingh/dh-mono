import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { voidPlugin } from "void";
import { defineConfig } from "vite-plus";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    // Void must come before the framework plugin: it supplies the Cloudflare runtime TanStack Start renders in.
    voidPlugin(),
    tanstackStart(),
    react(),
    tailwindcss(),
  ],
});
