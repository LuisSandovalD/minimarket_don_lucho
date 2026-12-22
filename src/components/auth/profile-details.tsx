"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, MailCheck, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { updateProfile, removeProfileImage } from "@/modules/auth/profile";
import { requestVerification } from "@/modules/auth/verification";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Profile = { id: string; name: string; email: string; imageUrl: string | null; verified: boolean; roles: string[]; joined: string };

export function ProfileDetails({ profile }: { profile: Profile }) {
  const desktop = process.env.NEXT_PUBLIC_MDL_DESKTOP === "1";
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.name);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [state, action, pending] = useActionState(updateProfile, null);
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();

  async function upload(file?: File) {
    if (!file || photoBusy) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Usa una imagen JPG, PNG o WEBP.");
      return;
    }
    setPhotoBusy(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch(`/api/images/users/${encodeURIComponent(profile.id)}`, { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "No se pudo guardar la foto.");
      toast.success("Foto de perfil actualizada.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la foto.");
    } finally {
      if (input.current) input.current.value = "";
      setPhotoBusy(false);
    }
  }

  async function remove() {
    if (photoBusy || !window.confirm("¿Eliminar tu foto de perfil?")) return;
    setPhotoBusy(true);
    try {
      const result = await removeProfileImage();
      if (!result.success) throw new Error(result.message);
      toast.success("Foto de perfil eliminada.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar la foto.");
    } finally { setPhotoBusy(false); }
  }

  async function verify() {
    if (verifying) return;
    setVerifying(true);
    try {
      const result = await requestVerification();
      if (!result.success) throw new Error(result.message);
      toast.success("Enlace de verificación enviado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar el enlace.");
    } finally { setVerifying(false); }
  }

  return (
    <div className="space-y-6">
      <div className="panel-hero relative flex flex-col gap-5 overflow-hidden rounded-2xl border p-5 sm:flex-row sm:items-center sm:p-6">
        <Avatar className="size-20 shrink-0 ring-4 ring-background sm:size-24">
          {profile.imageUrl && <AvatarImage src={profile.imageUrl} alt="Foto de perfil" className="object-cover" />}
          <AvatarFallback className="text-2xl font-semibold">{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="break-words text-xl font-semibold tracking-tight">{profile.name}</p>
          <p className="break-words text-sm text-muted-foreground">{profile.roles.join(", ") || "Sin rol asignado"}</p><p className="text-xs text-muted-foreground">Foto de perfil · JPG, PNG o WEBP</p>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Seleccionar foto de perfil" disabled={photoBusy} onChange={event => void upload(event.target.files?.[0])} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={photoBusy} onClick={() => input.current?.click()}>
              {photoBusy ? <Loader2 className="animate-spin" /> : <Camera />}
              {profile.imageUrl ? "Cambiar foto" : "Subir foto"}
            </Button>
            {profile.imageUrl && <Button type="button" size="sm" variant="ghost" disabled={photoBusy} onClick={() => void remove()}><Trash2 /> Quitar foto</Button>}
          </div>
        </div>
      </div>
      <form action={action} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="profile-name">Nombres y apellidos</Label>
          <Input id="profile-name" name="name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={120} disabled={pending} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-email">Correo electrónico</Label>
          <Input id="profile-email" type="email" value={profile.email} readOnly className="bg-muted/30" />
          <p className="text-xs text-muted-foreground">El correo identifica tu cuenta y se gestiona desde Administración.</p>
        </div>
        <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Rol asignado</p>
            <p className="break-words text-sm font-medium">{profile.roles.join(", ") || "Sin rol asignado"}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Miembro desde</p>
            <p className="text-sm font-medium">{profile.joined}</p>
          </div>
        </div>
        {state && <p role="status" className={state.success ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>{state.success ? "Datos guardados correctamente." : state.message}</p>}
        <Button type="submit" disabled={pending || name.trim() === profile.name}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Guardando…" : "Guardar cambios"}
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-4">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm font-medium"><MailCheck className="size-4 text-muted-foreground" />{desktop ? "Cuenta local" : profile.verified ? "Correo verificado" : "Correo pendiente de verificación"}</p>
          <p className="text-xs text-muted-foreground">{desktop ? "Tu cuenta se administra en esta computadora." : profile.verified ? "Tu dirección de correo está confirmada." : "Confirma tu dirección mediante un enlace de verificación."}</p>
        </div>
        {!desktop && !profile.verified && <Button type="button" variant="outline" size="sm" disabled={verifying} onClick={() => void verify()}>{verifying ? "Enviando…" : "Enviar enlace"}</Button>}
      </div>
    </div>
  );
}

