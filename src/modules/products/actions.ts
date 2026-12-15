"use server";
import { revalidatePath } from "next/cache";
import { requirePermission, requireUser } from "@/lib/auth";
import { failure, type ActionResult } from "@/lib/errors";
import { createProduct, editProduct } from "./service";
export async function createProductAction(_: ActionResult<{ id: string }> | null, formData: FormData): Promise<ActionResult<{ id: string }>> {
  try { const user = await requirePermission("products.create"); const product = await createProduct(Object.fromEntries(formData), user.id); revalidatePath("/products"); return { success: true, data: { id: product.id } }; } catch (error) { return failure(error); }
}


export async function editProductAction(_: ActionResult<{ id: string }> | null, formData: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requireUser();
    const raw = Object.fromEntries([...formData].filter(([key]) => !key.startsWith("$ACTION_")));
    const result = await editProduct(raw, actor);
    revalidatePath("/products");
    revalidatePath(`/products/${result.id}`);
    revalidatePath(`/products/${result.id}/edit`);
    return { success: true, data: result };
  } catch (error) { return failure(error); }
}
