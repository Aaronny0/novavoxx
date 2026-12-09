@echo off
title Collecte Gaming Amazon.es (Copilot - Firefox)
cd /d "%~dp0"
"%~dp0..\cdiscount-scraper\.venv\Scripts\python.exe" "%~dp0collecte_gaming_copilot.py" %*
echo.
echo Collecte arretee. Relancer ce fichier pour reprendre la ou elle s'est arretee.
pause
