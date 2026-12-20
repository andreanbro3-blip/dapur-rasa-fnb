@echo off
title Dapur Rasa - F^&B Management System
cd /d "%~dp0"
echo Menjalankan Dapur Rasa F^&B Management System...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3001"
"C:\Program Files\nodejs\node.exe" server/index.mjs
pause
