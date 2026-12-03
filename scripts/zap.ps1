# ============================================================
# Escaneo DAST con OWASP ZAP (Docker) para VeroData Retail
#
# Complemento del analisis estatico de SonarQube: este script
# ejecuta el escaner dinamico (DAST) de OWASP ZAP contra los
# servidores LOCALES de desarrollo. NUNCA apuntar a produccion
# ni a servicios externos.
#
# Requisitos previos:
#   1. Docker Desktop corriendo (comparte maquina con
#      docker-compose.sonar.yml).
#   2. El servidor objetivo levantado:
#        - API:      npm --prefix server run dev   (http://localhost:3000)
#        - Frontend: npm --prefix client run dev    (http://localhost:5173)
#
# Uso:
#   # Baseline (pasivo + spider, seguro, recomendado para entregables):
#   powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/health
#
#   # Full scan (activo, MUTA datos: crea carritos, intenta pagos falsos):
#   powershell -File scripts/zap.ps1 -Url http://host.docker.internal:5173 -Modo full
#
#   # Con sesion (JWT) para escanear rutas protegidas (carrito, pedidos):
#   powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/api/v1/carrito `
#     -Token <token de verodata_token en DevTools>
#
# El reporte HTML queda en la raiz del repo con el nombre de -Reporte.
# ============================================================

param(
    # URL objetivo. IMPORTANTE: solo localhost (o host.docker.internal),
    # nunca produccion.
    [string]$Url = 'http://host.docker.internal:3000/health',

    # baseline = pasivo + spider (no muta datos). full = escaneo activo.
    [ValidateSet('baseline', 'full')]
    [string]$Modo = 'baseline',

    # Nombre del reporte HTML en la raiz del repositorio.
    [string]$Reporte = 'reporte-zap.html',

    # Opcional: token JWT para rutas protegidas (Authorization: Bearer).
    [string]$Token = ''
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if ($Url -notmatch 'localhost|host\.docker\.internal|127\.0\.0\.1') {
    Write-Error 'Por seguridad, el escaneo solo puede apuntar a entornos locales (localhost / host.docker.internal).'
}

if ($Modo -eq 'full') {
    Write-Warning 'El modo FULL ejecuta ataques reales (muta datos de desarrollo). Asegurate de no apuntar a produccion.'
}

Write-Host "[1/2] Modo: $Modo - objetivo: $Url" -ForegroundColor Cyan

# El token JWT se inyecta como regla Replacer de ZAP: toda request que llegue a
# un endpoint sin Authorization llevara el header con el token de sesion.
$argumentosZap = @()
if ($Token) {
    $zapOpciones = '-config replacer.full_list(0).description=auth ' +
        '-config replacer.full_list(0).enabled=true ' +
        '-config replacer.full_list(0).matchtype=REQ_HEADER ' +
        '-config replacer.full_list(0).matchstring=Authorization ' +
        '-config replacer.full_list(0).replacement=Bearer ' + $Token
    $argumentosZap += @('-z', $zapOpciones)
}

# Array + splatting en lugar de interpolar en una sola linea (misma tecnica que
# sonar.ps1 para evitar problemas de quoting en PowerShell 5.1).
$dockerArgs = @(
    'run', '--rm',
    '-v', "${root}:/zap/wrk/:Z",
    'ghcr.io/zaproxy/zaproxy:stable'
)

if ($Modo -eq 'baseline') {
    $dockerArgs += @('zap-baseline.py')
} else {
    $dockerArgs += @('zap-full-scan.py')
}

$dockerArgs += @(
    '-t', $Url,
    '-r', $Reporte,
    '-I'  # No abortar por warnings: siempre dejamos el reporte escrito.
)

if ($argumentosZap.Count -gt 0) {
    $dockerArgs += $argumentosZap
}

Write-Host '[2/2] Ejecutando el escaner (la primera vez descarga ~200 MB)...' -ForegroundColor Cyan
docker @dockerArgs
$exitoEscaneo = $LASTEXITCODE -eq 0

if (Test-Path $Reporte) {
    Write-Host "Reporte generado: $root\$Reporte" -ForegroundColor Green
}

# Codigo de salida de ZAP: 0 = sin hallazgos, 1 = warnings, 2 = fallos, 3 = todos.
# En este flujo academico registramos el resultado pero no rompemos el proceso.
if ($exitoEscaneo) {
    Write-Host 'Escaneo terminado sin hallazgos de severidad media o superior.' -ForegroundColor Green
} else {
    Write-Host 'Escaneo terminado CON hallazgos: revisa el reporte HTML antes de entregar.' -ForegroundColor Yellow
}
