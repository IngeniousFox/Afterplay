# Casos de seguimiento para la compilacion 2.0.0-playtest.4 (docs/prueba-a-fondo/16-seguimiento.md).
# Repite los fallos de las pasadas anteriores y mide los casos nuevos de lanzadores,
# inicio en la creacion del proceso, reloj y doble clic.
#   .\casos-seg-v4.ps1 -Part A1|A2|A3|B1|B2|B3|B4|B5|B6|C1|C2|C3|C4|D1|D2|E -Out <carpeta>
# Afterplay tiene que estar arrancada con Start-PlaytestApp (puerto del conductor abierto).
# Al acabar trae a la carpeta el diario, las sesiones, los registros de los juegos y la consola de la app.
param([Parameter(Mandatory)][string]$Part, [Parameter(Mandatory)][string]$Out)
. "$PSScriptRoot\Playtest.ps1"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$journal = New-Object System.Collections.ArrayList
function Mark([string]$Case, [string]$What, [long]$At = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) { [void]$journal.Add([pscustomobject]@{ case = $Case; what = $What; at = $At }) }
function Launch([string]$File, [string[]]$GameArgs = @(), [string]$Cwd, [switch]$Shell) {
  $body = @{ file = $File; args = [string[]]$GameArgs }
  if ($Cwd) { $body.cwd = $Cwd }
  if ($Shell) { $body.shell = $true }
  (Invoke-PlaytestHelper -Path '/lanza' -Method POST -Body $body).pid
}
function Stop-Fake([string]$Name) { Invoke-PlaytestHelper -Path '/mata' -Method POST -Body @{ name = $Name } | Out-Null }
function Count-Fake([string]$Name) { @(Invoke-PlaytestHelper -Path '/procesos' -Method POST -Body @{ name = $Name } | Where-Object { $null -ne $_ }).Count }
function Run([string]$Cmd, [string[]]$CmdArgs, [int]$Seconds = 120) { Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = $Cmd; args = [string[]]$CmdArgs; timeoutMs = $Seconds * 1000 } -TimeoutSec ($Seconds + 10) }
function Sql([string]$Query) { (Run 'C:\Playtest\node\node.exe' @('--no-warnings', 'C:\Playtest\consulta.mjs', $Query)).stdout }
function Press([string]$Case, [string]$What, [string]$Game, [object[]]$Buttons, [switch]$Shot) {
  # Va a la pagina del juego y pulsa los botones en orden. Un boton puede ser
  # 'Play' o @('Play', 2) para un doble clic de verdad (dos pulsaciones seguidas).
  $script:n += 1
  $name = 'v4-pulsa-{0}-{1:d2}' -f $Part.ToLower(), $script:n
  # Una tecla inocua antes de nada: tras unos minutos sin tocar la app sale la presentacion de reposo y tapa los botones.
  $steps = @(@{ do = 'press'; keys = 'Shift'; optional = $true }, @{ do = 'wait'; ms = 900 }, @{ do = 'goto'; hash = "#/games/$Game" }, @{ do = 'wait'; ms = 700 })
  foreach ($b in $Buttons) {
    $label = @($b)[0]; $times = if (@($b).Count -gt 1) { @($b)[1] } else { 1 }
    if ($times -gt 1) { $steps += @{ do = 'eval'; js = 'window.__clicks = []; document.addEventListener("click", function (e) { var b = e.target.closest("button"); window.__clicks.push([Math.round(performance.now()), b ? b.innerText.trim() : null]); }, true); 1'; as = 'armado' } }
    $steps += @{ do = 'click'; role = 'button'; name = $label; exact = $true; clicks = $times }
    if ($times -gt 1) { $steps += @{ do = 'eval'; js = 'JSON.stringify(window.__clicks)'; as = 'clics' } }
  }
  $steps += @{ do = 'wait'; ms = 900 }
  $steps += @{ do = 'text'; name = 'pagina' }
  if ($Shot) { $steps += @{ do = 'shot'; name = 'pagina' } }
  $run = Invoke-PlaytestSteps -Name $name -Steps $steps
  $result = Get-Content (Join-Path $run.folder 'resultado.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($c in @($result.results | Where-Object { $_.step.do -eq 'click' })) {
    Mark $Case "$What - clic en $($c.step.name) ($(if ($c.ok) { 'ok' } else { 'FALLA: ' + $c.error })) [$name]" ([DateTimeOffset]::Parse($c.at).ToUnixTimeMilliseconds())
  }
  foreach ($c in @($result.results | Where-Object { $_.step.as -eq 'clics' })) { Mark $Case "clics vistos por la pagina (ms, boton): $($c.value)" }
}
$script:n = 0
$LH = 'C:\Juegos\Lantern Hollow\LanternHollow.exe'
$LHID = '01353989-9c2d-56ba-8caa-a860fd4c00a4'
$PWID = 'aec798d2-8220-52b6-adc8-916ef68a5e6d'
$HLID = '627a3dd2-7d01-5478-8095-20827180dc1f'
$SQLOPEN = 'select s.id, s.startedAt, s.endedAt, s.durationSec, s.lastSeenAt, s.startedBy, s.closedBy from sessions s order by s.startedAt desc limit 6'
function Ini([string]$Path, [string]$Text) {
  # Escribe un .ini del juego falso dentro de la maquina (ASCII, sin marca BOM).
  $tmp = Join-Path $Out 'ini-subido.tmp'
  [IO.File]::WriteAllText($tmp, $Text + "`r`n", [Text.Encoding]::ASCII)
  [void](Send-PlaytestFile -Local $tmp -Remote $Path)
  Mark 'ini' "$Path <- $($Text -replace "`r`n", ' ; ')"
}

