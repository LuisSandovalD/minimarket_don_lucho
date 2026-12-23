param(
  [string]$PostgresRoot = '',
  [string]$AssetsDirectory = '',
  [switch]$SmokeTest
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (!$IsWindows) { throw 'La compilación de escritorio se realiza en Windows x64.' }
function Run([string]$Command,[string[]]$Arguments) {
  & $Command @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Command terminó con código $LASTEXITCODE" }
}
$node = (Get-Command node.exe).Source
Run $node @('-e','if(process.arch!=="x64"||Number(process.versions.node.split(".")[0])<22)process.exit(1)')
# One-time build dependency. Never downloaded by the installed application.
if (!$PostgresRoot) {
  $cache = Join-Path (Get-Location) '.desktop-cache'
  New-Item $cache -ItemType Directory -Force | Out-Null
  $url = 'https://get.enterprisedb.com/postgresql/postgresql-17.12-1-windows-x64-binaries.zip'
  $zip = Join-Path $cache 'postgresql-17.12-1.zip'
  $hashText = (Invoke-WebRequest -Uri "$url.sha256").Content
  $hash = [regex]::Match([string]$hashText,'(?i)\b[0-9a-f]{64}\b').Value
  if (!$hash) { throw 'No se pudo verificar el SHA-256 de PostgreSQL publicado por EDB.' }
  if (!(Test-Path $zip) -or (Get-FileHash $zip -Algorithm SHA256).Hash -ne $hash) {
    Invoke-WebRequest -Uri $url -OutFile $zip
  }
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $hash) { throw 'El SHA-256 no coincide.' }
  $extract = Join-Path $cache 'postgres'
  if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
  Expand-Archive $zip -DestinationPath $extract -Force
  $PostgresRoot = Join-Path $extract 'pgsql'
}
$pg = (Resolve-Path $PostgresRoot).Path
foreach ($name in @('postgres','pg_ctl','initdb','psql','pg_dump','pg_restore')) {
  if (!(Test-Path (Join-Path $pg "bin/$name.exe"))) { throw "PostgreSQL incompleto: $name.exe" }
}
foreach ($name in @('lib','share')) {
  if (!(Test-Path (Join-Path $pg $name))) { throw "PostgreSQL incompleto: $name" }
}
# Build against a non-production address, never use a developer's remote DB or credentials.
$env:NEXT_TELEMETRY_DISABLED='1'
$env:MDL_DESKTOP_MODE='1'
$env:NEXT_PUBLIC_MDL_DESKTOP='1'
$env:VERCEL='0'
$env:APP_URL='http://127.0.0.1:3000'
$env:DATABASE_URL='postgresql://mdl_app:build-placeholder@127.0.0.1:5432/minimarket?schema=public'
$env:AUTH_SECRET=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
$env:BREVO_API_KEY=''
$env:CLOUDINARY_API_KEY=''
$env:CLOUDINARY_API_SECRET=''
$env:CLOUDINARY_CLOUD_NAME=''
$env:ENDPOINT_PE_API_KEY=''
$env:PRIVATE_NETWORK_MODE='off'
$env:PRIVATE_DEVICE_MODE='off'
$env:NEXT_PUBLIC_AUTH_IMAGE=''
$env:NEXT_PUBLIC_LOGO_IMAGE=''
$env:NEXT_PUBLIC_BRAND_BANNER=''
if ($AssetsDirectory) {
  $assets = (Resolve-Path $AssetsDirectory).Path
  if (Test-Path (Join-Path $assets 'auth-minimarket.jpg')) { $env:NEXT_PUBLIC_AUTH_IMAGE='/images/auth-minimarket.jpg' }
  if (Test-Path (Join-Path $assets 'logo.png')) { $env:NEXT_PUBLIC_LOGO_IMAGE='/images/logo.png' }
} elseif (Test-Path 'public/images/auth-minimarket.jpg') {
  $env:NEXT_PUBLIC_AUTH_IMAGE='/images/auth-minimarket.jpg'
}
if (!$AssetsDirectory -and (Test-Path 'public/images/logo.png')) { $env:NEXT_PUBLIC_LOGO_IMAGE='/images/logo.png' }
if (!$AssetsDirectory -and (Test-Path 'public/images/brand-banner.png')) { $env:NEXT_PUBLIC_BRAND_BANNER='/images/brand-banner.png' }

Run 'npm.cmd' @('ci','--no-audit','--no-fund')
Run 'npm.cmd' @('run','db:generate')
Run 'npm.cmd' @('run','lint')
Run 'npm.cmd' @('run','typecheck')
Run 'npm.cmd' @('test')
Run 'npm.cmd' @('run','desktop:test')
# Packager and local scanner are build-only dependencies.
Push-Location 'desktop'
try {
  if (Test-Path 'package-lock.json') { Run 'npm.cmd' @('ci','--no-audit','--no-fund') }
  else { Run 'npm.cmd' @('install','--no-audit','--no-fund') }
} finally { Pop-Location }
Run 'npm.cmd' @('run','build')

