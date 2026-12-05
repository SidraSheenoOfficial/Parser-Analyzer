$pythonPath = "$env:LOCALAPPDATA\Python\bin\python.exe"
if (Test-Path $pythonPath) {
    & $pythonPath app.py
} else {
    python app.py
}
