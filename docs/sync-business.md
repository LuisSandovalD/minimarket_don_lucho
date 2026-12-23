# Conciliación comercial de escritorio (1.1.0)

El protocolo de conciliación comercial se negocia por las nuevas rutas
`/api/v1/sync/replica/*`. Es independiente de las rutas antiguas de reproducción de
ventas. Actualizar primero la versión web (incluidas las migraciones) y luego
instalar la versión de escritorio sin borrar el perfil ni PostgreSQL local.

- Captura coherente de 41 tablas comerciales, incluyendo registros históricos
  previos a la vinculación, detalles de venta y compra, inventario, caja,
  clientes, créditos, abonos, gastos, promociones, importaciones y configuración.
- Primera conciliación: unión no destructiva. Los catálogos sembrados se
  identifican por sus claves naturales y las referencias a trabajadores por el
  mismo correo en ambos sistemas. No se replican contraseñas, sesiones,
  recuperación, roles ni credenciales del dispositivo. La autorización se
  comprueba en la nube con el permiso dedicado `sync.replica.manage`.
- Conciliaciones siguientes: comparación de la última versión común con
  ambos estados. Cambios sobre registros independientes se combinan. Cambios
  incompatibles o movimientos concurrentes sobre el mismo saldo generan
  conflicto; no hay regla de sobrescritura por fecha. Los códigos antiguos
  repetidos también se consideran conflicto (no se cambian etiquetas sin
  autorización). Los nuevos códigos offline llevan un espacio de nombres
  estable por instalación.
- La aplicación de una conciliación dentro de cada PostgreSQL es transaccional.
  Un comprobante persistente e idempotente en la nube permite recuperar una
  interrupción entre el commit central y la aplicación local; se conservan
  nuevas ediciones locales posteriores a la preparación.
- Las imágenes almacenadas como LocalAsset se replican dentro del intercambio;
  las imágenes externas conservan sus URL (no se descargan a una caché offline).
- El transporte 1.1.0 comprime la réplica y usa bloques de 512 KiB. Cada
  transferencia se limita al dispositivo autorizado y caduca a los 30 minutos.
  El servidor verifica tamaño, orden, SHA-256 y descompresión acotada antes de
  conciliar en una sola transacción. No se aplica ningún bloque aislado. Las
  interrupciones permiten reiniciar el transporte sin borrar el pendiente
  comercial ni duplicar una conciliación ya confirmada.
- El límite agregado de seguridad es 96 MiB de JSON y 150 000 registros; no
  es el límite de una solicitud HTTP. Si la base crece por encima de ese
  límite, será necesario implementar conciliación incremental. La ruta antigua
  tiene un límite de 3,5 MB y solicita actualizar el escritorio si se supera.
  Los bloques temporales se eliminan al finalizar o al iniciar una nueva
  transferencia del dispositivo; las transferencias caducadas no se aceptan.
- Los conflictos se muestran en el centro de sincronización. La resolución
  asistida de conflictos complejos (SKU preexistentes, cuentas faltantes,
  saldos modificados simultáneamente) requiere revisión humana.
- Intento de conciliación al arrancar y cada minuto con conexión; botón manual
  disponible. Las vistas de consulta web se actualizan periódicamente; el
  escritorio actualiza vistas de consulta cuando aplica datos.
- CI usa una base PostgreSQL temporal con dos esquemas, nunca Neon productivo,
  para comprobar migraciones y conservación de relaciones entre ambos nodos.
