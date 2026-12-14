import { z } from "zod";
export const loginSchema = z.object({ email: z.email().transform(v => v.trim().toLowerCase()), password: z.string().min(1).max(128) });
export const forgotSchema = z.object({ email: z.email().transform(v => v.trim().toLowerCase()) });
export const resetSchema = z.object({ token: z.string().min(32), password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/).regex(/[^A-Za-z0-9]/) });


export const profileNameSchema = z.object({
  name: z.string().trim()
    .min(2, "Introduce tus nombres y apellidos.")
    .max(120, "El nombre no puede superar los 120 caracteres.")
    .regex(/^[\p{L}\p{M} .’'-]+$/u, "Utiliza únicamente letras y signos habituales de un nombre.")
    .regex(/\p{L}/u, "Introduce un nombre válido.")
    .transform(value => value.replace(/ +/g, " "))
});

export const profilePasswordSchema = z.object({
  current: z.string().min(1, "Introduce tu contraseña actual.").max(128),
  password: z.string().min(12, "La contraseña debe tener al menos 12 caracteres.").max(128)
    .regex(/[A-Z]/, "Incluye una mayúscula.")
    .regex(/[a-z]/, "Incluye una minúscula.")
    .regex(/\d/, "Incluye un número.")
    .regex(/[^A-Za-z0-9]/, "Incluye un carácter especial."),
  confirmation: z.string().min(1, "Confirma tu nueva contraseña.").max(128)
}).refine(data => data.password === data.confirmation, { path: ["confirmation"], message: "Las contraseñas no coinciden." });