switch ($Part) {
  'A1' {
    foreach ($i in 1..5) { Mark 'A1' "Lantern Hollow 30 s, vez $i"; [void](Launch $LH @('--exitAfter=30')); Start-Sleep 41 }
  }
  'A2' {
    Mark 'SEG-38' 'ruta relativa desde cmd.exe, 25 s'
    [void](Launch 'cmd.exe' @('/c', '.\LanternHollow.exe', '--exitAfter=25') -Cwd 'C:\Juegos\Lantern Hollow'); Start-Sleep 38
    Mark 'SEG-39' 'barras normales desde cmd.exe, 25 s'
    [void](Launch 'cmd.exe' @('/c', '"C:/Juegos/Lantern Hollow/LanternHollow.exe" --exitAfter=25') -Shell); Start-Sleep 38
    Mark 'SEG-40' 'por la unidad Z: (subst de C:\Juegos), 25 s'
    [void](Run 'cmd' @('/c', 'subst Z: C:\Juegos'))
    [void](Launch 'Z:\Lantern Hollow\LanternHollow.exe' @('--exitAfter=25')); Start-Sleep 38
    [void](Run 'cmd' @('/c', 'subst Z: /d'))
    $short = (Run 'cmd' @('/c', 'for %I in ("C:\Juegos\Lantern Hollow\LanternHollow.exe") do @echo %~sI')).stdout.Trim()
    Mark 'SEG-40' "por el nombre corto ($short), 25 s"
    [void](Launch $short @('--exitAfter=25')); Start-Sleep 38
    Mark 'SEG-41' 'copia en C:\Otros con la ruta vigilada como argumento, 25 s (no debe haber sesion)'
    [void](Run 'powershell' @('-NoProfile', '-Command', "New-Item -ItemType Directory -Force C:\Otros | Out-Null; Copy-Item -LiteralPath '$LH' -Destination C:\Otros\LanternHollow.exe -Force"))
    [void](Launch 'C:\Otros\LanternHollow.exe' @('--exitAfter=25', $LH)); Start-Sleep 38
  }
  'A2B' {
    # El nombre corto 8.3, calculado con PowerShell (el `for %~s` de cmd se estropea con las comillas).
    $short = (Run 'powershell' @('-NoProfile', '-Command', "(New-Object -ComObject Scripting.FileSystemObject).GetFile('$LH').ShortPath")).stdout.Trim()
    Mark 'SEG-40' "por el nombre corto ($short), 25 s"
    [void](Launch $short @('--exitAfter=25')); Start-Sleep 38
  }
  'A4' {
    Mark 'SEG-85' 'diez Dos iguales B (no vinculados) 100 s; a los 20 s, A (vinculado) 40 s'
    foreach ($i in 1..10) { [void](Launch 'C:\Juegos\Dos iguales B\game.exe' @('--exitAfter=100')) }
    Start-Sleep 20
    Mark 'SEG-85' 'lanzado A'; [void](Launch 'C:\Juegos\Dos iguales A\game.exe' @('--exitAfter=40'))
    foreach ($i in 1..6) {
      Start-Sleep 5
      Mark 'SEG-85' "powershell.exe vivos: $(Count-Fake 'powershell.exe')"
    }
    Start-Sleep 75
  }
  'A3' {
    # Stop y Play otra vez, y Play en un juego que sale a los 2 s. Con el conductor.
    Mark 'SEG-50' 'Play en Lantern Hollow'
    Press 'SEG-50' 'Play' $LHID @('Play'); Start-Sleep 20
    Press 'SEG-50' 'Stop y Play otra vez' $LHID @('Stop', 'Play') -Shot; Start-Sleep 40
    Mark 'SEG-50' "instancias vivas: $(Count-Fake 'LanternHollow.exe')"
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-50' 'juegos matados'; Start-Sleep 20
    Press 'SEG-54' 'Play en Pinwheel (sale a los 2 s)' $PWID @('Play') -Shot; Start-Sleep 25
    Press 'SEG-54' 'a los 25 s' $PWID @() -Shot; Start-Sleep 5
  }
  'B1' {
    # H-003: el lanzador sale a los 3 s y el juego de dentro vive 40 s -> una sola sesion.
    Ini 'C:\Juegos\Hearthline lento\Launcher.ini' "spawn=game\HearthlineLento.exe`r`nspawnDelay=3`r`nspawnArgs=--exitAfter=40`r`nexitAfterSpawn=1"
    Mark 'B1' 'lanzador (sale a los 3 s) y juego de dentro 40 s'; [void](Launch 'C:\Juegos\Hearthline lento\Launcher.exe'); Start-Sleep 58
  }
  'B2' {
    # El lanzador tarda 40 s en lanzar el juego, que vive 25 s.
    Ini 'C:\Juegos\Hearthline lento\Launcher.ini' "spawn=game\HearthlineLento.exe`r`nspawnDelay=40`r`nspawnArgs=--exitAfter=25`r`nexitAfterSpawn=1"
    Mark 'B2' 'lanzador lento (40 s) y juego de dentro 25 s'; [void](Launch 'C:\Juegos\Hearthline lento\Launcher.exe'); Start-Sleep 80
  }
  'B3' {
    Mark 'B3' 'solo el editor de Ember Atlas, lanzado por el ayudante (padre vivo), 30 s'
    [void](Launch 'C:\Juegos\Ember Atlas\EmberAtlas-Editor.exe' @('--exitAfter=30')); Start-Sleep 44
  }
  'B4' {
    # El editor lanzado con `start` desde un .cmd: su padre (cmd.exe) ya no existe.
    $cmdFile = Join-Path $Out 'lanza-editor.cmd'
    [IO.File]::WriteAllText($cmdFile, "@echo off`r`nstart `"`" `"C:\Juegos\Ember Atlas\EmberAtlas-Editor.exe`" --exitAfter=30`r`n", [Text.Encoding]::ASCII)
    [void](Send-PlaytestFile -Local $cmdFile -Remote 'C:\Playtest\guiones\lanza-editor.cmd')
    Mark 'B4' 'editor de Ember Atlas lanzado con start desde un .cmd (el padre muere), 30 s'
    [void](Launch 'cmd.exe' @('/c', 'C:\Playtest\guiones\lanza-editor.cmd')); Start-Sleep 44
  }
  'B5' {
    # El lanzador lanza un proceso de FUERA de la carpeta del juego.
    [void](Run 'powershell' @('-NoProfile', '-Command', "New-Item -ItemType Directory -Force C:\Otros | Out-Null; Copy-Item -LiteralPath '$LH' -Destination C:\Otros\LanternHollow.exe -Force"))
    Ini 'C:\Juegos\Hearthline lento\Launcher.ini' "spawn=C:\Otros\LanternHollow.exe`r`nspawnDelay=3`r`nspawnArgs=--exitAfter=40`r`nexitAfterSpawn=1"
    Mark 'B5' 'lanzador que lanza C:\Otros\LanternHollow.exe (fuera de la carpeta) 40 s'; [void](Launch 'C:\Juegos\Hearthline lento\Launcher.exe'); Start-Sleep 58
  }
  'B6' {
    Mark 'B6' 'Brassline por su lanzador (dos juegos vinculados); el juego de dentro vive 30 s'
    [void](Launch 'C:\Juegos\Brassline\Launcher.exe'); Start-Sleep 33; Stop-Fake 'Brassline-Win64.exe'; Mark 'B6' 'matado el juego de dentro'; Start-Sleep 16
  }
  'B7' {
    Ini 'C:\Juegos\Hearthline lento\Launcher.ini' "spawn=game\HearthlineLento.exe`r`nspawnDelay=150`r`nexitAfterSpawn=1"
    'ini del lanzador de Hearthline lento restaurado'
  }
  'C1' {
    Stop-PlaytestApp; Start-Sleep 3
    Mark 'C1' 'app cerrada; lanzo Lantern Hollow'; [void](Launch $LH); Start-Sleep 45
    $a = Start-PlaytestApp -LogName 'c1'; Mark 'C1' "app abierta (pid $($a.pid))"; Start-Sleep 30
    Stop-Fake 'LanternHollow.exe'; Mark 'C1' 'juego matado'; Start-Sleep 14
  }
  'C2' {
    Mark 'C2' 'Lantern Hollow en marcha con la app abierta'; [void](Launch $LH); Start-Sleep 40
    Stop-PlaytestApp; Mark 'C2' 'app matada'; Start-Sleep 30
    $a = Start-PlaytestApp -LogName 'c2'; Mark 'C2' "app abierta (pid $($a.pid))"; Start-Sleep 25
    Stop-Fake 'LanternHollow.exe'; Mark 'C2' 'juego matado'; Start-Sleep 14
  }
  'C3' {
    function Lock([string]$Case) {
      [void](Run 'rundll32.exe' @('user32.dll,LockWorkStation'))
      Mark $Case 'bloqueado'; Start-Sleep 3
      [void](Get-PlaytestScreen -Path (Join-Path $Out "$Case-bloqueado-$($journal.Count).png"))
    }
    function Unlock([string]$Case) {
      foreach ($try in 1..5) {
        if (@(Invoke-PlaytestHelper -Path '/procesos' -Method POST -Body @{ name = 'LogonUI.exe' }).Count -eq 0) { break }
        Send-PlaytestKey -KeyCode 13; Start-Sleep 2
      }
      Mark $Case 'desbloqueado'; Start-Sleep 4
      [void](Get-PlaytestScreen -Path (Join-Path $Out "$Case-desbloqueado-$($journal.Count).png"))
    }
    Mark 'C3' 'lanzo Lantern Hollow; bloqueo a los 30 s, desbloqueo 40 s despues, 25 s mas'
    [void](Launch $LH); Start-Sleep 30; Lock 'C3'; Start-Sleep 37; Unlock 'C3'; Start-Sleep 21
    Stop-Fake 'LanternHollow.exe'; Mark 'C3' 'juego matado'; Start-Sleep 14
  }
  'C4' {
    Mark 'C4' 'lanzo Lantern Hollow'; [void](Launch $LH); Start-Sleep 25
    Press 'C4' 'Stop con el juego abierto' $LHID @('Stop') -Shot; Start-Sleep 5
    Stop-PlaytestApp; Mark 'C4' 'app matada'; Start-Sleep 25
    $a = Start-PlaytestApp -LogName 'c4'; Mark 'C4' "app abierta (pid $($a.pid))"; Start-Sleep 30
    Stop-Fake 'LanternHollow.exe'; Mark 'C4' 'juego matado'; Start-Sleep 14
  }
  'E' {
    Mark 'E' 'doble clic real en Play'
    Press 'E' 'doble clic en Play' $LHID @(, @('Play', 2)) -Shot; Start-Sleep 15
    Mark 'E' "instancias vivas a los 15 s: $(Count-Fake 'LanternHollow.exe')"
    Press 'E' 'pagina a los 15 s' $LHID @() -Shot; Start-Sleep 10
    Mark 'E' "instancias vivas a los 25 s: $(Count-Fake 'LanternHollow.exe')"
    Stop-Fake 'LanternHollow.exe'; Mark 'E' 'juego matado'; Start-Sleep 14
  }
  { $_ -in 'D1', 'D2', 'D2B', 'DPREP', 'DEND' } {
    $hv = Get-VMIntegrationService -VMName $script:PlaytestVm | Where-Object { $_.Id -like '*2497F4DE-E9FA-4204-80E4-4B75C46419C0' }
    function Vm-Elevated([string]$Name, [string]$Body) {
      $f = Join-Path $Out $Name; [IO.File]::WriteAllText($f, $Body, [Text.Encoding]::ASCII)
      (Invoke-PlaytestScript -Local $f -Elevated).stdout
    }
    function Prepare-Clock {
      Disable-VMIntegrationService -VMName $script:PlaytestVm -Name $hv.Name
      Vm-Elevated 'prepara-reloj.ps1' "Set-Service w32time -StartupType Disabled; Stop-Service w32time -Force -ErrorAction SilentlyContinue; (Get-Service w32time | Select-Object Status,StartType | Out-String)"
    }
    function Set-VmClock([double]$Hours) {
      $r = Vm-Elevated "reloj-$Hours.ps1" "`$t = Get-Date; Set-Date -Date `$t.AddHours($Hours) | Out-Null; 'antes ' + `$t.ToString('o') + ' ahora ' + (Get-Date).ToString('o')"
      Mark $Part "reloj $Hours h: $($r.Trim())"
    }
    function Vm-Now { (Run 'powershell' @('-NoProfile', '-Command', '(Get-Date).ToString(''o'')')).stdout.Trim() }
    if ($Part -eq 'DPREP') { Prepare-Clock; Mark 'DPREP' (Vm-Now) }
    if ($Part -eq 'D1') {
      Mark 'D1' "lanzo Lantern Hollow; reloj de la maquina $(Vm-Now)"; [void](Launch $LH); Start-Sleep 40
      Set-VmClock 2; Start-Sleep 76
      Mark 'D1' "maquina $(Vm-Now)"; Stop-Fake 'LanternHollow.exe'; Mark 'D1' 'juego matado'; Start-Sleep 16
      Mark 'D1' "sesiones abiertas: $(Sql 'select count(*) as n from sessions where endedAt is null')"
      Set-VmClock -2; Start-Sleep 75; Mark 'D1' "reloj devuelto; maquina $(Vm-Now)"
    }
    if ($Part -eq 'D2') {
      Mark 'D2' "lanzo Lantern Hollow; reloj de la maquina $(Vm-Now)"; [void](Launch $LH); Start-Sleep 40
      Set-VmClock -1; Start-Sleep 76
      Mark 'D2' "maquina $(Vm-Now)"; Stop-Fake 'LanternHollow.exe'; Mark 'D2' 'juego matado'; Start-Sleep 20
      Mark 'D2' "sesiones abiertas con el reloj atrasado: $(Sql 'select count(*) as n from sessions where endedAt is null')"
      Set-VmClock 1; Start-Sleep 75; Mark 'D2' "reloj devuelto; maquina $(Vm-Now)"
      Mark 'D2' "sesiones abiertas con el reloj devuelto: $(Sql 'select count(*) as n from sessions where endedAt is null')"
    }
    if ($Part -eq 'D2B') {
      Mark 'D2B' "lanzo Lantern Hollow; reloj de la maquina $(Vm-Now)"; [void](Launch $LH); Start-Sleep 40
      Set-VmClock -1; Start-Sleep 76
      Mark 'D2B' "maquina $(Vm-Now)"
      Press 'D2B' 'Stop con el reloj atrasado y el juego abierto' $LHID @('Stop') -Shot; Start-Sleep 6
      Mark 'D2B' "sesiones abiertas tras Stop: $(Sql 'select count(*) as n from sessions where endedAt is null')"
      Press 'D2B' 'pagina tras Stop' $LHID @() -Shot
      Stop-Fake 'LanternHollow.exe'; Mark 'D2B' 'juego matado'; Start-Sleep 20
      Mark 'D2B' "sesiones abiertas tras matar el juego: $(Sql 'select count(*) as n from sessions where endedAt is null')"
      Set-VmClock 1; Start-Sleep 75; Mark 'D2B' "reloj devuelto; maquina $(Vm-Now)"
      Mark 'D2B' "sesiones abiertas con el reloj devuelto: $(Sql 'select count(*) as n from sessions where endedAt is null')"
    }
    if ($Part -eq 'DEND') {
      Vm-Elevated 'restaura-reloj.ps1' "Set-Service w32time -StartupType Manual; Start-Service w32time; (Get-Service w32time | Select-Object Status,StartType | Out-String)"
      Enable-VMIntegrationService -VMName $script:PlaytestVm -Name $hv.Name
      Start-Sleep 20
      $guest = [DateTimeOffset]::Parse((Vm-Now))
      Mark 'DEND' "diferencia guest - host: $(([DateTimeOffset]::Now - $guest).TotalSeconds) s"
    }
  }
  default { throw "parte desconocida: $Part" }
}
Mark 'fin' "parte $Part"
[IO.File]::WriteAllText((Join-Path $Out "diario-$Part.json"), (ConvertTo-Json -InputObject @($journal)), (New-Object Text.UTF8Encoding($false)))
$sql = 'select s.id, s.startedAt, s.endedAt, s.durationSec, s.startedBy, s.closedBy, s.lastSeenAt, i.executablePath as exe from sessions s join playthroughs p on p.id = s.playthroughId join game_installs i on i.gameId = p.gameId order by s.startedAt'
[IO.File]::WriteAllText((Join-Path $Out 'sesiones.json'), (Sql $sql), (New-Object Text.UTF8Encoding($false)))
$collect = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ChildItem C:\Juegos,'C:\Juegos con espacios y acentos',G:\Biblioteca,C:\Otros -Recurse -Include *.log,*.alive -ErrorAction SilentlyContinue | ForEach-Object { `$f=`$_; Get-Content `$f.FullName | ForEach-Object { `$f.FullName + '|' + `$_ } }"
$lines = Run 'powershell' @('-NoProfile', '-Command', $collect)
[IO.File]::WriteAllText((Join-Path $Out 'juegos.log'), $lines.stdout, (New-Object Text.UTF8Encoding($false)))
foreach ($name in @((Run 'powershell' @('-NoProfile', '-Command', 'Get-ChildItem C:\Playtest\salida\consola\*.log | ForEach-Object Name')).stdout -split "\r?\n" | Where-Object { $_ -match '^(playtest4|c\d)' })) {
  [void](Get-PlaytestFile -Remote "C:\Playtest\salida\consola\$name" -Local (Join-Path $Out "consola\$name"))
}
"parte $Part hecha: $($journal.Count) marcas"
