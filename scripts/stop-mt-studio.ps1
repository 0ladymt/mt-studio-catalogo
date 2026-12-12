$ErrorActionPreference = "SilentlyContinue"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path); $runtime = Join-Path $root ".local-runtime"
function Stop-Tree($id) { Get-CimInstance Win32_Process -Filter "ParentProcessId=$id" | ForEach-Object { Stop-Tree $_.ProcessId; Stop-Process -Id $_.ProcessId -Force }; Stop-Process -Id $id -Force }
foreach ($name in @("bff.pid","frontend.pid")) { $path=Join-Path $runtime $name; if(Test-Path $path){$id=[int](Get-Content $path); if(Get-Process -Id $id -ErrorAction SilentlyContinue){Stop-Tree $id}; Remove-Item $path -Force} }
Write-Host "Somente os processos registrados pelo inicializador foram encerrados. Supabase, containers e volumes foram preservados." -ForegroundColor Green
