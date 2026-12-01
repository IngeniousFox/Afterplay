# Pasar la compilación y los e2e dentro de la máquina `afterplay-dev`, para que
# las ventanas de Electron no le quiten el foco a quien trabaja en el anfitrión.
#
#   . .\scripts\playtest\vm\Dev.ps1
#   Invoke-DevE2E -Spec e2e/lo-que-sea.spec.ts          # envía, instala si toca, compila y prueba
#   Invoke-DevE2E -Spec e2e/lo-que-sea.spec.ts -NoBuild # sin recompilar
#   Invoke-DevCommand 'npm test'                        # cualquier otra orden en la copia de dentro
#
# El código viaja como lo ve git: todo lo que no está ignorado, con los cambios
# sin commitear y los ficheros nuevos, y nada de lo ignorado (.env, .dev.vars,
# node_modules, out). Solo se mandan los ficheros que cambian desde el último
# envío. Dentro vive en C:\Dev\Afterplay, con su propio node_modules y su out/.
. "$PSScriptRoot\Playtest.ps1"
$script:PlaytestVm = 'afterplay-dev'
$script:DevDir = 'C:\Dev\Afterplay'
$script:DevNode = 'C:\Dev\node'
$script:DevOut = Join-Path $script:PlaytestRoot 'salida\dev'

function Start-DevVm {
  # Enciende la máquina si hace falta y espera al ayudante.
  if ((Get-VM $script:PlaytestVm).State -ne 'Running') { Start-VM $script:PlaytestVm }
  foreach ($i in 1..60) { try { $null = Invoke-PlaytestHelper -Path '/hola' -Method GET -TimeoutSec 5; return } catch { Start-Sleep 5 } }
  throw 'el ayudante de afterplay-dev no responde'
}

function Invoke-DevCommand {
  # Ejecuta una orden en la copia de dentro. Devuelve el código y deja la salida
  # entera en un fichero del anfitrión (se enseña el final).
  param([Parameter(Mandatory, Position = 0)][string]$Command, [int]$TimeoutSec = 1200, [string]$Dir = $script:DevDir, [int]$Tail = 40, [string]$LogTo)
  $log = 'C:\Dev\ultima-orden.log'
  # La orden viaja en un fichero .cmd: pasarla como argumento rompe las comillas.
  New-Item -ItemType Directory -Force -Path $script:DevOut | Out-Null
  $batch = Join-Path $script:DevOut 'orden.cmd'
  $lines = @('@echo off', 'chcp 65001 >nul', "cd /d `"$Dir`"", "set `"PATH=$script:DevNode;%PATH%`"", 'set CI=1', "call $Command > `"$log`" 2>&1", 'exit /b %ERRORLEVEL%')
  [IO.File]::WriteAllLines($batch, [string[]]$lines, (New-Object Text.UTF8Encoding($false)))
  Send-PlaytestFile -Local $batch -Remote 'C:\Dev\orden.cmd' | Out-Null
  $started = Get-Date
  $r = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', 'C:\Dev\orden.cmd'); timeoutMs = $TimeoutSec * 1000 } -TimeoutSec ($TimeoutSec + 20)
  if (-not $LogTo) { $LogTo = Join-Path $script:DevOut 'ultima-orden.log' }
  try { Get-PlaytestFile -Remote $log -Local $LogTo | Out-Null } catch { Set-Content -Path $LogTo -Value "(sin salida) $($r.stderr)" }
  $text = Get-Content $LogTo -Encoding UTF8 -ErrorAction SilentlyContinue
  [pscustomobject]@{ code = $r.code; timedOut = $r.timedOut; seconds = [int]((Get-Date) - $started).TotalSeconds; log = $LogTo; tail = (@($text) | Select-Object -Last $Tail) -join "`n" }
}

