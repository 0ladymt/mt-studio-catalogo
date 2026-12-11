$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$runtime = Join-Path $root ".local-runtime"
New-Item -ItemType Directory -Force $runtime | Out-Null
Set-Location $root
function Test-Port($port) { return (Test-NetConnection -ComputerName 127.0.0.1 -Port $port -InformationLevel Quiet -WarningAction SilentlyContinue) }
function Load-EnvFile($path) { if (Test-Path $path) { Get-Content $path | ForEach-Object { if ($_ -match '^\s*([^#][^=]*)=(.*)$') { Set-Item ("Env:" + $matches[1].Trim()) ($matches[2].Trim().Trim('"')) } } } }
Write-Host "MT STUDIO - inicializacao local" -ForegroundColor Magenta
try { docker info --format '{{.ServerVersion}}' *> $null; Write-Host "Docker: disponivel" -ForegroundColor Green } catch { Write-Warning "Docker nao respondeu nesta sessao. O Supabase sera preservado; verifique o Docker Desktop se as portas locais nao estiverem ativas." }
if (-not (Test-Port 54321)) { Write-Host "Supabase local nao esta ativo. Iniciando sem reset..." -ForegroundColor Yellow; $supabase = Join-Path $root "node_modules\@supabase\cli-windows-x64\bin\supabase.exe"; if (-not (Test-Path $supabase)) { $supabase = "supabase" }; & $supabase start }
if (-not (Test-Port 54321)) { throw "Supabase local nao respondeu na porta 54321." }
Write-Host "Supabase local: disponivel" -ForegroundColor Green
Load-EnvFile (Join-Path $root ".env.local"); Load-EnvFile (Join-Path $root ".env.supabase.local")
$env:SUPABASE_URL = "http://127.0.0.1:54321"; $env:PORT = "8787"; $env:BUILD_ID = "mt-local-" + (Get-FileHash (Join-Path $root "apps/api/src/app.ts") -Algorithm SHA256).Hash.Substring(0,12); $env:PAYMENT_PROVIDER = "mock"; $env:EMAIL_PROVIDER = "mock"; if ($env:R2_ENDPOINT -and $env:R2_BUCKET -and $env:R2_ACCESS_KEY_ID -and $env:R2_SECRET_ACCESS_KEY) { $env:STORAGE_PROVIDER = "r2" } elseif (-not $env:STORAGE_PROVIDER) { $env:STORAGE_PROVIDER = "disabled" }
$bffBuild = $null; try { $bffBuild = ((Invoke-RestMethod "http://127.0.0.1:8787/api/health" -TimeoutSec 2).buildId) } catch {}
if ((Test-Port 8787) -and $bffBuild -ne $env:BUILD_ID) { Write-Warning "BFF antigo detectado; encerrando somente o processo que ocupa a porta 8787."; $owner = (Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue).OwningProcess; if ($owner) { Stop-Process -Id $owner -Force -ErrorAction SilentlyContinue }; for($i=0;$i -lt 20 -and (Test-Port 8787);$i++){Start-Sleep -Milliseconds 250} }
if ((Test-Port 8787) -and $bffBuild -ne $env:BUILD_ID) { throw "A porta 8787 continua ocupada por um BFF antigo; encerre somente esse processo e execute novamente." }
if (-not (Test-Port 8787)) { Write-Host "Iniciando BFF na porta 8787..." -ForegroundColor Cyan; $p=Start-Process powershell.exe -ArgumentList @("-NoProfile","-Command","npm.cmd run start:api") -WorkingDirectory $root -RedirectStandardOutput (Join-Path $runtime "bff.log") -RedirectStandardError (Join-Path $runtime "bff.err.log") -PassThru -WindowStyle Hidden; Set-Content (Join-Path $runtime "bff.pid") $p.Id } else { Write-Host "BFF atualizado ja esta ativo na porta 8787." -ForegroundColor Green }
if (-not (Test-Port 4173)) { if (-not (Test-Path (Join-Path $root "dist\index.html"))) { npm.cmd run build:public }; Write-Host "Iniciando frontend estatico na porta 4173..." -ForegroundColor Cyan; $p=Start-Process node.exe -ArgumentList @("scripts/local-static-server.mjs") -WorkingDirectory $root -RedirectStandardOutput (Join-Path $runtime "frontend.log") -RedirectStandardError (Join-Path $runtime "frontend.err.log") -PassThru -WindowStyle Hidden; Set-Content (Join-Path $runtime "frontend.pid") $p.Id } else { Write-Host "Frontend ja esta ativo na porta 4173." -ForegroundColor Green }
for ($i=0; $i -lt 30; $i++) { try { if ((Invoke-WebRequest "http://127.0.0.1:8787/api/health" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) { break } } catch {}; Start-Sleep -Seconds 1 }
if (-not (Test-Port 8787)) { throw "BFF nao respondeu na porta 8787. Consulte .local-runtime\bff.err.log." }
if (-not (Test-Port 4173)) { throw "Frontend nao respondeu na porta 4173. Consulte .local-runtime\frontend.err.log." }
Write-Host "Healthcheck BFF: HTTP 200" -ForegroundColor Green; Write-Host "Frontend: HTTP 200 em http://127.0.0.1:4173/" -ForegroundColor Green; Start-Process "http://127.0.0.1:4173/#admin"
