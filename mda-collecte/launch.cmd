@echo off
cd /d C:\Users\PC\Documents\novavoxx
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "mda-collecte\launch.ps1" > "mda-collecte\launch_out.txt" 2>&1
