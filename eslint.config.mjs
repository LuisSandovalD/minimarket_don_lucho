import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypeScript,

  // Configuración específica para Vite y Capacitor.
  {
    files: ["mobile/**/*.{ts,tsx,js,jsx}"],
    rules: {
      "@next/next/no-img-element": "off",
      "@next/next/no-location-assign-relative-destination": "off",
    },
  },

  // Exclusión de archivos generados y directorios de compilación.
  globalIgnores([
    ".next/**",
    ".next-desktop/**",
    ".desktop-stage/**",
    ".desktop-cache/**",
    ".gradle-mobile/**",
    ".capacitor-web/**",
    ".idea/**",
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    "prisma/migrations/**",
    "android/**",
    "ios/**",
    "dist/**",
    "desktop/**",
    ".github/modernize/.runtime/**",
  ]),
]);