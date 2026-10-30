@echo off
:: Check for admin rights and self-elevate
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Requesting Administrator privileges to install Cloudflare service...
    powershell -Command "Start-Process cmd -ArgumentList '/c \"\"%~dp0install_service.bat\"\"' -Verb RunAs"
    exit /b
)

cd /d "%~dp0"
echo ============================================================
echo   Installing Musicfy Cloudflare Tunnel as Windows Service
echo ============================================================
echo.

cloudflared.exe service install eyJhIjoiODQyMjgwZjFmMThjNWU2YjBjOGYyMzJkNDY4ZjBkNDciLCJ0IjoiYTAwOThmZGMtZWNjMi00ZGI2LTg2YTUtODllZmMyNGYxODJhIiwicyI6Ill6TTJNamhtTmpZdE1qZ3lNUzAwTVRKbExXRTNabU10T1dabVpUVTVNMlUwWm1VMSJ9

echo.
sc start cloudflared >nul 2>&1
echo Done! The tunnel is now registered as a Windows Service and will run automatically.
pause
