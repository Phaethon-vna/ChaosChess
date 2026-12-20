@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
set PY=python
%PY% --version >nul 2>&1 || set PY=py
%PY% -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>&1 || goto nopython
start "" http://localhost:8000
%PY% server.py
pause
exit /b

:nopython
echo.
echo  May nay chua co Python 3.11 tro len.
echo  Trang tai Python se mo ra. Khi cai nho tick "Add python.exe to PATH",
echo  cai xong thi bam dup start.bat lan nua.
echo.
start "" https://www.python.org/downloads/
pause
