@echo off
chcp 65001 >nul
title Teste do MongoDB
echo ==========================================================
echo              TESTE DO SERVIDOR MONGODB
echo ==========================================================
echo.
sc query MongoDB
echo.
powershell -NoProfile -Command "$r=Test-NetConnection 127.0.0.1 -Port 27017 -WarningAction SilentlyContinue; if($r.TcpTestSucceeded){Write-Host 'MongoDB respondendo na porta 27017.' -ForegroundColor Green}else{Write-Host 'MongoDB NÃO respondeu na porta 27017.' -ForegroundColor Red}"
echo.
pause
