# Casos de seguimiento para la compilacion 2.0.0-playtest.5 (derivado de casos-seg-v4.ps1).
#   .\casos-seg-v5.ps1 -Part A|B|R|DPREP|S99|S99F|S107|S107B|DEND -Out <carpeta>
# Todas las marcas llevan la hora de DENTRO de la maquina (importa con el reloj movido).
param([Parameter(Mandatory)][string]$Part, [Parameter(Mandatory)][string]$Out)
. 'D:\Dev\Afterplay\.claude\worktrees\v2-redesign-f84d20\scripts\playtest\vm\Playtest.ps1'
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$journal = New-Object System.Collections.ArrayList
function Run([string]$Cmd, [string[]]$CmdArgs, [int]$Seconds = 120) { Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = $Cmd; args = [string[]]$CmdArgs; timeoutMs = $Seconds * 1000 } -TimeoutSec ($Seconds + 10) }
function GuestMs { [long](Run 'C:\Playtest\node\node.exe' @('-p', 'Date.now()')).stdout.Trim() }
function Mark([string]$Case, [string]$What, [long]$At = 0) { if ($At -eq 0) { $At = GuestMs }; [void]$journal.Add([pscustomobject]@{ case = $Case; what = $What; at = $At }) }
function Launch([string]$File, [string[]]$GameArgs = @(), [string]$Cwd, [switch]$Shell) {
  $body = @{ file = $File; args = [string[]]$GameArgs }
  if ($Cwd) { $body.cwd = $Cwd }
  if ($Shell) { $body.shell = $true }
  (Invoke-PlaytestHelper -Path '/lanza' -Method POST -Body $body).pid
}
function Stop-Fake([string]$Name) { Invoke-PlaytestHelper -Path '/mata' -Method POST -Body @{ name = $Name } | Out-Null }
function Count-Fake([string]$Name) { @(Invoke-PlaytestHelper -Path '/procesos' -Method POST -Body @{ name = $Name } | Where-Object { $null -ne $_ }).Count }
function Sql([string]$Query) { (Run 'C:\Playtest\node\node.exe' @('--no-warnings', 'C:\Playtest\consulta.mjs', $Query)).stdout }
function Open-Count { ((Sql 'select count(*) as n from sessions where endedAt is null') -replace '\s', '') }
function Last-Sessions { Sql 'select s.startedAt, s.endedAt, s.durationSec, s.startedBy, s.closedBy from sessions s order by s.startedAt desc limit 4' }
function Vm-Now { (Run 'powershell' @('-NoProfile', '-Command', '(Get-Date).ToString(''o'')')).stdout.Trim() }
$script:n = 0
function Steps([string]$Case, [string]$What, [object[]]$Body, [string]$Game, [switch]$Shot) {
  $script:n += 1
  $name = 'v5-pasos-{0}{2}-{1:d2}' -f $Part.ToLower(), $script:n, $env:V5_TAG
  $steps = @(@{ do = 'press'; keys = 'Shift'; optional = $true }, @{ do = 'wait'; ms = 900 }) + $(if ($env:V5_REMOUNT) { @(@{ do = 'goto'; hash = '#/home' }, @{ do = 'wait'; ms = 900 }) } else { @() }) + @(@{ do = 'goto'; hash = "#/games/$Game" }, @{ do = 'wait'; ms = 700 }) + $Body + @(@{ do = 'wait'; ms = 900 }, @{ do = 'text'; name = 'pagina' })
  if ($Shot) { $steps += @{ do = 'shot'; name = 'pagina' } }
  $run = Invoke-PlaytestSteps -Name $name -Steps $steps
  $result = Get-Content (Join-Path $run.folder 'resultado.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($c in @($result.results | Where-Object { $_.step.do -eq 'click' })) {
    Mark $Case "$What - clic en $($c.step.name) ($(if ($c.ok) { 'ok' } else { 'FALLA: ' + $c.error })) [$name]" ([DateTimeOffset]::Parse($c.at).ToUnixTimeMilliseconds())
  }
}
function Press([string]$Case, [string]$What, [string]$Game, [object[]]$Buttons, [switch]$Shot) {
  $body = @(); foreach ($b in $Buttons) { $body += @{ do = 'click'; role = 'button'; name = $b; exact = $true } }
  Steps $Case $What $body $Game -Shot:$Shot
}
function Set-Status([string]$Case, [string]$What, [string]$Game, [string]$Radio) {
  $body = @(@{ do = 'shot'; name = 'antes' }, @{ do = 'click'; role = 'button'; name = 'Change status' }, @{ do = 'wait'; ms = 600 }, @{ do = 'click'; role = 'radio'; name = $Radio }, @{ do = 'wait'; ms = 300 }, @{ do = 'click'; role = 'button'; name = 'Save status' })
  Steps $Case $What $body $Game -Shot
}
function Ini([string]$Path, [string]$Text) {
  $tmp = Join-Path $Out 'ini-subido.tmp'
  [IO.File]::WriteAllText($tmp, $Text + "`r`n", [Text.Encoding]::ASCII)
  [void](Send-PlaytestFile -Local $tmp -Remote $Path)
  Mark 'ini' "$Path <- $($Text -replace "`r`n", ' ; ')"
}
$LH = 'C:\Juegos\Lantern Hollow\LanternHollow.exe'
$LHID = '01353989-9c2d-56ba-8caa-a860fd4c00a4'
$HLID = '627a3dd2-7d01-5478-8095-20827180dc1f'
$HLINI = 'C:\Juegos\Hearthline lento\Launcher.ini'
$HLLAUNCH = 'C:\Juegos\Hearthline lento\Launcher.exe'
$HLORIG = "spawn=game\HearthlineLento.exe`r`nspawnDelay=150`r`nexitAfterSpawn=1"

