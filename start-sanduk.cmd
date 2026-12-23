@echo off
rem Double-click to open the app. Close this window to stop it.
cd /d "%~dp0"
set "NODE_DIR=%APPDATA%\fnm\node-versions\v26.15.1\installation"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=26?0:1)" 2>nul || (echo Node 26 is needed. See "Coming back after months" in README.md. & pause & exit /b 1)
if not exist node_modules (echo Packages are missing. See "Coming back after months" in README.md. & pause & exit /b 1)
if not exist dist\index.html node node_modules\vite\bin\vite.js build
echo.
echo Sanduk is opening at http://127.0.0.1:5180
echo Keep this window open while you use it.
node node_modules\vite\bin\vite.js preview --open
if errorlevel 1 (echo. & echo It may already be running. Try http://127.0.0.1:5180 in your browser. & pause)
