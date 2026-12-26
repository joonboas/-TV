@echo off
chcp 65001 >nul
title 云视聚合 - Windows .exe 一键打包工具
echo 正在检查环境并准备打包 云视聚合 为 Windows .exe...
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 20 LTS 或更高版本。
  pause
  exit /b 1
)
call npm install
call npm run build
npx electron-builder --win --x64
echo 打包完成，请在 release 目录查看生成的 .exe 文件。
pause
