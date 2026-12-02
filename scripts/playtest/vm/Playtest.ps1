# Funciones del anfitrión para la máquina de la prueba a fondo
# (docs/prueba-a-fondo/README.md §4 y §5). Se cargan con:  . .\Playtest.ps1
# No necesitan elevar: basta con pertenecer a «Administradores de Hyper-V».

$script:PlaytestRoot = 'D:\AfterplayPlaytest'
# Las máquinas virtuales (configuración, discos, puntos de control) viven
# aparte, en D:\VMs\<nombre>. En PlaytestRoot quedan las compilaciones, la
# evidencia, el kit, las imágenes ISO (vm\) y los ficheros de trabajo del banco.
$script:PlaytestVmRoot = 'D:\VMs'
# Qué máquina maneja el banco. Hay dos de pruebas; la variable de entorno
# PLAYTEST_VM elige la otra para todo lo que cargue este fichero en esa sesión
# de PowerShell (los guiones de casos lo cargan ellos mismos).
$script:PlaytestVm = if ($env:PLAYTEST_VM) { $env:PLAYTEST_VM } else { 'afterplay-playtest' }
$script:PlaytestHere = $PSScriptRoot

# --- El kit: una ISO pequeña con el fichero de respuestas y el banco -------------

function New-PlaytestIso {
  param([Parameter(Mandatory)][string]$Folder, [Parameter(Mandatory)][string]$IsoPath, [string]$Label = 'PLAYTESTKIT')
  if (-not ('PlaytestIsoWriter' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
public static class PlaytestIsoWriter {
  public static void Write(object stream, string path, int blockSize, int totalBlocks) {
    IStream source = (IStream)stream;
    byte[] buffer = new byte[blockSize];
    IntPtr read = Marshal.AllocHGlobal(sizeof(int));
    try {
      using (FileStream file = File.Create(path)) {
        for (int i = 0; i < totalBlocks; i++) {
          source.Read(buffer, blockSize, read);
          file.Write(buffer, 0, Marshal.ReadInt32(read));
        }
      }
    } finally { Marshal.FreeHGlobal(read); }
  }
}
'@
  }
  $image = New-Object -ComObject IMAPI2FS.MsftFileSystemImage
  $image.FileSystemsToCreate = 4   # UDF: nombres largos y ficheros grandes
  $image.VolumeName = $Label
  $image.FreeMediaBlocks = 0       # sin tope de tamaño de disco
  $image.Root.AddTree($Folder, $false)
  $result = $image.CreateResultImage()
  [PlaytestIsoWriter]::Write($result.ImageStream, $IsoPath, $result.BlockSize, $result.TotalBlocks)
  Get-Item $IsoPath
}

function New-PlaytestKit {
  # Junta en una carpeta todo lo que la máquina necesita y hace la ISO.
  param([string]$FakeGameExe, [string]$NodeExe = (Get-Command node).Source)
  $kit = Join-Path $script:PlaytestRoot 'kit'
  $csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
  Remove-Item $kit -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force -Path $kit, "$kit\node", "$kit\juego-falso" | Out-Null
  Copy-Item "$script:PlaytestHere\autounattend.xml", "$script:PlaytestHere\primer-inicio.ps1", "$script:PlaytestHere\elevado.ps1" $kit
  Copy-Item "$script:PlaytestHere\..\helper\ayudante.mjs" $kit
  Copy-Item $NodeExe "$kit\node\node.exe"
  & $csc /nologo /target:winexe "/out:$kit\Oculto.exe" "$script:PlaytestHere\Oculto.cs" | Out-Null
  & $csc /nologo /target:winexe "/out:$kit\juego-falso\FakeGame.exe" "$script:PlaytestHere\..\fake-game\FakeGame.cs" | Out-Null
  & $csc /nologo /target:winexe /platform:x86 "/out:$kit\juego-falso\FakeGame32.exe" "$script:PlaytestHere\..\fake-game\FakeGame.cs" | Out-Null
  Set-Content "$kit\kit.marca" (Get-Date).ToString('o')
  # El testigo del ayudante: se genera aquí, viaja en el kit y se guarda fuera de git.
  $tokenFile = Join-Path $script:PlaytestRoot 'testigo.txt'
  if (-not (Test-Path $tokenFile)) {
    $bytes = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [IO.File]::WriteAllText($tokenFile, (($bytes | ForEach-Object { $_.ToString('x2') }) -join ''))
  }
  Copy-Item $tokenFile "$kit\testigo.txt"
  # La ISO del kit y la de Windows se quedan en PlaytestRoot\vm: las máquinas y
  # todos sus puntos de control las tienen montadas por esa ruta.
  New-PlaytestIso -Folder $kit -IsoPath (Join-Path $script:PlaytestRoot 'vm\kit.iso')
}

# --- La máquina -----------------------------------------------------------------

function New-PlaytestVm {
  param([Parameter(Mandatory)][string]$WindowsIso)
  $name = $script:PlaytestVm
  $vmDir = Join-Path $script:PlaytestVmRoot $name
  New-Item -ItemType Directory -Force -Path $vmDir | Out-Null
  New-VM -Name $name -Generation 2 -MemoryStartupBytes 8GB -Path $script:PlaytestVmRoot -NewVHDPath "$vmDir\sistema.vhdx" -NewVHDSizeBytes 80GB -SwitchName 'Default Switch' | Out-Null
  # No arranca ni guarda estado con el anfitrión: apagada no gasta memoria.
  Set-VM -Name $name -ProcessorCount 4 -StaticMemory -AutomaticCheckpointsEnabled $false -CheckpointType Standard -AutomaticStartAction Nothing -AutomaticStopAction ShutDown
  New-VHD -Path "$vmDir\juegos.vhdx" -SizeBytes 20GB -Dynamic | Out-Null
  Add-VMHardDiskDrive -VMName $name -Path "$vmDir\juegos.vhdx"
  $windows = Add-VMDvdDrive -VMName $name -Path $WindowsIso -Passthru
  Add-VMDvdDrive -VMName $name -Path (Join-Path $script:PlaytestRoot 'vm\kit.iso')
  Set-VMFirmware -VMName $name -EnableSecureBoot On -SecureBootTemplate MicrosoftWindows -FirstBootDevice $windows
  try {
    Set-VMKeyProtector -VMName $name -NewLocalKeyProtector -ErrorAction Stop
    Enable-VMTPM -VMName $name -ErrorAction Stop
    'TPM virtual: activado'
  } catch { "TPM virtual: no se pudo ($($_.Exception.Message.Split([char]10)[0])); el fichero de respuestas salta la comprobación" }
  try { Set-VMVideo -VMName $name -HorizontalResolution 1920 -VerticalResolution 1080 -ResolutionType Single -ErrorAction Stop } catch { "resolución: $($_.Exception.Message.Split([char]10)[0])" }
  Get-VM -Name $name | Select-Object Name, State, Generation, ProcessorCount, @{n = 'MemGB'; e = { $_.MemoryStartup / 1GB } }
}

# --- Ver y tocar la máquina desde fuera (canal C) -------------------------------

function Get-PlaytestCim {
  Get-CimInstance -Namespace root\virtualization\v2 -ClassName Msvm_ComputerSystem -Filter "ElementName='$script:PlaytestVm'"
}

function Get-PlaytestScreen {
  # Captura la pantalla de la máquina a un PNG, esté como esté por dentro.
  param([Parameter(Mandatory)][string]$Path, [int]$Width = 1280, [int]$Height = 720)
  Add-Type -AssemblyName System.Drawing
  $vm = Get-PlaytestCim
  $settings = Get-CimAssociatedInstance -InputObject $vm -ResultClassName Msvm_VirtualSystemSettingData | Where-Object { $_.VirtualSystemType -eq 'Microsoft:Hyper-V:System:Realized' } | Select-Object -First 1
  $service = Get-CimInstance -Namespace root\virtualization\v2 -ClassName Msvm_VirtualSystemManagementService
  $out = Invoke-CimMethod -InputObject $service -MethodName GetVirtualSystemThumbnailImage -Arguments @{ TargetSystem = $settings; WidthPixels = [uint16]$Width; HeightPixels = [uint16]$Height }
  if ($out.ReturnValue -ne 0 -or -not $out.ImageData) { throw "sin imagen (código $($out.ReturnValue))" }
  $bitmap = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format16bppRgb565)
  $rect = New-Object System.Drawing.Rectangle(0, 0, $Width, $Height)
  $data = $bitmap.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::WriteOnly, $bitmap.PixelFormat)
  [System.Runtime.InteropServices.Marshal]::Copy([byte[]]$out.ImageData, 0, $data.Scan0, [Math]::Min($out.ImageData.Length, $data.Stride * $Height))
  $bitmap.UnlockBits($data)
  $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()
  $Path
}

