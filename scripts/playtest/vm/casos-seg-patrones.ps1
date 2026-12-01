# Casos de patrones de proceso del seguimiento (docs/prueba-a-fondo/16-seguimiento.md).
# Lanza los juegos del banco de varias formas y deja un diario con la hora de
# cada escenario; las sesiones se comparan después con los registros de los
# juegos falsos (analiza-sesiones.mjs).
#   .\casos-seg-patrones.ps1 -Part 1|2|3 -Out <carpeta>
# Al acabar trae a la carpeta las sesiones y los registros de los juegos.
param([int]$Part = 1, [Parameter(Mandatory)][string]$Out)
. "$PSScriptRoot\Playtest.ps1"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$journal = New-Object System.Collections.ArrayList
function Mark([string]$Case, [string]$What) { [void]$journal.Add([pscustomobject]@{ case = $Case; what = $What; at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }) }
function Launch([string]$File, [string[]]$GameArgs = @(), [string]$Cwd, [switch]$Shell) {
  $body = @{ file = $File; args = [string[]]$GameArgs }
  if ($Cwd) { $body.cwd = $Cwd }
  if ($Shell) { $body.shell = $true }
  (Invoke-PlaytestHelper -Path '/lanza' -Method POST -Body $body).pid
}
# Ojo: no llamarla «Kill», que en PowerShell es un alias de Stop-Process.
function Stop-Fake([string]$Name) { Invoke-PlaytestHelper -Path '/mata' -Method POST -Body @{ name = $Name } | Out-Null }
$LH = 'C:\Juegos\Lantern Hollow\LanternHollow.exe'

