// Normalize human-entered product names without changing stored names or scanned codes.
export function normalizeProductQuery(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]));
    prev = row;
  }
  return prev[b.length];
}

type SearchProduct = { id: string; name: string; shortName?: string | null; sku: string; barcodes?: { code: string }[] };

function tokenScore(term: string, words: string[]) {
  let best = 0;
  for (const word of words) {
    if (word === term) best = Math.max(best, 12);
    else if (word.startsWith(term)) best = Math.max(best, 9);
    else if (term.length >= 3 && word.includes(term)) best = Math.max(best, 7);
    else if (term.length >= 3 && /[a-z]/.test(term) && !/\d/.test(term) && !/\d/.test(word)) {
      const max = term.length >= 7 ? 2 : 1;
      if (Math.abs(term.length - word.length) <= max && distance(term, word) <= max) best = Math.max(best, 3);
    }
  }
  return best;
}

export function rankProducts<T extends SearchProduct>(query: string, products: T[], limit: number): T[] {
  const normalized = normalizeProductQuery(query);
  if (!normalized) return [];
  const terms = [...new Set(normalized.split(" "))];
  const compact = normalized.replace(/ /g, "");
  const scored = products.map(product => {
    const name = normalizeProductQuery(product.name);
    const short = normalizeProductQuery(product.shortName ?? "");
    const codes = [product.sku, ...(product.barcodes ?? []).map(b => b.code)].map(normalizeProductQuery);
    if (codes.some(code => code === normalized || code.replace(/ /g, "") === compact)) return { product, score: 1000 };
    if (name === normalized || short === normalized) return { product, score: 500 };
    if (name.includes(normalized) || short.includes(normalized)) return { product, score: 200 + (name.startsWith(normalized) ? 10 : 0) };
    if (compact.length >= 3 && [name, short].some(v => v.replace(/ /g, "").includes(compact))) return { product, score: 180 };
    if (codes.some(code => code.includes(normalized))) return { product, score: 150 };
    const words = (name + " " + short).split(" ").filter(Boolean);
    const matches = terms.map(term => tokenScore(term, words));
    return { product, score: matches.every(Boolean) ? matches.reduce((sum, score) => sum + score, 0) : 0 };
  });
  return scored.filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name, "es") || a.product.id.localeCompare(b.product.id))
    .slice(0, limit).map(item => item.product);
}