function Send-PlaytestKey {
  # Pulsa teclas en la máquina por su código virtual (13 = Intro, 32 = espacio, 27 = Esc, 9 = Tab).
  param([Parameter(Mandatory)][int[]]$KeyCode)
  $keyboard = Get-CimAssociatedInstance -InputObject (Get-PlaytestCim) -ResultClassName Msvm_Keyboard
  foreach ($code in $KeyCode) {
    Invoke-CimMethod -InputObject $keyboard -MethodName TypeKey -Arguments @{ keyCode = [uint32]$code } | Out-Null
  }
}

function Send-PlaytestText {
  param([Parameter(Mandatory)][string]$Text)
  $keyboard = Get-CimAssociatedInstance -InputObject (Get-PlaytestCim) -ResultClassName Msvm_Keyboard
  Invoke-CimMethod -InputObject $keyboard -MethodName TypeText -Arguments @{ asciiText = $Text } | Out-Null
}

function Get-PlaytestIp {
  (Get-VMNetworkAdapter -VMName $script:PlaytestVm).IPAddresses | Where-Object { $_ -match '^\d+\.\d+\.\d+\.\d+$' } | Select-Object -First 1
}

function Invoke-PlaytestHelper {
  # Habla con el ayudante de dentro. -Body es un objeto que se manda como JSON.
  param([Parameter(Mandatory)][string]$Path, [string]$Method = 'GET', $Body, [int]$TimeoutSec = 120)
  $ip = Get-PlaytestIp
  if (-not $ip) { throw 'la máquina no tiene dirección todavía' }
  $token = (Get-Content (Join-Path $script:PlaytestRoot 'testigo.txt') -Raw).Trim()
  $params = @{ Uri = "http://${ip}:8765$Path"; Method = $Method; Headers = @{ 'x-playtest-token' = $token }; TimeoutSec = $TimeoutSec; UseBasicParsing = $true }
  if ($null -ne $Body) { $params.Body = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 6 -Compress)); $params.ContentType = 'application/json' }
  Invoke-RestMethod @params
}

