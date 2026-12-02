# Carga una persona generada en la Afterplay de ESTA máquina (se ejecuta DENTRO
# de la máquina de pruebas, nunca en el PC del dueño), o la quita y deja la
# biblioteca que había. Ver LEEME.md.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File cargar-persona.ps1 -Persona C:\Playtest\personas\p2-20261130-2026-12-02
#   powershell -NoProfile -ExecutionPolicy Bypass -File cargar-persona.ps1 -Volver
#
# Qué hace al cargar (README §6.6.3):
#   - Se niega si Afterplay está abierta.
#   - Aparta a C:\Playtest\apartado\<fecha> la base que hubiera (Afterplay2.db con
#     su -wal y su -shm) y los ficheros que harían saltar la migración o borrar la
#     base al arrancar (Afterplay.db de la 1.x, cutover-progress.json,
#     Afterplay2.db.importing).
#   - Copia la Afterplay2.db de la persona.
#   - Si la persona trae machine-saves.json (se generó sin -equipo), aparta el de
#     la máquina (y su .bak) y pone el suyo. Si no lo trae, no lo toca.
#   - credentials.json y config.json no se tocan.
# Con -Volver deshace la última carga: aparta la base de la persona y devuelve
# lo apartado.

param(
  [string]$Persona,
  [switch]$Volver
)

$ErrorActionPreference = 'Stop'
$datos = Join-Path $env:APPDATA 'Afterplay'
$apartados = 'C:\Playtest\apartado'

if (Get-Process -Name 'Afterplay' -ErrorAction SilentlyContinue) {
  throw 'Afterplay está abierta. Ciérrala desde la bandeja (Quit) y espera a que no quede ningún proceso.'
}
if (-not (Test-Path $datos)) { New-Item -ItemType Directory -Path $datos | Out-Null }

$base = @('Afterplay2.db', 'Afterplay2.db-wal', 'Afterplay2.db-shm')
$estorbos = @('Afterplay.db', 'Afterplay.db-wal', 'Afterplay.db-shm', 'cutover-progress.json', 'Afterplay2.db.importing')
$identidad = @('machine-saves.json', 'machine-saves.json.bak')

function Move-Aside([string[]]$nombres, [string]$destino) {
  foreach ($n in $nombres) {
    $origen = Join-Path $datos $n
    if (Test-Path $origen) {
      Move-Item -LiteralPath $origen -Destination (Join-Path $destino $n)
      Write-Output "  apartado: $n"
    }
  }
}

if ($Volver) {
  $ultimo = Get-ChildItem $apartados -Directory -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
  if (-not $ultimo) { throw "No hay nada apartado en $apartados." }
  $quitado = Join-Path $apartados ("persona-quitada-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
  New-Item -ItemType Directory -Path $quitado | Out-Null
  $marca = Join-Path $ultimo.FullName 'persona-trajo-identidad.txt'
  Move-Aside $base $quitado
  if (Test-Path $marca) { Move-Aside $identidad $quitado }
  foreach ($f in Get-ChildItem $ultimo.FullName -File) {
    if ($f.Name -eq 'persona-trajo-identidad.txt') { continue }
    Move-Item -LiteralPath $f.FullName -Destination (Join-Path $datos $f.Name)
    Write-Output "  devuelto: $($f.Name)"
  }
  Remove-Item -LiteralPath $marca -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $ultimo.FullName -Recurse -ErrorAction SilentlyContinue
  Write-Output "Hecho. La persona quitada queda en $quitado."
  exit 0
}

if (-not $Persona) { throw 'Falta -Persona <carpeta con Afterplay2.db> (o -Volver).' }
$nueva = Join-Path $Persona 'Afterplay2.db'
if (-not (Test-Path $nueva)) { throw "No hay Afterplay2.db en $Persona." }

$aqui = Join-Path $apartados (Get-Date -Format 'yyyyMMdd-HHmmss')
New-Item -ItemType Directory -Force -Path $aqui | Out-Null
Move-Aside $base $aqui
Move-Aside $estorbos $aqui
Copy-Item -LiteralPath $nueva -Destination (Join-Path $datos 'Afterplay2.db')
Write-Output "  copiada: Afterplay2.db de $Persona"

$maquina = Join-Path $Persona 'machine-saves.json'
if (Test-Path $maquina) {
  Move-Aside $identidad $aqui
  Copy-Item -LiteralPath $maquina -Destination (Join-Path $datos 'machine-saves.json')
  Set-Content -Path (Join-Path $aqui 'persona-trajo-identidad.txt') -Value 'si' -Encoding ascii
  Write-Output '  copiada: machine-saves.json de la persona (la identidad de esta máquina queda apartada)'
}
Write-Output "Hecho. Lo de antes queda en $aqui. Para volver: -Volver."
