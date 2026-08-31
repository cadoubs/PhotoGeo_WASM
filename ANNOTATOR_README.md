# PhotoGeo Annotator + WASM - Complete Standalone Package

## Overview

This is a **completely standalone** version of PhotoGeo that runs entirely in your web browser without any server or Julia installation. It combines:

- **Annotator Interface**: Visual tool to mark reference points on photos and manage camera parameters
- **WASM Optimization Engine**: Pure JavaScript implementation of the Levenberg-Marquardt optimization algorithm
- **Client-Side Storage**: All data persists in browser localStorage (no database files needed)

## Features

✅ **No Installation Required** - Just open `annotator.html` in any modern browser  
✅ **No Backend Server** - Everything runs client-side using browser APIs  
✅ **No Julia Required** - Complete JavaScript/WebAssembly implementation  
✅ **Offline Capable** - Works without internet after initial load  
✅ **Cross-Platform** - Works on Windows, Mac, Linux

## Quick Start

### Option 1: Direct File Opening
1. Simply double-click `annotator.html`
2. Your browser will open the annotator interface

### Option 2: Local HTTP Server (Recommended)
For best compatibility with ES6 modules:

**Python 3:**
```bash
cd PhotoGeo_WASM
python -m http.server 8000
```

**Node.js:**
```bash
cd PhotoGeo_WASM
npx http-server -p 8000
```

**PowerShell (Windows 10+):**
```powershell
cd PhotoGeo_WASM
python -m http.server 8000
```

Then open: `http://localhost:8000/annotator.html`

## How to Use

### 1. Load an Image
- **Drag and drop** any photo onto the canvas area
- The filename will appear at the top
- Previous annotations will auto-load if they exist in browser storage

### 2. Add Reference Points
- **Left-click** anywhere on the image to add a point
- A modal will show existing points from the database
- Search and select a point, or click the map to create new points
- Each point requires:
  - Description (unique identifier)
  - Geographic coordinates (Lat/Lon)
  - Altitude (meters)

### 3. Manage Points
- **Drag** existing points to reposition them
- **Right-click** on a point to delete it
- View all points in the right panel list
- Points are automatically saved to browser storage

### 4. Set Camera Parameters
Configure initial estimates in the Camera Parameters panel:
- **Position**: X Y Z coordinates in Lambert 93 (meters)
- **Angles**: Azimuth Tilt Roll in degrees (use `*` to lock values)
- **Focal Length**: Lens focal length in mm (use `*` to lock)
- **Sensor Size**: Width Height in mm
- **Distortion**: Lens distortion coefficient

### 5. Run Optimization
- Click **"Run Optimization"** button
- The WASM engine will calculate optimal camera parameters
- Red dots show projected points on the image
- Error metrics display optimization quality
- Results auto-save to localStorage

### 6. Save & Export
- Click **"Save Data"** to:
  - Save to browser localStorage (persistent)
  - Download `.txt` file (PhotoGeo format)
- The `.txt` file can be used with other PhotoGeo tools

## Interface Guide

### Left Panel - Image Canvas
- **Zoom**: Mouse wheel or +/- buttons
- **Pan**: Click and drag background
- **Add Point**: Single left-click
- **Move Point**: Drag blue markers
- **Delete Point**: Right-click on marker
- **Blue Markers**: Your manually placed points
- **Red Markers**: Optimized projected points (toggle with checkbox)

### Right Panel - Top Section
- **Interactive Map**: Click to add new reference points
- **Point Database**: All available reference points shown as blue circles
- **Camera Position**: Red circle shows camera location (after optimization)

### Right Panel - Bottom Section
- **Points List**: All annotated points with coordinates
- **Camera Parameters**: Editable optimization parameters
- **Control Buttons**: Save and optimize actions

## Data Storage

### LocalStorage Keys
- `photogeo_points_database`: Global reference points database
- `photogeo_<filename>`: Per-image annotation data

### Where is database.csv?
**There is NO database.csv file!** The WASM version stores everything in browser localStorage:
- ✅ No files to manage
- ✅ Automatic persistence across sessions
- ✅ Faster access

### Migrating from Original Annotator
If you have an existing `database.csv` from the Flask version:
1. Open `http://localhost:8080/import_database.html`
2. Drag your `database.csv` file
3. Click "Import to Browser Storage"
4. Your points are now available in the annotator!

