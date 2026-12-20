@echo off
chcp 65001 >nul
cd /d "%~dp0.."
set "NODE_EXE=node.exe"
where node.exe >nul 2>&1
if errorlevel 1 (
  if exist "%ProgramFiles%\Microsoft Visual Studio\18\Community\MSBuild\Microsoft\VisualStudio\NodeJs\node.exe" (
    set "NODE_EXE=%ProgramFiles%\Microsoft Visual Studio\18\Community\MSBuild\Microsoft\VisualStudio\NodeJs\node.exe"
  ) else (
    echo 请安装 Node.js 22.13 或以上版本。
    pause
    exit /b 1
  )
)
"%NODE_EXE%" --test --test-reporter=tap tests/design.test.js tests/service.test.js tests/page-flow.test.js tests/community.test.js tests/community-pages.test.js tests/challenge-education.test.js tests/mockup.test.js tests/offline-materials.test.js
pause
