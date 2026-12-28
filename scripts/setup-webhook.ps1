<#
.SYNOPSIS
  Registers Telegram Webhook (message + callback_query) and /menu commands via Cloudflare Worker /setup.
  Reads WORKER_URL and WEBHOOK_SECRET from the local gitignored .env file.
#>
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $repoRoot ".env"

if (-not (Test-Path $envFile)) {
    throw "Không tìm thấy file .env tại $envFile. Hãy copy .env.example thành .env và điền WORKER_URL, WEBHOOK_SECRET."
}

$vars = @{}
foreach ($line in Get-Content $envFile -Encoding UTF8) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
    $idx = $trimmed.IndexOf("=")
    if ($idx -gt 0) {
        $k = $trimmed.Substring(0, $idx).Trim()
        $v = $trimmed.Substring($idx + 1).Trim().Trim('"').Trim("'")
        $vars[$k] = $v
    }
}

$workerUrl = ($vars["WORKER_URL"] -replace "/+$", "")
$secret = $vars["WEBHOOK_SECRET"]

if (-not $workerUrl -or -not $secret) {
    throw "Thiếu WORKER_URL hoặc WEBHOOK_SECRET trong file .env"
}

Write-Host "Calling $workerUrl/setup ..." -ForegroundColor Cyan
$res = Invoke-RestMethod -Method Post -Uri "$workerUrl/setup" -Headers @{ "X-Setup-Secret" = $secret }
$res | Format-List
