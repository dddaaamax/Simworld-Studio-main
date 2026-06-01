# SimWorld Studio - Windows PowerShell startup script
# Usage: .\start.ps1 [-Dev] [-NoBuild]

param(
    [switch]$Dev,      # Start frontend dev server (hot reload) instead of serving dist
    [switch]$NoBuild   # Skip frontend build step
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host ""
Write-Host "===========================================" -ForegroundColor Cyan
Write-Host "     SimWorld Studio - Starting Up" -ForegroundColor Cyan
Write-Host "===========================================" -ForegroundColor Cyan
Write-Host ""

# -- Local environment --------------------------------------------------------
foreach ($envFile in @("$ScriptDir\.env.local", "$ScriptDir\.env")) {
    if (Test-Path $envFile) {
        Write-Host "Loading environment from $envFile" -ForegroundColor Yellow
        foreach ($line in Get-Content $envFile) {
            $trimmed = $line.Trim()
            if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
            $parts = $trimmed -split "=", 2
            if ($parts.Count -ne 2) { continue }
            $name = $parts[0].Trim()
            $value = $parts[1].Trim().Trim('"').Trim("'")
            if ($name) {
                [Environment]::SetEnvironmentVariable($name, $value, "Process")
            }
        }
    }
}

# -- Config -------------------------------------------------------------------
$env:PORT              = if ($env:PORT)              { $env:PORT }              else { "3002" }
$env:UCV_PORT          = if ($env:UCV_PORT)          { $env:UCV_PORT }          else { "9002" }
$env:UNREAL_HOST       = if ($env:UNREAL_HOST)       { $env:UNREAL_HOST }       else { "127.0.0.1" }
$env:UNREAL_PORT       = if ($env:UNREAL_PORT)       { $env:UNREAL_PORT }       else { "55559" }
$env:CIRRUS_HTTP_PORT  = if ($env:CIRRUS_HTTP_PORT)  { $env:CIRRUS_HTTP_PORT }  else { "8585" }
$env:CIRRUS_WS_PORT    = if ($env:CIRRUS_WS_PORT)    { $env:CIRRUS_WS_PORT }    else { "8586" }
$env:LOG_LEVEL         = if ($env:LOG_LEVEL)         { $env:LOG_LEVEL }         else { "info" }
$env:NODE_ENV          = if ($Dev)                   { "development" }          else { "production" }

# LLM provider auto-selection to avoid accidental Claude fallback when claude CLI is not installed.
if (-not $env:SIMWORLD_LLM_PROVIDER) {
    if ($env:DASHSCOPE_API_KEY -or $env:QWEN_API_KEY) {
        $env:SIMWORLD_LLM_PROVIDER = "qwen"
    } elseif ($env:DEEPSEEK_API_KEY) {
        $env:SIMWORLD_LLM_PROVIDER = "deepseek"
    } elseif ($env:SIMWORLD_LLM_API_KEY -or $env:LLM_API_KEY -or $env:OPENAI_API_KEY) {
        $env:SIMWORLD_LLM_PROVIDER = "openai"
    } else {
        $env:SIMWORLD_LLM_PROVIDER = "deepseek"
    }
}

if (-not $env:SIMWORLD_LLM_MODEL) {
    $providerLower = [string]$env:SIMWORLD_LLM_PROVIDER
    switch ($providerLower.ToLower()) {
        "deepseek" { $env:SIMWORLD_LLM_MODEL = if ($env:DEEPSEEK_MODEL) { $env:DEEPSEEK_MODEL } else { "deepseek-chat" } }
        "qwen"     { $env:SIMWORLD_LLM_MODEL = if ($env:QWEN_MODEL) { $env:QWEN_MODEL } elseif ($env:DASHSCOPE_MODEL) { $env:DASHSCOPE_MODEL } else { "qwen-plus" } }
        "openai"   { $env:SIMWORLD_LLM_MODEL = if ($env:OPENAI_MODEL) { $env:OPENAI_MODEL } else { "gpt-4o-mini" } }
    }
}

Write-Host "Config:" -ForegroundColor Yellow
Write-Host "  Server port  : $($env:PORT)"
Write-Host "  UnrealCV     : $($env:UCV_PORT)"
Write-Host "  UnrealMCP    : $($env:UNREAL_HOST):$($env:UNREAL_PORT)"
Write-Host "  Cirrus HTTP  : $($env:CIRRUS_HTTP_PORT)"
Write-Host "  Mode         : $($env:NODE_ENV)"
Write-Host "  LLM provider : $($env:SIMWORLD_LLM_PROVIDER)"
Write-Host "  LLM model    : $($env:SIMWORLD_LLM_MODEL)"
function Get-KeyFingerprint([string]$value) {
    if (-not $value) { return "not set" }
    $prefix = if ($value.Length -ge 6) { $value.Substring(0, 6) } else { $value }
    $suffix = if ($value.Length -ge 6) { $value.Substring($value.Length - 6) } else { $value }
    return "len=$($value.Length) $prefix...$suffix"
}
if ($env:DEEPSEEK_API_KEY) {
    Write-Host "  DeepSeek key : $(Get-KeyFingerprint $env:DEEPSEEK_API_KEY)"
}
if ($env:SIMWORLD_LLM_API_KEY) {
    Write-Host "  Generic key  : $(Get-KeyFingerprint $env:SIMWORLD_LLM_API_KEY)"
}
if ($env:SIMWORLD_LLM_PROVIDER -eq "deepseek" -and -not $env:DEEPSEEK_API_KEY -and -not $env:SIMWORLD_LLM_API_KEY) {
    Write-Host "  Warning      : DeepSeek key not set (DEEPSEEK_API_KEY)." -ForegroundColor Yellow
}
if ($env:DEEPSEEK_API_KEY -like "replace_with_*" -or $env:SIMWORLD_LLM_API_KEY -like "replace_with_*") {
    Write-Host "  Warning      : Replace the placeholder API key in .env.local before chatting." -ForegroundColor Yellow
}
if ($env:SIMWORLD_LLM_PROVIDER -eq "qwen" -and -not $env:DASHSCOPE_API_KEY -and -not $env:QWEN_API_KEY -and -not $env:SIMWORLD_LLM_API_KEY) {
    Write-Host "  Warning      : Qwen key not set (DASHSCOPE_API_KEY/QWEN_API_KEY)." -ForegroundColor Yellow
}
if ($env:DASHSCOPE_API_KEY -like "replace_with_*" -or $env:QWEN_API_KEY -like "replace_with_*") {
    Write-Host "  Warning      : Replace the placeholder Qwen key in .env.local before chatting." -ForegroundColor Yellow
}
Write-Host ""

# -- Dependencies -------------------------------------------------------------
if (-not (Test-Path "$ScriptDir\server\node_modules\express")) {
    Write-Host "Installing backend dependencies..." -ForegroundColor Yellow
    Push-Location "$ScriptDir\server"
    & npm install
    if ($LASTEXITCODE -ne 0) { Write-Error "Backend npm install failed"; exit 1 }
    Pop-Location
}

if ($Dev -and -not (Test-Path "$ScriptDir\node_modules\vite")) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Yellow
    Push-Location "$ScriptDir"
    & npm install
    if ($LASTEXITCODE -ne 0) { Write-Error "Frontend npm install failed"; exit 1 }
    Pop-Location
}

