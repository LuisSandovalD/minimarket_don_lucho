import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const runtime = process.argv[2];
if (!runtime) throw new Error("Uso: node scripts/generate-desktop-integrity.mjs <directorio-runtime>");

const root = process.cwd();
const out = path.resolve(root, runtime);
const manifestPath = path.join(out, "integrity-manifest.json");
const signaturePath = path.join(out, "integrity-manifest.sig");
const ignored = new Set([".next/cache", "node_modules/.cache", "integrity-manifest.json", "integrity-manifest.sig"]);

function walk(dir) {
  const entries = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(out, full).replaceAll(path.sep, "/");
    if (entry.isDirectory()) {
      if (!ignored.has(rel)) entries.push(...walk(full));
    } else if (!ignored.has(rel)) entries.push([rel, fs.readFileSync(full)]);
  }
  return entries;
}

const files = Object.fromEntries(walk(out).map(([rel, data]) => [rel, crypto.createHash("sha256").update(data).digest("hex")]));
const manifest = { algorithm: "sha256", generatedAt: new Date().toISOString(), files };
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

const privateKey = process.env.MDL_INTEGRITY_PRIVATE_KEY;
if (privateKey) {
  const key = crypto.createPrivateKey(privateKey.replace(/\\n/g, "\n"));
  fs.writeFileSync(signaturePath, crypto.sign(null, fs.readFileSync(manifestPath), key));
  const publicKey = crypto.createPublicKey(key).export({ type: "spki", format: "pem" });
  fs.writeFileSync(path.join(root, "desktop", "integrity-public-key.pem"), publicKey);
  console.log("Manifiesto firmado Ed25519.");
} else {
  if (fs.existsSync(signaturePath)) fs.rmSync(signaturePath);
  console.log("Manifiesto generado sin firma (no se configuró MDL_INTEGRITY_PRIVATE_KEY).");
}
