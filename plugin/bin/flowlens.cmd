@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo flowlens needs Node.js 18 or newer. Install it from https://nodejs.org, then try again. 1>&2
  exit /b 1
)
node "%~dp0..\lib\flowlens.mjs" %*
