import { existsSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const output = resolve(root, ".capacitor-web");

// Never let a stale or provisional page survive a failed build.
rmSync(output, { recursive: true, force: true });

const vite = resolve(root, "node_modules", "vite", "bin", "vite.js");
if (!existsSync(vite)) throw new Error("Vite no está instalado. Ejecuta npm install antes de compilar la aplicación móvil.");
const result = spawnSync(process.execPath, [vite, "build", "--config", "vite.mobile.config.ts"], {
  cwd: root,
  stdio: "inherit",
  shell: false,
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const indexPath = resolve(output, "index.html");
if (!existsSync(indexPath)) throw new Error("Vite no generó .capacitor-web/index.html. Se cancela el empaquetado nativo.");
const html = readFileSync(indexPath, "utf8");
const forbidden = ["Los recursos móviles web aún no pueden exportarse", "arquitectura Next.js actual"];
if (forbidden.some(text => html.includes(text))) throw new Error("Se detectó una página provisional. Se cancela el empaquetado nativo.");
if (!/<script[^>]+src=["'][^"']*assets\//i.test(html)) throw new Error("El index móvil no referencia el bundle de aplicación. Se cancela el empaquetado nativo.");
const assets = resolve(output, "assets");
if (!existsSync(assets) || !readdirSync(assets).some(name => name.endsWith(".js")) || !readdirSync(assets).some(name => name.endsWith(".css"))) {
  throw new Error("Faltan los bundles JavaScript o CSS móviles. Se cancela el empaquetado nativo.");
}

console.log("Recursos móviles reales generados y validados en .capacitor-web.");
