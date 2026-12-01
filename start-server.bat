@echo off
rem ============================================================
rem  start-server.bat - lokalnyy server dlya prosmotra sayta
rem  Dvoynoy shchelchok po faylu -> otkroetsya brauzer.
rem  Nichego ustanavlivat ne nuzhno: ispolzuetsya PowerShell Windows.
rem  Drugoy port:  start-server.bat 8081
rem ============================================================
setlocal
chcp 65001 >nul 2>nul

set "PORT=%~1"
if "%PORT%"=="" set "PORT=8080"

where powershell >nul 2>nul
if errorlevel 1 (
  echo.
  echo  PowerShell not found. Open index.html directly in a browser.
  echo.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Port %PORT% -Open
if errorlevel 1 pause
endlocal
