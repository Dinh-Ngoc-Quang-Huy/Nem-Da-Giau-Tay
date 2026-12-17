@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PORT=3001
set STATIC_DIR=%~dp0static
if not exist "target\release\ghet-nhau-nem-da.exe" (
  echo Dang bien dich lan dau...
  cargo build --release
)
echo.
echo  =============================================
echo   GHET NHAU NEM DA - http://localhost:3001
echo  =============================================
echo.
"target\release\ghet-nhau-nem-da.exe"
pause
