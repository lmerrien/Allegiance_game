@echo off
setlocal
REM Verifie le branchement Supabase. Double-clic ou: scripts\check-supabase.bat
cd /d "%~dp0.."
set "SUPABASE_URL=https://ryreqsnuizndzfqbnahh.supabase.co"
if "%SUPABASE_SERVICE_KEY%"=="" set /p SUPABASE_SERVICE_KEY=Colle ta cle secrete Supabase (sb_secret_...) puis appuie sur Entree: 
node scripts\check-supabase.js
echo.
pause
