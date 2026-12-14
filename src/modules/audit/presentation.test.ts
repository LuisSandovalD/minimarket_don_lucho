import { describe, expect, it } from "vitest";
import { catalogConfig } from "@/modules/admin/config";
import { operationPermissions } from "@/modules/operations/schemas";
import { presentAuditEvent, type AuditTone } from "./presentation";

const createdAt = new Date("2026-12-15T04:59:59.000Z");

const staticEvents = [
  ["auth", "LOGIN", "Session", "success"],
  ["auth", "LOGIN_FAILED", "Session", "error"],
  ["auth", "LOGIN_BLOCKED", "Session", "error"],
  ["auth", "VERIFY_EMAIL", "User", "success"],
  ["auth", "PASSWORD_RESET_REQUESTED", "PasswordResetToken", "info"],
  ["auth", "PASSWORD_RESET", "User", "update"],
  ["auth", "UPDATE_PROFILE", "User", "update"],
  ["auth", "REMOVE_PROFILE_IMAGE", "User", "update"],
  ["auth", "CHANGE_PASSWORD", "User", "update"],
  ["auth", "REVOKE_SESSION", "Session", "warning"],
  ["cash", "OPEN", "CashSession", "success"],
  ["cash", "CLOSE", "CashSession", "success"],
  ["products", "CREATE", "Product", "success"],
  ["products", "CHANGE_PRICE", "Product", "update"],
  ["sales", "CREATE", "Sale", "success"],
  ["settings", "UPDATE", "BusinessSettings", "update"],
  ["products", "DELETE", "Product", "error"]
] as const satisfies ReadonlyArray<readonly [string, string, string, AuditTone]>;

describe("audit presentation", () => {
  it.each(staticEvents)("translates %s / %s / %s and assigns the correct tone", (module, action, resource, tone) => {
    const event = Object.freeze({ module, action, resource, createdAt });
    const view = presentAuditEvent(event);
    expect(view.action.tone).toBe(tone);
    expect([view.module, view.action.label, view.resource].join(" ")).not.toContain("sin clasificar");
    expect(event).toEqual({ module, action, resource, createdAt });
  });

  it.each(Object.keys(catalogConfig))("translates catalog resource %s for both saves", resource => {
    const create = presentAuditEvent({ module: "admin", action: "CREATE", resource, createdAt });
    const update = presentAuditEvent({ module: "admin", action: "UPDATE", resource, createdAt });
    expect(create.resource).toBe(update.resource);
    expect(create.resource).not.toBe("Recurso sin clasificar");
    expect([create.action.tone, update.action.tone]).toEqual(["success", "update"]);
  });

  it.each(Object.keys(operationPermissions))("translates dynamic operation %s", kind => {
    const view = presentAuditEvent({ module: "operations", action: kind, resource: kind, createdAt });
    expect(view.module).toBe("Operaciones");
    expect(view.action.label).not.toBe("Acción sin clasificar");
    expect(view.resource).not.toBe("Recurso sin clasificar");
  });

  it.each(["products", "categories", "users", "business"])("translates image changes for %s", kind => {
    const view = presentAuditEvent({ module: kind, action: "CHANGE_IMAGE", resource: kind, createdAt });
    expect(view.action).toEqual({ label: "Cambio de imagen", tone: "update" });
    expect(view.module).not.toBe("Módulo sin clasificar");
    expect(view.resource).not.toBe("Recurso sin clasificar");
  });

  it("resolves historical variants and uses a Spanish fallback for unknown codes", () => {
    expect(presentAuditEvent({
      module: " AUTH ", action: "login-failed", resource: "passwordResetToken", createdAt
    })).toMatchObject({
      module: "Autenticación",
      action: { label: "Inicio de sesión fallido", tone: "error" },
      resource: "Código de recuperación de contraseña"
    });
    expect(presentAuditEvent({
      module: "__proto__", action: "UNKNOWN_CODE", resource: "UNKNOWN_RESOURCE", createdAt
    })).toMatchObject({
      module: "Módulo sin clasificar",
      action: { label: "Acción sin clasificar", tone: "info" },
      resource: "Recurso sin clasificar"
    });
  });

  it("displays date and seconds on the correct Lima calendar day", () => {
    const view = presentAuditEvent({ module: "auth", action: "LOGIN", resource: "Session", createdAt });
    expect(view.date).toMatch(/^14\/12\/26,?\s+11:59:59\s+p\./);
  });
});
