@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 first. & pause & exit /b 1)
if not exist node_modules\.bin\esbuild.cmd (
 call npm ci
 if errorlevel 1 goto fail
)
if not exist public\app.js (
 call npm run build
 if errorlevel 1 goto fail
)
if /i "%~1"=="lab" (
 node launch.js --lab
) else (
 node launch.js
)
if not errorlevel 1 exit /b 0
:fail
echo Could not start SentinelX. Check the error above.
pause
exit /b 1
