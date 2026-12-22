# Seguridad de compilación de escritorio

## Estado real

Esta compilación incluye protección de Electron fuses y un manifiesto de integridad firmado solo cuando se proporciona material criptográfico durante la compilación. Sin certificados o claves configurados, no se debe afirmar que el instalador está firmado o que el manifiesto está firmado.

## Integridad Ed25519

La clave privada de firma debe existir únicamente en el entorno seguro de compilación o almacén criptográfico. Nunca debe agregarse al repositorio, `.env`, instalador o archivos compilados.

Ejemplo de uso de una clave privada PEM:

```powershell
$env:MDL_INTEGRITY_PRIVATE_KEY = Get-Content C:\ruta\fuera-del-repositorio\integrity-private.pem -Raw
.\scripts\build-desktop.ps1 -PostgresRoot C:\ruta\pgsql
```

La compilación escribe la clave pública derivada en `desktop/integrity-public-key.pem`. El archivo público puede distribuirse; debe custodiarse y revisarse en cambios. El manifiesto se verifica al inicio cuando están presentes manifiesto, firma y clave pública.

## Authenticode

electron-builder puede firmar cuando se proporcionan variables compatibles (`CSC_LINK`, `CSC_KEY_PASSWORD` o un certificado configurado). El certificado debe ser obtenido por el propietario. Sin él, el instalador queda sin firma Authenticode y debe comunicarse como tal.

## Electron Fuses

La compilación aplica, mediante `after-pack.cjs`, deshabilitación de Run As Node y opciones CLI/entorno, carga exclusiva desde ASAR y validación integrada de ASAR. Estas opciones deben verificarse después de empaquetar.

## Custodia y recuperación

- Mantenga al menos dos custodios para certificados y claves privadas.
- Use un almacén HSM/KMS o secreto cifrado en el entorno de compilación.
- Archive huellas de certificado y clave pública fuera del repositorio.
- La pérdida de la clave privada impide producir firmas nuevas; no debe existir copia dentro del artefacto.
- Ante un incidente, revocar el certificado/cambiar la clave pública requiere una actualización autenticada y un proceso publicado a usuarios.
