const modules: Readonly<Record<string, string>> = {
  ADMIN: "Administración",
  AUTH: "Autenticación",
  BUSINESS: "Negocio",
  CASH: "Caja",
  CATEGORIES: "Categorías",
  CUSTOMERS: "Clientes",
  CREDITS: "Fiados y créditos",
  OPERATIONS: "Operaciones",
  PRODUCTS: "Productos",
  SALES: "Ventas",
  SETTINGS: "Configuración",
  USERS: "Usuarios"
};

const resources: Readonly<Record<string, string>> = {
  BUSINESS_SETTINGS: "Configuración del negocio",
  CASH_SESSION: "Sesión de caja",
  PASSWORD_RESET_TOKEN: "Código de recuperación de contraseña",
  PRODUCT: "Producto",
  SALE: "Venta",
  SESSION: "Sesión",
  USER: "Usuario",
  CUSTOMER: "Cliente",

  BRANDS: "Marca",
  BUSINESS: "Negocio",
  CATEGORIES: "Categoría de productos",
  CUSTOMERS: "Cliente",
  EXPENSE_CATEGORIES: "Categoría de gastos",
  PRODUCTS: "Producto",
  ROLES: "Rol",
  SUPPLIERS: "Proveedor",
  UNITS: "Unidad de medida",
  USERS: "Usuario",

  ADJUSTMENT: "Ajuste de inventario",
  CANCEL_SALE: "Venta",
  CREDIT_PAYMENT: "Abono de crédito",
  CREDIT_COLLECTION_PLAN: "Calendario de cobro",
  DEPOSIT: "Ingreso de caja",
  EXPENSE: "Gasto",
  PURCHASE: "Compra",
  REFUND: "Devolución",
  WITHDRAWAL: "Retiro de caja"
};

export type AuditTone = "success" | "update" | "error" | "info" | "warning";
type AuditAction = { label: string; tone: AuditTone };

const actions: Readonly<Record<string, AuditAction>> = {
  CREATE: { label: "Creación", tone: "success" },
  UPDATE: { label: "Actualización", tone: "update" },
  DELETE: { label: "Eliminación", tone: "error" },
  ERROR: { label: "Error", tone: "error" },
  FAILED: { label: "Operación fallida", tone: "error" },
  WARNING: { label: "Advertencia", tone: "warning" },
  SUCCESS: { label: "Operación exitosa", tone: "success" },
  INFO: { label: "Información", tone: "info" },

  LOGIN: { label: "Inicio de sesión exitoso", tone: "success" },
  LOGIN_FAILED: { label: "Inicio de sesión fallido", tone: "error" },
  LOGIN_BLOCKED: { label: "Inicio de sesión bloqueado", tone: "error" },
  VERIFY_EMAIL: { label: "Correo verificado", tone: "success" },
  PASSWORD_RESET_REQUESTED: { label: "Solicitud de recuperación de contraseña", tone: "info" },
  PASSWORD_RESET: { label: "Restablecimiento de contraseña", tone: "update" },
  UPDATE_PROFILE: { label: "Actualización de perfil", tone: "update" },
  REMOVE_PROFILE_IMAGE: { label: "Eliminación de foto de perfil", tone: "update" },
  CHANGE_PASSWORD: { label: "Cambio de contraseña", tone: "update" },
  REVOKE_SESSION: { label: "Revocación de sesión", tone: "warning" },

  LOOKUP_DNI: { label: "Consulta de DNI", tone: "info" },
  CHANGE_IMAGE: { label: "Cambio de imagen", tone: "update" },
  CHANGE_PRICE: { label: "Cambio de precio", tone: "update" },
  OPEN: { label: "Apertura de caja", tone: "success" },
  CLOSE: { label: "Cierre de caja", tone: "success" },

  PURCHASE: { label: "Registro de compra", tone: "success" },
  CREDIT_PAYMENT: { label: "Abono de crédito", tone: "success" },
  EXPENSE: { label: "Registro de gasto", tone: "success" },
  WITHDRAWAL: { label: "Retiro de caja", tone: "warning" },
  DEPOSIT: { label: "Ingreso de caja", tone: "success" },
  ADJUSTMENT: { label: "Ajuste de inventario", tone: "warning" },
  CANCEL_SALE: { label: "Anulación de venta", tone: "error" },
  REFUND: { label: "Devolución de venta", tone: "warning" }
};

const dateInLima = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "short",
  timeStyle: "medium"
});

function lookup<T>(dictionary: Readonly<Record<string, T>>, identifier: string) {
  const key = identifier.trim().replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[\s-]+/g, "_").toUpperCase();
  return Object.hasOwn(dictionary, key) ? dictionary[key] : undefined;
}

export function presentAuditEvent(event: { module: string; action: string; resource: string; createdAt: Date }) {
  return {
    module: lookup(modules, event.module) ?? "Módulo sin clasificar",
    action: lookup(actions, event.action) ?? { label: "Acción sin clasificar", tone: "info" as const },
    resource: lookup(resources, event.resource) ?? "Recurso sin clasificar",
    date: dateInLima.format(event.createdAt)
  };
}

