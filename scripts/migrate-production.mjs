// Only Vercel's production deployment may mutate the database during the build.
// A failed migration blocks deployment rather than publishing incompatible code.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
if (process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production" && process.env.MDL_DESKTOP_MODE !== "1") {
  const prisma = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));
  const result = spawnSync(process.execPath, [prisma, "migrate", "deploy"], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
