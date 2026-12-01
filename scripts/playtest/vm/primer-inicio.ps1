# Primer inicio de sesión de la máquina de pruebas (docs/prueba-a-fondo/README.md §4.3).
# Lo lanza el fichero de respuestas, elevado, desde el kit. Deja el banco en
# C:\Playtest y la máquina lista para manejarla desde el anfitrión.
$ErrorActionPreference = 'Continue'
$kit = $PSScriptRoot
$dest = 'C:\Playtest'
New-Item -ItemType Directory -Force -Path $dest, "$dest\elevado\cola", "$dest\elevado\hecho", "$dest\salida" | Out-Null
Start-Transcript -Path "$dest\primer-inicio.log" -Append | Out-Null

Copy-Item -Path "$kit\*" -Destination $dest -Recurse -Force -Exclude 'autounattend.xml'

# Que la máquina no se duerma, no apague la pantalla y no se bloquee sola: un
# bloqueo que nadie pidió pausa el seguimiento de Afterplay y cierra sesiones.
powercfg /change standby-timeout-ac 0
powercfg /change monitor-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /hibernate off
New-ItemProperty -Path 'HKCU:\Control Panel\Desktop' -Name ScreenSaveActive -Value '0' -PropertyType String -Force | Out-Null
New-Item -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization' -Force | Out-Null
New-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization' -Name NoLockScreen -Value 1 -PropertyType DWord -Force | Out-Null

# Que Windows Update no reinicie ni cambie la máquina a mitad de un caso.
New-Item -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU' -Force | Out-Null
New-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU' -Name NoAutoUpdate -Value 1 -PropertyType DWord -Force | Out-Null

# Inicio automático para siempre (el fichero de respuestas lo deja con un contador).
$winlogon = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
New-ItemProperty -Path $winlogon -Name AutoAdminLogon -Value '1' -PropertyType String -Force | Out-Null
New-ItemProperty -Path $winlogon -Name DefaultUserName -Value 'jugador' -PropertyType String -Force | Out-Null
New-ItemProperty -Path $winlogon -Name DefaultPassword -Value '' -PropertyType String -Force | Out-Null
Remove-ItemProperty -Path $winlogon -Name AutoLogonCount -ErrorAction SilentlyContinue

# El anfitrión habla con el ayudante por este puerto.
New-NetFirewallRule -DisplayName 'Playtest ayudante' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8765 -Profile Any | Out-Null

# El ayudante: con la sesión, SIN elevar, sin ventana.
$user = "$env:COMPUTERNAME\jugador"
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
$helper = New-ScheduledTaskAction -Execute "$dest\Oculto.exe" -Argument "`"$dest\node\node.exe`" `"$dest\ayudante.mjs`" 8765 `"$dest\testigo.txt`" `"$dest\elevado`""
Register-ScheduledTask -TaskName 'PlaytestAyudante' -Trigger $trigger -Action $helper -Settings $settings -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited) -Force | Out-Null

# La tarea elevada: ejecuta lo que el ayudante le deja en la cola.
$admin = New-ScheduledTaskAction -Execute "$dest\Oculto.exe" -Argument "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$dest\elevado.ps1`""
Register-ScheduledTask -TaskName 'PlaytestElevado' -Trigger $trigger -Action $admin -Settings $settings -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Highest) -Force | Out-Null

Set-Content -Path "$dest\primer-inicio.hecho" -Value (Get-Date).ToString('o')
Stop-Transcript | Out-Null

Start-ScheduledTask -TaskName 'PlaytestElevado'
Start-ScheduledTask -TaskName 'PlaytestAyudante'
