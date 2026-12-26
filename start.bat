@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 with npm first. & pause & exit /b 1)
if not exist node_modules\ (
  call npm ci
  if errorlevel 1 exit /b 1
)
node scripts/build.js
if errorlevel 1 exit /b 1
echo http://127.0.0.1:3000/
node studio/server.js
pause
