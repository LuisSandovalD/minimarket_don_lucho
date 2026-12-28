import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { AppError } from "@/lib/errors";

const PAGE_SIZE = 250;

export async function GET(request: Request, context: { params: Promise<{ resource: string }> }) {
  try {
    const actor = await requireUser();
    const { resource } = await context.params;
    const page = Number(new URL(request.url).searchParams.get("page") ?? "0");
    if (!Number.isInteger(page) || page < 0 || page > 1000) throw new AppError("INVALID_PAGE", "Página inválida.", 400);
    const skip = page * PAGE_SIZE;
    let items: unknown[];
    switch (resource) {
      case "products":
        items = actor.permissions.includes("products.view") || actor.permissions.includes("inventory.view")
          ? await db.product.findMany({
              where: { active: true, deletedAt: null },
              orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE,
              include: { category: { select: { id: true, name: true } }, brand: { select: { id: true, name: true } }, unitOfMeasure: { select: { id: true, name: true, symbol: true } }, barcodes: true },
            }) : [];
        break;
      case "customers":
        items = actor.permissions.includes("customers.view") || actor.permissions.includes("sales.create")
          ? await db.customer.findMany({ where: { active: true, deletedAt: null }, orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE, include: { credit: true } }) : [];
        break;
      case "sales":
        items = actor.permissions.includes("sales.view") || actor.permissions.includes("reports.sales")
          ? await db.sale.findMany({ orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE, include: { customer: { select: { id: true, legalName: true, firstName: true, lastName: true } }, items: { include: { product: { select: { id: true, name: true } } } }, payments: true } }) : [];
        break;
      case "purchases":
        items = actor.permissions.includes("purchases.view")
          ? await db.purchase.findMany({ orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE, include: { supplier: { select: { id: true, legalName: true } }, items: { include: { product: { select: { id: true, name: true } } } } } }) : [];
        break;
      case "expenses":
        items = actor.permissions.includes("expenses.view") || actor.permissions.includes("reports.profit")
          ? await db.expense.findMany({ orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE, include: { category: { select: { id: true, name: true } } } }) : [];
        break;
      case "cash":
        items = actor.permissions.includes("cash.view")
          ? await db.cashSession.findMany({ orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE, include: { cashRegister: { select: { id: true, name: true } } } }) : [];
        break;
      case "credits":
        items = actor.permissions.includes("credits.view")
          ? await db.customerCredit.findMany({ orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE, include: { customer: { select: { id: true, legalName: true, firstName: true, lastName: true } } } }) : [];
        break;
      case "suppliers":
        items = actor.permissions.includes("suppliers.view") || actor.permissions.includes("purchases.create")
          ? await db.supplier.findMany({ where: { active: true, deletedAt: null }, orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE }) : [];
        break;
      case "audit":
        items = actor.permissions.includes("audit.view")
          ? await db.auditLog.findMany({ orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE }) : [];
        break;
      case "users":
        items = actor.permissions.includes("users.view")
          ? await db.user.findMany({ where: { deletedAt: null }, orderBy: [{ id: "asc" }], skip, take: PAGE_SIZE, select: { id: true, name: true, email: true, active: true, imageUrl: true, roles: { include: { role: { select: { id: true, name: true, active: true } } } } } }) : [];
        break;
      case "catalogs": {
        if (page > 0) items = [];
        else {
          const [categories, brands, units, registers, expenseCategories] = await Promise.all([
            db.productCategory.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
            db.brand.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
            db.unitOfMeasure.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
            db.cashRegister.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
            db.expenseCategory.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
          ]);
          items = [{ id: "catalogs", categories, brands, units, registers, expenseCategories }];
        }
        break;
      }
      case "settings": {
        if (page > 0) items = [];
        else {
          const settings = await db.businessSettings.findUnique({ where: { id: "singleton" } });
          const cashOpen = await db.cashSession.findFirst({ where: { userId: actor.id, status: "OPEN" }, select: { id: true } });
          items = settings ? [{ ...settings, cashOpen: Boolean(cashOpen) }] : [];
        }
        break;
      }
      default: throw new AppError("INVALID_RESOURCE", "Recurso móvil no admitido.", 404);
    }
    return NextResponse.json({ success: true, data: { items, page, hasMore: items.length === PAGE_SIZE } }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return apiError(error); }
}
