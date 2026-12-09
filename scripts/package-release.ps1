$ErrorActionPreference = 'Stop'
$releaseRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$releaseTarget = [IO.Path]::GetFullPath((Join-Path $releaseRoot 'output/gestion-taller-src'))
if (-not $releaseTarget.StartsWith($releaseRoot + [IO.Path]::DirectorySeparatorChar)) { throw 'Destino fuera del workspace' }
if (Test-Path -LiteralPath $releaseTarget) { throw 'El paquete ya existe; usar otra carpeta de salida para una nueva versión.' }
New-Item -ItemType Directory -Path $releaseTarget -Force | Out-Null
foreach ($relative in @('package.json','package-lock.json','.env.example','.gitignore','README.md')) {
    Copy-Item -LiteralPath (Join-Path $releaseRoot $relative) -Destination $releaseTarget
}
foreach ($area in @('client','server','shared')) {
    $areaTarget = Join-Path $releaseTarget $area
    New-Item -ItemType Directory -Path $areaTarget -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $releaseRoot "$area/package.json") -Destination $areaTarget
    Copy-Item -LiteralPath (Join-Path $releaseRoot "$area/tsconfig.json") -Destination $areaTarget
    Copy-Item -LiteralPath (Join-Path $releaseRoot "$area/src") -Destination $areaTarget -Recurse
}
Copy-Item -LiteralPath (Join-Path $releaseRoot 'client/index.html') -Destination (Join-Path $releaseTarget 'client')
Copy-Item -LiteralPath (Join-Path $releaseRoot 'client/vite.config.ts') -Destination (Join-Path $releaseTarget 'client')
Copy-Item -LiteralPath (Join-Path $releaseRoot 'database') -Destination $releaseTarget -Recurse
Copy-Item -LiteralPath (Join-Path $releaseRoot 'scripts') -Destination $releaseTarget -Recurse
New-Item -ItemType Directory -Path (Join-Path $releaseTarget 'docs') -Force | Out-Null
foreach ($doc in @('implementacion.md','despliegue_hostinger.md')) {
    Copy-Item -LiteralPath (Join-Path $releaseRoot "docs/$doc") -Destination (Join-Path $releaseTarget 'docs')
}
New-Item -ItemType Directory -Path (Join-Path $releaseTarget 'docs/analisis') -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $releaseRoot 'docs/analisis/04_plan_integrado_taller_tienda_almacen.md') -Destination (Join-Path $releaseTarget 'docs/analisis')
if (Get-ChildItem -LiteralPath $releaseTarget -Recurse -Force -File | Where-Object { $_.Name -eq '.env' }) { throw 'No se permite incluir .env' }
Compress-Archive -Path (Join-Path $releaseTarget '*') -DestinationPath (Join-Path $releaseRoot 'output/gestion-taller-src.zip')
Write-Output 'Paquete fuente creado sin credenciales, datos ni node_modules: output/gestion-taller-src.zip'
