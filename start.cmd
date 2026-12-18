@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS, then start again.
  pause
  exit /b 1
)
if not exist "node_modules\three\package.json" goto dependencies
if not exist "node_modules\gsap\package.json" goto dependencies
if not exist "node_modules\vite\bin\vite.js" goto dependencies
goto preview
:dependencies
call npm.cmd install --no-fund --no-audit
if errorlevel 1 (
  pause
  exit /b 1
)
:preview
node node_modules\vite\bin\vite.js --host 127.0.0.1 --open
if errorlevel 1 pause
