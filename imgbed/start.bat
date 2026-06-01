@echo off
:: ImgBed 图床服务启动脚本
cd /d "%~dp0"
echo ==========================================
echo   ImgBed 图床服务
echo ==========================================
echo.

:: 默认端口
if not defined IMGBED_PORT set IMGBED_PORT=3001

:: 解析参数
:parse
if "%~1"=="" goto run
if "%~1"=="--port" (
  set IMGBED_PORT=%~2
  shift & shift
  goto parse
)
if "%~1"=="--key" (
  set IMGBED_API_KEY=%~2
  shift & shift
  goto parse
)
echo 未知参数: %~1
exit /b 1

:run
echo 端口: %IMGBED_PORT%
echo.
node server\index.js
pause
