@echo off
title Musicfy Permanent Cloudflare Tunnel (musicfyapp.live)
cd /d "%~dp0"

echo ===================================================
echo   Starting Musicfy Cloudflare Tunnel
echo   Domain: musicfyapp.live
echo ===================================================

:loop
cloudflared.exe tunnel run --token eyJhIjoiODQyMjgwZjFmMThjNWU2YjBjOGYyMzJkNDY4ZjBkNDciLCJ0IjoiYTAwOThmZGMtZWNjMi00ZGI2LTg2YTUtODllZmMyNGYxODJhIiwicyI6Ill6TTJNamhtTmpZdE1qZ3lNUzAwTVRKbExXRTNabU10T1dabVpUVTVNMlUwWm1VMSJ9
echo [%time%] Tunnel disconnected. Reconnecting in 5 seconds...
timeout /t 5 /nobreak >nul
goto loop
