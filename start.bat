@echo off
cd /d "%~dp0"
if not exist node_modules call npm ci --omit=dev --ignore-scripts
node server.js
pause
