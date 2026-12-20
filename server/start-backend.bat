@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not defined HOST set "HOST=127.0.0.1"
set "NODE_EXE=node.exe"
where node.exe >nul 2>&1
if errorlevel 1 (
  if exist "%ProgramFiles%\Microsoft Visual Studio\18\Community\MSBuild\Microsoft\VisualStudio\NodeJs\node.exe" (
    set "NODE_EXE=%ProgramFiles%\Microsoft Visual Studio\18\Community\MSBuild\Microsoft\VisualStudio\NodeJs\node.exe"
  ) else (
    echo 请安装 Node.js 22.13 或以上版本，然后重新运行。
    pause
    exit /b 1
  )
)
"%NODE_EXE%" server.js
pause
