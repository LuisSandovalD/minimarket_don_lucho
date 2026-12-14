"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, verifyPassword, hashPassword, destroySession } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { failure, type ActionResult, AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { deleteImage } from "@/lib/cloudinary";
import { profileNameSchema, profilePasswordSchema } from "./schemas";

export async function updateProfile(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    await rateLimit("update-profile", actor.id, 20, 900);
    const { name } = profileNameSchema.parse(Object.fromEntries(form));
    await db.$transaction(async tx => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true } });
      if (user.name === name) return;
      await tx.user.update({ where: { id: actor.id }, data: { name } });
      await audit({ userId: actor.id, action: "UPDATE_PROFILE", module: "auth", resource: "User", resourceId: actor.id, before: { name: user.name }, after: { name } }, tx);
    });
    revalidatePath("/", "layout");
    return { success: true, data: undefined };
  } catch (error) { return failure(error); }
}

export async function removeProfileImage(): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    await rateLimit("remove-profile-image", actor.id, 10, 900);
    const old = await db.$transaction(async tx => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: actor.id }, select: { imageUrl: true, imagePublicId: true } });
      if (!user.imageUrl && !user.imagePublicId) return null;
      const updated = await tx.user.updateMany({ where: { id: actor.id, imageUrl: user.imageUrl, imagePublicId: user.imagePublicId }, data: { imageUrl: null, imagePublicId: null } });
      if (!updated.count) throw new AppError("IMAGE_CHANGED", "La foto cambió. Actualiza la página e inténtalo nuevamente.", 409);
      if (user.imagePublicId) await tx.assetCleanup.upsert({ where: { publicId: user.imagePublicId }, create: { publicId: user.imagePublicId }, update: {} });
      await audit({ userId: actor.id, action: "REMOVE_PROFILE_IMAGE", module: "auth", resource: "User", resourceId: actor.id }, tx);
      return user.imagePublicId;
    });
    if (old) {
      try {
        await deleteImage(old);
        await db.assetCleanup.deleteMany({ where: { publicId: old } });
      } catch { /* The cleanup queue retains failed deletions. */ }
    }
    revalidatePath("/", "layout");
    return { success: true, data: undefined };
  } catch (error) { return failure(error); }
}

export async function changePassword(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    await rateLimit("change-password", actor.id);
    const data = profilePasswordSchema.parse(Object.fromEntries(form));
    const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
    if (!await verifyPassword(user.passwordHash, data.current)) throw new AppError("PASSWORD", "La contraseña actual no es correcta.");
    const passwordHash = await hashPassword(data.password);
    await db.$transaction(async tx => {
      await tx.user.update({ where: { id: actor.id }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { userId: actor.id } });
      await audit({ userId: actor.id, action: "CHANGE_PASSWORD", module: "auth", resource: "User", resourceId: actor.id }, tx);
    });
    await destroySession();
    return { success: true, data: undefined };
  } catch (error) { return failure(error); }
}

export async function revokeSession(form: FormData) {
  const actor = await requireUser();
  const id = z.string().min(1).max(128).parse(form.get("sessionId"));
  await db.$transaction(async tx => {
    const result = await tx.session.deleteMany({ where: { id, userId: actor.id } });
    if (result.count) await audit({ userId: actor.id, action: "REVOKE_SESSION", module: "auth", resource: "Session", resourceId: id }, tx);
  });
  if (id === actor.sessionId) {
    await destroySession();
    redirect("/login");
  }
  revalidatePath("/profile");
}
