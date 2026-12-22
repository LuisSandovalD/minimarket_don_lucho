import { notFound } from "next/navigation";
import { catalogConfig } from "@/modules/admin/config";
import { listCatalog } from "@/modules/admin/service";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { CatalogManager } from "@/components/catalog/catalog-manager";
import { BackToModule } from "@/components/layout/back-to-module";

const parents: Record<string, { href: string; label: string }> = {
  categories: { href: "/products", label: "Productos" },
  brands: { href: "/products", label: "Productos" },
  units: { href: "/products", label: "Productos" },
  suppliers: { href: "/purchases", label: "Compras" },
  customers: { href: "/sales", label: "Ventas" }
};

export default async function Page({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ page?: string; q?: string }> }) {
  const { kind } = await params;
  if (!catalogConfig[kind]) notFound();
  const config = catalogConfig[kind];
  const actor = await requirePermission(config.view);
  const s = await searchParams;
  const requested = Number(s.page ?? 1);
  let page = Number.isFinite(requested) ? Math.min(1000000,Math.max(1,Math.floor(requested))) : 1;
  const q = (s.q ?? "").slice(0, 100);
  let data = await listCatalog(kind, page, q);
  const last = Math.max(1, Math.ceil(data.total / 25));
  if (page > last) { page = last; data = await listCatalog(kind, page, q); }
  const categories = kind === "categories" ? await db.productCategory.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  const roles = kind === "users" && actor.permissions.includes("roles.manage") ? await db.role.findMany({ where: { active: true }, select: { id: true, name: true } }) : [];
  const permissions = kind === "roles" ? await db.permission.findMany({ select: { id: true, key: true }, orderBy: { key: "asc" } }) : [];
  const parent = parents[kind];

  return (
    <div className="module-page">
      {parent && <BackToModule href={parent.href} label={parent.label} />}
      <CatalogManager kind={kind} rows={JSON.parse(JSON.stringify(data.rows))} total={data.total} page={page} query={q} options={{ parentId: categories, roleId: roles }} permissions={permissions} canCreate={actor.permissions.includes(config.create)} canUpdate={actor.permissions.includes(config.update)} />
    </div>
  );
}
