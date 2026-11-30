@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js，请先安装 Node.js 22 LTS。
  pause
  exit /b 1
)
if not exist "node_modules\electron\dist\electron.exe" call npm install
if errorlevel 1 (
  echo 依赖安装失败。
  pause
  exit /b 1
)
call npm run dist:win
echo.
echo 打包完成后请查看 release 目录。
pause
