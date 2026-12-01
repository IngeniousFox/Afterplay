# Aligera el Windows de una máquina de pruebas: quita las aplicaciones que vienen
# de regalo, apaga telemetría, anuncios, widgets y servicios que no hacen falta.
# Se ejecuta dentro, elevado (Invoke-PlaytestScript -Local ... -Elevated).
#
# Lo que NO toca, a propósito:
#   - Defender y el cortafuegos.
#   - Las animaciones de Windows: apagarlas hace que Chromium diga
#     «prefers-reduced-motion» y la app se comportaría distinto en las pruebas.
#   - Edge, la Tienda, el Terminal, el Bloc de notas, Paint, la calculadora y los códecs.
#   - Fotos, el Reproductor multimedia y Recortes: hacen falta para abrir imágenes y vídeos.
#   - El controlador de mandos (XboxGipSvc).
$ErrorActionPreference = 'Continue'
Start-Transcript -Path 'C:\Playtest\debloat.log' -Force | Out-Null

function Set-Reg([string]$Path, [string]$Name, $Value, [string]$Type = 'DWord') {
  if (-not (Test-Path $Path)) { New-Item -Path $Path -Force | Out-Null }
  New-ItemProperty -Path $Path -Name $Name -Value $Value -PropertyType $Type -Force | Out-Null
}

'--- Aplicaciones'
$apps = @(
  'Clipchamp.Clipchamp', 'Microsoft.BingNews', 'Microsoft.BingSearch', 'Microsoft.BingWeather',
  'Microsoft.GamingApp', 'Microsoft.GetHelp', 'Microsoft.MicrosoftSolitaireCollection',
  'Microsoft.MicrosoftStickyNotes', 'Microsoft.OutlookForWindows', 'Microsoft.PowerAutomateDesktop',
  'Microsoft.StartExperiencesApp', 'Microsoft.Todos', 'Microsoft.WidgetsPlatformRuntime',
  'Microsoft.Windows.DevHome', 'Microsoft.WindowsAlarms',
  'Microsoft.WindowsCamera', 'Microsoft.WindowsFeedbackHub', 'Microsoft.WindowsSoundRecorder',
  'Microsoft.Xbox.TCUI', 'Microsoft.XboxGamingOverlay', 'Microsoft.XboxIdentityProvider',
  'Microsoft.XboxSpeechToTextOverlay', 'Microsoft.YourPhone',
  'MicrosoftCorporationII.QuickAssist', 'MicrosoftWindows.Client.WebExperience',
  'MicrosoftWindows.CrossDevice', 'MSTeams')
$provisioned = Get-AppxProvisionedPackage -Online
foreach ($app in $apps) {
  $provisioned | Where-Object DisplayName -eq $app | ForEach-Object {
    try { Remove-AppxProvisionedPackage -Online -PackageName $_.PackageName -ErrorAction Stop | Out-Null; "de serie fuera: $app" } catch { "de serie FALLA: $app · $($_.Exception.Message)" }
  }
  Get-AppxPackage -AllUsers -Name $app | ForEach-Object {
    try { Remove-AppxPackage -Package $_.PackageFullName -AllUsers -ErrorAction Stop; "fuera: $app" } catch { "FALLA: $app · $($_.Exception.Message)" }
  }
}

'--- OneDrive'
Get-Process OneDrive -ErrorAction SilentlyContinue | Stop-Process -Force
foreach ($setup in "$env:SystemRoot\System32\OneDriveSetup.exe", "$env:SystemRoot\SysWOW64\OneDriveSetup.exe") {
  if (Test-Path $setup) { Start-Process $setup -ArgumentList '/uninstall' -Wait; "desinstalado con $setup" }
}
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\OneDrive' 'DisableFileSyncNGSC' 1
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'OneDrive', 'OneDriveSetup', 'MicrosoftEdgeAutoLaunch*', 'com.squirrel.Teams.Teams' -ErrorAction SilentlyContinue

