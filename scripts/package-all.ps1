# Package-all: desktop exe + stack sources + docker images + models placeholder
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist\duet-gui-bundle'

Write-Host "assemble bundle -> $dist"
Remove-Item -Recurse -Force $dist -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $dist | Out-Null

# 1. stack files and sources
foreach ($item in @('docker-compose.yml','docker-compose.gpu.yml','.env.example','README.md','frontend','backend','inference','vendor')) {
    $src = Join-Path $root $item
    if (Test-Path $src) {
        Copy-Item $src (Join-Path $dist $item) -Recurse -Force
    }
}
Remove-Item -Recurse -Force (Join-Path $dist 'frontend\node_modules') -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force (Join-Path $dist 'frontend\dist') -ErrorAction SilentlyContinue

# 2. models placeholder
$modelDir = Join-Path $dist 'models\DuET'
New-Item -ItemType Directory -Force -Path $modelDir | Out-Null
@'
Put the two files from Hugging Face Wayne42/DuET here:
  config.json
  model.safetensors
See README "Model weights" section (hf-mirror.com domain works too).
'@ | Set-Content (Join-Path $modelDir 'PUT-WEIGHTS-HERE.txt') -Encoding UTF8

# 3. docker images offline bundle
$images = @('duet-gui-frontend:latest','duet-gui-backend:latest','duet-gui-inference:latest')
$imgDir = Join-Path $dist 'images'
New-Item -ItemType Directory -Force -Path $imgDir | Out-Null
Write-Host 'exporting docker images (this can take a while)...'
docker save -o (Join-Path $imgDir 'duet-gui-images.tar') @images
if ($?) {
    tar -czf (Join-Path $imgDir 'duet-gui-images.tar.gz') -C $imgDir duet-gui-images.tar
    Remove-Item (Join-Path $imgDir 'duet-gui-images.tar') -Force
    Write-Host 'images exported.'
} else {
    Write-Warning 'docker save failed - target machine will need to build images instead.'
}

# 4. desktop exe
$exe = Join-Path $root 'desktop\build\bin\DuET-GUI.exe'
if (Test-Path $exe) {
    Copy-Item $exe (Join-Path $dist 'DuET-GUI.exe') -Force
} else {
    Write-Warning 'desktop exe not built yet - run scripts\build-desktop.ps1 first.'
}

@'
DuET Transcription Workbench - bundle
====================================
1. Install Docker Desktop (WSL2)
2. If images are bundled: docker load -i images\duet-gui-images.tar.gz
3. Put model weights (config.json + model.safetensors) into models\DuET\
4. Run DuET-GUI.exe, choose the install path, click "start stack"
   (or simply: docker compose up -d --build)
5. Open http://localhost:3000
'@ | Set-Content (Join-Path $dist 'README.txt') -Encoding UTF8

Write-Host "bundle ready: $dist"
