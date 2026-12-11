Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'collecte\.mjs|launcher\.mjs' } |
  ForEach-Object { "$($_.ProcessId)|$($_.CommandLine)" } |
  Set-Content -Path C:\Users\PC\Documents\novavoxx\procs.txt -Encoding UTF8
