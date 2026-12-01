# Crea dentro de la máquina las carpetas de juegos del banco
# (docs/prueba-a-fondo/README.md §5.3 y §6.3). Cada «juego» es una copia del
# juego falso con su nombre y, si hace falta, su fichero de opciones al lado.
$ErrorActionPreference = 'Stop'
$fake = 'C:\Playtest\juego-falso\FakeGame.exe'
$fake32 = 'C:\Playtest\juego-falso\FakeGame32.exe'

function Add-Game {
  param([string]$Folder, [string]$Exe, [string[]]$Ini, [string]$Source = $fake)
  New-Item -ItemType Directory -Force -Path $Folder | Out-Null
  Copy-Item $Source (Join-Path $Folder $Exe) -Force
  if ($Ini) { Set-Content -Path (Join-Path $Folder ([IO.Path]::ChangeExtension($Exe, '.ini'))) -Value $Ini -Encoding UTF8 }
}

Add-Game 'C:\Juegos\Lantern Hollow' 'LanternHollow.exe'                                              # 1
Add-Game 'C:\Juegos\Saltmarsh Tales' 'Saltmarsh.exe' @('title=Saltmarsh Tales', 'saveFile=%APPDATA%\Saltmarsh Tales\slot1.sav')   # 2
Add-Game 'C:\Juegos\Tidewatch' 'Tidewatch.exe' @('saveFile=saves\slot1.sav')                          # 3
Add-Game 'C:\Juegos\Brassline\bin' 'Brassline-Win64.exe' @('title=Brassline')                         # 4 y 5
Add-Game 'C:\Juegos\Brassline' 'Launcher.exe' @('title=Brassline Launcher', 'spawn=bin\Brassline-Win64.exe', 'spawnDelay=3', 'exitAfterSpawn=1')
Add-Game 'C:\Juegos\Hearthline\game' 'Hearthline.exe'                                                 # 6
Add-Game 'C:\Juegos\Hearthline' 'Launcher.exe' @('title=Hearthline Launcher', 'spawn=game\Hearthline.exe', 'spawnDelay=40', 'exitAfterSpawn=1')
Add-Game 'C:\Juegos\Hearthline lento\game' 'HearthlineLento.exe'                                      # 7
Add-Game 'C:\Juegos\Hearthline lento' 'Launcher.exe' @('spawn=game\HearthlineLento.exe', 'spawnDelay=150', 'exitAfterSpawn=1')
Add-Game 'C:\Juegos\Pinwheel' 'Pinwheel.exe' @('exitAfter=2')                                         # 8
Add-Game 'C:\Juegos\Cinder and Oak' 'CinderOak.exe' @('crashAfter=3')                                 # 9
Add-Game 'C:\Juegos\Dos iguales A' 'game.exe' @('title=Dos iguales A')                                # 10
Add-Game 'C:\Juegos\Dos iguales B' 'game.exe' @('title=Dos iguales B')
Add-Game 'C:\Juegos con espacios y acentos\Cañón Ñandú' 'Cañón.exe'                                   # 11
Add-Game 'C:\Juegos\夜明けの塔' '夜明けの塔.exe'                                                          # 12
Add-Game 'C:\JUEGOS\QUILLFALL' 'QUILLFALL.EXE'                                                        # 13
$long = 'C:\Juegos\Ruta larga\' + (('carpeta con un nombre bastante largo para pasar del limite clasico\' * 4)).TrimEnd('\')
try { Add-Game $long 'RutaLarga.exe' } catch { "ruta larga: $($_.Exception.Message)" }                # 14
Add-Game 'G:\Biblioteca\Glasswork' 'Glasswork.exe'                                                    # 15
Add-Game 'C:\Juegos\Mothlight' 'Mothlight.exe' @('fullscreen=1')                                      # 16
Add-Game 'C:\Juegos\Ember Atlas' 'EmberAtlas.exe'                                                     # 17
Add-Game 'C:\Juegos\Ember Atlas' 'EmberAtlas-Editor.exe' @('title=Ember Atlas Editor')
$shell = New-Object -ComObject WScript.Shell                                                          # 18
$link = $shell.CreateShortcut('C:\Juegos\Lantern Hollow (acceso directo).lnk')
$link.TargetPath = 'C:\Juegos\Lantern Hollow\LanternHollow.exe'
$link.Save()
Add-Game 'C:\Juegos\De 32 bits' 'TreintaYDos.exe' -Source $fake32                                     # 20
Add-Game 'C:\Juegos\Relanzador' 'Relanzador.exe' @('spawn=Launcher.exe', 'exitAfterSpawn=1')          # 23
Add-Game 'C:\Juegos\Relanzador' 'Launcher.exe' @('spawn=Relanzador.exe', 'spawnArgs=--spawn= --exitAfterSpawn=0', 'spawnDelay=40', 'exitAfterSpawn=1')

# El emulador falso y unas ROM vacías con nombre inventado.
Add-Game 'C:\Emuladores\EmuFalso' 'EmuFalso.exe' @('title=EmuFalso')
foreach ($rom in 'Consola A\Cartridge Kid.rom', 'Consola A\Pocket Harbor.rom', 'Consola B\Disc Runner.rom') {
  $path = Join-Path 'C:\Roms' $rom
  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
  Set-Content -Path $path -Value 'rom de pruebas'
}

(Get-ChildItem 'C:\Juegos', 'C:\JUEGOS', 'C:\Juegos con espacios y acentos', 'G:\Biblioteca', 'C:\Emuladores' -Recurse -Filter *.exe -ErrorAction SilentlyContinue | Select-Object -Unique FullName | Measure-Object).Count
