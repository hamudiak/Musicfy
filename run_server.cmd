@echo off
chcp 65001 >nul
title Musicfy Streaming Server & Cloudflare Tunnel
color 0B

echo.
echo ======================================================================
echo                     🎵  MUSICFY LOCAL & CLOUD SERVER  🎵
echo        Local Engine: http://localhost:3000
echo        Public Tunnel: https://musicfyapp.live
echo ======================================================================
echo.

set "PROJECT_DIR=C:\Users\justi\.gemini\antigravity\scratch\Musicfy"

:: 1. Verify and Navigate to Project Directory
if not exist "%PROJECT_DIR%" (
    echo [ERROR] Project folder not found at:
    echo         %PROJECT_DIR%
    echo.
    pause
    exit /b 1
)

cd /d "%PROJECT_DIR%"

:: 2. Locate Node.js
where node >nul 2>&1
if %errorlevel% equ 0 (
    set "NODE_CMD=node"
) else if exist "C:\Program Files\nodejs\node.exe" (
    set "NODE_CMD=C:\Program Files\nodejs\node.exe"
) else if exist "%LocalAppData%\Programs\node\node.exe" (
    set "NODE_CMD=%LocalAppData%\Programs\node\node.exe"
) else (
    echo [ERROR] Node.js was not detected on this system.
    echo Please install Node.js from https://nodejs.org/ and try again.
    echo.
    pause
    exit /b 1
)

:: 3. Check and Start Cloudflare Tunnel (musicfyapp.live)
tasklist /fi "imagename eq cloudflared.exe" 2>nul | findstr /i "cloudflared.exe" >nul 2>&1
if %errorlevel% equ 0 (
    echo [*] Cloudflare Tunnel is already RUNNING (https://musicfyapp.live).
) else (
    if exist "%PROJECT_DIR%\cloudflared.exe" (
        echo [*] Launching Cloudflare Tunnel (musicfyapp.live)...
        start "Musicfy Cloudflare Tunnel" /min "%PROJECT_DIR%\start_tunnel.bat"
        timeout /t 2 /nobreak >nul
    ) else (
        echo [WARNING] cloudflared.exe not found in %PROJECT_DIR%. Tunnel not started.
    )
)

:: 4. Check if Port 3000 is already running
netstat -ano | findstr :3000 | findstr LISTENING >nul 2>&1
if %errorlevel% equ 0 (
    echo [INFO] Port 3000 is already ACTIVE and serving requests!
    echo.
    echo   [1] Open Musicfy in Browser (http://localhost:3000)
    echo   [2] Open Public Site (https://musicfyapp.live)
    echo   [3] Restart Server (terminate existing process and relaunch)
    echo   [4] Exit
    echo.
    set "CHOICE=1"
    set /p "CHOICE=Select an option [1/2/3/4, default=1]: "
    if "%CHOICE%"=="2" (
        start https://musicfyapp.live
        exit /b 0
    )
    if "%CHOICE%"=="3" (
        echo.
        echo Terminating existing process on port 3000...
        for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
        timeout /t 1 /nobreak >nul
        goto start_server
    )
    if "%CHOICE%"=="4" (
        exit /b 0
    )
    echo Opening browser to http://localhost:3000 ...
    start http://localhost:3000
    exit /b 0
)

:start_server
:: 5. Start Server
echo [*] Working Directory : %PROJECT_DIR%
echo [*] Local URL         : http://localhost:3000
echo [*] Public URL        : https://musicfyapp.live
echo [*] Launching Node.js engine...
echo.

:: Automatically open browser once server starts
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"

"%NODE_CMD%" server.js

if %errorlevel% neq 0 (
    echo.
    echo [!] Server stopped with exit code %errorlevel%
    pause
)
