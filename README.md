<<<<<<< HEAD
# PhotoGeo WASM - Browser-Based Photogrammetric Optimization

A pure JavaScript implementation of PhotoGeo that runs entirely in the browser. No installation, no backend, no Julia required!

## ✨ Features

- 🌐 **Runs in Browser** - 100% client-side, no server needed
- 🚀 **Zero Installation** - Just open the HTML file
- 📦 **No Dependencies** - Pure vanilla JavaScript
- 🔒 **Privacy** - All processing happens locally
- 💨 **Fast** - Optimized JavaScript with efficient algorithms
- 📱 **Responsive** - Works on desktop and mobile
- 🎨 **Modern UI** - Clean table-based interface with individual parameter controls
- ✅ **Selective Optimization** - Checkbox for each parameter (X, Y, Z, Azimuth, Tilt, Roll, Sensor W/H, Focal, Distortion)
- 🗺️ **Interactive Map** - Leaflet map showing camera position and annotated points
- 📍 **Drag & Drop** - Easy image and .txt file loading
- 💾 **Auto-save** - LocalStorage persistence across sessions
- 🎯 **FOV Visualization** - Camera field-of-view cone displayed on map

## 🚀 Quick Start

### Option 1: Double-Click (Easiest)

1. Open `index.html` in any modern web browser
2. Drag and drop your `.txt` file
3. Click "Run Optimization"
4. Download results

### Option 2: Local Server (Recommended for development)

```bash
# Using Python
python -m http.server 8000

# Or using Node.js
npx serve

# Then open http://localhost:8000
```

## 📁 Project Structure

```
PhotoGeo_WASM/
├── annotator.html          # Main application (UI + canvas + map)
├── css/
│   └── annotator.css       # Styles (table layout, parameter forms)
├── js/
│   ├── annotator.js        # Main app logic, UI, drag-drop, LocalStorage
│   ├── geodesy.js          # Lambert 93 ↔ WGS84 conversion
│   ├── rotations.js        # Rotation matrices
│   └── projections.js      # Camera projection functions
├── src/
│   ├── photogeo.js         # WASM wrapper (file parser)
│   └── optimizer.js        # Levenberg-Marquardt optimizer
└── README.md
```

## 🎯 How It Works

1. **File Parsing** - Reads PhotoGeo `.txt` format with camera parameters and annotated points
2. **UI Integration** - Table-based interface with checkboxes for selective optimization
3. **Geodetic Transforms** - Converts Lambert 93 to/from WGS84 for map display
4. **Camera Model** - Pinhole camera with rotation matrices and distortion
5. **Optimization** - Levenberg-Marquardt algorithm minimizes reprojection error on selected parameters
6. **Visualization** - Leaflet map with camera position, FOV cone, and point markers
7. **Results** - Generates optimized `.txt` file and optional EXIF-embedded image

## 🖼️ User Interface

### Camera Parameters (Table Layout)

**Position:**
- X, Y, Z coordinates in Lambert 93 with individual checkboxes
- Tolerance fields for each axis
- Auto-computed Lat/Lon/Alt display

**Angles:**
- Azimuth, Tilt, Roll in degrees with checkboxes
- Individual tolerance fields

**Sensor:**
- Width and Height in mm with checkboxes

**Optics:**
- Focal length (mm) with checkbox
- Distortion coefficient with checkbox

### Workflow

1. **Load Image** - Drag & drop image onto canvas
2. **Load Data** - Click "📄 Load .txt" or auto-load from EXIF/localStorage
3. **Annotate Points** - Click on image to add/edit points
4. **Select Parameters** - Check boxes for parameters to optimize
5. **Optimize** - Click "🎯 Optimize Parameters"
6. **Save** - Download `.txt` file or EXIF-embedded image

## 📊 Input File Format

Same as PhotoGeo Julia version:

```
# Comment
Points
x_img y_img x_world y_world z_world Description
...

Camera
camera_position x y z
camera_position_tolerances x y z
camera_angles azimuth tilt roll
camera_angles_tolerance az tilt roll
sensor_size width height
focal focal_length
distortion coefficient
```

**Note:** The asterisk (`*`) system from the Julia version is replaced by checkboxes in the UI. When saving, checked parameters get asterisks in the output file.

## 🔧 Configuration

- **Image Size**: Set the actual image dimensions in pixels
- **Max Iterations**: Maximum optimization iterations (default: 100)
- **Tolerance**: Convergence tolerance (default: 1e-6)

## 🆚 Comparison with Julia Version

| Feature | Julia Version | WASM Version |
|---------|--------------|--------------|
| Speed | ⚡⚡⚡ Very Fast | ⚡⚡ Fast |
| Installation | Requires Julia | None |
| Platform | Windows/Mac/Linux | Any browser |
| Dependencies | Many packages | Zero |
| Offline | After install | Always |
| File Size | ~500MB | ~50KB |

## 🎨 User Interface

- **Drag & Drop** - Modern file upload interface
- **Live Console** - Real-time optimization progress
- **Results Dashboard** - Visual display of statistics
- **Progress Bar** - Visual feedback during optimization
- **Download Button** - Save optimized results

## 🧮 Algorithm Details

### Levenberg-Marquardt Optimizer

- Hybrid gradient descent / Gauss-Newton method
- Adaptive damping parameter (λ)
- Numerical Jacobian calculation
- Gaussian elimination for linear systems

### Camera Projection Pipeline

1. **World → Camera Space**: Translation + Rotation
2. **Camera → Sensor Space**: Pinhole projection
3. **Sensor → Image Space**: Normalization + pixel conversion

### Coordinate Systems

- **World**: Lambert 93 (EPSG:2154) - meters
- **Geodetic**: WGS84 - degrees
- **Image**: Pixels from top-left origin

## 🔬 Technical Notes

- Uses ES6 modules for clean architecture
- Implements full matrix operations from scratch
- Numerical stability considerations in solver
- Efficient Jacobian computation with finite differences

## 🐛 Troubleshooting

**Optimization not converging?**
- Check initial camera parameters are reasonable
- Ensure points are visible in camera view
- Try adjusting tolerance or max iterations

**File not loading?**
- Verify .txt format matches PhotoGeo specification
- Check for proper whitespace separation
- Ensure coordinates are in Lambert 93

**Results differ from Julia?**
- JavaScript uses different precision (64-bit floats)
- Optimization path may vary slightly
- Final error should be similar

## 🚀 Future Enhancements

- [ ] Web Workers for background processing
- [ ] WebAssembly compilation for 2-3x speedup
- [ ] Interactive 3D visualization
- [ ] Batch processing multiple files
- [ ] Export to various formats (JSON, CSV)
- [ ] Integration with web mapping libraries

## 📝 License

Same as PhotoGeo Julia version

## 🤝 Contributing

This is a standalone port of PhotoGeo to JavaScript. For the original Julia implementation, see the main PhotoGeo project.

---

**Made with ❤️ using pure JavaScript**
=======
# PhotoGeo_WASM
Localize precisely landscape images from their geographic keypoints
>>>>>>> c4066c5bcbecb2869e2a5be9ed70b67054e8c80b
