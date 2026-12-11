$pids = 1412,16056,12488,11948
foreach ($p in $pids) {
  try { Stop-Process -Id $p -Force -ErrorAction Stop; Add-Content -Path C:\Users\PC\Documents\novavoxx\stop_result.txt -Value "killed $p" }
  catch { Add-Content -Path C:\Users\PC\Documents\novavoxx\stop_result.txt -Value "fail $p : $($_.Exception.Message)" }
}
