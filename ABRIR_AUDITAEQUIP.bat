@echo off
chcp 65001 >nul
title Abrir AuditaEquip
cd /d "%~dp0"

if not exist ".env" (
  echo O sistema ainda não foi configurado.
  echo Execute primeiro o arquivo CONFIGURAR.bat.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Os componentes ainda não foram instalados.
  echo Execute primeiro o arquivo CONFIGURAR.bat.
  pause
  exit /b 1
)

sc query MongoDB >nul 2>&1
if not errorlevel 1 net start MongoDB >nul 2>&1

start "Servidor AuditaEquip" cmd /k "cd /d ""%~dp0"" && npm start"
timeout /t 4 /nobreak >nul
start "" "http://localhost:3000"