function Send-DevCode {
  # Deja C:\Dev\Afterplay igual que la carpeta de trabajo de -Repo (según git).
  param([string]$Repo = (Resolve-Path "$script:PlaytestHere\..\..\..").Path, [switch]$Full)
  $work = Join-Path $script:PlaytestRoot 'dev\envio'
  New-Item -ItemType Directory -Force -Path $work | Out-Null
  # Un árbol de git con todo lo no ignorado, hecho con un índice aparte: no toca
  # el índice ni la carpeta de trabajo de verdad.
  $index = Join-Path $work 'indice'
  Remove-Item $index -ErrorAction SilentlyContinue
  $env:GIT_INDEX_FILE = $index
  try {
    git -C $Repo read-tree HEAD
    git -C $Repo add -A 2>$null
    $tree = (git -C $Repo write-tree).Trim()
  } finally { Remove-Item Env:GIT_INDEX_FILE; Remove-Item $index -ErrorAction SilentlyContinue }
  if ($tree -notmatch '^[0-9a-f]{40}$') { throw "git no dio un árbol: $tree" }

  $marker = "$script:DevDir\.arbol-enviado"
  $previous = $null
  if (-not $Full) {
    $seen = Join-Path $work 'arbol-de-dentro.txt'
    Remove-Item $seen -ErrorAction SilentlyContinue
    try { Get-PlaytestFile -Remote $marker -Local $seen | Out-Null; $previous = Get-Content $seen -Raw } catch { }
    $previous = "$previous".Trim()
    if ($previous -notmatch '^[0-9a-f]{40}$') { $previous = $null }
    else {
      git -C $Repo cat-file -e "$previous^{tree}" 2>$null
      if ($LASTEXITCODE -ne 0) { $previous = $null }
    }
  }
  if ($previous -eq $tree) { return [pscustomobject]@{ tree = $tree; mode = 'al día'; changed = 0; deleted = 0 } }

  $tar = Join-Path $work 'envio.tar'
  $deleted = @()
  $changed = @()
  if ($previous) {
    $diff = git -C $Repo -c core.quotepath=off diff --name-status --no-renames $previous $tree
    foreach ($entry in $diff) {
      $status, $path = $entry -split "`t", 2
      if ($status -eq 'D') { $deleted += $path } else { $changed += $path }
    }
    # Muchos ficheros no caben en una línea de órdenes: entonces va entero.
    if ((($changed -join ' ').Length) -gt 20000) { $previous = $null }
  }
  if ($previous) {
    if ($changed.Count) { git -C $Repo archive --format=tar -o $tar $tree -- $changed } else { Remove-Item $tar -ErrorAction SilentlyContinue }
  } else {
    git -C $Repo archive --format=tar -o $tar $tree
  }
  if ($LASTEXITCODE -ne 0) { throw 'git archive falló' }

  Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', "mkdir $script:DevDir 2>nul & del /q C:\Dev\envio.tar C:\Dev\borrar.txt 2>nul") } | Out-Null
  if (-not $previous) {
    # Envío entero: fuera todo lo de dentro salvo las dependencias y lo compilado.
    $clean = "Get-ChildItem -LiteralPath '$script:DevDir' -Force | Where-Object { `$_.Name -notin 'node_modules', 'out', 'test-results' } | Remove-Item -Recurse -Force"
    Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-Command', $clean); timeoutMs = 120000 } | Out-Null
  }
  if (Test-Path $tar) {
    Send-PlaytestFile -Local $tar -Remote 'C:\Dev\envio.tar' | Out-Null
    $x = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'tar.exe'; args = @('-x', '-f', 'C:\Dev\envio.tar', '-C', $script:DevDir); timeoutMs = 240000 } -TimeoutSec 260
    if ($x.code -ne 0) { throw "no se pudo desempaquetar dentro: $($x.stderr)" }
  }
  if ($deleted.Count) {
    $list = Join-Path $work 'borrar.txt'
    [IO.File]::WriteAllLines($list, [string[]]$deleted, (New-Object Text.UTF8Encoding($false)))
    Send-PlaytestFile -Local $list -Remote 'C:\Dev\borrar.txt' | Out-Null
    $remove = "Get-Content -LiteralPath C:\Dev\borrar.txt -Encoding UTF8 | ForEach-Object { Remove-Item -LiteralPath (Join-Path '$script:DevDir' `$_) -Force -ErrorAction SilentlyContinue }"
    Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-Command', $remove) } | Out-Null
  }
  $markerFile = Join-Path $work 'arbol.txt'
  [IO.File]::WriteAllText($markerFile, $tree, (New-Object Text.UTF8Encoding($false)))
  Send-PlaytestFile -Local $markerFile -Remote $marker | Out-Null
  [pscustomobject]@{ tree = $tree; mode = $(if ($previous) { 'cambios' } else { 'entero' }); changed = $changed.Count; deleted = $deleted.Count }
}

