@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Nie znaleziono Node.js. Zainstaluj Node 18+ i uruchom ponownie.
  pause
  exit /b 1
)
start "" http://localhost:4173
node server.mjs --lan
pause
