$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not $env:PORT) {
  $env:PORT = "3000"
}

if (-not $env:LEAFTECH_DATA_DIR) {
  $env:LEAFTECH_DATA_DIR = Join-Path $PSScriptRoot "data"
}

New-Item -ItemType Directory -Force -Path $env:LEAFTECH_DATA_DIR | Out-Null

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "未检测到 Node.js，请先安装 Node.js 18 或更高版本。"
}

Write-Host "叶子科技官网启动中..."
Write-Host "访问地址: http://localhost:$env:PORT"
Write-Host "数据目录: $env:LEAFTECH_DATA_DIR"
Write-Host ""

node server/index.js
