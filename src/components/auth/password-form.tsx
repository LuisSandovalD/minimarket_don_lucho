"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, Save } from "lucide-react";
import { changePassword } from "@/modules/auth/profile";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  const [visible, setVisible] = useState(false);

  return (
    <form action={action} className="space-y-4">
      <div className="flex items-center justify-end">
        <Button type="button" variant="ghost" size="sm" aria-pressed={visible} onClick={() => setVisible(value => !value)}>
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          {visible ? "Ocultar contraseñas" : "Mostrar contraseñas"}
        </Button>
      </div>
      <div className="space-y-2">
        <Label htmlFor="current">Contraseña actual</Label>
        <Input id="current" name="current" type={visible ? "text" : "password"} required maxLength={128} autoComplete="current-password" disabled={pending} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Nueva contraseña</Label>
        <Input id="password" name="password" type={visible ? "text" : "password"} minLength={12} maxLength={128} required autoComplete="new-password" disabled={pending} aria-describedby="password-rules" />
        <p id="password-rules" className="text-xs text-muted-foreground">Mínimo 12 caracteres, una mayúscula, una minúscula, un número y un carácter especial.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirmation">Confirmar nueva contraseña</Label>
        <Input id="confirmation" name="confirmation" type={visible ? "text" : "password"} minLength={12} maxLength={128} required autoComplete="new-password" disabled={pending} />
      </div>
      {state && <p role="status" className={state.success ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>{state.success ? "Contraseña cambiada. Inicia sesión nuevamente." : state.message}</p>}
      <Button type="submit" disabled={pending || state?.success}>
        {pending ? <Loader2 className="animate-spin" /> : <Save />}
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </Button>
      {state?.success && <Button asChild variant="outline" className="ml-2"><Link href="/login">Iniciar sesión</Link></Button>}
    </form>
  );
}