function Send-PlaytestFile {
  # Lleva un fichero del anfitrión a la máquina. -Bom antepone la marca UTF-8
  # (Windows PowerShell la necesita para leer bien un guion con acentos).
  param([Parameter(Mandatory)][string]$Local, [Parameter(Mandatory)][string]$Remote, [switch]$Bom)
  $token = (Get-Content (Join-Path $script:PlaytestRoot 'testigo.txt') -Raw).Trim()
  $bytes = [IO.File]::ReadAllBytes($Local)
  if ($Bom -and -not ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)) { $bytes = [byte[]](@(0xEF, 0xBB, 0xBF) + $bytes) }
  $uri = "http://$(Get-PlaytestIp):8765/fichero?path=$([uri]::EscapeDataString($Remote))"
  Invoke-RestMethod -Uri $uri -Method Put -Headers @{ 'x-playtest-token' = $token } -Body $bytes -ContentType 'application/octet-stream' -TimeoutSec 600 -UseBasicParsing
}

function Get-PlaytestFile {
  # Trae un fichero de la máquina al anfitrión.
  param([Parameter(Mandatory)][string]$Remote, [Parameter(Mandatory)][string]$Local)
  $token = (Get-Content (Join-Path $script:PlaytestRoot 'testigo.txt') -Raw).Trim()
  $uri = "http://$(Get-PlaytestIp):8765/fichero?path=$([uri]::EscapeDataString($Remote))"
  New-Item -ItemType Directory -Force -Path (Split-Path $Local) | Out-Null
  Invoke-WebRequest -Uri $uri -Headers @{ 'x-playtest-token' = $token } -OutFile $Local -TimeoutSec 600 -UseBasicParsing
  Get-Item $Local
}

function Invoke-PlaytestScript {
  # Sube un guion de PowerShell y lo ejecuta dentro (sin elevar, o con -Elevated).
  param([Parameter(Mandatory)][string]$Local, [switch]$Elevated, [int]$TimeoutSec = 300)
  $remote = 'C:\Playtest\guiones\' + (Split-Path $Local -Leaf)
  Send-PlaytestFile -Local $Local -Remote $remote -Bom | Out-Null
  if ($Elevated) { Invoke-PlaytestHelper -Path '/elevado' -Method POST -Body @{ script = "& '$remote'"; timeoutMs = $TimeoutSec * 1000 } -TimeoutSec ($TimeoutSec + 10) }
  else { Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $remote); timeoutMs = $TimeoutSec * 1000 } -TimeoutSec ($TimeoutSec + 10) }
}