switch ($Part) {
  1 {
    Mark 'SEG-06' 'Lantern Hollow 70 s y Tidewatch 40 s a la vez'
    [void](Launch $LH @('--exitAfter=70')); [void](Launch 'C:\Juegos\Tidewatch\Tidewatch.exe' @('--exitAfter=40')); Start-Sleep 85
    Mark 'SEG-07' 'dos instancias de Lantern Hollow: 40 s, y otra a los 15 s que dura 50 s'
    [void](Launch $LH @('--exitAfter=40')); Start-Sleep 15; [void](Launch $LH @('--exitAfter=50')); Start-Sleep 65
    Mark 'SEG-21' 'Dos iguales B (no vinculado) 30 s'
    [void](Launch 'C:\Juegos\Dos iguales B\game.exe' @('--exitAfter=30')); Start-Sleep 44
  }
  2 {
    foreach ($i in 1..3) { Mark 'SEG-19' "Pinwheel (se cierra a los 2 s), vez $i"; [void](Launch 'C:\Juegos\Pinwheel\Pinwheel.exe'); Start-Sleep 12 }
    foreach ($i in 1..3) { Mark 'SEG-20' "Cinder and Oak (revienta a los 3 s), vez $i"; [void](Launch 'C:\Juegos\Cinder and Oak\CinderOak.exe'); Start-Sleep 13 }
    $simple = @(
      @('SEG-24', 'C:\Juegos con espacios y acentos\Cañón Ñandú\Cañón.exe'),
      @('SEG-25', 'C:\Juegos\夜明けの塔\夜明けの塔.exe'),
      @('SEG-26', 'c:\juegos\quillfall\quillfall.exe'),
      @('SEG-29', 'G:\Biblioteca\Glasswork\Glasswork.exe'),
      @('SEG-36', 'C:\Juegos\De 32 bits\TreintaYDos.exe'),
      @('SEG-31', 'C:\Juegos\Ember Atlas\EmberAtlas-Editor.exe'))
    foreach ($s in $simple) { Mark $s[0] "$($s[1]) 25 s"; [void](Launch $s[1] @('--exitAfter=25')); Start-Sleep 38 }
  }
  3 {
    Mark 'SEG-04' 'Lantern Hollow matado a los 30 s'
    [void](Launch $LH); Start-Sleep 30; Stop-Fake 'LanternHollow.exe'; Mark 'SEG-04' 'matado'; Start-Sleep 14
    Mark 'SEG-15/16' 'Brassline por su lanzador; el juego de dentro vive unos 40 s'
    [void](Launch 'C:\Juegos\Brassline\Launcher.exe'); Start-Sleep 43; Stop-Fake 'Brassline-Win64.exe'; Mark 'SEG-15/16' 'matado el juego de dentro'; Start-Sleep 14
    Mark 'SEG-17' 'Hearthline por su lanzador lento (40 s); el juego vive unos 30 s'
    [void](Launch 'C:\Juegos\Hearthline\Launcher.exe'); Start-Sleep 72; Stop-Fake 'Hearthline.exe'; Mark 'SEG-17' 'matado el juego'; Start-Sleep 14
    Mark 'SEG-37' 'Lantern Hollow con argumentos y comillas, 25 s'
    [void](Launch $LH @('--exitAfter=25', '-windowed', '-skipintro', 'ruta con espacios')); Start-Sleep 38
    Mark 'SEG-38' 'ruta relativa desde cmd.exe, 25 s'
    [void](Launch 'cmd.exe' @('/c', '.\LanternHollow.exe', '--exitAfter=25') -Cwd 'C:\Juegos\Lantern Hollow'); Start-Sleep 38
    Mark 'SEG-39' 'barras normales desde cmd.exe, 25 s'
    [void](Launch 'cmd.exe' @('/c', '"C:/Juegos/Lantern Hollow/LanternHollow.exe" --exitAfter=25') -Shell); Start-Sleep 38
    Mark 'SEG-41' 'copia en otra carpeta con la ruta vigilada como argumento, 25 s'
    Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', 'mkdir C:\Otros 2>nul & copy /y "C:\Juegos\Lantern Hollow\LanternHollow.exe" C:\Otros\LanternHollow.exe') } | Out-Null
    [void](Launch 'C:\Otros\LanternHollow.exe' @('--exitAfter=25', 'C:\Juegos\Lantern Hollow\LanternHollow.exe')); Start-Sleep 38
  }
  4 {
    # Medidas en limpio (sin otros juegos vigilados vivos) y los patrones que faltaban.
    function Run([string]$Cmd, [string[]]$CmdArgs) { Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = $Cmd; args = [string[]]$CmdArgs } }
    $clean = @(
      @('SEG-25', 'C:\Juegos\夜明けの塔\夜明けの塔.exe'),
      @('SEG-26', 'c:\juegos\quillfall\quillfall.exe'),
      @('SEG-36', 'C:\Juegos\De 32 bits\TreintaYDos.exe'),
      @('SEG-30', 'C:\Juegos\Mothlight\Mothlight.exe'))
    foreach ($s in $clean) { Mark $s[0] "$($s[1]) 25 s, en limpio"; [void](Launch $s[1] @('--exitAfter=25')); Start-Sleep 38 }
    Mark 'SEG-41' 'copia en otra carpeta con la ruta vigilada como argumento, 25 s'
    $copy = Run 'powershell' @('-NoProfile', '-Command', "New-Item -ItemType Directory -Force C:\Otros | Out-Null; Copy-Item -LiteralPath '$LH' -Destination C:\Otros\LanternHollow.exe -Force; Test-Path C:\Otros\LanternHollow.exe")
    Mark 'SEG-41' "copiado: $($copy.stdout.Trim())"
    [void](Launch 'C:\Otros\LanternHollow.exe' @('--exitAfter=25', $LH)); Start-Sleep 38
    Mark 'SEG-40' 'por la unidad Z: (subst de C:\Juegos), 25 s'
    [void](Run 'cmd' @('/c', 'subst Z: C:\Juegos'))
    [void](Launch 'Z:\Lantern Hollow\LanternHollow.exe' @('--exitAfter=25')); Start-Sleep 38
    [void](Run 'cmd' @('/c', 'subst Z: /d'))
    $short = (Run 'cmd' @('/c', 'for %I in ("C:\Juegos\Lantern Hollow\LanternHollow.exe") do @echo %~sI')).stdout.Trim()
    Mark 'SEG-40' "por el nombre corto ($short), 25 s"
    [void](Launch $short @('--exitAfter=25')); Start-Sleep 38
    Mark 'SEG-22' 'Dos iguales B (no vinculado) 70 s; a los 15 s, A (vinculado) 30 s'
    [void](Launch 'C:\Juegos\Dos iguales B\game.exe' @('--exitAfter=70')); Start-Sleep 15
    Mark 'SEG-22' 'lanzado A'; [void](Launch 'C:\Juegos\Dos iguales A\game.exe' @('--exitAfter=30')); Start-Sleep 70
    Mark 'SEG-32' 'Ember Atlas: editor 20 s y juego 40 s a la vez'
    [void](Launch 'C:\Juegos\Ember Atlas\EmberAtlas-Editor.exe' @('--exitAfter=20')); [void](Launch 'C:\Juegos\Ember Atlas\EmberAtlas.exe' @('--exitAfter=40')); Start-Sleep 54
    Mark 'SEG-85' 'diez Dos iguales B (no vinculados) 100 s; a los 20 s, A (vinculado) 40 s'
    foreach ($i in 1..10) { [void](Launch 'C:\Juegos\Dos iguales B\game.exe' @('--exitAfter=100')) }
    Start-Sleep 20
    Mark 'SEG-85' 'lanzado A'; [void](Launch 'C:\Juegos\Dos iguales A\game.exe' @('--exitAfter=40'))
    foreach ($i in 1..6) {
      Start-Sleep 5
      $n = @((Invoke-PlaytestHelper -Path '/procesos' -Method POST -Body @{ name = 'powershell.exe' })).Count
      Mark 'SEG-85' "powershell.exe vivos: $n"
    }
    Start-Sleep 70
  }
  5 {
    # Corte y reinicio de la app. Deja Afterplay arrancada con el puerto del conductor.
    function Snap([string]$Name, [string]$Sql) {
      $r = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'C:\Playtest\node\node.exe'; args = @('--no-warnings', 'C:\Playtest\consulta.mjs', $Sql) }
      [IO.File]::WriteAllText((Join-Path $Out "$Name.json"), $r.stdout, (New-Object Text.UTF8Encoding($false)))
    }
    $open = 'select s.id, s.startedAt, s.endedAt, s.durationSec, s.lastSeenAt, (select max(b.beatAt) from local_session_beats b where b.sessionId = s.id) as beatAt from sessions s order by s.startedAt desc limit 3'
    Mark 'SEG-58' 'Lantern Hollow en marcha; a los 45 s mato Afterplay'
    [void](Launch $LH); Start-Sleep 45; Stop-PlaytestApp; Mark 'SEG-58' 'Afterplay matada'; Start-Sleep 3
    Snap 'seg-61-app-muerta' $open
    Start-Sleep 20; Stop-Fake 'LanternHollow.exe'; Mark 'SEG-58' 'juego matado'; Start-Sleep 10
    [void](Start-PlaytestApp -LogName 'seg-58'); Mark 'SEG-58' 'Afterplay abierta'; Start-Sleep 25
    Snap 'seg-60-tras-reabrir' $open
    Mark 'SEG-59' 'Lantern Hollow en marcha; a los 40 s mato Afterplay y la reabro 30 s después con el juego vivo'
    [void](Launch $LH); Start-Sleep 40; Stop-PlaytestApp; Mark 'SEG-59' 'Afterplay matada'; Start-Sleep 30
    [void](Start-PlaytestApp -LogName 'seg-59'); Mark 'SEG-59' 'Afterplay abierta'; Start-Sleep 30
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-59' 'juego matado'; Start-Sleep 14
    Mark 'SEG-43' 'Afterplay cerrada; lanzo Lantern Hollow y abro Afterplay 40 s después'
    Stop-PlaytestApp; Start-Sleep 3; [void](Launch $LH); Start-Sleep 40
    [void](Start-PlaytestApp -LogName 'seg-43'); Mark 'SEG-43' 'Afterplay abierta'; Start-Sleep 30
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-43' 'juego matado'; Start-Sleep 14
  }
  6 {
    # Bloqueo de pantalla. Se bloquea desde dentro y se desbloquea con Intro por
    # el teclado de Hyper-V (la cuenta no tiene contraseña). Deja una captura
    # de cada estado para comprobar que el bloqueo fue de verdad.
    function Lock([string]$Case) {
      Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'rundll32.exe'; args = @('user32.dll,LockWorkStation') } | Out-Null
      Mark $Case 'bloqueado'; Start-Sleep 3
      Get-PlaytestScreen -Path (Join-Path $Out "$Case-bloqueado-$($journal.Count).png") | Out-Null
    }
    function Unlock([string]$Case) {
      # Intro solo mientras siga la pantalla de inicio de sesión (LogonUI.exe):
      # un Intro de más cae en la ventana de Afterplay y pulsa Play o Stop.
      foreach ($try in 1..5) {
        if (@(Invoke-PlaytestHelper -Path '/procesos' -Method POST -Body @{ name = 'LogonUI.exe' }).Count -eq 0) { break }
        Send-PlaytestKey -KeyCode 13; Start-Sleep 2
      }
      Mark $Case 'desbloqueado'; Start-Sleep 4
      Get-PlaytestScreen -Path (Join-Path $Out "$Case-desbloqueado-$($journal.Count).png") | Out-Null
    }
    Mark 'SEG-66' 'Lantern Hollow en marcha; bloqueo a los 30 s, desbloqueo 40 s después, 30 s más'
    [void](Launch $LH); Start-Sleep 30; Lock 'SEG-66'; Start-Sleep 37; Unlock 'SEG-66'; Start-Sleep 26
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-66' 'juego matado'; Start-Sleep 14
    Mark 'SEG-67' 'Lantern Hollow en marcha; bloqueo a los 25 s y mato el juego con la pantalla bloqueada'
    [void](Launch $LH); Start-Sleep 25; Lock 'SEG-67'; Start-Sleep 8
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-67' 'juego matado'; Start-Sleep 10; Unlock 'SEG-67'; Start-Sleep 16
    Mark 'SEG-68' 'bloqueo sin juegos; lanzo Lantern Hollow bloqueado y desbloqueo 30 s después'
    Lock 'SEG-68'; Start-Sleep 3; [void](Launch $LH); Mark 'SEG-68' 'juego lanzado'; Start-Sleep 30; Unlock 'SEG-68'; Start-Sleep 22
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-68' 'juego matado'; Start-Sleep 14
  }
}
Mark 'fin' "parte $Part"
[IO.File]::WriteAllText((Join-Path $Out "diario-$Part.json"), (ConvertTo-Json -InputObject @($journal)), (New-Object Text.UTF8Encoding($false)))

$sql = 'select s.startedAt, s.endedAt, s.durationSec, s.startedBy, s.closedBy, i.executablePath as exe from sessions s join playthroughs p on p.id = s.playthroughId join game_installs i on i.gameId = p.gameId order by s.startedAt'
$rows = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'C:\Playtest\node\node.exe'; args = @('--no-warnings', 'C:\Playtest\consulta.mjs', $sql) }
[IO.File]::WriteAllText((Join-Path $Out 'sesiones.json'), $rows.stdout, (New-Object Text.UTF8Encoding($false)))
$collect = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ChildItem C:\Juegos,'C:\Juegos con espacios y acentos',G:\Biblioteca,C:\Otros -Recurse -Include *.log,*.alive -ErrorAction SilentlyContinue | ForEach-Object { `$f=`$_; Get-Content `$f.FullName | ForEach-Object { `$f.FullName + '|' + `$_ } }"
$lines = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-Command', $collect) }
[IO.File]::WriteAllText((Join-Path $Out 'juegos.log'), $lines.stdout, (New-Object Text.UTF8Encoding($false)))
"parte $Part hecha: $($journal.Count) marcas"
