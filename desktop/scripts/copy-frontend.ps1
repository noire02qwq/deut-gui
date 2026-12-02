# 构建共享前端并拷贝到 desktop/frontend/dist（注入桌面端 API 基址）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$front = Join-Path $root 'frontend'
$dist = Join-Path $front 'dist'
$target = Join-Path $root 'desktop\frontend\dist'

if (-not (Test-Path (Join-Path $dist 'index.html'))) {
    Write-Host 'building shared frontend...'
    Push-Location $front
    npm run build
    Pop-Location
}

New-Item -ItemType Directory -Force -Path $target | Out-Null
Remove-Item (Join-Path $target '*') -Recurse -Force -ErrorAction SilentlyContinue
Copy-Item (Join-Path $dist '*') $target -Recurse -Force

# 桌面模式：API 默认指向本机后端（可在应用设置里改）
$index = Join-Path $target 'index.html'
$html = Get-Content $index -Raw
if ($html -notmatch '__DUET_API_BASE__') {
    $html = $html -replace '<head>', "<head>`n    <script>window.__DUET_API_BASE__='http://localhost:8010';</script>"
    [System.IO.File]::WriteAllText($index, $html, [System.Text.UTF8Encoding]::new($false))
}
Write-Host "frontend dist ready: $target"