# -- Build frontend (unless -Dev or -NoBuild) ---------------------------------
if (-not $Dev -and -not $NoBuild) {
    Write-Host "Building frontend..." -ForegroundColor Yellow
    Push-Location "$ScriptDir"
    & npm run build
    if ($LASTEXITCODE -ne 0) { Write-Error "Frontend build failed"; exit 1 }
    Pop-Location
    Write-Host "Frontend built." -ForegroundColor Green
    Write-Host ""
}

# -- Start backend ------------------------------------------------------------
Write-Host "Starting backend server on :$($env:PORT)..." -ForegroundColor Yellow
$serverJob = Start-Job -ScriptBlock {
    param($serverDir, $envVars)
    foreach ($kv in $envVars.GetEnumerator()) { [System.Environment]::SetEnvironmentVariable($kv.Key, $kv.Value) }
    Set-Location $serverDir
    & node index.js
} -ArgumentList "$ScriptDir\server", @{
    PORT             = $env:PORT
    UCV_PORT         = $env:UCV_PORT
    UNREAL_HOST      = $env:UNREAL_HOST
    UNREAL_PORT      = $env:UNREAL_PORT
    CIRRUS_HTTP_PORT = $env:CIRRUS_HTTP_PORT
    CIRRUS_WS_PORT   = $env:CIRRUS_WS_PORT
    LOG_LEVEL        = $env:LOG_LEVEL
    NODE_ENV         = $env:NODE_ENV
    SIMWORLD_LLM_PROVIDER = $env:SIMWORLD_LLM_PROVIDER
    SIMWORLD_LLM_MODEL    = $env:SIMWORLD_LLM_MODEL
    SIMWORLD_LLM_BASE_URL = $env:SIMWORLD_LLM_BASE_URL
    SIMWORLD_LLM_API_KEY  = $env:SIMWORLD_LLM_API_KEY
    DEEPSEEK_API_KEY      = $env:DEEPSEEK_API_KEY
    DASHSCOPE_API_KEY     = $env:DASHSCOPE_API_KEY
    QWEN_API_KEY          = $env:QWEN_API_KEY
    OPENAI_API_KEY        = $env:OPENAI_API_KEY
}