# Runtime contains compiled output, not a second working tree or source repository.
if (Test-Path '.desktop-stage') { Remove-Item '.desktop-stage' -Recurse -Force }
New-Item '.desktop-stage/app' -ItemType Directory -Force | Out-Null
New-Item '.desktop-stage/pgsql' -ItemType Directory -Force | Out-Null
Copy-Item $node '.desktop-stage/node.exe'
foreach ($name in @('.next-desktop','node_modules','prisma','package.json','package-lock.json','next.config.ts','tsconfig.json')) {
  Copy-Item $name '.desktop-stage/app/' -Recurse -Force
}
# Never distribute the developer's .env (database, auth and administrator secrets).
# Only the public synchronization endpoint may be bundled.
$syncUrl = $env:MDL_SYNC_API_URL
if (!$syncUrl -and (Test-Path '.env')) {
  $syncLine = Get-Content '.env' | Where-Object { $_ -match '^\s*MDL_SYNC_API_URL\s*=' } | Select-Object -Last 1
  if ($syncLine) { $syncUrl = ($syncLine -split '=', 2)[1].Trim().Trim('"').Trim("'") }
}
if (!$syncUrl) { $syncUrl = 'https://minimarketdonlucho.vercel.app' }
$syncUri = [Uri]$syncUrl
if (!$syncUri.IsAbsoluteUri -or $syncUri.Scheme -ne 'https' -or $syncUri.UserInfo -or $syncUri.Query -or $syncUri.Fragment -or $syncUri.AbsolutePath -ne '/') { throw 'MDL_SYNC_API_URL debe ser un origen HTTPS sin credenciales ni rutas.' }
Set-Content '.desktop-stage/app/.env' ('MDL_SYNC_API_URL="' + $syncUri.GetLeftPart([UriPartial]::Authority) + '"') -Encoding utf8
if (Test-Path 'public') { Copy-Item 'public' '.desktop-stage/app/' -Recurse -Force }
if (Test-Path '.desktop-stage/app/.next-desktop/cache') { Remove-Item '.desktop-stage/app/.next-desktop/cache' -Recurse -Force }
New-Item '.desktop-stage/app/public/vendor' -ItemType Directory -Force | Out-Null
Copy-Item 'desktop/node_modules/@zxing/browser/umd/zxing-browser.min.js' '.desktop-stage/app/public/vendor/'
if ($AssetsDirectory) {
  New-Item '.desktop-stage/app/public/images' -ItemType Directory -Force | Out-Null
  foreach ($name in @('auth-minimarket.jpg','logo.png')) {
    if (Test-Path (Join-Path $assets $name)) { Copy-Item (Join-Path $assets $name) '.desktop-stage/app/public/images/' -Force }
  }
}
foreach($name in @('bin','lib','share')) { Copy-Item (Join-Path $pg $name) '.desktop-stage/pgsql/' -Recurse -Force }
Get-ChildItem $pg -File | Where-Object { $_.Name -match 'license|copyright|readme' } | ForEach-Object { Copy-Item $_.FullName '.desktop-stage/pgsql/' }
Run $node @('scripts/generate-desktop-integrity.mjs','.desktop-stage')
if (Test-Path 'desktop/integrity-public-key.pem') { Copy-Item 'desktop/integrity-public-key.pem' '.desktop-stage/integrity-public-key.pem' -Force }
# Include notices for bundled Node.js and camera library.
$nodeLicense=Join-Path (Split-Path $node -Parent) 'LICENSE'
if (Test-Path $nodeLicense) { Copy-Item $nodeLicense '.desktop-stage/NODE-LICENSE.txt' }
Get-ChildItem 'desktop/node_modules/@zxing/browser' -File | Where-Object {$_.Name -match '^LICENSE'} | ForEach-Object { Copy-Item $_.FullName '.desktop-stage/app/public/vendor/ZXING-LICENSE.txt' }
Push-Location 'desktop'
try { Run 'npm.cmd' @('run','dist') } finally { Pop-Location }

if ($SmokeTest) {
  $env:MDL_CI_SMOKE='1'
  $smokeProfile=Join-Path ([System.IO.Path]::GetTempPath()) ("mdl-smoke-" + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $smokeProfile -Force | Out-Null
  $env:MDL_SMOKE_PROFILE=$smokeProfile
  $exe=Get-Item 'dist/win-unpacked/Minimarket Don Lucho.exe'
  try {
    foreach ($launch in @('--smoke-test','--smoke-test --smoke-reopen')) {
      Write-Host "Comprobando $launch"
      $startupLog=Join-Path $smokeProfile 'startup.log'
      # Each launch must complete a new successful login, even if the process exits cleanly.
      $previousCount=0
      if (Test-Path $startupLog) { $previousCount=@(Get-Content $startupLog).Count }
      $diagnostic=Join-Path $smokeProfile ('electron-'+$previousCount+'.stderr.log')
      $proc=Start-Process -FilePath $exe.FullName -ArgumentList $launch -PassThru -RedirectStandardError $diagnostic
      try {
        if (!$proc.WaitForExit(300000)) { Stop-Process -Id $proc.Id -Force; throw 'Prueba de inicio/reinicio agotó el tiempo.' }
        if ($proc.ExitCode -ne 0) { throw "Prueba de inicio/reinicio fallida: $($proc.ExitCode)" }
        if (!(Test-Path $startupLog) -or !((Get-Content $startupLog | Select-Object -Skip $previousCount) -match 'Administrador de prueba: sesión comprobada')) { throw 'La sesión de prueba no llegó al panel.' }
      } finally {
        if (Test-Path $startupLog) { Get-Content $startupLog | Select-Object -Skip $previousCount | Write-Host }
        if (Test-Path $diagnostic) { if (Select-String -Path $diagnostic -Pattern 'Error de arranque del proceso principal de prueba.' -Quiet) { Write-Host 'El proceso principal falló antes de completar el inicio.' } }
      }
    }
    if (Test-Path $smokeProfile) { Remove-Item $smokeProfile -Recurse -Force -ErrorAction SilentlyContinue }
    Write-Host 'Pruebas de inicio y reinicio con la misma configuración superadas.'
  } finally {
    Remove-Item Env:MDL_CI_SMOKE,Env:MDL_SMOKE_PROFILE -ErrorAction SilentlyContinue
  }
}
Write-Host 'Compilación completa; busca el instalador en dist/.'
