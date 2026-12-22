const [url] = process.argv.slice(2);
if (!url) throw new Error("Uso: node scripts/check-web-health.mjs https://dominio");

const base = new URL(url);
const endpoints = ["/", "/login", "/manifest.webmanifest"];
for (const endpoint of endpoints) {
  try {
    const response = await fetch(new URL(endpoint, base));
    console.log(`${endpoint}: ${response.status} ${response.headers.get("content-type") ?? ""}`);
  } catch (error) {
    console.log(`${endpoint}: ERROR ${error instanceof Error ? error.message : String(error)}`);
  }
}
