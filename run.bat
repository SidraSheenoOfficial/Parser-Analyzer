@echo off
set "PYTHON_EXE=%LOCALAPPDATA%\Python\bin\python.exe"

if exist "%PYTHON_EXE%" (
    "%PYTHON_EXE%" app.py
) else (
    python app.py
)
pause
