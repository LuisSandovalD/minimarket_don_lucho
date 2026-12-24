# Pruebas móviles

## Arquitectura

Next.js continúa atendiendo la web, Electron y las API. La aplicación Capacitor
se compila con Vite desde `mobile/`: reutiliza los componentes React, Tailwind,
hooks y módulos puros de `src/`, y sustituye únicamente las dependencias de
runtime de Next (`next/link`, `next/navigation` y `next/image`) por adaptadores.

Los Server Components, Server Actions, Prisma, `next/headers` y el proxy de Next
no entran en el bundle Android. Sus funciones se consumen mediante API. Los
datos descargados se almacenan en SQLite y las ventas offline se conservan en
una outbox hasta la sincronización bidireccional.

## Comandos

- `npm run mobile:build`: genera y valida los recursos Vite. Borra primero toda
  salida anterior y falla si no existen bundles JS/CSS reales.
- `npm run mobile:sync`: compila los recursos y sincroniza los proyectos nativos.
- `npm run mobile:android`: abre el proyecto Android.
- `npm run mobile:ios`: abre el proyecto iOS (requiere macOS).
- `npm run mobile:apk`: genera un APK debug desde Windows.
- `npm run test:e2e`: ejecuta las pruebas responsive con Playwright.

## Android

Configure `ANDROID_HOME` o `ANDROID_SDK_ROOT` y añada `platform-tools`,
`emulator` y `cmdline-tools/latest/bin` al `PATH`. Con un dispositivo:

```powershell
adb devices
```

El dispositivo debe aparecer como `device` y no `unauthorized`.

## iOS

La compilación y los simuladores requieren macOS y Xcode. Windows puede ejecutar
pruebas WebKit responsive, pero no afirma compatibilidad nativa de iPhone/iPad.
El workflow `.github/workflows/ios-mobile.yml` prepara una compilación en GitHub
Actions; firma, distribución y TestFlight requieren credenciales Apple.

La URL del servidor se configura en el inicio de sesión y puede apuntar a una
instalación propia HTTPS o, durante desarrollo por ADB, a `http://localhost:3000`.
No se incrusta ninguna URL de Vercel en el APK.
