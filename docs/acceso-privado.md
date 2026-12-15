# Acceso privado del minimarket

## Antes de activar

El código está desactivado por defecto, para no bloquear al administrador. Conserva acceso a tu cuenta de Vercel desde otro dispositivo y verifica que puedes cambiar variables y volver a desplegar. No publiques IPs ni claves en GitHub. Esta implementación está diseñada para Vercel directo, sin proxy externo ni Trusted Proxy personalizado. No confía en cabeceras reenviadas en servidores locales.

1. Desde la red de trabajo, consulta la IP pública IPv4 e IPv6 (si existe). Repite desde cada equipo: algunos proveedores asignan diferentes IP IPv6 a cada dispositivo. Una IP pública puede cambiar o ser compartida por CGNAT. Una IP permitida no demuestra que un dispositivo está físicamente en el local.
2. En el proyecto Vercel, Settings > Environment Variables, agrega PRIVATE_ALLOWED_IPS con IPs exactas separadas por comas. No uses IP privadas 192.168.x.x ni rangos CIDR. Agrega PRIVATE_NETWORK_MODE=enforce. No sobrescribas otras variables. VERCEL=1 debe estar presente como variable automática del sistema.
3. Vuelve a desplegar y prueba desde la red autorizada y desde datos móviles, incluyendo /login y /api/products/search. La red externa debe obtener HTTP 403. Si la IP cambia, actualiza la lista y vuelve a desplegar. Para recuperar acceso, cambia PRIVATE_NETWORK_MODE=off y despliega nuevamente.
4. Configura también Firewall > Custom Rules: condición IP de origen fuera de las IP permitidas (IP de origen distinta de cada IP autorizada, combina con AND para cada IP), acción Log inicialmente, revisa tráfico y luego Deny. No restrinjas a una ruta o dominio concreto si quieres cubrir todo el proyecto. Revisa dominios alternativos y despliegues antiguos. La regla WAF protege antes de llegar a la aplicación. Ver documentación oficial: https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules

## Autorizar navegadores (opcional)

Ejecuta localmente `node scripts/generate-device-key.mjs` una vez por navegador autorizado. Guarda las claves de forma privada; añade únicamente sus hashes (64 caracteres hexadecimales separados por comas) a PRIVATE_DEVICE_HASHES de Vercel. Configura PRIVATE_DEVICE_MODE=enforce y vuelve a desplegar. Desde la red permitida, cada navegador debe ingresar su clave individual antes del inicio de sesión normal. El secreto de acceso queda en una cookie Secure, HttpOnly y SameSite=Strict de hasta 90 días.

Eliminar un hash y volver a desplegar revoca esa clave en el nuevo despliegue. Si se pierde o comparte, revócala y genera otra. No es identificación física del equipo, WebAuthn ni 2FA de usuario: el secreto puede copiarse. No compartas una clave entre varios equipos; guarda una lista privada de equipo/hash. No se almacena ninguna clave real en la base de datos ni en el repositorio. Para recuperar acceso, PRIVATE_DEVICE_MODE=off y redeploy. No actives el modo en local ni uses dominios sin HTTPS.

## Alcance

El proxy aplica el control antes de páginas y APIs; las comprobaciones de sesión y acciones de autenticación vuelven a validar el acceso. Los recursos estáticos públicos no quedan cubiertos por el proxy; configura WAF para bloquear todas las solicitudes. Los despliegues anteriores pueden conservar la configuración previa: protege o elimina accesos a esos despliegues. No se implementa administración de dispositivos desde la UI ni MFA TOTP en esta fase. Mantén contraseñas individuales, revoca sesiones al despedir trabajadores, revisa permisos y actualizaciones y usa copias de seguridad.
