// Translate presentation values only. Prisma enum values and API contracts stay unchanged.
const labels: Readonly<Record<string,string>> = {
  ACTIVE:"Activo", INACTIVE:"Inactivo", OPEN:"Abierta", CLOSED:"Cerrada",
  COMPLETED:"Completada", CANCELLED:"Anulada", PARTIALLY_REFUNDED:"Devuelta parcialmente", REFUNDED:"Devuelta",
  CREDIT_PENDING:"Crédito pendiente", CREDIT_PAID:"Crédito pagado",
  DRAFT:"Borrador", CONFIRMED:"Confirmada", PENDING:"Pendiente", VALIDATING:"Validando",
  READY:"Listo", PROCESSING:"En proceso", COMPLETED_WITH_ERRORS:"Completada con errores", FAILED:"Fallida",
  COUNTING:"En conteo", PENDING_APPROVAL:"Pendiente de aprobación", APPROVED:"Aprobado",
  QUANTITY:"Cantidad", WEIGHT:"Peso", VOLUME:"Volumen", OTHER:"Otro",
  PURCHASE:"Compra", SALE:"Venta", RETURN:"Devolución", ADJUSTMENT:"Ajuste",
  LOSS:"Merma", DAMAGE:"Daño", EXPIRATION:"Vencimiento", INTERNAL_USE:"Uso interno",
  CANCELLATION:"Anulación", INITIAL_STOCK:"Stock inicial", IMPORT:"Importación",
  CREDIT_PAYMENT:"Abono de crédito", EXPENSE:"Gasto", WITHDRAWAL:"Retiro", DEPOSIT:"Ingreso", REFUND:"Devolución",
  CHARGE:"Cargo", PAYMENT:"Abono", CREATE:"Creación", UPDATE:"Actualización", UPSERT:"Crear o actualizar",
  SPECIAL_PRICE:"Precio especial", PERCENTAGE:"Porcentaje", FIXED:"Monto fijo", TWO_FOR_ONE:"Dos por uno", MINIMUM_QUANTITY:"Cantidad mínima",
  CASH:"Efectivo", YAPE:"Yape", PLIN:"Plin", CARD:"Tarjeta", TRANSFER:"Transferencia", CREDIT:"Fiado",
  SUCCESS:"Exitoso", ERROR:"Error", WARNING:"Advertencia", ENABLED:"Habilitado", DISABLED:"Deshabilitado"
};
export function displayLabel(value: string | null | undefined) {
  if (!value) return "—";
  return Object.hasOwn(labels,value) ? labels[value] : "Sin clasificar";
}
