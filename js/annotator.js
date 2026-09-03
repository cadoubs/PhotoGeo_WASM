/**
 * PhotoGeo Annotator - Main Application Coordinator
 * 
 * This file imports all modules and wires them together to create the complete application.
 * All business logic is contained in the modules; this file only handles initialization and coordination.
 */

// Import all modules
import * as State from './modules/state.js';
import * as UI from './modules/ui.js';
import * as Utils from './modules/utils.js';
import * as Database from './modules/database.js';
import * as Camera from './modules/camera.js';
import * as Canvas from './modules/canvas.js';
import * as Points from './modules/points.js';
import * as Projection from './modules/projection.js';
import * as Optimization from './modules/optimization.js';
import * as Map from './modules/map.js';
import * as Modals from './modules/modals.js';
import * as IO from './modules/io.js';
import * as ImageStore from './modules/imageStore.js';
import { lambert93ToGeodetic, geodeticToLambert93 } from '../src/geodesy.js';
import { optimizePhotoGeo } from '../src/photogeo.js';
import * as Coords from './modules/coords.js';

// Expose geodesy functions globally for WASM compatibility
window.lambert93ToGeodetic = lambert93ToGeodetic;
window.geodeticToLambert93 = geodeticToLambert93;

// Temporary: expose State for debugging in the browser console
try { window.__dbg_State = State; } catch (e) { /* ignore */ }

// Create state accessor object that references the State module directly
const state = {
    // Image state - access State module properties directly
    get currentImage() { return State.currentImage; },
    set currentImage(val) { State.setCurrentImage(val); },
    get currentImageFile() { return State.currentImageFile; },
    set currentImageFile(val) { State.setCurrentImageFile(val); },
    
    // Canvas state - will be set in DOMContentLoaded
    canvas: null,
    get scale() { return State.scale; },
    set scale(val) { State.setScale(val); },
    get offsetX() { return State.offsetX; },
    set offsetX(val) { State.setOffsetX(val); },
    get offsetY() { return State.offsetY; },
    set offsetY(val) { State.setOffsetY(val); },
    
    // Points state
    get addedPoints() { return State.addedPoints; },
    set addedPoints(val) { State.setAddedPoints(val); },
    get projectedPoints() { return State.projectedPoints; },
    set projectedPoints(val) { State.setProjectedPoints(val); },
    get pointsDatabase() { return State.pointsDatabase; },
    set pointsDatabase(val) { State.setPointsDatabase(val); },
    
    // Camera state
    get cameraPosition() { return State.cameraPosition; },
    set cameraPosition(val) { State.setCameraPosition(val); },
    
    // Map state
    get map() { return State.map; },
    set map(val) { State.setMap(val); },
    get mapMarkers() { return State.mapMarkers; },
    set mapMarkers(val) { State.setMapMarkers(val); },
    get cameraMarker() { return State.cameraMarker; },
    set cameraMarker(val) { State.setCameraMarker(val); },
    get fovCone() { return State.fovCone; },
    set fovCone(val) { State.setFOVCone(val); },
    get errorCircle() { return State.errorCircle; },
    set errorCircle(val) { State.setErrorCircle(val); },
    get positionErrorXY() { return State.positionErrorXY; },
    set positionErrorXY(val) { State.setPositionErrorXY(val); },
    get mapViewInitialized() { return State.mapViewInitialized; },
    set mapViewInitialized(val) { State.setMapViewInitialized(val); },
    // mapOffset removed
    
    // Coordinate system preferences
    get coordinateSystem() { return State.coordinateSystem; },
    set coordinateSystem(val) { State.setCoordinateSystem(val); },
    get altitudeUnit() { return State.altitudeUnit; },
    set altitudeUnit(val) { State.setAltitudeUnit(val); },
    
    // UI elements - set in DOMContentLoaded
    currentFilename: null,
    statusMessage: null,
    pointsList: null,
    pointCount: null
};

// (debug exports removed)

// Wrapper functions that update state and refresh UI
function updatePointsList() {
    Points.updatePointsList(removePoint);
}

function removePoint(index) {
    Points.removePoint(index, updateMap, draw, autoSaveCurrentImage);
}

function draw() {
    Canvas.draw();
}

function resetZoom() {
    Canvas.resetZoom();
}

async function projectCurrentPoints() {
    await Projection.projectCurrentPoints(
        IO.generateTxtFile,
        draw
    );
}

function updateMap() {
    Map.updateMap(
        state,
        Database.saveDatabase,
        updatePointsList,
        draw,
        projectCurrentPoints,
        autoSaveCurrentImage,
        lambert93ToGeodetic,
        geodeticToLambert93,
        projectSinglePoint,
        showMapClickModal,
        Camera.syncFromHiddenFields,
        Modals.estimateCameraAngles,
        state.statusMessage
    );
}

function autoSaveCurrentImage() {
    Database.autoSaveCurrentImage(
        state.currentImageFile,
        state.addedPoints,
        state.projectedPoints,
        state.cameraPosition
    );
}

async function projectSinglePoint(point) {
    return await Modals.projectSinglePoint(
        point,
        state,
        state.currentImage,
        IO.generateTxtFile,
        optimizePhotoGeo
    );
}

function showMapClickModal(lat, lon, alt, editMode = null, coordSystem = null) {
    Modals.showMapClickModal(
        lat,
        lon,
        alt,
        editMode,
        coordSystem,
        state,
        Database.saveDatabase,
        updatePointsList,
        updateMap,
        draw,
        projectCurrentPoints,
        autoSaveCurrentImage,
        geodeticToLambert93,
        lambert93ToGeodetic,
        Camera.syncFromHiddenFields,
        Modals.estimateCameraAngles,
        state.statusMessage
    );
}

function showPointSelectionModal(imagePos) {
    Modals.showPointSelectionModal(
        imagePos,
        state,
        updatePointsList,
        updateMap,
        draw,
        projectCurrentPoints,
        autoSaveCurrentImage
        , showMapClickModal
    );
}

function showEditPointMenu(pointIndex, point, imagePos, mouseEvent) {
    Modals.showEditPointMenu(
        pointIndex,
        point,
        imagePos,
        mouseEvent,
        state,
        Map.highlightMarkerForPoint,
        Map.restoreMarkerHighlight,
        removePoint,
        projectCurrentPoints,
        autoSaveCurrentImage,
        draw,
        showMapClickModal
    );
}

