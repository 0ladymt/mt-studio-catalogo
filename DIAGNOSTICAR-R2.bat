@echo off
setlocal
cd /d "%~dp0"
echo Diagnostico somente leitura da capa R2...
call npm.cmd run build:api >nul
node scripts\diagnose-r2-media.mjs
if errorlevel 1 echo Diagnostico concluido com bloqueio; nenhum objeto foi alterado.
pause
