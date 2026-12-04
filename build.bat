@echo off
rem Builds Pandora: installs what it needs the first time, runs the tests,
rem then puts "Pandora Setup <version>.exe" and the portable exe in dist\
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js is needed. Get the LTS from https://nodejs.org and run this again. & pause & exit /b 1)
rem Install when anything is missing, not only the first time: a stopped or
rem older install leaves node_modules behind without every package in it.
call npm ls --depth=0 >nul 2>nul || (
  echo Installing dependencies...
  call npm install || (pause & exit /b 1)
)
call npm test || (echo Tests failed - nothing was built. & pause & exit /b 1)
call npm run dist || (pause & exit /b 1)
echo.
echo Done. Your installer is in the dist folder.
start "" "%~dp0dist"
pause
