@echo off
chcp 65001 >nul
cd /d "%~dp0"

if "%PORT%"=="" set "PORT=3000"
if "%LEAFTECH_DATA_DIR%"=="" set "LEAFTECH_DATA_DIR=%~dp0data"

if not exist "%LEAFTECH_DATA_DIR%" mkdir "%LEAFTECH_DATA_DIR%"

where node >nul 2>nul
if errorlevel 1 (
  echo 未检测到 Node.js，请先安装 Node.js 18 或更高版本。
  pause
  exit /b 1
)

echo 叶子科技官网启动中...
echo 访问地址: http://localhost:%PORT%
echo 数据目录: %LEAFTECH_DATA_DIR%
echo.
node server/index.js
pause
