@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$runtime = (Get-Command node.exe -ErrorAction SilentlyContinue).Source; if (!$runtime) { $pkg = Get-AppxPackage -Name OpenAI.CodexPrimaryRuntime* | Sort-Object Version -Descending | Select-Object -First 1; if ($pkg) { $runtime = Join-Path $pkg.InstallLocation 'dependencies\node\bin\node.exe' } }; if (!$runtime -or !(Test-Path -LiteralPath $runtime)) { Write-Host 'Install Node.js 24 or newer to host Faster.'; exit 1 }; & $runtime server.mjs --lan"
pause
