@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 18+ first. & pause & exit /b 1)
echo Open http://127.0.0.1:8765 in a browser. Close this window to stop.
node server.mjs
pause
