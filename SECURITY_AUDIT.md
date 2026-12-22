# Auditoría inicial - Minimarket Don Lucho

## Hallazgos críticos

- Dependencias previamente vulnerables en Next.js, Zod, Sharp y herramientas de compilación. Se aplicaron actualizaciones compatibles mediante `npm audit fix`; quedaron pendientes vulnerabilidades que requieren cambios mayores (Prisma/ExcelJS/Vitest).
- Electron: revisar y mantener deshabilitadas capacidades innecesarias. El empaquetado ahora configura fuses y el proceso principal conserva aislamiento, sandbox y controles de navegación.
- Integridad: no había manifiesto firmado ni configuración reproducible de Electron fuses. Se añadió generación de manifiesto SHA-256, firma Ed25519 opcional en compilación y verificación al inicio.

## Hallazgos altos

- Authenticode no puede afirmarse sin certificado válido. electron-builder puede usar configuración de firma, pero no existe certificado en el repositorio.
- Varias vulnerabilidades de dependencias siguen pendientes y requieren evaluación de compatibilidad; no se aplicaron upgrades mayores automáticamente.
- El diseño solicitado de respaldos cifrados, MFA, centro de seguridad y controles propietarios requiere implementación y validación por fases; no es seguro presentarlo como existente.

## Controles existentes identificados

- Context isolation, sandbox, Node integration deshabilitado y validación de origen en Electron.
- Servidor local protegido con token de sesión y cabecera específica.
- PostgreSQL limitado a loopback y cifrado de configuración mediante DPAPI/almacén seguro.
- CSP, cookies, autorización RBAC y auditoría parcial en la aplicación Next.js.

## Limitaciones

- Ninguna aplicación local garantiza protección absoluta frente a administrador del sistema operativo.
- La verificación de integridad protege contra cambios comunes, no reemplaza firma de plataforma ni control de cambios.
- Se requiere certificado Authenticode, clave pública Ed25519 y entorno seguro para habilitar plenamente las firmas.

## Próximas fases

1. Completar inventario de riesgos y pruebas OWASP.
2. Finalizar claves públicas, firma de compilaciones y política de bloqueo.
3. MFA/reautenticación/sesiones críticas y autorización propietaria.
4. Respaldos cifrados y restauración probada.
5. Centro de seguridad e indicadores reales.
6. Actualizaciones autenticadas.
7. Pruebas de regresión, seguridad y generación del instalador.
