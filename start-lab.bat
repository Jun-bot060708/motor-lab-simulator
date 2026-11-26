@echo off
cd /d "%~dp0"
set "NODE_EXE="
where node >nul 2>nul && set "NODE_EXE=node"
if not defined NODE_EXE if exist "C:\nvm4w\nodejs\node.exe" set "NODE_EXE=C:\nvm4w\nodejs\node.exe"
if not defined NODE_EXE (
  echo [ERROR] Node.js not found. Please install Node.js first.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo [INFO] Building dist bundle...
  call npm.cmd run build
  if errorlevel 1 (
    echo [ERROR] Build failed.
    pause
    exit /b 1
  )
)
"%NODE_EXE%" scripts\serve-dist.mjs --port 4173 --open
if errorlevel 1 (
  echo [ERROR] Server exited unexpectedly.
  pause
  exit /b 1
)