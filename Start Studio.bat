@echo off
title Video Studio
cd /d "%~dp0"
node studio\update.mjs
echo.
echo Starting Video Studio. Keep this window open while you work; close it to stop.
node studio\ui\server.mjs --open
echo.
pause
