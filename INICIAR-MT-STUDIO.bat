@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-mt-studio.ps1"
if errorlevel 1 (echo. & echo Falha ao iniciar o ambiente. Consulte .local-runtime\*.err.log & pause)
endlocal
