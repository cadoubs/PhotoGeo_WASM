# PhotoGeo Annotator - Modular Architecture

## Directory Structure

```
js/
├── annotator.js          # Main coordinator (imports and orchestrates modules)
├── modules/              # Modular components
│   ├── state.js          # ✅ Global state management
│   ├── ui.js             # ✅ DOM element references
│   ├── utils.js          # ✅ Utility functions
│   ├── database.js       # ✅ LocalStorage CRUD operations
│   ├── camera.js         # ✅ Camera parameter management
│   ├── canvas.js         # 🚧 Canvas drawing and interaction
│   ├── points.js         # 🚧 Point management
│   ├── map.js            # 🚧 Leaflet map operations
│   ├── modals.js         # 🚧 Modal window management
│   ├── projection.js     # 🚧 Point projection
│   ├── optimization.js   # 🚧 WASM optimization
│   └── io.js             # 🚧 File I/O operations
└── src/
    ├── geodesy.js        # Coordinate transformations
    ├── photogeo.js       # WASM interface
    └── projections.js    # Projection calculations
```

## Module Descriptions

### ✅ Completed Modules

#### state.js
- **Purpose**: Centralized state management
- **Exports**: All global variables with getters/setters
- **Key Variables**: 
  - Image state (currentImage, scale, offsets)
  - Points data (addedPoints, projectedPoints, pointsDatabase)
  - Map state (map, markers, camera)
  - Interaction state (isDragging, draggedPointIndex)

#### ui.js
- **Purpose**: DOM element references
- **Exports**: All UI elements and initialization function
- **Key Elements**: canvas, buttons, status messages, modals

#### utils.js
- **Purpose**: Common utility functions
- **Exports**: debounce()

#### database.js
- **Purpose**: Points database persistence
- **Exports**: 
  - loadDatabase() - Load from localStorage
  - saveDatabase() - Save to localStorage
  - exportDatabase() - Export to JSON file
  - importDatabase() - Import from JSON file
  - autoSaveCurrentImage() - Auto-save current work

#### camera.js
- **Purpose**: Camera parameter management
- **Exports**: 
  - get/set functions for position, angles, sensor, focal, distortion
  - syncToHiddenFields() - Update hidden fields
  - syncFromHiddenFields() - Load from hidden fields
  - updateCameraLatLonDisplay() - Convert Lambert93 to lat/lon

### 🚧 Planned Modules

#### canvas.js
- Canvas drawing (image, points, projected points)
- Mouse interaction (pan, zoom, drag points)
- Event handlers

#### points.js
- Add/remove points
- Update points list UI
- Find points at coordinates
- Point validation

#### map.js
- Leaflet map initialization
- Marker management (database, selected, camera)
- FOV cone drawing
- Map offset management
- Point highlighting

#### modals.js
- Point selection modal
- Map click modal (edit coordinates)
- Point context menu
- Map options modal

#### projection.js
- projectCurrentPoints() - Project all points
- projectSinglePoint() - Project one point
- Update inactive point positions

#### optimization.js
- runOptimization() - WASM optimization
- Update camera parameters from results
- Update projected points

#### io.js
- loadImage() - Load image file
- parseTxtFile() - Parse .txt annotation files
- generateTxtFile() - Generate .txt files
- saveDataWithEXIF() - Save with EXIF data
- Import/export functions

## Usage

### Importing Modules

```javascript
// In annotator.js
import * as State from './modules/state.js';
import * as UI from './modules/ui.js';
import * as Database from './modules/database.js';
import * as Camera from './modules/camera.js';
// ... etc
```

### Accessing State

```javascript
// Read state
console.log(State.addedPoints);
console.log(State.currentImage);

// Modify state
State.setScale(2.0);
State.addedPoints.push(newPoint);
```

### Using Module Functions

```javascript
// Database operations
Database.loadDatabase();
Database.saveDatabase();

// Camera operations
Camera.syncToHiddenFields();
const position = Camera.getCameraPositionString();
```

## Migration Progress

- ✅ Phase 1: Core modules created
- 🚧 Phase 2: Canvas and camera modules
- 🚧 Phase 3: Points and map modules
- 🚧 Phase 4: Advanced features
- 🚧 Phase 5: Full integration and testing

## Benefits

1. **Maintainability**: ~300 lines per module vs 3949 in one file
2. **Testability**: Each module can be tested independently
3. **Reusability**: Modules can be shared between Python/WASM versions
4. **Collaboration**: Multiple developers can work on different modules
5. **Clarity**: Clear separation of concerns and dependencies

## Notes

- All modules use ES6 module syntax (import/export)
- State is managed centrally in state.js
- Modules depend on state.js and each other minimally
- The main annotator.js file coordinates all modules
