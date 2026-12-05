@echo off
rem Publishes a Pandora update: builds the installer and uploads it, with
rem latest.yml and release-notes.md, to a DRAFT GitHub release. Check it on
rem GitHub, then press "Publish release" so installed copies can see it.
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js is needed. Get the LTS from https://nodejs.org and run this again. & pause & exit /b 1)
if "%GH_TOKEN%"=="" set /p GH_TOKEN=Paste a GitHub token that can write to the pandora repository: 
if "%GH_TOKEN%"=="" (echo No token, nothing was published. & pause & exit /b 1)
call npm ls --depth=0 >nul 2>nul || (
  echo Installing dependencies...
  call npm install || (pause & exit /b 1)
)
call npm test || (echo Tests failed - nothing was published. & pause & exit /b 1)
call npm run release || (pause & exit /b 1)
echo.
echo Done. Open https://github.com/himangbhardwaj0101/pandora/releases, check the draft, then press Publish release.
start "" "https://github.com/himangbhardwaj0101/pandora/releases"
pause