async function runOptimization() {
    await Optimization.runOptimization(
        IO.generateTxtFile,
        Camera.syncFromHiddenFields,
        () => Map.updateCameraMarkerOnMap(state, lambert93ToGeodetic),
        () => Map.drawFOVCone(state, lambert93ToGeodetic),
        updateMap,
        draw,
        projectCurrentPoints,
        autoSaveCurrentImage
    );
    try {
        if (state.map) state.map.stop(); // cancel any ongoing pan/zoom animation
        const ms = parseInt(localStorage.getItem('photogeo_magnifierState') || '0', 10);
        if (ms === 0) Map.zoomToAllAndCamera(state, lambert93ToGeodetic);
        else if (ms === 1) Map.zoomToSelectedAndCamera(state, lambert93ToGeodetic);
        else Map.zoomToCamera(state);
    } catch (e) {}
}

function loadImage(file) {
    IO.loadImage(
        file,
        state,
        resetZoom,
        async (filename) => {
            const res = await IO.loadAssociatedData(
                filename,
                state,
                lambert93ToGeodetic,
                geodeticToLambert93,
                Camera.syncFromHiddenFields,
                state.statusMessage
            );
            // If no camera position provided by loaded data, but there are points,
            // preposition the camera to the centroid of the added points.
            try {
                const hasCam = !!State.cameraPosition;
                if (!hasCam && state.addedPoints && state.addedPoints.length > 0) {
                    // Compute centroid from points that have lat/lon or world coords
                    let sumLat = 0, sumLon = 0, sumAlt = 0, count = 0;
                    state.addedPoints.forEach(p => {
                        if (p.lat != null && p.lon != null) {
                            sumLat += p.lat;
                            sumLon += p.lon;
                            sumAlt += (p.z_world != null ? p.z_world : (p.alt != null ? p.alt : 0));
                            count++;
                        } else if (p.x_world != null && p.y_world != null && p.z_world != null) {
                            // convert world Lambert back to geodetic
                            try {
                                const geo = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world);
                                if (geo) {
                                    sumLat += geo.lat;
                                    sumLon += geo.lon;
                                    sumAlt += geo.alt;
                                    count++;
                                }
                            } catch (e) { /* ignore conversion errors */ }
                        }
                    });
                    if (count > 0) {
                        const centroidLat = sumLat / count;
                        const centroidLon = sumLon / count;
                        const centroidAlt = sumAlt / count;
                        // set state camera position (geodetic)
                        State.setCameraPosition({ lat: centroidLat, lon: centroidLon, alt: centroidAlt });
                        // convert to Lambert for hidden field
                        try {
                            const lam = geodeticToLambert93(centroidLat, centroidLon, centroidAlt);
                            if (lam) {
                                const posField = document.getElementById('camPos');
                                if (posField) posField.value = `${lam.x.toFixed(1)} ${lam.y.toFixed(1)} ${lam.z.toFixed(1)}`;
                                // Sync visible fields but do not overwrite user tolerances
                                try { Camera.syncFromHiddenFields({ skipPositionTolerances: true }); } catch (e) { /* ignore */ }
                            }
                        } catch (e) { /* ignore conversion errors */ }
                    }
                }
            } catch (e) { console.warn('Failed to auto-position camera from points', e); }
            return res;
        },
        (img, filename) => IO.extractEXIFData(
            img,
            filename,
            state,
            Database.saveDatabase,
            Camera.syncFromHiddenFields,
            lambert93ToGeodetic,
            state.statusMessage
        ),
        IO.tryLoadTxtFile,
        updatePointsList,
        updateMap,
        draw,
        Camera.syncFromHiddenFields,
        state.statusMessage
    );
}

function saveData() {
    IO.saveData(
        state,
        (data) => IO.generateTxtFile(data, state.currentImageFile, state.currentImage, state.coordinateSystem, state.altitudeUnit),
        IO.downloadFile,
        state.statusMessage
    );
}

function saveDataWithEXIF() {
    IO.saveDataWithEXIF(
        state,
        (data) => IO.generateTxtFile(data, state.currentImageFile, state.currentImage, state.coordinateSystem, state.altitudeUnit),
        IO.downloadFile,
        (data, camera) => IO.embedEXIFAndSaveImage(
            data,
            camera,
            state.currentImageFile,
            IO.downloadFile,
            state.statusMessage
        )
    );
}

