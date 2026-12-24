import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const root = path.resolve(__dirname);

export default defineConfig({
  root: path.join(root, "mobile"),
  publicDir: path.join(root, "public"),
  plugins: [react()],
  resolve: {
    alias: [
      { find: "@/modules/auth/actions", replacement: path.join(root, "mobile/shims/auth-actions.ts") },
      { find: "next/link", replacement: path.join(root, "mobile/shims/next-link.tsx") },
      { find: "next/navigation", replacement: path.join(root, "mobile/shims/next-navigation.ts") },
      { find: "next/image", replacement: path.join(root, "mobile/shims/next-image.tsx") },
      { find: "@", replacement: path.join(root, "src") },
    ],
  },
  define: {
    "process.env.NEXT_PUBLIC_LOGO_IMAGE": JSON.stringify("/images/logo.png"),
    "process.env.NEXT_PUBLIC_AUTH_IMAGE": JSON.stringify("/images/auth-minimarket.jpg"),
    "process.env.NEXT_PUBLIC_BRAND_BANNER": JSON.stringify("/images/brand-banner.png"),
    "process.env.NEXT_PUBLIC_MDL_DESKTOP": JSON.stringify("0"),
  },
  build: {
    outDir: path.join(root, ".capacitor-web"),
    emptyOutDir: true,
    sourcemap: true,
    target: "es2022",
  },
});