$hv = Get-VMIntegrationService -VMName $script:PlaytestVm | Where-Object { $_.Id -like '*2497F4DE-E9FA-4204-80E4-4B75C46419C0' }
function Vm-Elevated([string]$Name, [string]$Body) {
  $f = Join-Path $Out $Name; [IO.File]::WriteAllText($f, $Body, [Text.Encoding]::ASCII)
  (Invoke-PlaytestScript -Local $f -Elevated).stdout
}
function Set-VmClock([double]$Hours) {
  $r = Vm-Elevated "reloj-$Hours.ps1" "`$t = Get-Date; Set-Date -Date `$t.AddHours($Hours) | Out-Null; 'antes ' + `$t.ToString('o') + ' ahora ' + (Get-Date).ToString('o')"
  Mark $Part "reloj $Hours h: $($r.Trim())"
}

switch ($Part) {
  'A' {
    # H-012: nombre corto 8.3 del juego, y un proceso ajeno con nombre corto.
    $q = Join-Path $Out 'corto.ps1'
    [IO.File]::WriteAllText($q, "`$fso = New-Object -ComObject Scripting.FileSystemObject`r`n`$a = `$fso.GetFile('C:\Juegos\Lantern Hollow\LanternHollow.exe').ShortPath`r`n`$b = `$fso.GetFile('C:\Otros\LanternHollow.exe').ShortPath`r`n`"`$a;`$b`"`r`n", [Text.Encoding]::ASCII)
    $paths = (Invoke-PlaytestScript -Local $q).stdout.Trim().Split(';')
    Mark 'A' "rutas cortas: juego=$($paths[0]) ajeno=$($paths[1])"
    [IO.File]::WriteAllText((Join-Path $Out 'lanza-corto.cmd'), "@echo off`r`n$($paths[0]) --exitAfter=25`r`n", [Text.Encoding]::ASCII)
    [IO.File]::WriteAllText((Join-Path $Out 'lanza-ajeno.cmd'), "@echo off`r`n$($paths[1]) --exitAfter=20`r`n", [Text.Encoding]::ASCII)
    [void](Send-PlaytestFile -Local (Join-Path $Out 'lanza-corto.cmd') -Remote 'C:\Playtest\guiones\lanza-corto.cmd')
    [void](Send-PlaytestFile -Local (Join-Path $Out 'lanza-ajeno.cmd') -Remote 'C:\Playtest\guiones\lanza-ajeno.cmd')
    Mark 'SEG-40' "juego por su ruta corta ($($paths[0])) desde un .cmd, 25 s"
    [void](Launch 'cmd.exe' @('/c', 'C:\Playtest\guiones\lanza-corto.cmd')); Start-Sleep 38
    Mark 'SEG-40b' "proceso ajeno con ruta corta ($($paths[1])) desde un .cmd, 20 s (no debe haber sesion)"
    [void](Launch 'cmd.exe' @('/c', 'C:\Playtest\guiones\lanza-ajeno.cmd')); Start-Sleep 33
    Mark 'A' "sesiones abiertas: $(Open-Count)"
  }
  'B1' { Ini $HLINI "spawn=game\HearthlineLento.exe`r`nspawnDelay=40`r`nspawnArgs=--exitAfter=25`r`nexitAfterSpawn=1" }
  { $_ -in 'B2', 'B3', 'B4' } {
    Mark 'SEG-91' "lanzador lento (40 s) y hijo 25 s, pasada $Part"; [void](Launch $HLLAUNCH); Start-Sleep 85
    Mark 'SEG-91' "instancias del hijo vivas: $(Count-Fake 'HearthlineLento.exe'); abiertas: $(Open-Count)"
  }
  'B5' { Ini $HLINI $HLORIG }
  'R' {
    Mark 'SEG-89' 'Lantern Hollow 30 s lanzado con el ayudante'; [void](Launch $LH @('--exitAfter=30')); Start-Sleep 42
    Press 'SEG-50' 'Play en Lantern Hollow' $LHID @('Play'); Start-Sleep 20
    Press 'SEG-50' 'Stop y Play otra vez' $LHID @('Stop', 'Play') -Shot; Start-Sleep 40
    Mark 'SEG-50' "instancias vivas: $(Count-Fake 'LanternHollow.exe')"
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-50' 'juego matado'; Start-Sleep 20
    Ini $HLINI "spawn=game\HearthlineLento.exe`r`nspawnDelay=3`r`nspawnArgs=--exitAfter=40`r`nexitAfterSpawn=1"
    Mark 'SEG-90' 'lanzador (sale a los 3 s) y hijo 40 s'; [void](Launch $HLLAUNCH); Start-Sleep 58
    Ini $HLINI $HLORIG
    Mark 'R' "abiertas: $(Open-Count)"
  }
  'DPREP' {
    Disable-VMIntegrationService -VMName $script:PlaytestVm -Name $hv.Name
    $r = Vm-Elevated 'prepara-reloj.ps1' "Set-Service w32time -StartupType Disabled; Stop-Service w32time -Force -ErrorAction SilentlyContinue; (Get-Service w32time | Select-Object Status,StartType | Out-String)"
    Mark 'DPREP' "$($r.Trim() -replace '\s+', ' ') / $(Vm-Now)"
  }
  'S99' {
    Mark 'SEG-99' "lanzo Lantern Hollow; maquina $(Vm-Now)"; [void](Launch $LH); Start-Sleep 40
    Set-VmClock -1; Start-Sleep 76
    Mark 'SEG-99' "maquina $(Vm-Now); abiertas antes de Stop: $(Open-Count)"
    Press 'SEG-99' 'Stop con el reloj atrasado y el juego abierto' $LHID @('Stop') -Shot; Start-Sleep 8
    Mark 'SEG-99' "tras Stop abiertas: $(Open-Count); ultimas: $(Last-Sessions)"
    Press 'SEG-99' 'pagina tras Stop' $LHID @() -Shot
    Start-Sleep 20
    Mark 'SEG-99' "20 s despues (juego aun vivo: $(Count-Fake 'LanternHollow.exe')): abiertas $(Open-Count); ultimas: $(Last-Sessions)"
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-99' 'juego matado'; Start-Sleep 20
    Mark 'SEG-99' "tras matar el juego: abiertas $(Open-Count); ultimas: $(Last-Sessions)"
    Set-VmClock 1; Start-Sleep 75; Mark 'SEG-99' "reloj devuelto; maquina $(Vm-Now); abiertas $(Open-Count)"
  }
  'S99F' {
    Mark 'SEG-99F' "lanzo Lantern Hollow; maquina $(Vm-Now)"; [void](Launch $LH); Start-Sleep 40
    Set-VmClock 2; Start-Sleep 76
    Mark 'SEG-99F' "maquina $(Vm-Now)"
    Press 'SEG-99F' 'Stop con el reloj adelantado y el juego abierto' $LHID @('Stop') -Shot; Start-Sleep 8
    Mark 'SEG-99F' "tras Stop abiertas: $(Open-Count); ultimas: $(Last-Sessions)"
    Press 'SEG-99F' 'pagina tras Stop' $LHID @() -Shot
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-99F' 'juego matado'; Start-Sleep 20
    Mark 'SEG-99F' "tras matar el juego: abiertas $(Open-Count); ultimas: $(Last-Sessions)"
    Set-VmClock -2; Start-Sleep 75; Mark 'SEG-99F' "reloj devuelto; maquina $(Vm-Now); abiertas $(Open-Count)"
  }
  'S107' {
    Mark 'SEG-107' "lanzo Lantern Hollow; maquina $(Vm-Now)"; [void](Launch $LH); Start-Sleep 40
    Set-VmClock -1; Start-Sleep 76
    Mark 'SEG-107' "maquina $(Vm-Now); abiertas antes del cambio: $(Open-Count)"
    Set-Status 'SEG-107' 'cambio a Put on Hold con el reloj atrasado' $LHID 'Put on Hold'; Start-Sleep 8
    Mark 'SEG-107' "tras el cambio abiertas: $(Open-Count); ultimas: $(Last-Sessions)"
    Press 'SEG-107' 'pagina tras el cambio' $LHID @() -Shot
    Start-Sleep 15
    Mark 'SEG-107' "15 s despues (juego aun vivo: $(Count-Fake 'LanternHollow.exe')): abiertas $(Open-Count)"
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-107' 'juego matado'; Start-Sleep 20
    Mark 'SEG-107' "tras matar el juego: abiertas $(Open-Count); ultimas: $(Last-Sessions)"
    Set-VmClock 1; Start-Sleep 75; Mark 'SEG-107' "reloj devuelto; maquina $(Vm-Now); abiertas $(Open-Count)"
  }
  'S107B' {
    Set-Status 'SEG-107' 'restauro Mark as Playing now' $LHID 'Mark as Playing now'; Start-Sleep 5
    Mark 'SEG-107B' 'lanzo Lantern Hollow 25 s tras restaurar el estado'; [void](Launch $LH @('--exitAfter=25')); Start-Sleep 38
    Mark 'SEG-107B' "abiertas: $(Open-Count); ultimas: $(Last-Sessions)"
  }
  'DEND' {
    $r = Vm-Elevated 'restaura-reloj.ps1' "Set-Service w32time -StartupType Manual; Start-Service w32time; (Get-Service w32time | Select-Object Status,StartType | Out-String)"
    Enable-VMIntegrationService -VMName $script:PlaytestVm -Name $hv.Name
    Start-Sleep 20
    $guest = [DateTimeOffset]::Parse((Vm-Now))
    Mark 'DEND' "w32time: $($r.Trim() -replace '\s+', ' '); diferencia host - guest: $(([DateTimeOffset]::Now - $guest).TotalSeconds) s"
  }
  default { throw "parte desconocida: $Part" }
}
Mark 'fin' "parte $Part"
[IO.File]::WriteAllText((Join-Path $Out "diario-$Part.json"), (ConvertTo-Json -InputObject @($journal)), (New-Object Text.UTF8Encoding($false)))
$sql = 'select s.id, s.startedAt, s.endedAt, s.durationSec, s.startedBy, s.closedBy, s.lastSeenAt, i.executablePath as exe from sessions s join playthroughs p on p.id = s.playthroughId join game_installs i on i.gameId = p.gameId order by s.startedAt'
[IO.File]::WriteAllText((Join-Path $Out 'sesiones.json'), (Sql $sql), (New-Object Text.UTF8Encoding($false)))
$collect = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ChildItem C:\Juegos,'C:\Juegos con espacios y acentos',G:\Biblioteca,C:\Otros -Recurse -Include *.log,*.alive -ErrorAction SilentlyContinue | ForEach-Object { `$f=`$_; Get-Content `$f.FullName | ForEach-Object { `$f.FullName + '|' + `$_ } }"
[IO.File]::WriteAllText((Join-Path $Out 'juegos.log'), (Run 'powershell' @('-NoProfile', '-Command', $collect)).stdout, (New-Object Text.UTF8Encoding($false)))
[void](Get-PlaytestFile -Remote (((Run 'powershell' @('-NoProfile', '-Command', '(Get-ChildItem C:\Playtest\salida\consola\playtest5-*.log | sort LastWriteTime | select -Last 1).FullName')).stdout).Trim()) -Local (Join-Path $Out 'consola\playtest5.log'))
"parte $Part hecha: $($journal.Count) marcas"
