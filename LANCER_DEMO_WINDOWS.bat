@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Installer Node.js depuis https://nodejs.org/
 pause
 exit /b 1
)
start "" "http://localhost:3000"
node scripts/demo.mjs
pause
