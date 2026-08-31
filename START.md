# How to Start PhotoGeo Annotator

## Quick Start (3 steps)

### 1. Install Python (if not already installed)
Download from: https://www.python.org/downloads/
- Python 3.7 or newer required
- During installation, check "Add Python to PATH"

### 2. Start the HTTP Server
Open a terminal/command prompt in the `PhotoGeo_WASM` folder and run:

**Windows (PowerShell or CMD):**
```powershell
python -m http.server 8080
```

**Mac/Linux:**
```bash
python3 -m http.server 8080
```

You should see: `Serving HTTP on :: port 8080 (http://[::]:8080/) ...`

### 3. Open in Browser
Open your web browser and go to:
- **Annotator**: http://localhost:8080/annotator.html
- **Optimizer**: http://localhost:8080/index.html

**⚠️ IMPORTANT:** 
- DO NOT double-click the HTML files directly
- MUST use http://localhost:8080/ URLs
- ES6 modules require HTTP server (won't work with file://)

---

## Alternative: Using a Batch File (Windows)

Create a file named `start.bat` with this content:
```batch
@echo off
cd /d "%~dp0"
echo Starting PhotoGeo WASM HTTP Server...
echo.
echo Open your browser to:
echo   - Annotator: http://localhost:8080/annotator.html
echo   - Optimizer: http://localhost:8080/index.html
echo.
echo Press Ctrl+C to stop the server
echo.
python -m http.server 8080
pause
```

Double-click `start.bat` to launch the server automatically.

---

## Alternative: Using Node.js

If you have Node.js installed:
```bash
npx http-server -p 8080
```

---

## Troubleshooting

### "python: command not found"
- Install Python from python.org
- OR try `python3` instead of `python`
- Make sure Python is in your PATH

### "Address already in use"
- Port 8080 is busy
- Use a different port: `python -m http.server 8081`
- Update URL to http://localhost:8081/annotator.html

### Drag-and-drop doesn't work
- ✅ Check you're using http://localhost:8080/ (not file://)
- ✅ Check browser console (F12) for errors
- ✅ Try a different browser (Chrome, Firefox, Edge)

### "Module not found" errors
- ✅ Make sure HTTP server is running in PhotoGeo_WASM folder
- ✅ All files must be in correct folder structure
- ✅ Use http:// not file://

---

## File Structure

Make sure you have this structure:
```
PhotoGeo_WASM/
├── annotator.html          ← Main app
├── index.html              ← Optimizer
├── START.md                ← This file
├── css/
│   └── annotator.css
├── js/
│   └── annotator.js
└── src/
    ├── photogeo.js
    ├── optimizer.js
    ├── projections.js
    ├── rotations.js
    └── geodesy.js
```

---

## Next Steps

Once the annotator is running:
1. Drag an image file onto the canvas
2. Click the map to add reference points
3. Click the image to mark those points
4. Set camera parameters
5. Click "Run Optimization"
6. Save your work

**📊 Reference Points Database:**
- No `database.csv` file needed - everything is in browser localStorage
- If migrating from old version: Open `http://localhost:8080/import_database.html` to import your CSV
- Export database: Use import_database.html's "Export to CSV" button

See `QUICK_START.md` for detailed usage instructions.
