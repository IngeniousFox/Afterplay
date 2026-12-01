# La tarea elevada de la máquina de pruebas (docs/prueba-a-fondo/README.md §4.5).
# Ejecuta, con privilegios, los guiones que el ayudante deja en la cola, y deja
# el resultado de cada uno en un JSON. Para lo que el ayudante no puede hacer
# sin elevar: mover el reloj, reglas del cortafuegos, parar un servicio.
$root = 'C:\Playtest\elevado'
$queue = Join-Path $root 'cola'
$done = Join-Path $root 'hecho'
New-Item -ItemType Directory -Force -Path $queue, $done | Out-Null

while ($true) {
  Get-ChildItem -Path $queue -Filter '*.ps1' -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object {
    $id = $_.BaseName
    $startedAt = (Get-Date).ToUniversalTime().ToString('o')
    $stdout = ''
    $code = 0
    try {
      $stdout = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $_.FullName 2>&1 | Out-String)
      $code = $LASTEXITCODE
    } catch {
      $stdout = $_.Exception.Message
      $code = -1
    }
    $result = @{ code = $code; timedOut = $false; stdout = $stdout; stderr = ''; startedAt = $startedAt; endedAt = (Get-Date).ToUniversalTime().ToString('o') }
    $tmp = Join-Path $done "$id.tmp"
    [System.IO.File]::WriteAllText($tmp, ($result | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
    Move-Item -Path $tmp -Destination (Join-Path $done "$id.json") -Force
    Remove-Item -Path $_.FullName -Force
  }
  Start-Sleep -Milliseconds 300
}
