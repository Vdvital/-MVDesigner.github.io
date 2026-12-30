@echo off
title Instalador - MV Catalogo
echo.
echo   ===============================================
echo     MV Catalogo - instalando no computador...
echo   ===============================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $u='https://mvcatalogo.com.br/catalogo/index.html?app=1'; $d=Join-Path $env:LOCALAPPDATA 'MVCatalogo'; New-Item -ItemType Directory -Force -Path $d | Out-Null; $ico=Join-Path $d 'mv-catalogo.ico'; try { [Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest -UseBasicParsing -Uri 'https://mvcatalogo.com.br/catalogo/app/mv-catalogo.ico' -OutFile $ico } catch { }; $list=@((Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'), (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'), (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe'), (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'), (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')); $b=$list | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1; if (-not $b) { Write-Host '  Nao encontrei o Google Chrome nem o Microsoft Edge neste computador.'; Write-Host '  Instale um deles e rode este instalador de novo.'; exit 1 }; $w=New-Object -ComObject WScript.Shell; $pastas=@([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')); foreach ($p in $pastas) { $s=$w.CreateShortcut((Join-Path $p 'MV Catalogo.lnk')); $s.TargetPath=$b; $s.Arguments='--app=' + $u; $s.WorkingDirectory=$d; $s.Description='MV Catalogo - catalogo online'; if (Test-Path $ico) { $s.IconLocation=$ico + ',0' }; $s.Save() }; Write-Host '  Pronto! O atalho MV Catalogo foi criado na Area de Trabalho e no Menu Iniciar.'; Start-Process -FilePath $b -ArgumentList ('--app=' + $u)"
echo.
if errorlevel 1 (
  echo   A instalacao nao foi concluida. Veja a mensagem acima.
) else (
  echo   O sistema abre numa janela propria, direto na tela de login.
  echo   Para desinstalar, apague o atalho "MV Catalogo" da Area de Trabalho.
)
echo.
pause
