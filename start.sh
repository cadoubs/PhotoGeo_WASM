#!/bin/bash

cd "$(dirname "$0")"

PORT=${PORT:-8081}

clear
echo "========================================"
echo "  PhotoGeo WASM - Starting Server..."
echo "========================================"
echo ""
echo "Server will start on port ${PORT}"
echo ""
echo "Open your browser and go to:"
echo ""
echo "  [1] Annotator (Full Interface)"
echo "      http://localhost:${PORT}/annotator.html"
echo ""
echo "  [2] Optimizer (File Processing)"
echo "      http://localhost:${PORT}/index.html"
echo ""
echo "========================================"
echo ""
echo "Press Ctrl+C to stop the server"
echo ""
echo "========================================"
echo ""

# Choose python3 or python
if command -v python3 &> /dev/null; then
    PY=python3
elif command -v python &> /dev/null; then
    PY=python
else
    echo ""
    echo "ERROR: Python not found!"
    echo "Please install Python 3 from https://www.python.org/downloads/"
    echo ""
    read -p "Press Enter to exit..."
    exit 1
fi

# Start server in background so we can open the browser, then wait for it.
${PY} -m http.server "${PORT}" &
SERVER_PID=$!

open_cmd=""
if command -v open &> /dev/null; then
    open_cmd="open http://localhost:${PORT}/annotator.html"
elif command -v xdg-open &> /dev/null; then
    open_cmd="xdg-open http://localhost:${PORT}/annotator.html"
elif command -v gnome-open &> /dev/null; then
    open_cmd="gnome-open http://localhost:${PORT}/annotator.html"
fi

if [ -n "$open_cmd" ]; then
    # run opener without blocking
    eval "$open_cmd" &
fi

# Ensure the background server is killed on Ctrl+C or exit
trap "echo; echo 'Stopping server...'; kill ${SERVER_PID} 2>/dev/null || true; wait ${SERVER_PID} 2>/dev/null || true; exit" INT TERM EXIT

wait ${SERVER_PID}

trap - INT TERM EXIT
