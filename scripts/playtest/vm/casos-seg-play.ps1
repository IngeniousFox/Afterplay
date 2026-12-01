# Casos de Play y Stop del seguimiento (docs/prueba-a-fondo/16-seguimiento.md §16.3.3).
# Pulsa los botones con el conductor y mata los juegos con el ayudante. Las marcas
# de los clics llevan la hora que apuntó el conductor dentro de la máquina.
#   .\casos-seg-play.ps1 -Out <carpeta>
# Afterplay tiene que estar arrancada con Start-PlaytestApp.
param([Parameter(Mandatory)][string]$Out, [string[]]$Only)
. "$PSScriptRoot\Playtest.ps1"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$journal = New-Object System.Collections.ArrayList
function Mark([string]$Case, [string]$What, [long]$At = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) { [void]$journal.Add([pscustomobject]@{ case = $Case; what = $What; at = $At }) }
function Stop-Fake([string]$Name) { Invoke-PlaytestHelper -Path '/mata' -Method POST -Body @{ name = $Name } | Out-Null }
function Count-Fake([string]$Name) { @(Invoke-PlaytestHelper -Path '/procesos' -Method POST -Body @{ name = $Name }).Count }
$script:n = 0
function Press([string]$Case, [string]$What, [string]$Game, [string[]]$Buttons, [switch]$Shot) {
  # Va a la página del juego, pulsa los botones en orden y apunta la hora de cada clic.
  $script:n += 1
  $name = 'seg-play-{0:d2}' -f $script:n
  $steps = @(@{ do = 'goto'; hash = "#/games/$Game" }, @{ do = 'wait'; ms = 700 })
  foreach ($b in $Buttons) { $steps += @{ do = 'click'; role = 'button'; name = $b; exact = $true } }
  $steps += @{ do = 'wait'; ms = 900 }
  $steps += @{ do = 'text'; name = 'pagina' }
  if ($Shot) { $steps += @{ do = 'shot'; name = 'pagina' } }
  $run = Invoke-PlaytestSteps -Name $name -Steps $steps
  $result = Get-Content (Join-Path $run.folder 'resultado.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  $clicks = @($result.results | Where-Object { $_.step.do -eq 'click' })
  foreach ($c in $clicks) {
    $at = [DateTimeOffset]::Parse($c.at).ToUnixTimeMilliseconds()
    Mark $Case "$What · clic en $($c.step.name) ($(if ($c.ok) { 'ok' } else { 'FALLA: ' + $c.error })) [$name]" $at
  }
  if (-not $clicks) { Mark $Case "$What · sin clics [$name]" }
}
$LH = '01353989-9c2d-56ba-8caa-a860fd4c00a4'
$PW = 'aec798d2-8220-52b6-adc8-916ef68a5e6d'
$CO = '38a03315-dc8d-5a58-813c-38d131fa98d7'
$exe = 'C:\Juegos\Lantern Hollow\LanternHollow.exe'
$cases = [ordered]@{
  'SEG-44' = {
    Press 'SEG-44' 'Play en la página de Lantern Hollow; 40 s' $LH @('Play') -Shot
    Start-Sleep 40; Stop-Fake 'LanternHollow.exe'; Mark 'SEG-44' 'juego matado'; Start-Sleep 12
  }
  'SEG-49' = {
    Press 'SEG-49' 'Play' $LH @('Play'); Start-Sleep 30
    Press 'SEG-49' 'Stop con el juego abierto' $LH @('Stop') -Shot; Start-Sleep 40
    Mark 'SEG-49' "instancias vivas antes de matar: $(Count-Fake 'LanternHollow.exe')"
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-49' 'juego matado'; Start-Sleep 12
  }
  'SEG-50' = {
    Press 'SEG-50' 'Play' $LH @('Play'); Start-Sleep 20
    Press 'SEG-50' 'Stop y Play otra vez' $LH @('Stop', 'Play') -Shot; Start-Sleep 40
    Mark 'SEG-50' "instancias vivas: $(Count-Fake 'LanternHollow.exe')"
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-50' 'juegos matados'; Start-Sleep 150
  }
  'SEG-51' = {
    Press 'SEG-51' 'dos clics seguidos en Play' $LH @('Play', 'Play'); Start-Sleep 12
    Mark 'SEG-51' "instancias vivas: $(Count-Fake 'LanternHollow.exe')"
    Stop-Fake 'LanternHollow.exe'; Mark 'SEG-51' 'juegos matados'; Start-Sleep 150
  }
  'SEG-54' = {
    Press 'SEG-54' 'Play en Pinwheel (se cierra a los 2 s)' $PW @('Play'); Start-Sleep 20
    Press 'SEG-54' 'a los 20 s' $PW @() -Shot; Start-Sleep 130
    Press 'SEG-54' 'a los 150 s' $PW @() -Shot
  }
  'SEG-55' = {
    Press 'SEG-55' 'Play en Cinder and Oak (revienta a los 3 s)' $CO @('Play'); Start-Sleep 150
    Press 'SEG-55' 'a los 150 s' $CO @() -Shot
  }
  'SEG-46' = {
    Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', "ren `"$exe`" LanternHollow.exe.fuera") } | Out-Null
    Press 'SEG-46' 'Play con el ejecutable renombrado' $LH @('Play') -Shot; Start-Sleep 8
    Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', "ren `"$exe.fuera`" LanternHollow.exe") } | Out-Null
  }
}
foreach ($key in $cases.Keys) { if (-not $Only -or $Only -contains $key) { & $cases[$key] } }
Mark 'fin' 'play'
[IO.File]::WriteAllText((Join-Path $Out 'diario-play.json'), (ConvertTo-Json -InputObject @($journal)), (New-Object Text.UTF8Encoding($false)))
$sql = 'select s.id, s.startedAt, s.endedAt, s.durationSec, s.startedBy, s.closedBy, i.executablePath as exe from sessions s join playthroughs p on p.id = s.playthroughId join game_installs i on i.gameId = p.gameId order by s.startedAt'
$rows = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'C:\Playtest\node\node.exe'; args = @('--no-warnings', 'C:\Playtest\consulta.mjs', $sql) }
[IO.File]::WriteAllText((Join-Path $Out 'sesiones.json'), $rows.stdout, (New-Object Text.UTF8Encoding($false)))
$collect = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ChildItem C:\Juegos -Recurse -Include *.log -ErrorAction SilentlyContinue | ForEach-Object { `$f=`$_; Get-Content `$f.FullName | ForEach-Object { `$f.FullName + '|' + `$_ } }"
$lines = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-Command', $collect) }
[IO.File]::WriteAllText((Join-Path $Out 'juegos.log'), $lines.stdout, (New-Object Text.UTF8Encoding($false)))
"play hecho: $($journal.Count) marcas"