### Data Persistence
- All data persists across browser sessions
- Clearing browser data will erase annotations
- Use **Save Data** to create backup `.txt` files
- Use **import_database.html** to export database to CSV format

### Export Format
Generated `.txt` files contain:
```
Points
<x_img> <y_img> <x_world> <y_world> <z_world> <description>
...

Camera
camera_position: X Y Z
camera_angles: azimuth tilt roll
camera_focal: focal_length
...
```

## Technical Details

### Architecture
```
annotator.html           → Main interface (HTML structure)
css/annotator.css        → Styling (split panels, modals)
js/annotator.js          → Client-side logic (Canvas, UI, storage)
src/geodesy.js           → Lambert 93 ↔ WGS84 conversions
src/rotations.js         → 3D rotation matrices
src/projections.js       → Camera projection pipeline
src/optimizer.js         → Levenberg-Marquardt algorithm
src/photogeo.js          → Main optimization orchestration
```

### Coordinate Systems
- **Image Space**: Pixels (X, Y) from top-left corner
- **World Space**: Lambert 93 (EPSG:2154) - French projection
- **Geographic**: WGS84 Lat/Lon for map display

### Dependencies
- **Leaflet.js 1.9.4**: Interactive map (loaded from CDN)
- **Browser APIs**: FileReader, localStorage, Canvas 2D, Blob

### Browser Compatibility
Requires modern browser with:
- ES6 Modules support
- Canvas 2D API
- localStorage
- FileReader API

Tested on:
- Chrome/Edge 90+
- Firefox 88+
- Safari 14+

## Optimization Algorithm

The WASM optimizer uses **Levenberg-Marquardt** to minimize reprojection error:

1. **Initial Guess**: Your manual camera parameter estimates
2. **Iterations**: Iteratively adjusts parameters (max 100 iterations)
3. **Convergence**: Stops when error improvement < tolerance
4. **Output**: Optimized camera position, angles, focal length

**Parameters with `*`** are locked (not optimized)

## Tips & Best Practices

### For Best Results:
1. **Use 5-10 reference points** distributed across the image
2. **Include points at different depths** (near and far)
3. **Lock known parameters** (e.g., focal length if known)
4. **Provide good initial estimates** - especially camera position
5. **Use accurate altitudes** - critical for 3D calculations

### Troubleshooting:
- **Points not saving?** Check browser localStorage is enabled
- **Map not loading?** Check internet connection (Leaflet needs CDN)
- **Optimization fails?** Need at least 3 points, check parameter values
- **Module errors?** Use local HTTP server instead of file:// protocol

## File Structure

```
PhotoGeo_WASM/
├── annotator.html              # Main annotator interface
├── index.html                  # Standalone optimizer (no UI)
├── README.md                   # Documentation for optimizer
├── ANNOTATOR_README.md         # This file
├── css/
│   └── annotator.css           # Annotator styling
├── js/
│   └── annotator.js            # Client-side annotator logic
├── src/
│   ├── photogeo.js             # Main optimization module
│   ├── optimizer.js            # Levenberg-Marquardt algorithm
│   ├── projections.js          # Camera projection functions
│   ├── rotations.js            # 3D rotation utilities
│   └── geodesy.js              # Coordinate transformations
└── data/                       # (Optional) Sample data
```

## Development

### Modifying the Code
All source files use ES6 modules:
- Edit `js/annotator.js` for UI logic
- Edit `src/*.js` for optimization algorithms
- Edit `css/annotator.css` for styling

Changes take effect immediately (just refresh browser).

### Adding Features
- **New coordinate systems**: Extend `src/geodesy.js`
- **Different optimizers**: Modify `src/optimizer.js`
- **UI enhancements**: Update `js/annotator.js` and `annotator.html`

## License

This is a standalone implementation of the PhotoGeo library. Coordinate transformations based on standard geodesy formulas. Optimization algorithm based on Levenberg-Marquardt method.

## Support

For issues or questions:
1. Check browser console for error messages
2. Verify all files are present in correct folders
3. Test with local HTTP server instead of file:// protocol
4. Ensure browser supports ES6 modules

## Version History

**v1.0** - Initial standalone release
- Complete client-side annotator
- WASM optimization engine
- localStorage persistence
- No backend required

---

**Ready to use!** Just open `annotator.html` and start annotating photos. 🎉