Write-Host "Waiting for backend health..." -ForegroundColor Yellow
$backendHealthy = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    if ($serverJob.State -ne "Running") {
        Write-Host "Backend exited during startup." -ForegroundColor Red
        $startupErrors = @()
        $startupOut = Receive-Job -Job $serverJob -ErrorAction SilentlyContinue -ErrorVariable +startupErrors
        if ($startupOut) { $startupOut | ForEach-Object { Write-Host "[server] $_" } }
        if ($startupErrors) { $startupErrors | ForEach-Object { Write-Host "[server][err] $($_.ToString())" -ForegroundColor DarkYellow } }
        exit 1
    }
    try {
        $health = Invoke-RestMethod "http://127.0.0.1:$($env:PORT)/api/health" -TimeoutSec 2
        $backendHealthy = $true
        Write-Host "Backend healthy: ueConnected=$($health.ueConnected), mcpConnected=$($health.mcpConnected)" -ForegroundColor Green
        break
    } catch {
        $probeErrors = @()
        $out = Receive-Job -Job $serverJob -ErrorAction SilentlyContinue -ErrorVariable +probeErrors
        if ($out) { $out | ForEach-Object { Write-Host "[server] $_" } }
        if ($probeErrors) { $probeErrors | ForEach-Object { Write-Host "[server][err] $($_.ToString())" -ForegroundColor DarkYellow } }
    }
}
if (-not $backendHealthy) {
    Write-Host "Backend did not become healthy on port $($env:PORT)." -ForegroundColor Red
    $finalErrors = @()
    $finalOut = Receive-Job -Job $serverJob -ErrorAction SilentlyContinue -ErrorVariable +finalErrors
    if ($finalOut) { $finalOut | ForEach-Object { Write-Host "[server] $_" } }
    if ($finalErrors) { $finalErrors | ForEach-Object { Write-Host "[server][err] $($_.ToString())" -ForegroundColor DarkYellow } }
    exit 1
}

# -- Start frontend dev server (if -Dev) --------------------------------------
$frontendJob = $null
if ($Dev) {
    Write-Host "Starting frontend dev server..." -ForegroundColor Yellow
    $frontendJob = Start-Job -ScriptBlock {
        param($webDir)
        Set-Location $webDir
        & npm run dev
    } -ArgumentList $ScriptDir
    Start-Sleep -Seconds 3
}

Write-Host ""
Write-Host "===========================================" -ForegroundColor Green
Write-Host "  SimWorld Studio is running!" -ForegroundColor Green
Write-Host "===========================================" -ForegroundColor Green
$url = if ($Dev) { "http://localhost:5173" } else { "http://localhost:$($env:PORT)" }
Write-Host "  Open: $url" -ForegroundColor Green
Write-Host "===========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Press Ctrl+C to stop all services." -ForegroundColor Gray
Write-Host ""

# -- Wait and stream logs -----------------------------------------------------
try {
    while ($true) {
        $serverErrors = @()
        $out = Receive-Job -Job $serverJob -ErrorAction SilentlyContinue -ErrorVariable +serverErrors
        if ($out) {
            foreach ($line in @($out)) {
                Write-Host "[server] $line"
            }
        }
        if ($serverErrors) {
            foreach ($err in $serverErrors) {
                Write-Host "[server][err] $($err.ToString())" -ForegroundColor DarkYellow
            }
        }

        if ($frontendJob) {
            $frontendErrors = @()
            $fout = Receive-Job -Job $frontendJob -ErrorAction SilentlyContinue -ErrorVariable +frontendErrors
            if ($fout) {
                foreach ($line in @($fout)) {
                    Write-Host "[frontend] $line"
                }
            }
            if ($frontendErrors) {
                foreach ($err in $frontendErrors) {
                    Write-Host "[frontend][err] $($err.ToString())" -ForegroundColor DarkYellow
                }
            }
        }

        Start-Sleep -Milliseconds 500
    }
} finally {
    Write-Host "`nStopping services..." -ForegroundColor Yellow
    if ($serverJob)   { Stop-Job $serverJob;   Remove-Job $serverJob }
    if ($frontendJob) { Stop-Job $frontendJob; Remove-Job $frontendJob }
    Write-Host "Stopped." -ForegroundColor Green
}
