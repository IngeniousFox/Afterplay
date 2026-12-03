# La máquina Linux con escritorio (`afterplay-linux`, Ubuntu 24.04 en Hyper-V)
# para portar Afterplay. Como las de Windows: vive en D:\VMs, apagada no gasta
# nada y no arranca con el anfitrión. No necesita elevar.
#
#   . .\scripts\playtest\vm\Linux.ps1
#   New-LinuxVm                       # una vez: crea la máquina y la deja lista
#   Start-LinuxVm                     # la enciende y espera a que conteste
#   Invoke-LinuxCommand 'uname -a'    # una orden de bash dentro
#   Send-LinuxCode                    # deja ~/Afterplay igual que esta carpeta (según git)
#   Invoke-LinuxBuild                 # envía, `npm ci` si cambió el lock, y compila
#   Stop-LinuxVm
#
# Se habla con ella por SSH, con una clave que se genera aquí y se guarda fuera
# de git (D:\AfterplayPlaytest\linux). El escritorio se ve con la consola de
# Hyper-V (`vmconnect localhost afterplay-linux`); la cuenta es `jugador`, entra
# sola, y su contraseña (por si la pide el escritorio) está en
# D:\AfterplayPlaytest\linux\clave.txt.
. "$PSScriptRoot\Playtest.ps1"
$script:LinuxVm = 'afterplay-linux'
$script:LinuxRoot = Join-Path $script:PlaytestRoot 'linux'
$script:LinuxKey = Join-Path $script:LinuxRoot 'id_ed25519'
$script:LinuxUser = 'jugador'
$script:LinuxDir = '/home/jugador/Afterplay'
$script:LinuxImage = Join-Path $script:PlaytestRoot 'vm\noble-server-cloudimg-amd64.img'
$script:LinuxOut = Join-Path $script:PlaytestRoot 'salida\linux'

