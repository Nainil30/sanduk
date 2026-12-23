@echo off
rem Double-click to open the app. Close this window to stop it.
setlocal
cd /d "%~dp0"
if exist "%APPDATA%\fnm\node-versions\v26.15.1\installation\node.exe" set "PATH=%APPDATA%\fnm\node-versions\v26.15.1\installation;%PATH%"
if exist ".tools\node\node.exe" set "PATH=%~dp0.tools\node;%PATH%"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=26?0:1)" 2>nul || (echo Please double-click setup.cmd first. & pause & exit /b 1)
if not exist node_modules (echo Please double-click setup.cmd first. & pause & exit /b 1)
if not exist my-data\photos mkdir my-data\photos
echo Getting ready...
node node_modules\vite\bin\vite.js build --logLevel warn || (echo The app could not be built. & pause & exit /b 1)
echo.
echo The app is opening at http://127.0.0.1:5180
echo Keep this window open while you use it.
node node_modules\vite\bin\vite.js preview --open
if errorlevel 1 (echo. & echo It may already be running. Try http://127.0.0.1:5180 in your browser. & pause)
