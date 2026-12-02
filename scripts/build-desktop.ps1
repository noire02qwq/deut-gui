# 构建 Wails 桌面壳（含前端构建与产物拷贝）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$desktop = Join-Path $root 'desktop'

Push-Location $desktop
try {
    # 前端产物（已构建则跳过）
    powershell -ExecutionPolicy Bypass -File (Join-Path $desktop 'scripts\copy-frontend.ps1')

    $wails = Get-Command wails -ErrorAction SilentlyContinue
    if (-not $wails) {
        Write-Host 'installing wails CLI...'
        go install github.com/wailsapp/wails/v2/cmd/wails@latest
        $env:Path += ";$(Join-Path $env:USERPROFILE 'go\bin')"
    }

    $makensis = Get-Command makensis -ErrorAction SilentlyContinue
    if ($makensis) {
        Write-Host 'building with NSIS installer (install-path selection)...'
        wails build -nsis
    } else {
        Write-Host 'makensis not found -> plain exe build (install dir selection in-app).'
        Write-Host 'install NSIS (winget install NSIS.NSIS) and rerun for a Setup.exe.'
        wails build
    }
    Write-Host "done: $(Join-Path $desktop 'build\bin')"
}
finally {
    Pop-Location
}