function New-LinuxSeedIso {
  # La ISO que lee cloud-init en el primer arranque (NoCloud): ISO 9660 con
  # Joliet y la etiqueta CIDATA. La de Playtest.ps1 es UDF y cloud-init no la mira.
  param([Parameter(Mandatory)][string]$Folder, [Parameter(Mandatory)][string]$IsoPath)
  # Carga el escritor de ISO de Playtest.ps1 (el tipo se define al usarlo).
  $image = New-Object -ComObject IMAPI2FS.MsftFileSystemImage
  $image.FileSystemsToCreate = 3   # ISO 9660 + Joliet
  $image.VolumeName = 'CIDATA'
  $image.Root.AddTree($Folder, $false)
  $result = $image.CreateResultImage()
  if (-not ('PlaytestIsoWriter' -as [type])) {
    # El tipo vive dentro de New-PlaytestIso: una ISO vacía de usar y tirar lo define.
    $tmp = Join-Path $env:TEMP ("iso-" + [guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    Set-Content (Join-Path $tmp 'x.txt') 'x'
    New-PlaytestIso -Folder $tmp -IsoPath "$tmp.iso" | Out-Null
    Remove-Item $tmp, "$tmp.iso" -Recurse -Force
  }
  [PlaytestIsoWriter]::Write($result.ImageStream, $IsoPath, $result.BlockSize, $result.TotalBlocks)
  Get-Item $IsoPath
}

function New-LinuxVm {
  # Crea la máquina desde la imagen de nube de Ubuntu 24.04 (ya descargada en
  # PlaytestRoot\vm) y la deja con escritorio y herramientas. Tarda unos 20 min.
  param([string]$QemuImg = "$env:LOCALAPPDATA\Android\Sdk\emulator\qemu-img.exe")
  $name = $script:LinuxVm
  if (Get-VM -Name $name -ErrorAction SilentlyContinue) { throw "ya existe $name" }
  if (-not (Test-Path $script:LinuxImage)) { throw "falta $script:LinuxImage" }
  $vmDir = Join-Path $script:PlaytestVmRoot $name
  New-Item -ItemType Directory -Force -Path $vmDir, $script:LinuxRoot | Out-Null

  # La clave de SSH y la contraseña de la cuenta: se generan aquí, fuera de git.
  if (-not (Test-Path $script:LinuxKey)) { ssh-keygen.exe -q -t ed25519 -N '""' -C 'afterplay-linux' -f $script:LinuxKey | Out-Null }
  $passwordFile = Join-Path $script:LinuxRoot 'clave.txt'
  if (-not (Test-Path $passwordFile)) {
    $bytes = New-Object byte[] 9
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [IO.File]::WriteAllText($passwordFile, (($bytes | ForEach-Object { $_.ToString('x2') }) -join ''))
  }
  $password = (Get-Content $passwordFile -Raw).Trim()
  $publicKey = (Get-Content "$script:LinuxKey.pub" -Raw).Trim()

  # El disco: la imagen de nube pasada a VHDX y crecida (cloud-init estira la partición).
  $disk = Join-Path $vmDir 'sistema.vhdx'
  & $QemuImg convert -O vhdx -o subformat=dynamic $script:LinuxImage $disk
  if ($LASTEXITCODE -ne 0) { throw 'qemu-img no pudo convertir la imagen' }
  # qemu-img deja el fichero disperso y Hyper-V no lo admite así.
  fsutil.exe sparse setflag $disk 0 | Out-Null
  Resize-VHD -Path $disk -SizeBytes 64GB

  # La semilla de cloud-init: la cuenta, su clave y lo que Hyper-V necesita para dar la IP.
  $seed = Join-Path $script:LinuxRoot 'semilla'
  Remove-Item $seed -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force -Path $seed | Out-Null
  $utf8 = New-Object Text.UTF8Encoding($false)
  [IO.File]::WriteAllText("$seed\meta-data", "instance-id: $name-1`nlocal-hostname: $name`n", $utf8)
  $userData = (Get-Content "$script:PlaytestHere\linux\user-data.yaml" -Raw) -replace "`r", ''
  $userData = $userData.Replace('__CLAVE_PUBLICA__', $publicKey).Replace('__CONTRASENA__', $password)
  [IO.File]::WriteAllText("$seed\user-data", $userData, $utf8)
  $iso = Join-Path $vmDir 'semilla.iso'
  New-LinuxSeedIso -Folder $seed -IsoPath $iso | Out-Null
  # La semilla lleva la contraseña: fuera en cuanto está en la ISO.
  Remove-Item $seed -Recurse -Force

  New-VM -Name $name -Generation 2 -MemoryStartupBytes 8GB -Path $script:PlaytestVmRoot -VHDPath $disk -SwitchName 'Default Switch' | Out-Null
  Set-VM -Name $name -ProcessorCount 4 -StaticMemory -AutomaticCheckpointsEnabled $false -CheckpointType Standard -AutomaticStartAction Nothing -AutomaticStopAction ShutDown
  Add-VMDvdDrive -VMName $name -Path $iso
  Set-VMFirmware -VMName $name -EnableSecureBoot On -SecureBootTemplate MicrosoftUEFICertificateAuthority -FirstBootDevice (Get-VMHardDiskDrive -VMName $name)
  try { Set-VMVideo -VMName $name -HorizontalResolution 1920 -VerticalResolution 1080 -ResolutionType Single -ErrorAction Stop } catch { "resolución: $($_.Exception.Message.Split([char]10)[0])" }

  Start-LinuxVm -TimeoutMin 15
  # cloud-init aún puede estar instalando lo suyo: se espera a que acabe.
  Invoke-LinuxCommand 'cloud-init status --wait || true' -TimeoutSec 900 | Out-Null
  $r = Invoke-LinuxScript -Local "$script:PlaytestHere\linux\prepara.sh" -TimeoutSec 3600
  "preparación: código $($r.code) en $($r.seconds) s · salida en $($r.log)"
  if ($r.code -ne 0) { $r.tail; throw 'la preparación falló dentro' }
  # Reinicia ya con el escritorio y deja un punto de control limpio.
  Stop-LinuxVm
  Checkpoint-VM -Name $name -SnapshotName '10-entorno'
  Get-VM -Name $name | Select-Object Name, State, Generation, ProcessorCount, @{n = 'MemGB'; e = { $_.MemoryStartup / 1GB } }
}

function Get-LinuxIp {
  # La dirección que dice Hyper-V (el servicio de dentro la cuenta); si aún no
  # la da, la de la tabla de vecinos del anfitrión para la MAC de la máquina.
  $adapter = Get-VMNetworkAdapter -VMName $script:LinuxVm
  $ip = $adapter.IPAddresses | Where-Object { $_ -match '^\d+\.\d+\.\d+\.\d+$' } | Select-Object -First 1
  if ($ip) { return $ip }
  $mac = ($adapter.MacAddress -replace '(..)(?!$)', '$1-')
  (Get-NetNeighbor -LinkLayerAddress $mac -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1).IPAddress
}

function Get-LinuxSshArgs {
  $ip = Get-LinuxIp
  if (-not $ip) { throw 'la máquina no tiene dirección todavía' }
  @('-i', $script:LinuxKey, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new', '-o', "UserKnownHostsFile=$(Join-Path $script:LinuxRoot 'known_hosts')", '-o', 'ConnectTimeout=8', '-o', 'LogLevel=ERROR', "$script:LinuxUser@$ip")
}

function Start-LinuxVm {
  # Enciende la máquina si hace falta y espera a que conteste por SSH.
  param([int]$TimeoutMin = 5)
  if ((Get-VM $script:LinuxVm).State -ne 'Running') { Start-VM $script:LinuxVm }
  $until = (Get-Date).AddMinutes($TimeoutMin)
  while ((Get-Date) -lt $until) {
    try {
      $sshArgs = Get-LinuxSshArgs
      $out = & ssh.exe @sshArgs 'echo hola' 2>$null
      if ("$out".Trim() -eq 'hola') { return }
    } catch { }
    Start-Sleep 5
  }
  throw 'afterplay-linux no contesta por SSH'
}

function Stop-LinuxVm {
  if ((Get-VM $script:LinuxVm).State -eq 'Running') { Stop-VM -Name $script:LinuxVm }
}

function Get-LinuxScreen {
  # La pantalla de la máquina a un PNG, sin depender de la red de dentro.
  param([Parameter(Mandatory)][string]$Path, [int]$Width = 1280, [int]$Height = 720)
  $before = $script:PlaytestVm
  $script:PlaytestVm = $script:LinuxVm
  try { Get-PlaytestScreen -Path $Path -Width $Width -Height $Height } finally { $script:PlaytestVm = $before }
}

function Send-LinuxKeys {
  # Teclea en la consola de la máquina, tecla a tecla (el TypeText de Hyper-V
  # llega revuelto a un Linux). Para cuando no hay red: -Terminal abre antes un
  # terminal con Ctrl+Alt+T, -Enter pulsa Intro al final. Teclado de EE. UU.
  param([string]$Text = '', [switch]$Terminal, [switch]$Enter)
  $vm = Get-CimInstance -Namespace root\virtualization\v2 -ClassName Msvm_ComputerSystem -Filter "ElementName='$script:LinuxVm'"
  $keyboard = Get-CimAssociatedInstance -InputObject $vm -ResultClassName Msvm_Keyboard
  $call = { param($method, $code) Invoke-CimMethod -InputObject $keyboard -MethodName $method -Arguments @{ keyCode = [uint32]$code } | Out-Null }
  if ($Terminal) {
    & $call PressKey 17; & $call PressKey 18; & $call TypeKey 84; & $call ReleaseKey 18; & $call ReleaseKey 17
    Start-Sleep 5
  }
  $plain = @{ ' ' = 32; '/' = 191; '.' = 190; '-' = 189; ';' = 186; '=' = 187; ',' = 188; "'" = 222; '\' = 220 }
  $shifted = @{ '_' = 189; ':' = 186; '|' = 220; '&' = 55; '*' = 56; '>' = 190; '<' = 188; '"' = 222; '~' = 192; '$' = 52; '(' = 57; ')' = 48; '+' = 187; '?' = 191 }
  foreach ($char in $Text.ToCharArray()) {
    $c = [string]$char
    $shift = $false
    if ($c -cmatch '^[a-z0-9]$') { $code = [int][char]$c.ToUpper() }
    elseif ($c -cmatch '^[A-Z]$') { $code = [int]$char; $shift = $true }
    elseif ($plain.ContainsKey($c)) { $code = $plain[$c] }
    elseif ($shifted.ContainsKey($c)) { $code = $shifted[$c]; $shift = $true }
    else { throw "no sé teclear «$c»" }
    if ($shift) { & $call PressKey 16 }
    & $call TypeKey $code
    if ($shift) { & $call ReleaseKey 16 }
    Start-Sleep -Milliseconds 30
  }
  if ($Enter) { & $call TypeKey 13 }
}

function Invoke-LinuxScript {
  # Ejecuta dentro un guion de bash del anfitrión. La salida entera queda en un
  # fichero del anfitrión (se enseña el final). El guion viaja por la entrada
  # de ssh, con finales de línea de Unix.
  param([Parameter(Mandatory)][string]$Local, [int]$TimeoutSec = 1200, [int]$Tail = 40, [string]$LogTo)
  New-Item -ItemType Directory -Force -Path $script:LinuxOut | Out-Null
  if (-not $LogTo) { $LogTo = Join-Path $script:LinuxOut 'ultima-orden.log' }
  $unix = Join-Path $script:LinuxOut ('orden-' + $PID + '.sh')
  [IO.File]::WriteAllText($unix, ((Get-Content $Local -Raw -Encoding UTF8) -replace "`r", ''), (New-Object Text.UTF8Encoding($false)))
  $sshArgs = (Get-LinuxSshArgs | ForEach-Object { if ($_ -match '\s') { "`"$_`"" } else { $_ } }) -join ' '
  $started = Get-Date
  # cmd hace la redirección: PowerShell 5.1 estropea los bytes al pasarlos a un programa.
  $p = Start-Process -FilePath cmd.exe -ArgumentList '/c', "ssh.exe $sshArgs `"bash -s`" < `"$unix`" > `"$LogTo`" 2>&1" -NoNewWindow -PassThru
  $null = $p.Handle   # sin esto PowerShell 5.1 pierde el código de salida
  $timedOut = -not $p.WaitForExit($TimeoutSec * 1000)
  if ($timedOut) { try { $p.Kill() } catch { } }
  Remove-Item $unix -ErrorAction SilentlyContinue
  $text = Get-Content $LogTo -Encoding UTF8 -ErrorAction SilentlyContinue
  [pscustomobject]@{ code = $(if ($timedOut) { -1 } else { $p.ExitCode }); timedOut = $timedOut; seconds = [int]((Get-Date) - $started).TotalSeconds; log = $LogTo; tail = (@($text) | Select-Object -Last $Tail) -join "`n" }
}

function Invoke-LinuxCommand {
  # Una orden de bash dentro (en ~/Afterplay si existe), con Node en el PATH.
  # Con -Desktop la orden ve el escritorio de `jugador` (la sesión de Wayland y
  # su Xwayland): lo que abra ventanas las abre en la pantalla de la máquina.
  param([Parameter(Mandatory, Position = 0)][string]$Command, [int]$TimeoutSec = 1200, [int]$Tail = 40, [string]$LogTo, [string]$Dir = $script:LinuxDir, [switch]$Desktop)
  New-Item -ItemType Directory -Force -Path $script:LinuxOut | Out-Null
  $file = Join-Path $script:LinuxOut ('texto-' + $PID + '.sh')
  $lines = @('export PATH=/opt/node/bin:$PATH CI=1', "cd '$Dir' 2>/dev/null || cd ~")
  if ($Desktop) {
    $lines += 'export XDG_RUNTIME_DIR=/run/user/$(id -u) WAYLAND_DISPLAY=wayland-0 DISPLAY=:0 XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=ubuntu:GNOME'
    $lines += 'export DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus'
    $lines += 'export XAUTHORITY=$(ls $XDG_RUNTIME_DIR/.mutter-Xwaylandauth.* 2>/dev/null | head -1)'
  }
  $lines += $Command
  [IO.File]::WriteAllText($file, ($lines -join "`n") + "`n", (New-Object Text.UTF8Encoding($false)))
  try { Invoke-LinuxScript -Local $file -TimeoutSec $TimeoutSec -Tail $Tail -LogTo $LogTo } finally { Remove-Item $file -ErrorAction SilentlyContinue }
}

function Send-LinuxCode {
  # Deja ~/Afterplay igual que la carpeta de trabajo de -Repo, como la ve git:
  # lo no ignorado, con los cambios sin commitear y los ficheros nuevos. Dentro
  # se conservan los node_modules (los tres), out y test-results.
  param([string]$Repo = (Resolve-Path "$script:PlaytestHere\..\..\..").Path)
  $work = Join-Path $script:LinuxRoot 'envio'
  New-Item -ItemType Directory -Force -Path $work | Out-Null
  $index = Join-Path $work ('indice-' + $PID)
  $env:GIT_INDEX_FILE = $index
  try {
    git -C $Repo read-tree HEAD
    git -C $Repo add -A 2>$null
    $tree = (git -C $Repo write-tree).Trim()
  } finally { Remove-Item Env:GIT_INDEX_FILE; Remove-Item $index -ErrorAction SilentlyContinue }
  if ($tree -notmatch '^[0-9a-f]{40}$') { throw "git no dio un árbol: $tree" }
  $tar = Join-Path $work 'envio.tar'
  git -C $Repo archive --format=tar -o $tar $tree
  if ($LASTEXITCODE -ne 0) { throw 'git archive falló' }
  $sshArgs = (Get-LinuxSshArgs | ForEach-Object { if ($_ -match '\s') { "`"$_`"" } else { $_ } }) -join ' '
  $remote = "mkdir -p $script:LinuxDir && cd $script:LinuxDir && find . -mindepth 1 \( -name node_modules -o -path ./out -o -path ./ludusavi -o -path ./test-results \) -prune -o \( -type f -o -type l \) -exec rm -f {} + && tar -x -f - && echo $tree > .arbol-enviado"
  $p = Start-Process -FilePath cmd.exe -ArgumentList '/c', "ssh.exe $sshArgs `"$remote`" < `"$tar`"" -NoNewWindow -PassThru -Wait
  if ($p.ExitCode -ne 0) { throw 'no se pudo desempaquetar dentro' }
  [pscustomobject]@{ tree = $tree; MB = [math]::Round((Get-Item $tar).Length / 1MB, 1) }
}

function Invoke-LinuxBuild {
  # Envía el código, instala dependencias si cambió package-lock.json y compila.
  param([string]$Repo = (Resolve-Path "$script:PlaytestHere\..\..\..").Path, [switch]$NoBuild)
  Start-LinuxVm
  $run = Join-Path $script:LinuxOut (Get-Date -Format 'yyyyMMdd-HHmmss')
  New-Item -ItemType Directory -Force -Path $run | Out-Null
  $sent = Send-LinuxCode -Repo $Repo
  "envío: $($sent.MB) MB"
  # El repo tiene tres: la app, la web móvil y el worker del hub.
  $install = 'set -e; for d in . web hub/worker; do (cd $d; h=$(sha256sum package-lock.json | cut -d" " -f1); if [ "$(cat node_modules/.lock-instalado 2>/dev/null)" != "$h" ]; then echo "npm ci en $d"; npm ci; echo "$h" > node_modules/.lock-instalado; else echo "$d: dependencias al día"; fi); done'
  $deps = Invoke-LinuxCommand $install -TimeoutSec 2400 -LogTo (Join-Path $run 'npm-ci.log')
  "npm ci: código $($deps.code) en $($deps.seconds) s"
  if ($deps.code -ne 0) { $deps.tail; throw 'npm ci falló dentro' }
  # Ubuntu 24.04 no deja a un programa cualquiera crear espacios de nombres, y
  # el Electron de node_modules aborta al arrancar si su ayudante del sandbox
  # no es de root con setuid (un paquete instalado ya lo trae así).
  Invoke-LinuxCommand 's=node_modules/electron/dist/chrome-sandbox; [ "$(stat -c %U:%a $s)" = root:4755 ] || { sudo chown root:root $s && sudo chmod 4755 $s; }' | Out-Null
  # El motor de partidas guardadas (ludusavi) no viaja con el código: lo baja
  # el script del repo, a la versión y con el hash fijados en ludusavi.lock.json.
  $saves = Invoke-LinuxCommand 'npm run ludusavi:fetch' -TimeoutSec 600
  if ($saves.code -ne 0) { $saves.tail; throw 'no se pudo traer ludusavi dentro' }
  if ($NoBuild) { return }
  $build = Invoke-LinuxCommand 'npm run build' -TimeoutSec 1200 -LogTo (Join-Path $run 'build.log')
  "build: código $($build.code) en $($build.seconds) s · salida en $run"
  if ($build.code -ne 0) { $build.tail; throw 'la compilación falló dentro' }
}

function Invoke-LinuxE2E {
  # Como Invoke-DevE2E, pero en Linux y con las ventanas en el escritorio de la
  # máquina (se ven con vmconnect). Trae test-results a salida\linux\<fecha-hora>\.
  param([string[]]$Spec = @(), [string]$Grep, [switch]$NoBuild, [string]$Repo = (Resolve-Path "$script:PlaytestHere\..\..\..").Path)
  Invoke-LinuxBuild -Repo $Repo -NoBuild:$NoBuild
  $run = Join-Path $script:LinuxOut ((Get-Date -Format 'yyyyMMdd-HHmmss') + '-e2e')
  New-Item -ItemType Directory -Force -Path $run | Out-Null
  $command = 'rm -rf test-results; npx playwright test ' + (($Spec | ForEach-Object { "'$_'" }) -join ' ') + ' --workers=1 --retries=0'
  if ($Grep) { $command += " -g '$Grep'" }
  $test = Invoke-LinuxCommand $command -Desktop -TimeoutSec 3000 -Tail 60 -LogTo (Join-Path $run 'e2e.log')
  $sshArgs = (Get-LinuxSshArgs | ForEach-Object { if ($_ -match '\s') { "`"$_`"" } else { $_ } }) -join ' '
  $tar = Join-Path $run 'test-results.tar'
  Start-Process -FilePath cmd.exe -ArgumentList '/c', "ssh.exe $sshArgs `"cd $script:LinuxDir && tar -c -f - test-results 2>/dev/null`" > `"$tar`"" -NoNewWindow -Wait
  try { & "$env:SystemRoot\System32\tar.exe" -x -f $tar -C $run; Remove-Item $tar } catch { }
  "e2e: código $($test.code) en $($test.seconds) s · salida en $run"
  $test.tail
}