# --- El conductor: manejar la ventana de Afterplay (canal B) --------------------

$script:AfterplayExe = 'C:\Users\jugador\AppData\Local\Programs\Afterplay\Afterplay.exe'

function Install-PlaytestConductor {
  # Lleva a la máquina el conductor y playwright-core (del node_modules del repo).
  $repo = (Resolve-Path "$script:PlaytestHere\..\..\..").Path
  $zip = Join-Path $script:PlaytestRoot 'kit\playwright-core.tar'
  & tar.exe -c -f $zip -C (Join-Path $repo 'node_modules') playwright-core
  Send-PlaytestFile -Local $zip -Remote 'C:\Playtest\playwright-core.tar' | Out-Null
  Send-PlaytestFile -Local "$script:PlaytestHere\..\helper\conductor.mjs" -Remote 'C:\Playtest\conductor.mjs' | Out-Null
  Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', 'mkdir C:\Playtest\node_modules 2>nul & tar.exe -x -f C:\Playtest\playwright-core.tar -C C:\Playtest\node_modules & dir /b C:\Playtest\node_modules'); timeoutMs = 180000 } -TimeoutSec 200
}

function Start-PlaytestApp {
  # Arranca la Afterplay instalada, sin elevar, con su consola a un fichero y el
  # puerto al que se engancha el conductor. -Plain la arranca sin ese puerto.
  param([string]$LogName = 'app', [switch]$Plain)
  $log = "C:\Playtest\salida\consola\$LogName-$(Get-Date -Format 'yyyyMMdd-HHmmss').log"
  [string[]]$appArgs = if ($Plain) { @() } else { @('--remote-debugging-port=9222') }
  $result = Invoke-PlaytestHelper -Path '/lanza' -Method POST -Body @{ file = $script:AfterplayExe; args = $appArgs; stdoutFile = $log }
  [pscustomobject]@{ pid = $result.pid; log = $log; launchedAt = $result.launchedAt; error = $result.error }
}

function Stop-PlaytestApp {
  # Mata Afterplay de golpe (para salir por las buenas hay que usar su bandeja).
  Invoke-PlaytestHelper -Path '/mata' -Method POST -Body @{ name = 'Afterplay.exe' } | Out-Null
}

function Invoke-PlaytestSteps {
  # Ejecuta una lista de pasos con el conductor y trae su carpeta de salida.
  param([Parameter(Mandatory)][string]$Name, [Parameter(Mandatory)][object[]]$Steps, [string]$Run = (Get-Date -Format 'yyyy-MM-dd'))
  $local = Join-Path $script:PlaytestRoot "salida\$Run\$Name"
  New-Item -ItemType Directory -Force -Path $local | Out-Null
  $stepsFile = Join-Path $local 'pasos.json'
  [IO.File]::WriteAllText($stepsFile, (ConvertTo-Json -InputObject @($Steps) -Depth 6), (New-Object Text.UTF8Encoding($false)))
  $remoteDir = "C:\Playtest\salida\casos\$Name"
  Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'cmd'; args = @('/c', "rmdir /s /q `"$remoteDir`" 2>nul & mkdir `"$remoteDir`"") } | Out-Null
  Send-PlaytestFile -Local $stepsFile -Remote "$remoteDir\pasos.json" | Out-Null
  $outcome = Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'C:\Playtest\node\node.exe'; args = @('C:\Playtest\conductor.mjs', "$remoteDir\pasos.json", $remoteDir); cwd = 'C:\Playtest'; timeoutMs = 300000 } -TimeoutSec 320
  Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'tar.exe'; args = @('-c', '-f', "$remoteDir.tar", '-C', $remoteDir, '.') } | Out-Null
  Get-PlaytestFile -Remote "$remoteDir.tar" -Local "$local\salida.tar" | Out-Null
  & tar.exe -x -f "$local\salida.tar" -C $local
  Remove-Item "$local\salida.tar"
  [pscustomobject]@{ code = $outcome.code; summary = ("$($outcome.stdout)".Trim()); stderr = ("$($outcome.stderr)".Trim()); folder = $local }
}
