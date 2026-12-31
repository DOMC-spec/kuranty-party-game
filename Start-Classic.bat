@echo off
powershell.exe -NoProfile -File "%~dp0Start-Local.ps1" -Classic
if errorlevel 1 pause
