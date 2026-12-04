@echo off
rem Builds Pandora: installs what it needs the first time, runs the tests,
rem then puts "Pandora Setup <version>.exe" and the portable exe in dist\
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js is needed. Get the LTS from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules (
  echo Installing dependencies, first time only...
  call npm install || (pause & exit /b 1)
)
call npm test || (echo Tests failed - nothing was built. & pause & exit /b 1)
call npm run dist || (pause & exit /b 1)
echo.
echo Done. Your installer is in the dist folder.
start "" "%~dp0dist"
pause
