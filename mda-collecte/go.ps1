# go.ps1 : tue MaxEsport, lance MDA
Set-Location "C:\Users\PC\Documents\novavoxx"

# 1) Tuer les collecte MaxEsport
foreach ($p in @(1412,16056,12488,11948)) {
    try { Stop-Process -Id $p -Force -ErrorAction Stop } catch {}
}
# Au cas où il en resterait
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'collecte\.mjs' -and $_.CommandLine -match 'maxesport' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Add-Content -Path "mda-collecte\journal.log" -Value "[$(Get-Date -Format o)] go.ps1: MaxEsport stoppé, lancement MDA"

# 2) Lancer la collecte MDA (stdout+stderr → node_out.txt)
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "C:\Program Files\nodejs\node.exe"
$psi.Arguments = "mda-collecte\collecte.mjs"
$psi.WorkingDirectory = "C:\Users\PC\Documents\novavoxx"
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError  = $true
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true

$proc = New-Object System.Diagnostics.Process
$proc.StartInfo = $psi
$proc.Start() | Out-Null

Add-Content -Path "mda-collecte\journal.log" -Value "[$(Get-Date -Format o)] go.ps1: node PID=$($proc.Id)"