// Initialize application on page load
document.addEventListener('DOMContentLoaded', async () => {
    // Initialize UI elements
    UI.initializeUIElements();

    // Wire FOV/equiv display updates to camera input changes
    try {
        const sensorW = document.getElementById('camSensorW');
        const sensorH = document.getElementById('camSensorH');
        const focal = document.getElementById('camFocalVal');
        if (sensorW) sensorW.addEventListener('input', Camera.updateFOVDisplay);
        if (sensorH) sensorH.addEventListener('input', Camera.updateFOVDisplay);
        if (focal) focal.addEventListener('input', Camera.updateFOVDisplay);
        // Initialize display
        Camera.updateFOVDisplay();
    } catch (e) { console.warn('Failed to wire FOV display updates', e); }
     
    // Setup Position parameter toggle button
    try {
        const toggleAllPos = document.getElementById('toggleAllPos');
        const optPos0 = document.getElementById('optPos0');
        const optPos1 = document.getElementById('optPos1');
        const optPos2 = document.getElementById('optPos2');
         
        if (toggleAllPos && optPos0 && optPos1 && optPos2) {
            // Update master checkbox when individual checkboxes change
            const updateMasterCheckbox = () => {
                const allChecked = optPos0.checked && optPos1.checked && optPos2.checked;
                const anyChecked = optPos0.checked || optPos1.checked || optPos2.checked;
                toggleAllPos.indeterminate = anyChecked && !allChecked;
                toggleAllPos.checked = allChecked;
            };
             
            // Toggle all when master checkbox is clicked
            toggleAllPos.addEventListener('change', () => {
                optPos0.checked = toggleAllPos.checked;
                optPos1.checked = toggleAllPos.checked;
                optPos2.checked = toggleAllPos.checked;
                // Programmatic .checked= doesn't fire 'change' events, so sync hidden fields manually
                Camera.syncToHiddenFields();
            });
             
            // Update master checkbox when individual checkboxes change
            optPos0.addEventListener('change', updateMasterCheckbox);
            optPos1.addEventListener('change', updateMasterCheckbox);
            optPos2.addEventListener('change', updateMasterCheckbox);
             
            // Initialize master checkbox state
            updateMasterCheckbox();
        }
    } catch (e) { console.warn('Failed to wire Position toggle button', e); }
     
    // Assign UI elements to state
    state.canvas = UI.getCanvas();
    state.currentFilename = UI.getCurrentFilename();
    state.statusMessage = UI.getStatusMessage();
    state.pointsList = UI.getPointsList();
    state.pointCount = UI.getPointCount();
    
    // Initialize Leaflet map
    state.map = Map.initializeMap('map', [45.9, 6.8], 13);
    
    // Load database from localStorage
    const dbData = Database.loadDatabase();
    state.pointsDatabase = dbData;
    
    // Note: We don't restore points/camera on page load because there's no image.
    // Points will be auto-restored when the user loads an image that matches cached data.
    
    // Setup canvas event handlers
    state.canvas.addEventListener('mousedown', (e) => {
        Canvas.handleMouseDown(e, showEditPointMenu, showPointSelectionModal);
    });
    
    state.canvas.addEventListener('mousemove', (e) => {
        Canvas.handleMouseMove(e);
        draw();
    });
    
    state.canvas.addEventListener('mouseup', (e) => {
        Canvas.handleMouseUp(e, showEditPointMenu, showPointSelectionModal, autoSaveCurrentImage);
        updatePointsList();
        updateMap();
        projectCurrentPoints();
    });

    // Handle keyboard shortcuts (Altitude adjustment)
    document.addEventListener('keydown', (e) => {
        const ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;

        Canvas.handleKeyDown(e, () => {
             // Sync changes to database
             Canvas.selectedIndices.forEach(idx => {
                 const p = state.addedPoints[idx];
                 if (p && p.desc && state.pointsDatabase[p.desc]) {
                     // Ensure we use the updated z_world
                     const newZ = (typeof p.z_world === 'number') ? p.z_world : p.z;
                     state.pointsDatabase[p.desc].z = newZ;
                     state.pointsDatabase[p.desc].alt = newZ;
                 }
             });
             
             Database.saveDatabase();
             updatePointsList();
             updateMap(); 
             projectCurrentPoints();
             autoSaveCurrentImage();
        });
    });
    
        // Ctrl+Z undo handler for map point moves
        document.addEventListener('keydown', async (e) => {
            if (!((e.ctrlKey || e.metaKey) && e.key && e.key.toLowerCase() === 'z')) return;
            e.preventDefault();
            const action = State.popUndo();
            if (!action) {
                state.statusMessage.textContent = 'Nothing to undo';
                state.statusMessage.className = 'info';
                return;
            }

            try {
                if (action.type === 'move-selected') {
                    // try by index first, fallback to desc
                    let target = state.addedPoints[action.idx] || state.addedPoints.find(p => p.desc === action.desc);
                    if (target) {
                        target.lat = action.prev.lat;
                        target.lon = action.prev.lon;
                        target.x_world = action.prev.x_world;
                        target.y_world = action.prev.y_world;
                        target.z_world = action.prev.z_world;

                        if (state.pointsDatabase && state.pointsDatabase[action.desc]) {
                            state.pointsDatabase[action.desc] = {
                                lat: action.prev.lat,
                                lon: action.prev.lon,
                                alt: action.prev.z_world,
                                x: action.prev.x_world,
                                y: action.prev.y_world,
                                z: action.prev.z_world
                            };
                            Database.saveDatabase();
                        }

                        updatePointsList();
                        updateMap();
                        await projectCurrentPoints();
                        draw();
                        autoSaveCurrentImage();
                        state.statusMessage.textContent = `Undid move: ${action.desc}`;
                        state.statusMessage.className = 'info';
                    } else {
                        state.statusMessage.textContent = 'Undo target not found';
                        state.statusMessage.className = 'error';
                    }
                } else if (action.type === 'move-database') {
                    // restore database entry
                    state.pointsDatabase[action.desc] = {
                        lat: action.prev.lat,
                        lon: action.prev.lon,
                        alt: action.prev.alt,
                        x: action.prev.x,
                        y: action.prev.y,
                        z: action.prev.z
                    };
                    // update any selected/added points that reference this desc
                    state.addedPoints.forEach(p => {
                        if (p.desc === action.desc) {
                            p.lat = action.prev.lat;
                            p.lon = action.prev.lon;
                            p.x_world = action.prev.x;
                            p.y_world = action.prev.y;
                            p.z_world = action.prev.z;
                        }
                    });
                    Database.saveDatabase();
                    updatePointsList();
                    updateMap();
                    await projectCurrentPoints();
                    draw();
                    autoSaveCurrentImage();
                    state.statusMessage.textContent = `Undid move: ${action.desc}`;
                    state.statusMessage.className = 'info';
                }
            } catch (err) {
                console.error('Undo failed', err);
                state.statusMessage.textContent = `Undo failed: ${err.message}`;
                state.statusMessage.className = 'error';
            }
        });

        // Ctrl/Cmd + C : copy camera coordinates (Lat ; Lon ; Alt) to clipboard
        document.addEventListener('keydown', (e) => {
            if (!((e.ctrlKey || e.metaKey) && e.key && e.key.toLowerCase() === 'c')) return;
            // Do not override normal copy when typing in inputs/textareas/contenteditable
            const ae = document.activeElement;
            if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;

            e.preventDefault();

            // Try to get geodetic camera coords from State, fallback to hidden camPos conversion
            let lat = State.cameraPosition?.lat;
            let lon = State.cameraPosition?.lon;
            let alt = State.cameraPosition?.alt;

            if (!(Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(alt))) {
                const camPosVal = document.getElementById('camPos')?.value;
                if (camPosVal) {
                    const parts = camPosVal.trim().split(/\s+/);
                    if (parts.length >= 3) {
                        const x = parseFloat(parts[0]);
                        const y = parseFloat(parts[1]);
                        const z = parseFloat(parts[2]);
                        if (Number.isFinite(x) && Number.isFinite(y)) {
                            try {
                                const geo = lambert93ToGeodetic(x, y, z);
                                if (geo) { lat = geo.lat; lon = geo.lon; alt = geo.alt; }
                            } catch (err) { /* ignore conversion errors */ }
                        }
                    }
                }
            }

            if (!(Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(alt))) {
                state.statusMessage.textContent = 'No camera coordinates available to copy';
                state.statusMessage.className = 'error';
                return;
            }

            // Respect altitude unit preference for display
            const altUnit = state.altitudeUnit || 'meters';
            const displayAlt = (altUnit === 'feet') ? (alt * 3.28084) : alt;

            const text = `${lat.toFixed(6)} ; ${lon.toFixed(6)} ; ${displayAlt.toFixed(1)}`;

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(() => {
                    state.statusMessage.textContent = 'Camera coordinates copied to clipboard';
                    state.statusMessage.className = 'success';
                }).catch((err) => {
                    console.warn('Clipboard write failed', err);
                    state.statusMessage.textContent = 'Failed to copy to clipboard';
                    state.statusMessage.className = 'error';
                });
            } else {
                // Fallback for older browsers: create textarea
                const ta = document.createElement('textarea');
                ta.value = text;
                document.body.appendChild(ta);
                ta.select();
                try {
                    const ok = document.execCommand('copy');
                    state.statusMessage.textContent = ok ? 'Camera coordinates copied to clipboard' : 'Failed to copy to clipboard';
                    state.statusMessage.className = ok ? 'success' : 'error';
                } catch (err) {
                    state.statusMessage.textContent = 'Failed to copy to clipboard';
                    state.statusMessage.className = 'error';
                } finally {
                    document.body.removeChild(ta);
                }
            }
        });
    
    // Add click handler to zoom map to clicked point
    state.canvas.addEventListener('click', (e) => {
        const rect = state.canvas.getBoundingClientRect();
        const mouseX = (e.clientX - rect.left - State.offsetX) / State.scale;
        const mouseY = (e.clientY - rect.top - State.offsetY) / State.scale;
        
        // Find closest point within 10px radius
        let closestPoint = null;
        let closestDist = 10 / State.scale;
        
        state.addedPoints.forEach(p => {
            const dx = p.x_img - mouseX;
            const dy = p.y_img - mouseY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < closestDist) {
                closestPoint = p;
                closestDist = dist;
            }
        });
        
        // If found a point, center map on it
        if (closestPoint && closestPoint.lat && closestPoint.lon) {
            Map.centerMapOnPoint(state, closestPoint, lambert93ToGeodetic);
        }
    });
    
    state.canvas.addEventListener('wheel', (e) => {
        Canvas.handleWheel(e);
    });
    
    state.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    
    // Prevent default browser behavior for drag and drop globally
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => e.preventDefault());
    
    // Setup image drop zone on canvas container
    const canvasContainer = document.getElementById('canvasContainer');
    if (canvasContainer) {
        canvasContainer.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            canvasContainer.classList.add('dragover');
        });
        
        canvasContainer.addEventListener('dragleave', () => {
            canvasContainer.classList.remove('dragover');
        });
        
        canvasContainer.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            canvasContainer.classList.remove('dragover');
            
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                const file = files[0];
                if (file.type.startsWith('image/')) {
                    loadImage(file);
                } else {
                    state.statusMessage.textContent = 'Please drop an image file';
                    state.statusMessage.className = 'error';
                }
            }
        });
    }

    // Setup .txt file drop zone on Load .txt button
    const txtDropZone = document.getElementById('txtDropZone');
    if (txtDropZone) {
        txtDropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            txtDropZone.classList.add('dragover');
        });
        
        txtDropZone.addEventListener('dragleave', (e) => {
            // Only remove if we're leaving the actual element
            if (e.target === txtDropZone) {
                txtDropZone.classList.remove('dragover');
            }
        });
        
        txtDropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            txtDropZone.classList.remove('dragover');
            
            const files = e.dataTransfer.files;
            if (files && files.length > 0) {
                const file = files[0];
                if (file.type.startsWith('image/')) {
                    loadImage(file);
                } else if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                        try {
                            const content = event.target.result;
                            IO.parseTxtFile(
                                content,
                                file.name,
                                state,
                                Database.saveDatabase,
                                Camera.syncFromHiddenFields,
                                lambert93ToGeodetic,
                                geodeticToLambert93
                            );
                            updatePointsList();
                            updateMap();
                            draw();
                            autoSaveCurrentImage();
                            state.statusMessage.textContent = `✅ Loaded .txt file: ${file.name}`;
                            state.statusMessage.className = 'success';
                        } catch (error) {
                            console.error('Error parsing .txt file:', error);
                            state.statusMessage.textContent = `❌ Error parsing .txt file: ${error.message}`;
                            state.statusMessage.className = 'error';
                        }
                    };
                    reader.readAsText(file);
                } else {
                    state.statusMessage.textContent = 'Please drop an image or .txt file';
                    state.statusMessage.className = 'error';
                }
            }
        });
    }
    
    // Setup button event handlers
    const optimizeBtn = UI.getOptimizeBtn();
    if (optimizeBtn) {
        optimizeBtn.addEventListener('click', runOptimization);
    }
    
    const saveBtn = UI.getSaveBtn();
    if (saveBtn) {
        saveBtn.addEventListener('click', saveData);
    }
    
    const saveExifBtn = UI.getSaveExifBtn();
    if (saveExifBtn) {
        saveExifBtn.addEventListener('click', saveDataWithEXIF);
    }
    
    const exportCanvasBtn = document.getElementById('exportCanvasBtn');
    if (exportCanvasBtn) {
        exportCanvasBtn.addEventListener('click', () => {
            if (!state.currentImage) {
                state.statusMessage.textContent = 'No image loaded to export';
                state.statusMessage.className = 'error';
                return;
            }
            const success = Canvas.exportCanvasAsImage();
            if (success) {
                state.statusMessage.textContent = '✅ Canvas exported as PNG';
                state.statusMessage.className = 'success';
            } else {
                state.statusMessage.textContent = '❌ Failed to export canvas';
                state.statusMessage.className = 'error';
            }
        });
    }

    const exportImageWithPointsBtn = document.getElementById('exportImageWithPointsBtn');
    if (exportImageWithPointsBtn) {
        exportImageWithPointsBtn.addEventListener('click', () => {
            if (!state.currentImage) {
                state.statusMessage.textContent = 'No image loaded to export';
                state.statusMessage.className = 'error';
                return;
            }
            const success = Canvas.exportImageWithPointsAsJpg();
            if (success) {
                state.statusMessage.textContent = '✅ Image with points exported as JPG';
                state.statusMessage.className = 'success';
            } else {
                state.statusMessage.textContent = '❌ Failed to export image with points';
                state.statusMessage.className = 'error';
            }
        });
    }
    
    const exportDbBtn = UI.getExportDbBtn();
    if (exportDbBtn) {
        exportDbBtn.addEventListener('click', () => {
            Database.exportDatabase(state.pointsDatabase, IO.downloadFile);
        });
    }
    
    const importDbBtn = UI.getImportDbBtn();
    if (importDbBtn) {
        importDbBtn.addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = (e) => {
                // Delegate parsing/validation and database replacement to the Database module
                try {
                    Database.importDatabase(e, state.statusMessage, updateMap);
                } catch (err) {
                    // importDatabase may throw for string-mode parsing; show error
                    state.statusMessage.textContent = `Import failed: ${err.message}`;
                    state.statusMessage.className = 'error';
                }
            };
            input.click();
        });
    }
    
    // Setup .txt file loading
    const txtFileInput = document.getElementById('txtFileInput');
    if (txtFileInput) {
        txtFileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (file.type.startsWith('image/')) {
                loadImage(file);
            } else {
                IO.handleTxtFileLoad(
                    e,
                    (content, filename) => {
                        IO.parseTxtFile(
                            content,
                            filename,
                            state,
                            Database.saveDatabase,
                            Camera.syncFromHiddenFields,
                            lambert93ToGeodetic,
                            geodeticToLambert93
                        );
                        autoSaveCurrentImage();
                    },
                    updatePointsList,
                    updateMap,
                    draw,
                    state.statusMessage
                );
            }
            e.target.value = '';
        });
    }
    
    const resetZoomBtn = UI.getResetZoomBtn();
    if (resetZoomBtn) {
        resetZoomBtn.addEventListener('click', resetZoom);
    }

    // Magnifier button: cycle between zoom states
    const magnifierBtn = document.getElementById('magnifierBtn');
    let magnifierState = parseInt(localStorage.getItem('photogeo_magnifierState') || '0', 10);
    const _updateMagnifierUi = () => {
        if (!magnifierBtn) return;
        if (magnifierState === 0) { magnifierBtn.textContent = '🔍'; magnifierBtn.title = 'Zoom: all DB points + camera'; }
        else if (magnifierState === 1) { magnifierBtn.textContent = '🔎'; magnifierBtn.title = 'Zoom: selected points + camera'; }
        else { magnifierBtn.textContent = '📍'; magnifierBtn.title = 'Zoom: camera only'; }
    };
    _updateMagnifierUi();
    if (magnifierBtn) {
        magnifierBtn.addEventListener('click', () => {
            magnifierState = (magnifierState + 1) % 3;
            try { localStorage.setItem('photogeo_magnifierState', magnifierState.toString()); } catch (e) {}
            _updateMagnifierUi();
            try {
                if (magnifierState === 0) Map.zoomToAllAndCamera(state, lambert93ToGeodetic);
                else if (magnifierState === 1) Map.zoomToSelectedAndCamera(state, lambert93ToGeodetic);
                else Map.zoomToCamera(state);
            } catch (err) { console.warn('Magnifier action failed', err); }
        });
    }
    
    const showProjectedCheckbox = UI.getShowProjectedCheckbox();
    if (showProjectedCheckbox) {
        const _savedShowProjected = localStorage.getItem('photogeo_showProjected');
        if (_savedShowProjected !== null) showProjectedCheckbox.checked = _savedShowProjected === 'true';
        showProjectedCheckbox.addEventListener('change', () => {
            try { localStorage.setItem('photogeo_showProjected', showProjectedCheckbox.checked.toString()); } catch (e) {}
            draw();
            Map.drawFOVCone(state, lambert93ToGeodetic);
        });
    }
    
    // Setup camera parameter change handlers
    const debouncedProjection = Utils.debounce(async () => {
        try {
            // Ensure hidden fields reflect the latest individual inputs (angles/pos/sensor/etc.)
            Camera.syncToHiddenFields();
        } catch (e) {
            console.warn('Failed to sync hidden camera fields before projection:', e);
        }
        Map.updateCameraMarkerOnMap(state, lambert93ToGeodetic);
        Map.drawFOVCone(state, lambert93ToGeodetic);
        await projectCurrentPoints();
        autoSaveCurrentImage();
    }, 500);
    
    // Auto-update projections when camera parameters change
    const cameraInputs = [
        'camPosX', 'camPosY', 'camPosZ',
        'camAngAz', 'camAngTilt', 'camAngRoll',
        'camSensorW', 'camSensorH',
        'camFocalVal', 'camDistVal'
    ];
    cameraInputs.forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', debouncedProjection);
        }
    });
    
    // Add listeners for camera position changes to sync hidden fields
    ['camPosX', 'camPosY', 'camPosZ'].forEach(id => {
        const elem = document.getElementById(id);
        if (elem) {
            elem.addEventListener('input', Camera.syncToHiddenFields);
        }
    });
    
    // Add listeners for optimization checkboxes to sync hidden fields
    const optCheckboxes = ['optPos0', 'optPos1', 'optPos2', 'optAng0', 'optAng1', 'optAng2', 'optSensor0', 'optSensor1', 'optFocal', 'optDist'];
    optCheckboxes.forEach(id => {
        const elem = document.getElementById(id);
        if (elem) {
            elem.addEventListener('change', Camera.syncToHiddenFields);
        }
    });
    
    // Setup map click handler (added debug logging to trace clicks)
    try {
        if (typeof Map.handleMapClick === 'function') {
            state.map.on('click', (e) => Map.handleMapClick(e, showMapClickModal));
        } else {
            state.map.on('click', (e) => { /* handler missing */ });
        }
    } catch (err) {
        console.error('Failed to attach map click handler', err);
    }
    
    // Map offsets feature removed — no controls
    
    // Setup coordinate system and altitude unit options

    // Map Options modal logic: Display of Altitude toggle
    const displayAltitudeCheckbox = document.getElementById('displayAltitudeCheckbox');
    if (displayAltitudeCheckbox) {
        // Initialize checkbox from state
        displayAltitudeCheckbox.checked = State.displayAltitude;
        // Persist preference when changed
        displayAltitudeCheckbox.addEventListener('change', () => {
            State.setDisplayAltitude(displayAltitudeCheckbox.checked);
            try { localStorage.setItem('photogeo_displayAltitude', displayAltitudeCheckbox.checked.toString()); } catch (e) {}
            Canvas.draw();
        });
    }
    // Grounded toggle: persist preference and initialize
    const groundedCheckbox = document.getElementById('groundedCheckbox');
    if (groundedCheckbox) {
        // Load saved preference (default: false)
        try {
            const savedGrounded = localStorage.getItem('photogeo_grounded');
            if (savedGrounded !== null) groundedCheckbox.checked = (savedGrounded === 'true');
        } catch (e) { /* ignore localStorage errors */ }

        groundedCheckbox.addEventListener('change', () => {
            try { localStorage.setItem('photogeo_grounded', groundedCheckbox.checked.toString()); } catch (e) {}
        });
    }
    // Show pixel reprojection distances option
    const showPixelErrorsCheckbox = document.getElementById('showPixelErrorsCheckbox');
    if (showPixelErrorsCheckbox) {
        showPixelErrorsCheckbox.checked = State.showPixelErrors ?? true;
        showPixelErrorsCheckbox.addEventListener('change', () => {
            State.setShowPixelErrors(showPixelErrorsCheckbox.checked);
            Canvas.draw();
        });
    }
    const coordinateSystemSelect = document.getElementById('coordinateSystemSelect');
    if (coordinateSystemSelect) {
        // Load saved preference or use default
        const savedCoordSystem = localStorage.getItem('photogeo_coordinateSystem') || 'latlon';
        state.coordinateSystem = savedCoordSystem;
        coordinateSystemSelect.value = savedCoordSystem;
        
        coordinateSystemSelect.addEventListener('change', () => {
            state.coordinateSystem = coordinateSystemSelect.value;
            localStorage.setItem('photogeo_coordinateSystem', state.coordinateSystem);
            state.statusMessage.textContent = `Coordinate system changed to ${state.coordinateSystem === 'latlon' ? 'Lat/Lon' : 'Lambert 93'}`;
            state.statusMessage.className = 'success';
            // Update camera input display to match new coordinate system
            try {
                Camera.setCameraPositionString(document.getElementById('camPos').value);
                // Refresh displayed tolerances according to new coordinate system
                Camera.setPositionTolerancesString(document.getElementById('camPosTol')?.value);
            } catch (e) { console.warn('Failed to update camera display after coord change', e); }
            // If edit modal is open, adjust which fields are visible and convert their values
            const editModal = document.getElementById('editCoordsModal');
            if (editModal && editModal.style.display === 'flex') {
                const latlonFields = editModal.querySelector('#latlonFields');
                const lambertFields = editModal.querySelector('#lambertFields');
                if (state.coordinateSystem === 'latlon') {
                    if (latlonFields) latlonFields.style.display = 'block';
                    if (lambertFields) lambertFields.style.display = 'none';
                } else {
                    if (latlonFields) latlonFields.style.display = 'none';
                    if (lambertFields) lambertFields.style.display = 'block';
                }
                // Optionally convert values: if modal has a point loaded, re-populate through showMapClickModal handler via a semi-safe call
                const currentName = editModal.getAttribute('data-point-name');
                if (currentName) {
                    // Find point in addedPoints
                    const pt = state.addedPoints.find(p => p.desc === currentName);
                    if (pt) {
                        // Re-populate fields for the new coord system
                        if (state.coordinateSystem === 'latlon') {
                            editModal.querySelector('#editCoordsLat').value = pt.lat != null ? pt.lat.toFixed(6) : '';
                            editModal.querySelector('#editCoordsLon').value = pt.lon != null ? pt.lon.toFixed(6) : '';
                            const altUnit = state.altitudeUnit || 'meters';
                            const alt = altUnit === 'feet' ? (pt.z_world * 3.28084) : pt.z_world;
                            editModal.querySelector('#editCoordsZ').value = alt != null ? alt.toFixed(1) : '';
                        } else {
                            editModal.querySelector('#editCoordsX').value = pt.x_world != null ? pt.x_world.toFixed(1) : '';
                            editModal.querySelector('#editCoordsY').value = pt.y_world != null ? pt.y_world.toFixed(1) : '';
                            const altUnit = state.altitudeUnit || 'meters';
                            const alt = altUnit === 'feet' ? (pt.z_world * 3.28084) : pt.z_world;
                            editModal.querySelector('#editCoordsZ').value = alt != null ? alt.toFixed(1) : '';
                        }
                    }
                }
            }
        });
    }
    
    const altitudeUnitSelect = document.getElementById('altitudeUnitSelect');
    if (altitudeUnitSelect) {
        // Load saved preference or use default
        const savedAltUnit = localStorage.getItem('photogeo_altitudeUnit') || 'meters';
        state.altitudeUnit = savedAltUnit;
        altitudeUnitSelect.value = savedAltUnit;
        
        altitudeUnitSelect.addEventListener('change', () => {
            state.altitudeUnit = altitudeUnitSelect.value;
            localStorage.setItem('photogeo_altitudeUnit', state.altitudeUnit);
            state.statusMessage.textContent = `Altitude unit changed to ${state.altitudeUnit}`;
            state.statusMessage.className = 'success';
            // Update camera input display to reflect unit change
            try {
                Camera.setCameraPositionString(document.getElementById('camPos').value);
                // Update displayed tolerances to use new altitude unit
                Camera.setPositionTolerancesString(document.getElementById('camPosTol')?.value);
            } catch (e) { console.warn('Failed to update camera display after alt unit change', e); }
        });
    }

    function updateCameraHeaders() {
        const coord = state.coordinateSystem;
        const altUnit = state.altitudeUnit;
        const lblX = document.getElementById('camPosLabelX');
        const lblY = document.getElementById('camPosLabelY');
        const lblZ = document.getElementById('camPosLabelZ');
        if (lblX && lblY && lblZ) {
            // Preserve existing child nodes (checkbox inputs). Update only the leading text node if present.
            const setLabelText = (el, text) => {
                if (!el) return;
                const first = el.firstChild;
                if (first && first.nodeType === Node.TEXT_NODE) {
                    first.nodeValue = text;
                } else {
                    // Fallback: replace textContent but try to re-add any input child if it exists
                    const input = el.querySelector('input');
                    el.textContent = text;
                    if (input) el.appendChild(input);
                }
            };

            if (coord === 'lambert93') {
                setLabelText(lblX, 'X (m) ');
                setLabelText(lblY, 'Y (m) ');
            } else {
                setLabelText(lblX, 'Lat (°) ');
                setLabelText(lblY, 'Lon (°) ');
            }
            setLabelText(lblZ, `Z (${altUnit === 'feet' ? 'ft' : 'm'}) `);
            // Update tolerance input placeholders to reflect units
            try {
                const tolX = document.getElementById('camPosTolX');
                const tolY = document.getElementById('camPosTolY');
                const tolZ = document.getElementById('camPosTolZ');
                if (tolX) tolX.placeholder = (coord === 'lambert93') ? 'm' : '°';
                if (tolY) tolY.placeholder = (coord === 'lambert93') ? 'm' : '°';
                if (tolZ) tolZ.placeholder = (altUnit === 'feet') ? 'ft' : 'm';
            } catch (e) { /* ignore */ }
        }
    }

    // Update headers when user changes settings
    if (coordinateSystemSelect) {
        coordinateSystemSelect.addEventListener('change', () => updateCameraHeaders());
    }
    if (altitudeUnitSelect) {
        altitudeUnitSelect.addEventListener('change', () => updateCameraHeaders());
    }
    // initialize
    updateCameraHeaders();
    
    // Setup coordinate system edit modal
    const editCoordsModal = document.getElementById('editCoordsModal');
    if (editCoordsModal) {
        const editCoordsApplyBtn = document.getElementById('editCoordsApplyBtn');
        const editCoordsCloseButtons = document.querySelectorAll('.edit-coords-close');
        // ESC key handler
        const editCoordsEscHandler = (e) => {
            if (e.key === 'Escape' && editCoordsModal.style.display === 'flex') {
                editCoordsModal.style.display = 'none';
            }
        };
        document.addEventListener('keydown', editCoordsEscHandler);
        // Ensure modal fields reflect the global coordinate system when opened
        const _latlonFields = editCoordsModal.querySelector('#latlonFields');
        const _lambertFields = editCoordsModal.querySelector('#lambertFields');
        if (state.coordinateSystem === 'latlon') {
            if (_latlonFields) _latlonFields.style.display = 'block';
            if (_lambertFields) _lambertFields.style.display = 'none';
        } else {
            if (_latlonFields) _latlonFields.style.display = 'none';
            if (_lambertFields) _lambertFields.style.display = 'block';
        }
        
        if (editCoordsApplyBtn) {
            editCoordsApplyBtn.addEventListener('click', async () => {
                // Determine the point name: if modal was opened for editing, the
                // attribute `data-point-name` is set. Otherwise read the input field
                // to get the user-entered name for adding a new point.
                let originalPointName = editCoordsModal.getAttribute('data-point-name');
                let newPointName = (editCoordsModal.querySelector('#editCoordsPointName')?.value || '').trim();
                let pointName = originalPointName; // Default to original name for coordinate updates

                // If editing an existing point (originalPointName is set)
                if (originalPointName) {
                    // Check if name has changed
                    if (newPointName && newPointName !== originalPointName) {
                        // Check if new name already exists (prevent overwrite of another point)
                        if (state.pointsDatabase[newPointName]) {
                            if (!confirm(`Point "${newPointName}" already exists. Overwrite it?`)) {
                                return;
                            }
                        }
                        
                        // Rename in database: copy data to new key, delete old key
                        if (state.pointsDatabase[originalPointName]) {
                            state.pointsDatabase[newPointName] = { ...state.pointsDatabase[originalPointName] };
                            delete state.pointsDatabase[originalPointName];
                        }
                        
                        // Rename in addedPoints list
                        state.addedPoints.forEach(p => {
                            if (p.desc === originalPointName) {
                                p.desc = newPointName;
                            }
                        });
                        
                        // Update originalPointName to new name for subsequent coordinate updates
                        pointName = newPointName;
                    }
                } else {
                    // Creating a new point
                    pointName = newPointName;
                }

                const coordSystem = state.coordinateSystem || 'latlon';
                let x, y, z, lat, lon;
                // Collect inputs according to global coordinate system and convert to internal (Lambert meters)
                let v1, v2;
                if (coordSystem === 'lambert93') {
                    v1 = editCoordsModal.querySelector('#editCoordsX')?.value;
                    v2 = editCoordsModal.querySelector('#editCoordsY')?.value;
                } else {
                    v1 = editCoordsModal.querySelector('#editCoordsLat')?.value;
                    v2 = editCoordsModal.querySelector('#editCoordsLon')?.value;
                }
                const altInput = editCoordsModal.querySelector('#editCoordsZ')?.value;
                const conv = Coords.convertDisplayToInternal({ v1, v2, alt: altInput }, (coordSystem === 'latlon' ? 'latlon' : 'lambert93'), state.altitudeUnit);
                x = conv.x; y = conv.y; z = conv.z; lat = conv.lat; lon = conv.lon;
                // Validate converted coordinates
                if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
                    state.statusMessage.textContent = 'Invalid coordinates entered';
                    state.statusMessage.className = 'error';
                    return;
                }
                
                if (state.pointsDatabase[pointName]) {
                    state.pointsDatabase[pointName].x = x;
                    state.pointsDatabase[pointName].y = y;
                    state.pointsDatabase[pointName].z = z;
                    state.pointsDatabase[pointName].lat = lat;
                    state.pointsDatabase[pointName].lon = lon;
                    state.pointsDatabase[pointName].alt = z;
                    
                    state.addedPoints.forEach(p => {
                        if (p.desc === pointName) {
                            p.x_world = x;
                            p.y_world = y;
                            p.z_world = z;
                            p.lat = lat;
                            p.lon = lon;
                        }
                    });
                    
                    Database.saveDatabase();
                    updatePointsList();
                    updateMap();
                    await projectCurrentPoints();
                    draw();
                    autoSaveCurrentImage();
                    
                    state.statusMessage.textContent = `Updated coordinates for "${pointName}"`;
                    state.statusMessage.className = 'success';
                }
                else {
                    // If no existing DB entry with this name, interpret as either
                    // - empty name => set camera position
                    // - non-empty name => add new database point
                    if (!pointName || pointName.trim() === '') {
                        // No name provided -> set camera position (match legacy behavior)
                        const camPosField = document.getElementById('camPos');
                        if (camPosField) {
                            camPosField.value = `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
                        }

                        // Recompute camera angles from added points (legacy algorithm)
                        try {
                            const camVal = document.getElementById('camPos')?.value || '';
                            const angles = Modals.estimateCameraAngles(camVal, state.addedPoints, [
                                state.currentImage?.width || 2000,
                                state.currentImage?.height || 1500
                            ]);
                            if (angles) {
                                const angField = document.getElementById('camAng');
                                const angTolField = document.getElementById('camAngTol');
                                if (angField) angField.value = `${angles.azimuth}* ${angles.tilt}* ${angles.roll}*`;
                                if (angTolField) angTolField.value = '30 10 5';
                            } else {
                                // If no points to infer from, only set defaults when empty
                                const currentAngles = document.getElementById('camAng')?.value;
                                const angTolField = document.getElementById('camAngTol');
                                if (!currentAngles || currentAngles === '0 0 0') {
                                    const angField = document.getElementById('camAng');
                                    if (angField) angField.value = '0* 0* 0*';
                                    if (angTolField) angTolField.value = '30 10 5';
                                }
                            }
                        } catch (err) { /* ignore angle estimation errors */ }


                        // Update in-memory cameraPosition for map display (geodetic + Lambert)
                        try {
                            state.cameraPosition = { lat: lat, lon: lon, alt: z, x: x, y: y, z: z };
                        } catch (e) { /* ignore */ }

                        // Sync visible camera fields from hidden values (do not overwrite tolerances)
                        try { Camera.syncFromHiddenFields({ skipPositionTolerances: true }); } catch (err) { /* ignore */ }

                        // Force map update and reproject
                        state.mapViewInitialized = false;
                        updateMap();
                        try { await projectCurrentPoints(); } catch (err) { /* ignore */ }
                        draw();

                        state.statusMessage.textContent = `Camera position set to: ${Math.round(x)}, ${Math.round(y)}, ${Math.round(z)}m`;
                        state.statusMessage.className = 'success';
                    } else {
                        // Add new database point
                        if (state.pointsDatabase[pointName]) {
                            alert(`A point named "${pointName}" already exists!`);
                        } else {
                            state.pointsDatabase[pointName] = {
                                lat: lat,
                                lon: lon,
                                alt: z,
                                x: x,
                                y: y,
                                z: z
                            };

                            try { Database.saveDatabase(); } catch (err) { console.warn('saveDatabase failed', err); }
                            updatePointsList();
                            updateMap();
                            try { projectCurrentPoints(); } catch (err) { /* ignore */ }
                            draw();

                            state.statusMessage.textContent = `Added new database point: ${pointName} at altitude ${Math.round(z)}m`;
                            state.statusMessage.className = 'success';
                        }
                    }
                }

                editCoordsModal.style.display = 'none';
            });
        }
        
        // Close buttons (Cancel and X) — simply close modal without setting camera
        editCoordsCloseButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                try {
                    // Clear any mapClick dataset markers (we don't act on cancel anymore)
                    try { delete editCoordsModal.dataset.mapClick; } catch (e) { /* ignore */ }
                } finally {
                    if (editCoordsModal) editCoordsModal.style.display = 'none';
                }
            });
        });
    }

    // Global ESC handler: close any open point-modal dialogs (map click, edit, point selection, options)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.point-modal').forEach(modal => {
                try {
                    if (modal.style && modal.style.display && modal.style.display !== 'none') {
                        modal.style.display = 'none';
                    }
                } catch (err) {
                    // ignore
                }
            });
        }
    });
    
    // Restore last session if available
    const lastImageName = localStorage.getItem('photogeo_last_image');
    // Restore last session if available
    
    if (lastImageName) {
        const cachedImageData = localStorage.getItem(`photogeo_image_${lastImageName}`);
                // cached image data appears valid
        // Check if it's actually image data (data URL) and not metadata JSON
        if (cachedImageData && cachedImageData.startsWith('data:image')) {
            const img = new Image();
            img.onload = () => {
                state.currentImage = img;
                State.setCurrentImage(img);
                state.currentFilename.textContent = lastImageName;
                
                // Create a fake File object for autosave to work
                state.currentImageFile = { name: lastImageName };
                
                // Load associated data
                const dataLoaded = IO.loadAssociatedData(
                    lastImageName,
                    state,
                    lambert93ToGeodetic,
                    geodeticToLambert93,
                    Camera.syncFromHiddenFields,
                    state.statusMessage
                );
                
                // session restored
                
                resetZoom();
                updatePointsList();
                updateMap();
                draw();
                
                state.statusMessage.textContent = `Restored session: ${lastImageName} (${state.addedPoints.length} points)`;
                state.statusMessage.className = 'info';
            };
            img.src = cachedImageData;
        } else {
            // Try IndexedDB fallback if marked as stored there
            const idbFlag = localStorage.getItem(`photogeo_image_idb_${lastImageName}`);
            if (idbFlag) {
                try {
                    const stored = await ImageStore.loadImage(lastImageName);
                    if (stored) {
                        const img = new Image();
                        img.onload = () => {
                            state.currentImage = img;
                            State.setCurrentImage(img);
                            state.currentFilename.textContent = lastImageName;
                            state.currentImageFile = { name: lastImageName };
                            const dataLoaded = IO.loadAssociatedData(
                                lastImageName,
                                state,
                                lambert93ToGeodetic,
                                geodeticToLambert93,
                                Camera.syncFromHiddenFields,
                                state.statusMessage
                            );
                            resetZoom();
                            updatePointsList();
                            updateMap();
                            draw();

                            state.statusMessage.textContent = `Restored session from IndexedDB: ${lastImageName} (${state.addedPoints.length} points)`;
                            state.statusMessage.className = 'info';
                        };
                        img.src = stored;
                    }
                } catch (err) {
                    console.warn('Failed to load image from IndexedDB:', err);
                }
            }
        }
    }
    
    // Setup resize handlers for split panels
    setupResizeHandlers();
});

// Setup split panel resize handlers
function setupResizeHandlers() {
    const gutter = document.getElementById('gutter');
    const hGutter = document.getElementById('hGutter');
    const leftPanel = document.getElementById('leftPanel');
    const topSection = document.getElementById('topSection');
    const bottomSection = document.getElementById('bottomSection');
    
    if (!gutter || !hGutter || !leftPanel || !topSection || !bottomSection) return;
    
    let isResizing = false;
    let isHResizing = false;
    
    gutter.addEventListener('mousedown', () => isResizing = true);
    hGutter.addEventListener('mousedown', () => isHResizing = true);
    
    document.addEventListener('mousemove', (e) => {
        if (isResizing) {
            const containerWidth = document.querySelector('.split-container').offsetWidth;
            const newWidth = (e.clientX / containerWidth) * 100;
            if (newWidth > 20 && newWidth < 80) {
                leftPanel.style.flex = `0 0 ${newWidth}%`;
            }
        }
        
        if (isHResizing) {
            const containerHeight = document.getElementById('rightPanel').offsetHeight;
            const newHeight = (e.clientY - topSection.offsetTop) / containerHeight * 100;
            if (newHeight > 20 && newHeight < 80) {
                bottomSection.style.flex = `0 0 ${100 - newHeight}%`;
            }
        }
    });
    
    document.addEventListener('mouseup', () => {
        isResizing = false;
        isHResizing = false;
        if (state.map) state.map.invalidateSize();
    });
}

