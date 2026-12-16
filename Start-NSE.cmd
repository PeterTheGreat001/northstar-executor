@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24 or newer and run this launcher again.
  pause
  exit /b 1
)
node --no-warnings dist/local.mjs --open
if errorlevel 1 pause
