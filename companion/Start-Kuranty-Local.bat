@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24+ first. & pause & exit /b 1)
set "KURANTY_GAME_MODE=local"
echo Local mode: http://127.0.0.1:8765 . Close this window to stop.
node server.mjs
pause
