import { type Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { rankProducts } from "@/modules/products/search";

export async function GET(request: Request) {
  const user = await requireUser();
  const allowed = ["products.view", "sales.create", "purchases.create"].some(permission => user.permissions.includes(permission));
  if (!allowed) return NextResponse.json({ message: "No tienes permiso para consultar productos." }, { status: 403 });

  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(url.searchParams.get("limit") ?? 20)) || 20));
  const searchable = { active: true, deletedAt: null };
  const orderBy = [{ name: "asc" }, { id: "asc" }] satisfies Prisma.ProductOrderByWithRelationInput[];
  const include = { unitOfMeasure: true, barcodes: { where: { primary: true }, take: 1 } } as const;

  type Result = Prisma.ProductGetPayload<{ include: typeof include }>;
  const present = (p: Result) => ({
    id: p.id, sku: p.sku, name: p.name, price: p.salePrice.toString(), stock: p.stock.toString(),
    allowsDecimals: p.allowsDecimals, tracksExpiration: p.tracksExpiration, unit: p.unitOfMeasure.symbol, imageUrl: p.imageUrl, code: p.barcodes[0]?.code ?? null
  });

  const selectedId=url.searchParams.get("id");
  if(selectedId){
    if(selectedId.length>128)return NextResponse.json({data:[]},{status:400});
    const product=await db.product.findFirst({where:{...searchable,id:selectedId},include});
    return NextResponse.json({data:product?[present(product)]:[]},{headers:{"Cache-Control":"private, no-store"}});
  }
  let code = q;
  if (q.startsWith("{")) {
    try {
      const parsed = JSON.parse(q) as { sku?: unknown } | null;
      if (typeof parsed?.sku === "string" && parsed.sku.trim()) code = parsed.sku.trim();
    } catch { /* Treat invalid QR content as plain text. */ }
  }

  const exactFilters: Prisma.ProductWhereInput[] = [
    { sku: { equals: code, mode: "insensitive" } }, { qrCode: code }, { barcodes: { some: { code } } }
  ];
  const textFilters: Prisma.ProductWhereInput[] = [
    { name: { contains: q, mode: "insensitive" } }, { shortName: { contains: q, mode: "insensitive" } },
    { sku: { contains: q, mode: "insensitive" } }, { barcodes: { some: { code: { contains: q } } } }
  ];

  // Label selection uses the same filters as the paginated catalog, without its page limit.
  if (url.searchParams.get("all") === "1") {
    if (!user.permissions.includes("products.view")) {
      return NextResponse.json({ message: "No tienes permiso para consultar el catálogo completo." }, { status: 403 });
    }
    const where = { ...searchable, ...(q ? { OR: [...exactFilters, ...textFilters] } : {}) };
    const products = await db.product.findMany({
      where, orderBy, select: { id: true, sku: true, name: true, salePrice: true }
    });
    return NextResponse.json({ data: products.map(p => ({
      id: p.id, sku: p.sku, name: p.name, price: p.salePrice.toString()
    })) }, { headers: { "Cache-Control": "no-store" } });
  }

  // The catalog can page through all matches. Checkout callers still receive exact matches first.
  if (url.searchParams.has("page")) {
    const requested = Number(url.searchParams.get("page"));
    const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
    const where = { ...searchable, ...(q ? { OR: [...exactFilters, ...textFilters] } : {}) };
    const result = await db.$transaction(async tx => {
      const total = await tx.product.count({ where });
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const currentPage = Math.min(page, totalPages);
      const rows = await tx.product.findMany({ where, include, orderBy, skip: (currentPage - 1) * limit, take: limit });
      return { data: rows.map(present), page: currentPage, totalPages, total };
    }, { isolationLevel: "RepeatableRead" });
    return NextResponse.json(result);
  }

  if (!q && (url.searchParams.get("smart") === "1" || url.searchParams.get("exact") === "1")) return NextResponse.json({ data: [] });

  if (!q) {
    const all = await db.product.findMany({ where: searchable, include, take: limit, orderBy });
    return NextResponse.json({ data: all.map(present) });
  }

  const exact = await db.product.findMany({
    where: { ...searchable, OR: exactFilters },
    include,
    take: 5,
    orderBy
  });

  if (exact.length || url.searchParams.get("exact") === "1") return NextResponse.json({ data: exact.map(present) });

  if (url.searchParams.get("smart") === "1") {
    if (q.length > 120) return NextResponse.json({ data: [] });
    // Only fetch lightweight search fields; rank across the full active catalog.
    const candidates = await db.product.findMany({
      where: searchable,
      select: { id: true, name: true, shortName: true, sku: true, barcodes: { select: { code: true } } }
    });
    const ids = rankProducts(q, candidates, limit).map(p => p.id);
    if (!ids.length) return NextResponse.json({ data: [] });
    const matches = await db.product.findMany({ where: { ...searchable, id: { in: ids } }, include });
    const byId = new Map(matches.map(p => [p.id, p]));
    return NextResponse.json({ data: ids.flatMap(id => { const product = byId.get(id); return product ? [present(product)] : []; }) }, { headers: { "Cache-Control": "no-store" } });
  }

  const products = await db.product.findMany({
    where: { ...searchable, OR: textFilters }, include, take: limit, orderBy
  });
  return NextResponse.json({ data: products.map(present) });
}
