@echo off
chcp 65001 >nul
title Redefinir administrador do AuditaEquip
cd /d "%~dp0"

if not exist ".env" (
  echo Arquivo .env não encontrado. Execute CONFIGURAR.bat primeiro.
  pause
  exit /b 1
)

echo O sistema usará ADMIN_EMAIL e ADMIN_PASSWORD do arquivo .env.
echo Edite esses campos se desejar definir novos dados de acesso.
start /wait notepad ".env"
node reset-admin.js
echo.
pause
