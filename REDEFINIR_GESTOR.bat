@echo off
chcp 65001 >nul
title Redefinir acesso do Gestor
cd /d "%~dp0"

if not exist ".env" (
  echo ERRO: arquivo .env não encontrado.
  echo Execute primeiro CONFIGURAR.bat.
  pause
  exit /b 1
)

echo Confira GESTOR_NAME, GESTOR_EMAIL e GESTOR_PASSWORD no arquivo .env.
start /wait notepad ".env"
node reset-manager.js
echo.
pause
