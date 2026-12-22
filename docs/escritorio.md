# Minimarket Don Lucho: aplicación de escritorio
Este repositorio contiene **una sola aplicación** con dos destinos. El despliegue de Vercel sigue usando `npm run build` y la base y servicios web existentes. El instalador de Windows usa `src/`, `prisma/` y `public/` del mismo commit, compilados con modo escritorio. No necesita otro clon, navegador, servidor externo ni ejecutar npm una vez instalado.

## Obtener el instalador
La acción **Windows Desktop** compila, valida los módulos existentes, ejecuta pruebas de seguridad y comprueba que la aplicación empaquetada inicia con PostgreSQL local, migra, siembra una base nueva y rechaza las solicitudes sin el token de la aplicación. Descarga el artefacto `minimarket-don-lucho-windows-x64` únicamente de una ejecución exitosa del repositorio, descomprímelo y abre el EXE. El flujo de compilación requiere Internet; la aplicación instalada no debe requerirlo. El instalador aún no tiene certificado de firma de código. No desactives SmartScreen ni otras protecciones. En algunos equipos pueden ser necesarias las bibliotecas de ejecución de Microsoft Visual C++ de 64 bits.

Para compilar en tu PC Windows con Node.js 22/24 x64 y PowerShell 7:

```powershell
npm run desktop:build
```

El script descarga y comprueba el ZIP portable de PostgreSQL 17.12-1 de EDB, instala dependencias, ejecuta las validaciones y genera `dist/`. Puede usarse `pwsh.exe -NoProfile -File scripts/build-desktop.ps1 -PostgresRoot C:\\Herramientas\\pgsql` para una distribución portable ya disponible. La interfaz se compila en `.next-desktop`, independiente de la compilación web. No se suben artefactos ni bases de datos a Git.

Para conservar la imagen de inicio de sesión y el logotipo usados por la web si no están en `public/images`, proporciona en una carpeta autorizada `auth-minimarket.jpg` y `logo.png` mediante `-AssetsDirectory`. Sin la portada se usa el fondo neutro con las mismas proporciones y textos. No se descargan imágenes en el inicio del programa.

## Primer inicio y datos
* Se crea una base independiente en `%LOCALAPPDATA%/MinimarketDonLuchoDesktop/database`, con las migraciones originales; la información real de la web no se copia. Solo se crean catálogos iniciales y el administrador local.
* En una instalación nueva se abre **Configuración inicial** antes de crear la base: elige tus nombres, correo y contraseña (12–128 caracteres, mayúscula, minúscula, número y símbolo). Guarda la clave de recuperación con el botón Copiar y confirma que la tienes en un lugar privado. Esta clave de 64 caracteres no es tu contraseña. Luego ingresa con el correo y contraseña que elegiste. No se utilizan las credenciales de `.env`, ni se consulta la web.
* Se protege temporalmente la contraseña inicial con el cifrado seguro de Windows mientras se crea el administrador; una vez creado, se elimina de esa configuración y en la base se conserva su hash Argon2id. La clave de recuperación deja de guardarse en texto recuperable después de inicializar la base.
* Una actualización conserva las cuentas, el correo de recuperación y los datos ya existentes. Los perfiles de la versión anterior mantienen `administrador@minimarket.local`; no se reemplaza su administrador. Si es una prueba vacía y perdiste esos datos, cierra completamente la aplicación y respalda la carpeta de perfil con otro nombre antes de comenzar una instalación local nueva. Nunca hagas esto para recuperar una base con datos reales; utiliza la clave de recuperación o solicita mantenimiento con respaldo.
* Los otros usuarios pueden restablecer su contraseña mediante un administrador autorizado. No hay recuperación ni verificación por correo sin Internet.
* La consulta de DNI utiliza los clientes guardados; un DNI desconocido se completa manualmente. Las imágenes se guardan en PostgreSQL y el lector de cámara usa una biblioteca empaquetada. El lector USB y los códigos alfanuméricos se mantienen.
* Los pagos digitales se registran, pero no se confirman contra una pasarela externa. No hay sincronización automática con la nube.

## Seguridad y respaldo
Electron tiene contexto aislado, sandbox, sin Node.js en el renderer y bloquea recursos externos. El servidor Next y PostgreSQL solo escuchan en 127.0.0.1 con puertos asignados al inicio. Se usa un token aleatorio de 256 bits por instancia; el servidor comprueba también la sesión y permisos originales. El servidor local usa HTTP en loopback con cookie HttpOnly, no TLS; la versión web conserva HTTPS y su restricción por red/dispositivo. Las credenciales de configuración local se protegen directamente con DPAPI en el ámbito del usuario de Windows, sin depender de dónde esté instalado Electron. Los archivos antiguos se migran solo si su descifrado es correcto; si no, se conserva el archivo anterior y no se modifica la base; esto no protege contra un administrador del equipo o malware ejecutado como el usuario. Mantén cuenta de Windows individual, firewall y cifrado de disco. La base no está cifrada por la aplicación.

Configuración > Copias de seguridad locales permite al administrador exportar un dump completo de la base y las imágenes. Guárdalo en un dispositivo protegido; el dump no está cifrado. La restauración requiere mantenimiento con la aplicación cerrada, una base de pruebas y `pg_restore`; no hay interfaz de restauración ni sincronización. No copies ni borres `database/` o `local-config.bin` durante el uso.

## Antes de unir a main / usar en producción
Comprueba la acción CI web y Windows Desktop. La prueba automatizada de arranque no equivale a una validación funcional completa en una PC limpia sin conexión. Después de instalar, desconecta la red y verifica inicio, cierre/reinicio, todos los roles, ventas, compras, inventario, caja, créditos, reportes, auditoría, exportaciones, cámara/lector USB, imágenes, recuperación y respaldo. Verifica que un navegador sin token no vea los datos y que no haya tráfico saliente. No migres ni reemplaces datos reales hasta superar las pruebas.

## Prueba rápida desde VS Code (después de compilar una vez)
Si ya existe `.desktop-stage/` y las dependencias de `desktop/`, puedes probar los cambios del proceso principal sin generar el instalador otra vez:

```powershell
npm --prefix desktop run start -- --test-profile
```

El perfil de pruebas es independiente y persistente (`%LOCALAPPDATA%/MinimarketDonLuchoDesktop-Test`); no usa la base de producción local ni la nube. Para abrir el perfil habitual omite `--test-profile`. Si el código de módulos, Prisma o Next cambia, debes volver a compilar el runtime antes de probarlos. La configuración cifrada de cada perfil se conserva al actualizar; ante un error de descifrado no se borra ni se reemplaza automáticamente la base. La comprobación de CI configura un administrador de prueba, intenta iniciar sesión y reabre el mismo perfil temporal para validar las credenciales y el descifrado después de reiniciar. El archivo startup.log registra etapas de inicio sin credenciales.
