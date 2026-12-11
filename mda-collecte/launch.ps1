Set-Location "C:\Users\PC\Documents\novavoxx"

# Tuer toutes les instances node existantes liées à ce projet
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'maxesport|collecte\.mjs|mda-collecte' } |
  ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force } catch {} }
Start-Sleep -Seconds 2

# Lancer collecte MDA (stdout+stderr → node_mda.log)
$nodeExe = (Get-Command node -ErrorAction Stop).Source
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName               = $nodeExe
$psi.Arguments              = "mda-collecte\collecte.mjs"
$psi.WorkingDirectory       = "C:\Users\PC\Documents\novavoxx"
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError  = $true
$psi.UseShellExecute        = $false
$psi.CreateNoWindow         = $true

$proc = [System.Diagnostics.Process]::new()
$proc.StartInfo = $psi

# Capturer stdout + stderr vers fichier
$logFile = "C:\Users\PC\Documents\novavoxx\mda-collecte\node_mda.log"
$proc.add_OutputDataReceived({ param($s,$e); if($e.Data){ Add-Content $logFile $e.Data } })
$proc.add_ErrorDataReceived({  param($s,$e); if($e.Data){ Add-Content $logFile "ERR: $($e.Data)" } })

$proc.Start() | Out-Null
$proc.BeginOutputReadLine()
$proc.BeginErrorReadLine()

Add-Content "C:\Users\PC\Documents\novavoxx\mda-collecte\journal.log" "[$(Get-Date -Format o)] launch.ps1: node PID=$($proc.Id) démarré"
