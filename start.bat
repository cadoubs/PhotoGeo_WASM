@echo off
cd /d "%~dp0"
cls
echo ========================================
echo   PhotoGeo WASM - Starting Server...
echo ========================================
echo.
echo Server will start on port 8080
echo.
echo Open your browser and go to:
echo.
echo   [1] Annotator (Full Interface)
echo       http://localhost:8081/annotator.html
echo.
echo   [2] Optimizer (File Processing)
echo       http://localhost:8081/index.html
echo.
echo ========================================
echo.
echo Press Ctrl+C to stop the server
echo.
echo ========================================
echo.

python -m http.server 8081

if errorlevel 1 (
    echo.
    echo ERROR: Python not found!
    echo Please install Python from https://www.python.org/downloads/
    echo.
    pause
)
