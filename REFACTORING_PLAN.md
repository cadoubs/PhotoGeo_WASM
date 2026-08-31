# PhotoGeo Annotator - Modular Refactoring Plan

## Overview
Refactoring the 3949-line annotator.js into maintainable modules.

## Module Structure

### ✅ Completed Modules

1. **state.js** - Global state variables with getters/setters ✅
2. **ui.js** - DOM element references and initialization ✅
3. **utils.js** - Utility functions (debounce, etc.) ✅
4. **database.js** - LocalStorage CRUD for points database ✅
5. **camera.js** - Camera parameter management ✅
6. **canvas.js** - Canvas drawing and interaction ✅
7. **points.js** - Point management ✅
8. **projection.js** - Point projection logic ✅
9. **optimization.js** - WASM optimization ✅

### 🚧 Remaining Modules to Create

10. **map.js** - Leaflet map operations (largest module ~800 lines)
11. **modals.js** - Modal window management (~500 lines)
12. **io.js** - File I/O operations (~600 lines)

## Migration Strategy

### Phase 1: Core Modules (DONE)
- ✅ state.js
- ✅ ui.js
- ✅ utils.js
- ✅ database.js

### Phase 2: Camera & Canvas (Next)
- Create camera.js
- Create canvas.js
- Test drawing and camera parameters

### Phase 3: Points & Map
- Create points.js
- Create map.js
- Test point management and map display

### Phase 4: Advanced Features
- Create modals.js
- Create projection.js
- Create optimization.js
- Create io.js

### Phase 5: Integration
- Update annotator.js to coordinate modules
- Update annotator.html to load modules
- Test all functionality

## Benefits
- ✅ Easier to find code
- ✅ Reduced merge conflicts
- ✅ Better testing
- ✅ Code reuse between versions
- ✅ Clearer dependencies

## File Size Reduction
- Before: 3949 lines in one file
- After: ~300 lines per module average
- Main coordinator: ~500 lines

## Next Steps
Continue creating remaining modules and gradually migrate functionality.
