import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypeScript,
  globalIgnores([
    ".next/**",
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    "prisma/migrations/**",
    ".next-desktop/**",
    ".desktop-stage/**",
    ".desktop-cache/**",
    ".gradle-mobile/**",
    ".capacitor-web/**",
    "android/**",
    "ios/**",
    "dist/**",
    ".capacitor-web/**",
    ".gradle-mobile/**",
    "android/**",
    "ios/**",
    "desktop/**",
    ".github/modernize/.runtime/**"
  ])
]);