'--- Directivas'
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection' 'AllowTelemetry' 0
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent' 'DisableWindowsConsumerFeatures' 1
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent' 'DisableSoftLanding' 1
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Dsh' 'AllowNewsAndInterests' 0
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsCopilot' 'TurnOffWindowsCopilot' 1
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Search' 'AllowCortana' 0
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Search' 'DisableWebSearch' 1
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\AppPrivacy' 'LetAppsRunInBackground' 2
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\GameDVR' 'AllowGameDVR' 0
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization' 'DODownloadMode' 0
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' 'StartupBoostEnabled' 0
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' 'BackgroundModeEnabled' 0
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' 'HideFirstRunExperience' 1
Set-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Explorer' 'DisableSearchBoxSuggestions' 1

'--- Ajustes del usuario'
$cdm = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'
foreach ($name in 'SilentInstalledAppsEnabled', 'SystemPaneSuggestionsEnabled', 'SoftLandingEnabled', 'ContentDeliveryAllowed', 'OemPreInstalledAppsEnabled', 'PreInstalledAppsEnabled', 'SubscribedContent-310093Enabled', 'SubscribedContent-338388Enabled', 'SubscribedContent-338389Enabled', 'SubscribedContent-338393Enabled', 'SubscribedContent-353694Enabled', 'SubscribedContent-353696Enabled') {
  Set-Reg $cdm $name 0
}
$adv = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'
Set-Reg $adv 'TaskbarMn' 0
Set-Reg $adv 'ShowTaskViewButton' 0
Set-Reg $adv 'Start_IrisRecommendations' 0
try { Set-Reg $adv 'TaskbarDa' 0 } catch { 'TaskbarDa protegido: lo cubre la directiva de widgets' }
Set-Reg 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Search' 'SearchboxTaskbarMode' 0
Set-Reg 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Search' 'BingSearchEnabled' 0
Set-Reg 'HKCU:\System\GameConfigStore' 'GameDVR_Enabled' 0
Set-Reg 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR' 'AppCaptureEnabled' 0
Set-Reg 'HKCU:\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo' 'Enabled' 0
Set-Reg 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Privacy' 'TailoredExperiencesWithDiagnosticDataEnabled' 0
Set-Reg 'HKCU:\Software\Microsoft\Siuf\Rules' 'NumberOfSIUFInPeriod' 0

'--- Servicios'
foreach ($service in 'DiagTrack', 'dmwappushservice', 'SysMain', 'WSearch', 'MapsBroker', 'XblAuthManager', 'XblGameSave', 'XboxNetApiSvc', 'lfsvc', 'RetailDemo', 'Fax', 'PhoneSvc', 'WalletService') {
  $found = Get-Service -Name $service -ErrorAction SilentlyContinue
  if ($found) {
    try { Stop-Service -Name $service -Force -ErrorAction Stop } catch { }
    try { Set-Service -Name $service -StartupType Disabled -ErrorAction Stop; "apagado: $service" } catch { "FALLA: $service · $($_.Exception.Message)" }
  }
}

'--- Tareas programadas'
foreach ($task in '\Microsoft\Windows\Application Experience\Microsoft Compatibility Appraiser', '\Microsoft\Windows\Application Experience\ProgramDataUpdater', '\Microsoft\Windows\Customer Experience Improvement Program\Consolidator', '\Microsoft\Windows\Customer Experience Improvement Program\UsbCeip', '\Microsoft\Windows\DiskDiagnostic\Microsoft-Windows-DiskDiagnosticDataCollector', '\Microsoft\Windows\Feedback\Siuf\DmClient', '\Microsoft\Windows\Feedback\Siuf\DmClientOnScenarioDownload', '\Microsoft\Windows\Maps\MapsUpdateTask', '\Microsoft\Windows\Windows Error Reporting\QueueReporting') {
  $out = schtasks /Change /TN $task /Disable 2>&1
  "$task · $out"
}

'--- Energía'
powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c
powercfg /change standby-timeout-ac 0
powercfg /change monitor-timeout-ac 0

'--- Limpieza'
Remove-Item "$env:TEMP\*", 'C:\Windows\Temp\*', 'C:\Windows\SoftwareDistribution\Download\*' -Recurse -Force -ErrorAction SilentlyContinue
Dism.exe /Online /Cleanup-Image /StartComponentCleanup | Select-Object -Last 3

'--- Hecho'
Stop-Transcript | Out-Null
