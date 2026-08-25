@echo off
chcp 65001 >nul
title Configurar AuditaEquip MongoDB
cd /d "%~dp0"

echo ==========================================================
echo     CONFIGURAÇÃO DO AUDITAEQUIP - MONGODB
echo ==========================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERRO: Node.js não foi encontrado.
  echo Instale o Node.js 20 ou superior e execute novamente.
  pause
  exit /b 1
)

sc query MongoDB >nul 2>&1
if errorlevel 1 (
  echo AVISO: O serviço MongoDB não foi encontrado.
  echo Instale o MongoDB Community Server como serviço do Windows.
) else (
  net start MongoDB >nul 2>&1
  echo Serviço MongoDB verificado.
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  powershell -NoProfile -Command "$p='%~dp0.env'; $secret=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N'); (Get-Content -LiteralPath $p) -replace '^JWT_SECRET=.*$', ('JWT_SECRET='+$secret) | Set-Content -LiteralPath $p -Encoding UTF8"
  echo Arquivo .env criado.
)

echo.
echo O arquivo de configuração será aberto.
echo Confira ADMIN_EMAIL e GESTOR_EMAIL.
echo Troque ADMIN_PASSWORD e GESTOR_PASSWORD antes de continuar.
echo Salve e feche o Bloco de Notas.
echo.
start /wait notepad ".env"

echo Instalando os componentes do programa...
call npm install
if errorlevel 1 (
  echo.
  echo ERRO durante o npm install. Verifique a internet e o Node.js.
  pause
  exit /b 1
)

echo.
echo ==========================================================
echo CONFIGURAÇÃO CONCLUÍDA
echo Execute ABRIR_AUDITAEQUIP.bat para iniciar o sistema.
echo ==========================================================
pause
