@echo off
cd /d C:\Users\PC\Documents\novavoxx
node maxesport-collecte\scripts\collecte.mjs > maxesport-collecte\node_out.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> maxesport-collecte\node_out.txt
