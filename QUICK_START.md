# PhotoGeo WASM - Quick Start Guide

## Choose Your Tool

This package contains **TWO standalone web applications**:

### 1. PhotoGeo Annotator (`annotator.html`)
**Full-featured photo annotation and optimization tool**

**Use when you need to:**
- Mark reference points on photos visually
- Manage a database of geographic reference points
- Interactively adjust camera parameters
- View results on an interactive map
- Save annotations to browser storage

**Features:**
- Drag & drop image loading
- Click to add/remove points
- Interactive map for reference point selection
- Real-time camera parameter editing
- Built-in optimization engine
- LocalStorage persistence

→ **Start here if you're annotating photos manually**

---

### 2. PhotoGeo Optimizer (`index.html`)
**Lightweight optimization-only interface**

**Use when you need to:**
- Process existing `.txt` annotation files
- Run optimization without manual annotation
- Batch process multiple files
- Integrate with automated workflows

**Features:**
- Simple drag & drop interface
- Direct `.txt` file processing
- Console output with detailed logs
- Download optimized results
- Minimal UI, maximum performance

→ **Start here if you already have annotation files**

---

## Quick Start: Annotator

### Step 1: Launch

**Windows:** Double-click `start.bat`

**Mac/Linux:** 
```bash
chmod +x start.sh
./start.sh
```

**Manual:**
```bash
python -m http.server 8080
# Then open: http://localhost:8080/annotator.html
```

⚠️ **IMPORTANT:** Always use http://localhost:8080/ URLs, NOT file:// (double-clicking HTML files won't work)

### Step 2: Load Image
Drag and drop a photo onto the canvas

### Step 3: Add Points
- Click on the image to place a point
- Select from existing reference points OR
- Click the map to create new reference points

### Step 4: Set Camera
Fill in the Camera Parameters panel with initial estimates:
- **Position**: Approximate X Y Z in Lambert 93
- **Angles**: Azimuth Tilt Roll (degrees)
- **Focal**: Camera lens focal length (mm)

### Step 5: Optimize
Click **"Run Optimization"** - The algorithm will calculate optimal parameters

### Step 6: Save
Click **"Save Data"** to save to browser storage + download `.txt` file

---

## Quick Start: Optimizer

### Step 1: Launch
Double-click `index.html` or run:
```bash
python -m http.server 8000
# Then open: http://localhost:8000/index.html
```

### Step 2: Prepare Data
Create a `.txt` file with format:
```
Points
100 200 850000 6600000 150 Point1
300 400 851000 6601000 200 Point2

Camera
camera_position: 850500 6600500 1000
camera_angles: 45 10 0
camera_focal: 50
camera_sensor_size: 36 24
```

### Step 3: Process
Drag your `.txt` file onto the interface

### Step 4: Monitor
Watch the console for optimization progress

### Step 5: Download
Click the download button to get optimized results

---

## Data Format

Both tools use the same `.txt` format:

### Points Section
```
Points
<x_img> <y_img> <x_world> <y_world> <z_world> <description>
```

- `x_img, y_img`: Pixel coordinates in image
- `x_world, y_world, z_world`: Lambert 93 coordinates (meters)
- `description`: Point identifier (text)

### Camera Section
```
Camera
camera_position: <X> <Y> <Z>
camera_position_tolerances: <tol_X> <tol_Y> <tol_Z>
camera_angles: <azimuth> <tilt> <roll>
camera_angles_tolerance: <tol_az> <tol_tilt> <tol_roll>
camera_sensor_size: <width> <height>
camera_focal: <focal_length>
camera_distortion: <k>
```

**Lock parameters** by adding `*` after value: `50*` (won't be optimized)

---

## File Organization

```
PhotoGeo_WASM/
├── annotator.html              ← Full annotator interface
├── index.html                  ← Simple optimizer interface
├── QUICK_START.md              ← This file
├── ANNOTATOR_README.md         ← Detailed annotator guide
├── README.md                   ← Optimizer documentation
├── css/
│   └── annotator.css
├── js/
│   └── annotator.js
├── src/
│   ├── photogeo.js
│   ├── optimizer.js
│   ├── projections.js
│   ├── rotations.js
│   └── geodesy.js
└── data/                       ← (Optional) Sample files
```

---

## Common Workflows

### Workflow 1: First Time Annotation
1. Open `annotator.html`
2. Load photo
3. Click map to create reference points with known coordinates
4. Click photo to mark those points in the image
5. Estimate camera position/angles
6. Run optimization
7. Save results

### Workflow 2: Batch Processing
1. Manually annotate first photo with `annotator.html`
2. Export `.txt` file
3. Reuse reference points for similar photos
4. Process with `index.html` optimizer

### Workflow 3: Refine Existing
1. Open `annotator.html`
2. Load photo (auto-loads previous annotations from localStorage)
3. Add/remove/adjust points
4. Re-optimize
5. Save updated results

---

## Tips for Best Results

### Reference Points
- ✅ Use 5-10 well-distributed points
- ✅ Include points at varying distances
- ✅ Choose distinctive, identifiable features
- ❌ Avoid clustered points in one area

### Camera Parameters
- ✅ Provide best guess for position
- ✅ Use approximate altitude for Z coordinate
- ✅ Lock known values (e.g., `focal: 50*`)
- ❌ Don't leave critical parameters at 0

### Optimization
- ✅ Start with good initial estimates
- ✅ Check projected points (red markers) match image
- ✅ Re-run with adjusted parameters if error is high
- ❌ Don't optimize with fewer than 3 points

---

## Troubleshooting

### "Cannot load modules" error
→ Use local HTTP server instead of opening files directly

### Points not saving
→ Enable browser localStorage in settings

### Map doesn't load
→ Check internet connection (needs Leaflet.js from CDN)

### Optimization fails
→ Check you have at least 3 points and valid camera parameters

### Red projected points don't align
→ Improve initial camera parameter estimates and re-optimize

---

## Next Steps

- Read `ANNOTATOR_README.md` for detailed annotator features
- Read `README.md` for optimization algorithm details
- Check browser console (F12) for debug messages
- Test with sample data in `data/` folder (if provided)

---

**Ready to start!** Choose your tool and begin processing photos. 🚀