function Install-DevDeps {
  # `npm ci` dentro, solo si package-lock.json cambió desde la última instalación.
  # El repo tiene tres: la app, la web móvil y el worker del hub.
  param([switch]$Force, [string[]]$Folders = @('', 'web', 'hub\worker'))
  $installed = $false
  $seconds = 0
  foreach ($folder in $Folders) {
    $dir = if ($folder) { "$script:DevDir\$folder" } else { $script:DevDir }
    $check = "if (Test-Path '$dir\node_modules\.lock-instalado') { Get-Content '$dir\node_modules\.lock-instalado' }; (Get-FileHash '$dir\package-lock.json' -Algorithm SHA256).Hash"
    $out = @(((Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-Command', $check) }).stdout -split "`r?`n") | Where-Object { $_ })
    $current = $out[-1]
    if (-not $Force -and $out.Count -eq 2 -and $out[0] -eq $current) { continue }
    $name = if ($folder) { $folder -replace '\\', '-' } else { 'app' }
    $r = Invoke-DevCommand 'npm ci' -Dir $dir -TimeoutSec 1700 -LogTo (Join-Path $script:DevOut "npm-ci-$name.log")
    $installed = $true
    $seconds += $r.seconds
    if ($r.code -ne 0) { return [pscustomobject]@{ installed = $true; code = $r.code; seconds = $seconds; tail = $r.tail; log = $r.log } }
    Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-Command', "Set-Content -Path '$dir\node_modules\.lock-instalado' -Value '$current'") } | Out-Null
  }
  [pscustomobject]@{ installed = $installed; code = 0; seconds = $seconds }
}

function Invoke-DevE2E {
  # Envía el código, instala si toca, compila y pasa las suites pedidas dentro.
  # Trae la salida y la carpeta test-results a salida\dev\<fecha-hora>\.
  param([string[]]$Spec = @(), [string]$Grep, [switch]$NoBuild, [string]$Repo = (Resolve-Path "$script:PlaytestHere\..\..\..").Path, [string]$Config)
  # Dentro hay una sola copia del código y un solo escritorio: las pasadas van
  # de una en una. Quien llega mientras otra corre espera su turno aquí.
  New-Item -ItemType Directory -Force -Path $script:DevOut | Out-Null
  $turn = $null
  $waited = [Diagnostics.Stopwatch]::StartNew()
  while (-not $turn) {
    try { $turn = [IO.File]::Open((Join-Path $script:DevOut 'turno.lock'), 'OpenOrCreate', 'ReadWrite', 'None') }
    catch { if ($waited.Elapsed.TotalMinutes -gt 60) { throw 'una hora esperando turno en afterplay-dev' }; Start-Sleep 3 }
  }
  if ($waited.Elapsed.TotalSeconds -gt 4) { "esperó turno $([int]$waited.Elapsed.TotalSeconds) s" }
  try { Invoke-DevE2ETurn @PSBoundParameters } finally { $turn.Dispose() }
}

function Invoke-DevE2ETurn {
  param([string[]]$Spec = @(), [string]$Grep, [switch]$NoBuild, [string]$Repo = (Resolve-Path "$script:PlaytestHere\..\..\..").Path, [string]$Config)
  Start-DevVm
  $run = Join-Path $script:DevOut ((Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + $PID)
  New-Item -ItemType Directory -Force -Path $run | Out-Null
  $sent = Send-DevCode -Repo $Repo
  "envío: $($sent.mode) · $($sent.changed) cambiados · $($sent.deleted) borrados"
  $deps = Install-DevDeps
  if ($deps.installed) { "npm ci: código $($deps.code) en $($deps.seconds) s" }
  if ($deps.code -ne 0) { $deps.tail; throw 'npm ci falló dentro' }
  if (-not $NoBuild) {
    $build = Invoke-DevCommand 'npm run build' -TimeoutSec 900 -LogTo (Join-Path $run 'build.log')
    "build: código $($build.code) en $($build.seconds) s"
    if ($build.code -ne 0) { $build.tail; throw 'la compilación falló dentro' }
  }
  $command = 'npx playwright test ' + (($Spec | ForEach-Object { "`"$_`"" }) -join ' ') + ' --workers=1 --retries=0'
  if ($Grep) { $command += " -g `"$Grep`"" }
  if ($Config) { $command += " -c `"$Config`"" }
  Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', "rmdir /s /q $script:DevDir\test-results 2>nul & del /q C:\Dev\test-results.tar 2>nul") } | Out-Null
  $test = Invoke-DevCommand $command -TimeoutSec 3000 -Tail 60 -LogTo (Join-Path $run 'e2e.log')
  $pack = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', "if exist $script:DevDir\test-results tar.exe -c -f C:\Dev\test-results.tar -C $script:DevDir test-results"); timeoutMs = 120000 }
  try {
    Get-PlaytestFile -Remote 'C:\Dev\test-results.tar' -Local (Join-Path $run 'test-results.tar') | Out-Null
    & "$env:SystemRoot\System32\tar.exe" -x -f (Join-Path $run 'test-results.tar') -C $run
    Remove-Item (Join-Path $run 'test-results.tar')
  } catch { }
  "e2e: código $($test.code) en $($test.seconds) s · salida en $run"
  $test.tail
}

function Start-TestHub {
  # El hub de pruebas (desechable) vive dentro de afterplay-dev, en C:\Hub: una
  # copia del repo, sus variables (correo inventado, clave generada dentro) y su
  # carpeta de datos. Sirve tambien la web movil. No sobrevive a un reinicio de
  # la maquina: esta funcion lo vuelve a arrancar si no responde.
  # Las maquinas de pruebas llegan a el con un reenvio de su 127.0.0.1:8787.
  Start-DevVm
  $ip = Get-PlaytestIp
  try { $null = Invoke-WebRequest -Uri "http://${ip}:8787/api/v2/devices" -UseBasicParsing -TimeoutSec 5; return "http://${ip}:8787" } catch { }
  Invoke-PlaytestHelper -Path '/lanza' -Method POST -Body @{ file = 'cmd.exe'; args = @('/c', 'C:\Hub\hub.cmd'); stdoutFile = 'C:\Hub\hub.log' } | Out-Null
  foreach ($i in 1..30) { Start-Sleep 2; try { $null = Invoke-WebRequest -Uri "http://${ip}:8787/api/v2/devices" -UseBasicParsing -TimeoutSec 5; return "http://${ip}:8787" } catch { } }
  throw 'el hub de pruebas no responde'
}
