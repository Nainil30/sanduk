@echo off
rem One-time setup for a new Windows laptop. Everything goes inside this folder. No admin rights needed.
setlocal
cd /d "%~dp0"
set "NODE_VERSION=v26.15.1"
set "NODE_SHA=d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e"
set "NODE_NAME=node-%NODE_VERSION%-win-x64"
if exist ".tools\node\node.exe" goto packages
echo Step 1 of 2: downloading Node.js %NODE_VERSION% from nodejs.org, about 40 MB...
if not exist .tools mkdir .tools
"%SystemRoot%\System32\curl.exe" -fL --retry 3 -o ".tools\node.zip" "https://nodejs.org/dist/%NODE_VERSION%/%NODE_NAME%.zip" || goto failed
"%SystemRoot%\System32\certutil.exe" -hashfile ".tools\node.zip" SHA256 | "%SystemRoot%\System32\findstr.exe" /i "%NODE_SHA%" >nul || (del ".tools\node.zip" & echo The download did not match the official checksum, so it was deleted. & goto failed)
"%SystemRoot%\System32\tar.exe" -xf ".tools\node.zip" -C .tools || goto failed
move ".tools\%NODE_NAME%" ".tools\node" >nul || goto failed
del ".tools\node.zip"
:packages
echo Step 2 of 2: installing packages, about 320 MB on disk...
set "PATH=%~dp0.tools\node;%PATH%"
set "CI=true"
call npm install --prefix .tools --no-audit --no-fund --loglevel error pnpm@12.30.1 || goto failed
call ".tools\node_modules\.bin\pnpm.cmd" install --frozen-lockfile || goto failed
if not exist my-data\photos mkdir my-data\photos
echo.
echo Setup finished. Double-click start-sanduk.cmd to open the app.
if not defined SETUP_NO_PAUSE pause
exit /b 0
:failed
echo.
echo Setup did not finish. Check your internet connection and run setup.cmd again.
if not defined SETUP_NO_PAUSE pause
exit /b 1
