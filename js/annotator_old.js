/**
 * PhotoGeo Annotator - Client-Side Only Version with WASM Optimization
 * No backend required - everything runs in the browser
 */

import { lambert93ToGeodetic, geodeticToLambert93 } from '../src/geodesy.js';
import { optimizePhotoGeo } from '../src/photogeo.js';
import { projectPoint } from '../src/projections.js';

// Elements - declared here, initialized in DOMContentLoaded
let canvasContainer, canvas, ctx, pointsList, pointCount, saveBtn, saveExifBtn, optimizeBtn;
let statusMessage, cursorPos, showProjectedCheckbox, currentFilename;

// State
let currentImage = null;
let currentImageFile = null;
let scale = 1.0;
let offsetX = 0;
let offsetY = 0;
let isDragging = false;
let isDraggingPoint = false;
let draggedPointIndex = -1;
let startX, startY;
let startMousePos = null;
let addedPoints = [];
let projectedPoints = [];

// Debounce utility function
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

let pointsDatabase = {};

// Map State
let map = null;
let mapMarkers = [];
let cameraMarker = null;
let fovCone = null;
let highlightedMarker = null;
let originalMarkerIcon = null;
let cameraPosition = null;
let mapViewInitialized = false;

// Map display offsets (for coordinate transformation)
let mapOffsetX = 0;
let mapOffsetY = 0;

// Helper functions for coordinate offset transformation
function applyOffsetToLambert(x, y, z) {
    // Display coordinates = Real coordinates + Offset
    return { x: x + mapOffsetX, y: y + mapOffsetY, z: z };
}

function removeOffsetFromLambert(x, y, z) {
    // Real coordinates = Display coordinates - Offset
    return { x: x - mapOffsetX, y: y - mapOffsetY, z: z };
}

function lambertToGeodeticWithOffset(x, y, z) {
    // Apply offset before converting to geodetic (for display)
    const offsetCoords = applyOffsetToLambert(x, y, z);
    return lambert93ToGeodetic(offsetCoords.x, offsetCoords.y, offsetCoords.z);
}

function geodeticToLambertWithOffset(lat, lon, alt) {
    // Convert to Lambert, then remove offset (to get real coordinates)
    const lambert = geodeticToLambert93(lat, lon, alt);
    return removeOffsetFromLambert(lambert.x, lambert.y, lambert.z);
}

// === Helper Functions for New UI ===

// Get camera position as string with asterisks based on checkboxes
function getCameraPositionString() {
    const x = parseFloat(document.getElementById('camPosX').value).toFixed(1);
    const y = parseFloat(document.getElementById('camPosY').value).toFixed(1);
    const z = parseFloat(document.getElementById('camPosZ').value).toFixed(1);
    const opt0 = document.getElementById('optPos0').checked;
    const opt1 = document.getElementById('optPos1').checked;
    const opt2 = document.getElementById('optPos2').checked;
    return `${x}${opt0?'*':''} ${y}${opt1?'*':''} ${z}${opt2?'*':''}`;
}

// Set camera position from string (with asterisks)
function setCameraPositionString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 3) {
        const x = parseFloat(parts[0].replace('*', ''));
        const y = parseFloat(parts[1].replace('*', ''));
        const z = parseFloat(parts[2].replace('*', ''));
        document.getElementById('camPosX').value = x;
        document.getElementById('camPosY').value = y;
        document.getElementById('camPosZ').value = z;

        document.getElementById('optPos0').checked = parts[0].endsWith('*');
        document.getElementById('optPos1').checked = parts[1].endsWith('*');
        document.getElementById('optPos2').checked = parts[2].endsWith('*');
        updateCameraLatLonDisplay();
    }
}

// Get camera angles as string with asterisks
function getCameraAnglesString() {
    const az = document.getElementById('camAngAz').value;
    const tilt = document.getElementById('camAngTilt').value;
    const roll = document.getElementById('camAngRoll').value;
    const opt0 = document.getElementById('optAng0').checked;
    const opt1 = document.getElementById('optAng1').checked;
    const opt2 = document.getElementById('optAng2').checked;
    return `${az}${opt0?'*':''} ${tilt}${opt1?'*':''} ${roll}${opt2?'*':''}`;
}

// Set camera angles from string
function setCameraAnglesString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 3) {
        document.getElementById('camAngAz').value = parseFloat(parts[0].replace('*', ''));
        document.getElementById('camAngTilt').value = parseFloat(parts[1].replace('*', ''));
        document.getElementById('camAngRoll').value = parseFloat(parts[2].replace('*', ''));
        document.getElementById('optAng0').checked = parts[0].endsWith('*');
        document.getElementById('optAng1').checked = parts[1].endsWith('*');
        document.getElementById('optAng2').checked = parts[2].endsWith('*');
    }
}

// Get camera sensor as string with asterisks
function getCameraSensorString() {
    const w = document.getElementById('camSensorW').value;
    const h = document.getElementById('camSensorH').value;
    const opt0 = document.getElementById('optSensor0').checked;
    const opt1 = document.getElementById('optSensor1').checked;
    return `${w}${opt0?'*':''} ${h}${opt1?'*':''}`;
}

// Set camera sensor from string
function setCameraSensorString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 2) {
        document.getElementById('camSensorW').value = parseFloat(parts[0].replace('*', ''));
        document.getElementById('camSensorH').value = parseFloat(parts[1].replace('*', ''));
        document.getElementById('optSensor0').checked = parts[0].endsWith('*');
        document.getElementById('optSensor1').checked = parts[1].endsWith('*');
    }
}

// Get focal as string with asterisk
function getCameraFocalString() {
    const val = document.getElementById('camFocalVal').value;
    const opt = document.getElementById('optFocal').checked;
    return `${val}${opt?'*':''}`;
}

// Set focal from string
function setCameraFocalString(str) {
    document.getElementById('camFocalVal').value = parseFloat(str.replace('*', ''));
    document.getElementById('optFocal').checked = str.endsWith('*');
}

// Get distortion as string with asterisk
function getCameraDistortionString() {
    const val = document.getElementById('camDistVal').value;
    const opt = document.getElementById('optDist').checked;
    return `${val}${opt?'*':''}`;
}

// Set distortion from string
function setCameraDistortionString(str) {
    const val = parseFloat(str.replace('*', ''));
    document.getElementById('camDistVal').value = val;
    document.getElementById('optDist').checked = str.endsWith('*');
}

// Update lat/lon/alt display from XYZ
function updateCameraLatLonDisplay() {
    const x = parseFloat(document.getElementById('camPosX').value);
    const y = parseFloat(document.getElementById('camPosY').value);
    const z = parseFloat(document.getElementById('camPosZ').value);
    
    if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
        const geodetic = lambert93ToGeodetic(x, y, z);
        if (geodetic) {
            document.getElementById('camLat').textContent = geodetic.lat.toFixed(6);
            document.getElementById('camLon').textContent = geodetic.lon.toFixed(6);
            document.getElementById('camAlt').textContent = geodetic.alt.toFixed(1) + 'm';
            return;
        }
    }
    document.getElementById('camLat').textContent = '-';
    document.getElementById('camLon').textContent = '-';
    document.getElementById('camAlt').textContent = '-';
}

// Get position tolerances as string
function getPositionTolerancesString() {
    const x = document.getElementById('camPosTolX').value;
    const y = document.getElementById('camPosTolY').value;
    const z = document.getElementById('camPosTolZ').value;
    return `${x} ${y} ${z}`;
}

// Set position tolerances from string
function setPositionTolerancesString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 3) {
        document.getElementById('camPosTolX').value = parseFloat(parts[0]);
        document.getElementById('camPosTolY').value = parseFloat(parts[1]);
        document.getElementById('camPosTolZ').value = parseFloat(parts[2]);
    }
}

// Get angles tolerances as string
function getAnglesTolerancesString() {
    const az = document.getElementById('camAngTolAz').value;
    const tilt = document.getElementById('camAngTolTilt').value;
    const roll = document.getElementById('camAngTolRoll').value;
    return `${az} ${tilt} ${roll}`;
}

// Set angles tolerances from string
function setAnglesTolerancesString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 3) {
        document.getElementById('camAngTolAz').value = parseFloat(parts[0]);
        document.getElementById('camAngTolTilt').value = parseFloat(parts[1]);
        document.getElementById('camAngTolRoll').value = parseFloat(parts[2]);
    }
}

// Sync individual fields to hidden fields (for backward compatibility)
function syncToHiddenFields() {
    const posStr = getCameraPositionString();
    document.getElementById('camPos').value = posStr;

    document.getElementById('camPosTol').value = getPositionTolerancesString();
    document.getElementById('camAng').value = getCameraAnglesString();
    document.getElementById('camAngTol').value = getAnglesTolerancesString();
    document.getElementById('camSensor').value = getCameraSensorString();
    document.getElementById('camFocal').value = getCameraFocalString();
    document.getElementById('camDist').value = getCameraDistortionString();
    updateCameraLatLonDisplay();
}

// Sync hidden fields to individual fields (when loading data)
function syncFromHiddenFields() {

    setCameraPositionString(document.getElementById('camPos').value);
    setPositionTolerancesString(document.getElementById('camPosTol').value);
    setCameraAnglesString(document.getElementById('camAng').value);
    setAnglesTolerancesString(document.getElementById('camAngTol').value);
    setCameraSensorString(document.getElementById('camSensor').value);
    setCameraFocalString(document.getElementById('camFocal').value);
    setCameraDistortionString(document.getElementById('camDist').value);
    updateCameraLatLonDisplay();
    // Update FOV display when loading data
    updateFOVDisplay();

}

// Update FOV display when sensor or focal changes
function updateFOVDisplay() {
    try {
        const sensorStr = getCameraSensorString().replace(/\*/g, '');
        const sensorParts = sensorStr.split(/\s+/).map(s => parseFloat(s));
        const focalStr = getCameraFocalString().replace(/\*/g, '');
        const focal = parseFloat(focalStr);
        

        
        if (sensorParts.length >= 2 && focal > 0) {
            const sensorWidth = sensorParts[0];
            const sensorHeight = sensorParts[1];
            const fovHoriz = 2 * Math.atan(sensorWidth / (2 * focal)) * 180 / Math.PI;
            const fovVert = 2 * Math.atan(sensorHeight / (2 * focal)) * 180 / Math.PI;
            const equiv35mm = (36 / sensorWidth) * focal;
            

            
            document.getElementById('fovDisplay').textContent = `FOV: H=${fovHoriz.toFixed(1)}° V=${fovVert.toFixed(1)}°`;
            document.getElementById('equiv35mmDisplay').textContent = `Equiv 35mm: ${equiv35mm.toFixed(0)}mm`;
        } else {

        }
    } catch (e) {
        document.getElementById('fovDisplay').textContent = 'FOV: H=-- V=--';
        document.getElementById('equiv35mmDisplay').textContent = 'Equiv 35mm: --mm';
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    // Get DOM elements - use querySelector for canvas-container like original
    canvasContainer = document.querySelector('.canvas-container');
    canvas = document.getElementById('imageCanvas');
    ctx = canvas.getContext('2d');
    pointsList = document.getElementById('pointsList'); // Optional - may not exist
    pointCount = document.getElementById('pointCount'); // Optional - may not exist
    saveBtn = document.getElementById('saveBtn');
    saveExifBtn = document.getElementById('saveExifBtn');
    optimizeBtn = document.getElementById('optimizeBtn');
    statusMessage = document.getElementById('statusMessage');
    cursorPos = document.getElementById('cursorPos');
    showProjectedCheckbox = document.getElementById('showProjected');
    currentFilename = document.getElementById('currentFilename');
    
    // Verify critical elements exist
    if (!canvasContainer || !canvas || !ctx) {
        console.error('Critical canvas elements not found!', {canvasContainer, canvas, ctx});
        return;
    }
    
    if (!saveBtn || !optimizeBtn || !showProjectedCheckbox) {
        console.error('Critical UI elements not found!', {saveBtn, optimizeBtn, showProjectedCheckbox});
        return;
    }
    
    // Add event listeners to sync individual fields with hidden fields
    const posFields = ['camPosX', 'camPosY', 'camPosZ', 'camPosTolX', 'camPosTolY', 'camPosTolZ'];
    const angFields = ['camAngAz', 'camAngTilt', 'camAngRoll', 'camAngTolAz', 'camAngTolTilt', 'camAngTolRoll'];
    const sensorFields = ['camSensorW', 'camSensorH'];
    const optFields = ['optPos0', 'optPos1', 'optPos2', 'optAng0', 'optAng1', 'optAng2', 'optSensor0', 'optSensor1', 'optFocal', 'optDist'];
    
    [...posFields, ...angFields, ...sensorFields, 'camFocalVal', 'camDistVal'].forEach(id => {
        const elem = document.getElementById(id);
        if (elem) {
            elem.addEventListener('input', syncToHiddenFields);
        }
    });
    
    optFields.forEach(id => {
        const elem = document.getElementById(id);
        if (elem) {
            elem.addEventListener('change', syncToHiddenFields);
        }
    });
    
    // Initialize individual fields from hidden fields (use hidden field defaults)
    syncFromHiddenFields();
    
    // Load database
    pointsDatabase = loadDatabase();
    
    // Initialize
    initMap();
    setupEventListeners();
});

// LocalStorage database (replaces database.csv)
function loadDatabase() {
    const stored = localStorage.getItem('photogeo_points_database');
    return stored ? JSON.parse(stored) : {};
}

function saveDatabase() {
    localStorage.setItem('photogeo_points_database', JSON.stringify(pointsDatabase));
}

function exportDatabase() {
    const dbJson = JSON.stringify(pointsDatabase, null, 2);
    const blob = new Blob([dbJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `photogeo_database_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    statusMessage.textContent = `Exported ${Object.keys(pointsDatabase).length} points to JSON file`;
    statusMessage.className = 'success';
}

function importDatabase(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const imported = JSON.parse(event.target.result);
            
            // Validate structure
            let validPoints = 0;
            for (const [desc, point] of Object.entries(imported)) {
                if (point.lat && point.lon && point.alt !== undefined && point.x && point.y && point.z) {
                    validPoints++;
                } else {
                    console.warn(`Invalid point structure for "${desc}":`, point);
                }
            }
            
            if (validPoints === 0) {
                statusMessage.textContent = 'Import failed: No valid points found in file';
                statusMessage.className = 'error';
                return;
            }
            
            // Confirm import
            const proceed = confirm(`Import ${validPoints} points? This will replace your current database (${Object.keys(pointsDatabase).length} points).`);
            if (!proceed) {
                statusMessage.textContent = 'Import cancelled';
                statusMessage.className = 'info';
                return;
            }
            
            // Replace database
            pointsDatabase = imported;
            saveDatabase();
            updateMap();
            
            statusMessage.textContent = `Imported ${validPoints} points successfully`;
            statusMessage.className = 'success';
        } catch (error) {
            console.error('Import error:', error);
            statusMessage.textContent = `Import failed: ${error.message}`;
            statusMessage.className = 'error';
        }
    };
    reader.readAsText(file);
    
    // Reset file input
    e.target.value = '';
}


function autoSaveCurrentImage() {
    if (!currentImageFile || !currentImage) return;
    
    const camera = {
        position: document.getElementById('camPos').value,
        position_tolerances: document.getElementById('camPosTol').value,
        angles: document.getElementById('camAng').value,
        angles_tolerance: document.getElementById('camAngTol').value,
        sensor_size: document.getElementById('camSensor').value,
        focal: document.getElementById('camFocal').value,
        focal_tolerance: document.getElementById('camFocalTol').value,
        distortion: document.getElementById('camDist').value
    };
    
    const data = {
        points: addedPoints,
        camera,
        projectedPoints,
        camera_latlon: cameraPosition
    };
    
    const key = `photogeo_${currentImageFile.name}`;
    localStorage.setItem(key, JSON.stringify(data));

}

function clearOldCachedImages() {
    // Remove old cached images to free up space, keeping only the most recent one
    const lastImage = localStorage.getItem('photogeo_last_image');
    const keys = Object.keys(localStorage);
    
    for (const key of keys) {
        if (key.startsWith('photogeo_image_') && key !== `photogeo_image_${lastImage}`) {
            try {
                localStorage.removeItem(key);

            } catch (e) {
                console.warn('Error removing cached image:', e);
            }
        }
    }
}

// Initialize Leaflet map
function initMap() {
    map = L.map('map').setView([46.5, 2.5], 6);
    
    // Define base layers
    const baseLayers = {
        'OpenStreetMap': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19
        }),
        'Satellite (Esri)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri',
            maxZoom: 18
        }),
        'Topo (OpenTopoMap)': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors, SRTM | © OpenTopoMap',
            maxZoom: 19,
            maxNativeZoom: 17
        }),
        'Terrain (Stamen)': L.tileLayer('https://stamen-tiles.a.ssl.fastly.net/terrain/{z}/{x}/{y}.jpg', {
            attribution: 'Map tiles by Stamen Design, under CC BY 3.0. Data by OpenStreetMap, under ODbL.',
            maxZoom: 18
        })
    };
    
    // Define overlay layers
    const overlayLayers = {
        'Labels': L.tileLayer('https://stamen-tiles.a.ssl.fastly.net/terrain-labels/{z}/{x}/{y}.png', {
            attribution: 'Map tiles by Stamen Design',
            maxZoom: 18
        })
    };
    
    // Add default layer
    baseLayers['OpenStreetMap'].addTo(map);
    
    // Add layer control
    L.control.layers(baseLayers, overlayLayers, { position: 'topright' }).addTo(map);
    
    map.on('click', handleMapClick);
}

function setupEventListeners() {

    
    // Prevent context menu globally on the entire document
    document.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
    }, true);
    
    // Prevent default browser behavior for drag and drop globally (like original)
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => e.preventDefault());
    
    // Canvas drag and drop handlers (like original)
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

        handleImageDrop(e);
    });
    
    // Canvas interactions
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('wheel', handleWheel);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    
    // Prevent context menu on canvas container and left panel
    canvasContainer.addEventListener('contextmenu', (e) => e.preventDefault());
    const leftPanel = document.getElementById('leftPanel');
    if (leftPanel) {
        leftPanel.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    
    // Buttons
    document.getElementById('zoomIn').addEventListener('click', () => zoom(1.2));
    document.getElementById('zoomOut').addEventListener('click', () => zoom(0.8));
    document.getElementById('resetZoom').addEventListener('click', resetZoom);
    saveBtn.addEventListener('click', saveData);
    saveExifBtn.addEventListener('click', saveDataWithEXIF);
    optimizeBtn.addEventListener('click', runOptimization);
    showProjectedCheckbox.addEventListener('change', draw);
    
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
            input.addEventListener('input', debounce(async () => {
                // Update camera position FIRST (updates cameraPosition variable)
                updateCameraMarkerOnMap();
                // Then draw FOV cone (needs cameraPosition)
                drawFOVCone();
                // Then project points (uses camera parameters)
                await projectCurrentPoints();
                // Finally auto-save
                autoSaveCurrentImage();
            }, 500));
        }
    });
    
    // .txt file input
    const txtFileInput = document.getElementById('txtFileInput');
    if (txtFileInput) {
        txtFileInput.addEventListener('change', handleTxtFileLoad);
    }
    
    // Map options
    const mapOptionsBtn = document.getElementById('mapOptionsBtn');
    const mapOptionsModal = document.getElementById('mapOptionsModal');
    const mapOptionsOkBtn = document.getElementById('mapOptionsOkBtn');
    

    
    if (mapOptionsBtn) {
        mapOptionsBtn.onclick = function(e) {

            e.preventDefault();
            e.stopPropagation();
            if (mapOptionsModal) {
                mapOptionsModal.style.display = 'flex';

            } else {
                console.error('mapOptionsModal not found!');
            }
            return false;
        };

    } else {
        console.error('mapOptionsBtn not found!');
    }
    
    // Close button
    const mapOptionsClose = document.querySelector('.map-options-close');
    if (mapOptionsClose) {
        mapOptionsClose.onclick = function() {
            if (mapOptionsModal) mapOptionsModal.style.display = 'none';
        };
    }
    
    // Apply button (Note: inline onclick handler in HTML handles this, but keep as backup)
    if (mapOptionsOkBtn) {
        mapOptionsOkBtn.onclick = function() {
            mapOffsetX = parseFloat(document.getElementById('mapOffsetXInput').value) || 0;
            mapOffsetY = parseFloat(document.getElementById('mapOffsetYInput').value) || 0;
            if (mapOptionsModal) mapOptionsModal.style.display = 'none';
            

            updateMapOffsetButton();
            updateMap();
            
            if (statusMessage) {
                statusMessage.textContent = `Map offset applied: X=${mapOffsetX}m, Y=${mapOffsetY}m`;
                statusMessage.className = 'success';
            }
        };
    }
    
    // Load offsets from localStorage
    const savedOffsetX = localStorage.getItem('photogeo_mapOffsetX');
    const savedOffsetY = localStorage.getItem('photogeo_mapOffsetY');
    if (savedOffsetX !== null) {
        mapOffsetX = parseFloat(savedOffsetX) || 0;
        window.mapOffsetX = mapOffsetX;
    }
    if (savedOffsetY !== null) {
        mapOffsetY = parseFloat(savedOffsetY) || 0;
        window.mapOffsetY = mapOffsetY;
    }

    
    // Add real-time offset listeners
    setTimeout(() => {
        const mapOffsetXInput = document.getElementById('mapOffsetXInput');
        const mapOffsetYInput = document.getElementById('mapOffsetYInput');
        const autoAltitudeCheckbox = document.getElementById('autoAltitudeCheckbox');
        
        // Set input values from loaded offsets
        if (mapOffsetXInput) mapOffsetXInput.value = mapOffsetX;
        if (mapOffsetYInput) mapOffsetYInput.value = mapOffsetY;
        
        // Load Auto Altitude preference from localStorage
        const savedAutoAlt = localStorage.getItem('photogeo_autoAltitude');
        if (autoAltitudeCheckbox) {
            if (savedAutoAlt !== null) {
                autoAltitudeCheckbox.checked = savedAutoAlt === 'true';
            }
            // Save preference when changed
            autoAltitudeCheckbox.addEventListener('change', function() {
                localStorage.setItem('photogeo_autoAltitude', this.checked.toString());

            });
        }
        

        
        if (mapOffsetXInput && mapOffsetYInput) {
            mapOffsetXInput.addEventListener('input', function() {
                mapOffsetX = parseFloat(this.value) || 0;
                window.mapOffsetX = mapOffsetX;
                localStorage.setItem('photogeo_mapOffsetX', mapOffsetX.toString());

                updateMapOffsetButton();
                updateMap();
            });
            
            mapOffsetYInput.addEventListener('input', function() {
                mapOffsetY = parseFloat(this.value) || 0;
                window.mapOffsetY = mapOffsetY;
                localStorage.setItem('photogeo_mapOffsetY', mapOffsetY.toString());

                updateMapOffsetButton();
                updateMap();
            });
        } else {
            console.error('Offset inputs not found in DOM');
        }
    }, 500);
    
    function updateMapOffsetButton() {
        const optionsBtn = document.getElementById('mapOptionsBtn');

        if (optionsBtn) {
            if (mapOffsetX !== 0 || mapOffsetY !== 0) {
                optionsBtn.style.backgroundColor = 'red';
                optionsBtn.style.color = 'white';

            } else {
                optionsBtn.style.backgroundColor = '';
                optionsBtn.style.color = '';

            }
        } else {
            console.error('mapOptionsBtn not found!');
        }
    }
    
    // Listen for custom event from inline onclick (Apply button)
    document.addEventListener('applyMapOffsets', function() {

        
        // Get current offset values from inputs
        const offsetX = parseFloat(document.getElementById('mapOffsetXInput').value) || 0;
        const offsetY = parseFloat(document.getElementById('mapOffsetYInput').value) || 0;
        
        if (offsetX === 0 && offsetY === 0) {
            if (statusMessage) {
                statusMessage.textContent = 'No offsets to apply';
                statusMessage.className = 'success';
            }
            return;
        }
        

        
        // Apply offsets permanently to all points in database
        Object.keys(pointsDatabase).forEach(desc => {
            const point = pointsDatabase[desc];
            point.x += offsetX;
            point.y += offsetY;
            // Update lat/lon from modified Lambert coordinates
            const geodetic = lambert93ToGeodetic(point.x, point.y, point.z);
            point.lat = geodetic.lat;
            point.lon = geodetic.lon;
        });
        
        // Apply offsets to added points
        addedPoints.forEach(p => {
            p.x_world += offsetX;
            p.y_world += offsetY;
            // Update lat/lon from modified Lambert coordinates
            const geodetic = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world);
            p.lat = geodetic.lat;
            p.lon = geodetic.lon;
        });
        
        // Update camera position if set
        if (cameraPosition) {
            const camPosStr = document.getElementById('camPos').value;
            const posParts = camPosStr.split(/\s+/);
            if (posParts.length >= 3) {
                const x = parseFloat(posParts[0].replace('*', '')) + offsetX;
                const y = parseFloat(posParts[1].replace('*', '')) + offsetY;
                const z = parseFloat(posParts[2].replace('*', ''));
                const opt0 = posParts[0].endsWith('*') ? '*' : '';
                const opt1 = posParts[1].endsWith('*') ? '*' : '';
                const opt2 = posParts[2].endsWith('*') ? '*' : '';
                document.getElementById('camPos').value = `${x.toFixed(1)}${opt0} ${y.toFixed(1)}${opt1} ${z.toFixed(1)}${opt2}`;
                syncFromHiddenFields();
                
                // Update cameraPosition lat/lon
                const geodetic = lambert93ToGeodetic(x, y, z);
                cameraPosition = { lat: geodetic.lat, lon: geodetic.lon, alt: geodetic.alt };
            }
        }
        
        // Reset offsets to 0
        mapOffsetX = 0;
        mapOffsetY = 0;
        window.mapOffsetX = 0;
        window.mapOffsetY = 0;
        document.getElementById('mapOffsetXInput').value = 0;
        document.getElementById('mapOffsetYInput').value = 0;
        localStorage.setItem('photogeo_mapOffsetX', '0');
        localStorage.setItem('photogeo_mapOffsetY', '0');
        

        
        // Save database
        saveDatabase();
        
        // Update UI
        updateMapOffsetButton();
        updateMap();
        updateCameraMarkerOnMap();
        drawFOVCone();
        autoSaveCurrentImage();
        
        if (statusMessage) {
            statusMessage.textContent = `Map offset applied: X=${mapOffsetX}m, Y=${mapOffsetY}m`;
            statusMessage.className = 'success';
        }
    });
    
    // Edit Coordinates Modal
    const editCoordsModal = document.getElementById('editCoordsModal');
    const editCoordsApplyBtn = document.getElementById('editCoordsApplyBtn');
    const editCoordsCloses = document.querySelectorAll('.edit-coords-close');
    
    editCoordsCloses.forEach(btn => {
        btn.onclick = () => {
            if (editCoordsModal) editCoordsModal.style.display = 'none';
        };
    });
    
    if (editCoordsApplyBtn) {
        // Add cross-computation listeners
        const editCoordsX = document.getElementById('editCoordsX');
        const editCoordsY = document.getElementById('editCoordsY');
        const editCoordsZ = document.getElementById('editCoordsZ');
        const editCoordsLat = document.getElementById('editCoordsLat');
        const editCoordsLon = document.getElementById('editCoordsLon');
        const coordSystemRadios = document.getElementsByName('coordSystem');
        
        let updatingFromLambert = false;
        let updatingFromGeo = false;
        
        // Get active coordinate system
        const getActiveSystem = () => {
            for (const radio of coordSystemRadios) {
                if (radio.checked) return radio.value;
            }
            return 'lambert';
        };
        
        // When Lambert coordinates change, update Lat/Lon
        const updateGeoFromLambert = () => {
            if (getActiveSystem() !== 'lambert' || updatingFromGeo) return;
            updatingFromLambert = true;
            
            const x = parseFloat(editCoordsX.value);
            const y = parseFloat(editCoordsY.value);
            const z = parseFloat(editCoordsZ.value);
            
            if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                const geodetic = lambert93ToGeodetic(x, y, z);
                if (geodetic) {
                    editCoordsLat.value = geodetic.lat.toFixed(6);
                    editCoordsLon.value = geodetic.lon.toFixed(6);
                }
            }
            
            updatingFromLambert = false;
        };
        
        // When Lat/Lon change, update Lambert coordinates
        const updateLambertFromGeo = () => {
            if (getActiveSystem() !== 'geodetic' || updatingFromLambert) return;
            updatingFromGeo = true;
            
            const lat = parseFloat(editCoordsLat.value);
            const lon = parseFloat(editCoordsLon.value);
            const z = parseFloat(editCoordsZ.value);
            
            if (!isNaN(lat) && !isNaN(lon) && !isNaN(z)) {
                const lambert = geodeticToLambert93(lat, lon, z);
                if (lambert) {
                    editCoordsX.value = lambert.x.toFixed(1);
                    editCoordsY.value = lambert.y.toFixed(1);
                }
            }
            
            updatingFromGeo = false;
        };
        
        // Attach listeners
        if (editCoordsX) editCoordsX.addEventListener('input', updateGeoFromLambert);
        if (editCoordsY) editCoordsY.addEventListener('input', updateGeoFromLambert);
        if (editCoordsZ) {
            editCoordsZ.addEventListener('input', () => {
                if (getActiveSystem() === 'lambert') {
                    updateGeoFromLambert();
                } else {
                    updateLambertFromGeo();
                }
            });
        }
        if (editCoordsLat) editCoordsLat.addEventListener('input', updateLambertFromGeo);
        if (editCoordsLon) editCoordsLon.addEventListener('input', updateLambertFromGeo);
        
        editCoordsApplyBtn.onclick = () => {
            const oldPointName = editCoordsModal.getAttribute('data-point-name');
            const newPointName = document.getElementById('editCoordsPointName').value.trim();
            
            if (!oldPointName || !pointsDatabase[oldPointName]) return;
            if (!newPointName) {
                alert('Point name cannot be empty');
                return;
            }
            
            // Check if renaming to an existing different point
            if (newPointName !== oldPointName && pointsDatabase[newPointName]) {
                alert(`A point named "${newPointName}" already exists!`);
                return;
            }
            
            // Get values from Lambert93 coordinates
            const x = parseFloat(document.getElementById('editCoordsX').value);
            const y = parseFloat(document.getElementById('editCoordsY').value);
            const z = parseFloat(document.getElementById('editCoordsZ').value);
            
            // Recalculate geodetic coordinates
            const geodetic = lambert93ToGeodetic(x, y, z);
            if (!geodetic) {
                alert('Invalid coordinates');
                return;
            }
            
            // Handle name change
            if (newPointName !== oldPointName) {
                // Copy data to new name
                pointsDatabase[newPointName] = pointsDatabase[oldPointName];
                delete pointsDatabase[oldPointName];
                
                // Update added points with old name
                addedPoints.forEach(p => {
                    if (p.desc === oldPointName) {
                        p.desc = newPointName;
                    }
                });
            }
            
            // Update coordinates
            pointsDatabase[newPointName].x = x;
            pointsDatabase[newPointName].y = y;
            pointsDatabase[newPointName].z = z;
            pointsDatabase[newPointName].lat = geodetic.lat;
            pointsDatabase[newPointName].lon = geodetic.lon;
            pointsDatabase[newPointName].alt = z;  // Altitude is same as Z
            
            // Update any added points with same name
            addedPoints.forEach(p => {
                if (p.desc === newPointName) {
                    p.x_world = x;
                    p.y_world = y;
                    p.z_world = z;
                    p.lat = geodetic.lat;
                    p.lon = geodetic.lon;
                }
            });
            
            editCoordsModal.style.display = 'none';
            saveDatabase();
            updateMap();
            draw();
            
            if (statusMessage) {
                const msg = newPointName !== oldPointName 
                    ? `Point renamed to "${newPointName}" and coordinates updated`
                    : `Coordinates updated for "${newPointName}"`;
                statusMessage.textContent = msg;
                statusMessage.className = 'success';
            }
        };
    }
    
    // Make Edit Coordinates modal draggable
    if (editCoordsModal) {
        makeDraggable(editCoordsModal.querySelector('.point-modal-content'));
    }
    
    // Add listeners for camera position changes to sync hidden fields
    ['camPosX', 'camPosY', 'camPosZ'].forEach(id => {
        const elem = document.getElementById(id);
        if (elem) {
            elem.addEventListener('input', syncToHiddenFields);
        }
    });
    
    // Add listeners for sensor and focal changes
    ['camSensorW', 'camSensorH', 'camFocalVal'].forEach(id => {
        const elem = document.getElementById(id);
        if (elem) {
            elem.addEventListener('input', updateFOVDisplay);
        }
    });
    
    // Initial FOV display update
    updateFOVDisplay();
    
    // Initial offset button state
    setTimeout(() => {

        updateMapOffsetButton();
    }, 1000);
    
    // Database export/import
    document.getElementById('exportDbBtn').addEventListener('click', exportDatabase);
    document.getElementById('importDbBtn').addEventListener('click', () => {
        document.getElementById('importDbFile').click();
    });
    document.getElementById('importDbFile').addEventListener('change', importDatabase);
    
    // Make modals draggable
    function makeDraggable(element) {
        if (!element) return;
        
        let isDragging = false;
        let currentX;
        let currentY;
        let initialX;
        let initialY;
        let xOffset = 0;
        let yOffset = 0;
        
        const header = element.querySelector('.point-modal-header');
        if (!header) return;
        
        header.addEventListener('mousedown', dragStart);
        document.addEventListener('mousemove', drag);
        document.addEventListener('mouseup', dragEnd);
        
        function dragStart(e) {
            initialX = e.clientX - xOffset;
            initialY = e.clientY - yOffset;
            
            if (e.target === header || e.target.parentElement === header) {
                isDragging = true;
            }
        }
        
        function drag(e) {
            if (isDragging) {
                e.preventDefault();
                currentX = e.clientX - initialX;
                currentY = e.clientY - initialY;
                xOffset = currentX;
                yOffset = currentY;
                
                element.style.transform = `translate(${currentX}px, ${currentY}px)`;
            }
        }
        
        function dragEnd(e) {
            initialX = currentX;
            initialY = currentY;
            isDragging = false;
        }
    }
    
    // Make Map Options modal draggable
    const mapOptionsModalContent = document.querySelector('#mapOptionsModal .point-modal-content');
    if (mapOptionsModalContent) {
        makeDraggable(mapOptionsModalContent);
    }
    
    // Escape key handler for modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const pointModal = document.getElementById('pointModal');
            const mapClickModal = document.getElementById('mapClickModal');
            const mapOptionsModal = document.getElementById('mapOptionsModal');
            const editCoordsModal = document.getElementById('editCoordsModal');
            
            if (pointModal.style.display === 'flex') {
                pointModal.style.display = 'none';
            }
            if (mapClickModal.style.display === 'flex') {
                mapClickModal.style.display = 'none';
            }
            if (mapOptionsModal.style.display === 'flex') {
                mapOptionsModal.style.display = 'none';
            }
            if (editCoordsModal && editCoordsModal.style.display === 'flex') {
                editCoordsModal.style.display = 'none';
            }
        }
    });
    
    // Gutter resize
    setupResizeHandlers();
    
    // Try to restore last image
    restoreLastImage();
}

function restoreLastImage() {
    const lastImageName = localStorage.getItem('photogeo_last_image');

    if (lastImageName) {
        // Check if we have the image itself in localStorage
        const imageKey = `photogeo_image_${lastImageName}`;
        const imageData = localStorage.getItem(imageKey);

        if (imageData) {
            // Auto-load the last image from cache
            const img = new Image();
            img.onload = async () => {
                currentImage = img;
                currentImageFile = { name: lastImageName };
                
                // Update filename display
                currentFilename.textContent = lastImageName;
                
                // Set canvas size and reset zoom
                canvas.width = img.width;
                canvas.height = img.height;
                resetZoom();
                
                // Load data in priority order
                const hasLocalStorage = loadAssociatedData(lastImageName);

                
                if (!hasLocalStorage) {
                    const hasExif = await extractEXIFData(img, lastImageName);
                    if (!hasExif) {
                        await tryLoadTxtFile(lastImageName);
                    }
                } else {
                    // Sync loaded data to visible fields
                    syncFromHiddenFields();
                }
                
                // Update UI after all loading attempts
                updatePointsList();
                updateMap();
                draw();
                
                statusMessage.textContent = `Restored: ${lastImageName}`;
                statusMessage.className = 'success';
            };
            img.src = imageData;
        } else {
            // Try to load image from current directory via HTTP

            const img = new Image();
            img.onload = async () => {

                currentImage = img;
                currentImageFile = { name: lastImageName };
                
                // Update filename display
                currentFilename.textContent = lastImageName;
                
                // Set canvas size and reset zoom
                canvas.width = img.width;
                canvas.height = img.height;
                resetZoom();
                
                // Load data
                const hasLocalStorage = loadAssociatedData(lastImageName);
                
                if (!hasLocalStorage) {
                    const hasExif = await extractEXIFData(img, lastImageName);
                    if (!hasExif) {
                        await tryLoadTxtFile(lastImageName);
                    }
                } else {
                    // Sync loaded data to visible fields
                    syncFromHiddenFields();
                }
                
                // Update UI
                updatePointsList();
                updateMap();
                draw();
                
                statusMessage.textContent = `Restored: ${lastImageName}`;
                statusMessage.className = 'success';
            };
            img.onerror = () => {

                // Image not accessible via HTTP - restore data without image
                const hasLocalStorage = loadAssociatedData(lastImageName);

                
                if (hasLocalStorage) {
                    // Update filename display
                    currentFilename.textContent = lastImageName;
                    
                    // Sync loaded data to visible fields
                    syncFromHiddenFields();
                    
                    // Update UI
                    updatePointsList();
                    updateMap();
                    
                    // Show message asking to reload image
                    statusMessage.textContent = `Session restored for ${lastImageName}. Drag & drop the image to see it.`;
                    statusMessage.className = 'info';
                } else {
                    // No cached data at all
                    statusMessage.textContent = `Previous session: ${lastImageName}. Drag & drop image to continue.`;
                    statusMessage.className = 'info';
                }
            };
            img.src = lastImageName;
        }
    }
}

function handleImageDrop(e) {
    canvasContainer.classList.remove('dragover');
    
    if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        if (file.type.startsWith('image/')) {
            loadImage(file);
        } else {
            alert('Please drop an image file');
        }
    }
}

function loadImage(file) {
    currentImageFile = file;
    currentFilename.textContent = file.name;
    
    const reader = new FileReader();
    reader.onload = async (e) => {
        const img = new Image();
        img.onload = async () => {
            currentImage = img;
            resetZoom();
            
            // Check if we're restoring the same image (from page refresh)
            const lastImageName = localStorage.getItem('photogeo_last_image');
            const isRestoringSession = (lastImageName === file.name) && 
                                       (addedPoints.length > 0 || document.getElementById('camPos').value !== '0 0 0');
            
            if (!isRestoringSession) {
                // Clear previous image's data when loading a new image
                addedPoints = [];
                document.getElementById('camPos').value = '0 0 0';
                document.getElementById('camPosTol').value = '100 100 100';
                document.getElementById('camAng').value = '0* 0* 0*';
                document.getElementById('camAngTol').value = '30 10 5';
                document.getElementById('camSensor').value = '36 24';
                document.getElementById('camFocal').value = '50*';
                document.getElementById('camDist').value = '0';
                syncFromHiddenFields();
                
                // Load data in priority order: 1. localStorage, 2. EXIF, 3. .txt file
                const hasLocalStorage = await loadAssociatedData(file.name);
                
                if (!hasLocalStorage) {
                    // Try EXIF data
                    const hasExif = await extractEXIFData(img, file.name);
                    
                    if (!hasExif) {
                        // Try loading .txt file from user's file system
                        await tryLoadTxtFile(file.name);
                    }
                }
            } else {

            }
            
            // After all loading attempts, update UI
            updatePointsList();
            updateMap();
            draw();
            
            // Save as last opened image
            localStorage.setItem('photogeo_last_image', file.name);
            
            // Save image data for restoration (with size limit check)
            try {
                if (e.target.result.length < 5 * 1024 * 1024) { // Limit to 5MB
                    localStorage.setItem(`photogeo_image_${file.name}`, e.target.result);
                } else {
                    console.warn(`Image ${file.name} too large to cache (${(e.target.result.length / 1024 / 1024).toFixed(1)}MB)`);
                }
            } catch (quotaError) {
                console.warn('Failed to cache image in localStorage (quota exceeded):', quotaError);
                // Try to clear old cached images
                clearOldCachedImages();
            }
            
            statusMessage.textContent = `Loaded: ${file.name}`;
            statusMessage.className = 'success';
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function handleTxtFileLoad(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const content = event.target.result;
            parseTxtFile(content, file.name);
            
            // Update UI after loading
            updatePointsList();
            updateMap();
            draw();
            
            statusMessage.textContent = `Loaded .txt file: ${file.name}`;
            statusMessage.className = 'success';
        } catch (error) {
            console.error('Error parsing .txt file:', error);
            statusMessage.textContent = `Error parsing .txt file: ${error.message}`;
            statusMessage.className = 'error';
        }
    };
    reader.readAsText(file);
    
    // Reset input so the same file can be loaded again
    e.target.value = '';
}

function parseTxtFile(content, filename) {
    const lines = content.split('\n').map(line => line.trim()).filter(line => line.length > 0);
    let currentSection = null;
    const newPoints = [];
    let cameraData = {
        position: null,
        position_tolerances: null,
        angles: null,
        angles_tolerance: null,
        sensor_size: null,
        focal: null,
        distortion: null
    };
    
    // Parse header for image dimensions
    let txtImageWidth = null;
    let txtImageHeight = null;
    let txtImageName = null;
    
    for (const line of lines) {
        // Parse image metadata (with or without # prefix)
        if (line.startsWith('image_size:') || line.startsWith('# image_size:')) {
            const parts = line.replace(/^#\s*/, '').substring(11).trim().split(/\s+/);
            txtImageWidth = parseInt(parts[0]);
            txtImageHeight = parseInt(parts[1]);

            continue;
        }
        if (line.startsWith('image_name:') || line.startsWith('# image_name:')) {
            txtImageName = line.replace(/^#\s*/, '').substring(11).trim();

            continue;
        }
        // Skip other comments
        if (line.startsWith('#')) continue;
        
        // Check for section headers
        if (line === 'Points') {
            currentSection = 'points';
            continue;
        } else if (line === 'Camera') {
            currentSection = 'camera';
            continue;
        }
        
        // Parse points section
        if (currentSection === 'points') {
            // Format: x_img y_img x_world y_world z_world [x_proj y_proj] description [number]
            // Julia generates files with projected coords (x_proj, y_proj) which we skip
            const parts = line.split(/\s+/);
            if (parts.length >= 5) {
                const x_world = parseFloat(parts[2]);
                const y_world = parseFloat(parts[3]);
                const z_world = parseFloat(parts[4]);
                
                // Check if columns 5 and 6 are numbers (projected coordinates)
                // If so, description starts at column 7, otherwise column 5
                let descStartIndex = 5;
                if (parts.length >= 7) {
                    const col5 = parseFloat(parts[5]);
                    const col6 = parseFloat(parts[6]);
                    if (!isNaN(col5) && !isNaN(col6)) {
                        // Likely x_proj, y_proj - skip them
                        descStartIndex = 7;
                    }
                }
                
                const desc = parts.slice(descStartIndex).filter(p => isNaN(parseFloat(p))).join(' ') || 'Point';
                
                // Check if point name ends with asterisk (inactive marker)
                const inactive = desc.endsWith('*');
                const cleanDesc = inactive ? desc.slice(0, -1).trim() : desc;
                
                // Convert world coordinates from Lambert 93 to lat/lon
                const geodetic = lambert93ToGeodetic(x_world, y_world, z_world);
                
                // DEBUG: Check first point conversion
                if (cleanDesc.includes('Arête') || cleanDesc.includes('Bochard')) {

                }
                
                let x_img = parseFloat(parts[0]);
                let y_img = parseFloat(parts[1]);
                
                // Scale image coordinates if current image has different dimensions
                if (currentImage && txtImageWidth && txtImageHeight) {
                    if (currentImage.width !== txtImageWidth || currentImage.height !== txtImageHeight) {
                        const scaleX = currentImage.width / txtImageWidth;
                        const scaleY = currentImage.height / txtImageHeight;
                        x_img = x_img * scaleX;
                        y_img = y_img * scaleY;

                    }
                }
                
                const point = {
                    x_img: x_img,
                    y_img: y_img,
                    x_world: x_world,
                    y_world: y_world,
                    z_world: z_world,
                    lat: geodetic.lat,
                    lon: geodetic.lon,
                    desc: cleanDesc,
                    inactive: inactive
                };
                newPoints.push(point);
                
                // Add to points database if not already there
                if (!pointsDatabase[cleanDesc]) {
                    pointsDatabase[cleanDesc] = {
                        lat: geodetic.lat,
                        lon: geodetic.lon,
                        alt: geodetic.alt,
                        x: x_world,
                        y: y_world,
                        z: z_world
                    };
                }
            }
        }
        
        // Parse camera section
        if (currentSection === 'camera') {
            const [key, ...valueParts] = line.split(/\s+/);
            const value = valueParts.join(' ');
            
            switch (key) {
                case 'camera_position':
                    cameraData.position = value;
                    break;
                case 'camera_position_tolerances':
                    cameraData.position_tolerances = value;
                    break;
                case 'camera_angles':
                    cameraData.angles = value;
                    break;
                case 'camera_angles_tolerance':
                    cameraData.angles_tolerance = value;
                    break;
                case 'sensor_size':
                    cameraData.sensor_size = value;
                    break;
                case 'focal':
                    cameraData.focal = value;
                    break;
                case 'distortion':
                    cameraData.distortion = value;
                    break;
            }
        }
    }
    
    // Apply loaded data to UI
    if (newPoints.length > 0) {
        addedPoints = newPoints;
    }
    
    // Update camera fields if data was found
    if (cameraData.position) {
        document.getElementById('camPos').value = cameraData.position;
    }
    if (cameraData.position_tolerances) {
        document.getElementById('camPosTol').value = cameraData.position_tolerances;
    }
    if (cameraData.angles) {
        document.getElementById('camAng').value = cameraData.angles;
    }
    if (cameraData.angles_tolerance) {
        document.getElementById('camAngTol').value = cameraData.angles_tolerance;
    }
    if (cameraData.sensor_size) {
        document.getElementById('camSensor').value = cameraData.sensor_size;
    }
    if (cameraData.focal) {
        document.getElementById('camFocal').value = cameraData.focal;
    }
    if (cameraData.distortion) {
        document.getElementById('camDist').value = cameraData.distortion;
    }
    
    // Sync hidden fields to visible individual fields
    syncFromHiddenFields();
    
    // If camera position was loaded, convert from Lambert 93 to lat/lon for map
    if (cameraData.position) {
        const posParts = cameraData.position.split(/\s+/);
        if (posParts.length >= 3) {
            const [x, y, z] = posParts.map(p => parseFloat(p.replace('*', '')));
            if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                const geodetic = lambert93ToGeodetic(x, y, z);
                cameraPosition = geodetic;

            }
        }
    }
    
    // Save database if new points were added
    if (newPoints.length > 0) {
        saveDatabase();
    }
    

}

function extractEXIFData(img, filename) {
    // Check if EXIF library is loaded
    if (typeof EXIF === 'undefined') {
        console.warn('EXIF library not loaded');
        return Promise.resolve(false);
    }
    
    return new Promise((resolve) => {
        EXIF.getData(img, function() {
        try {
            // Extract UserComment which contains our JSON data
            const userComment = EXIF.getTag(this, "UserComment");
            
            if (userComment) {
                let jsonStr = userComment;
                
                // Handle ASCII prefix if present
                if (typeof userComment === 'string') {
                    if (userComment.startsWith('ASCII')) {
                        jsonStr = userComment.substring(8); // Skip 'ASCII\x00\x00\x00'
                    }
                    // Trim any null bytes or whitespace
                    jsonStr = jsonStr.replace(/\0/g, '').trim();
                } else if (userComment instanceof ArrayBuffer || userComment instanceof Uint8Array) {
                    const bytes = new Uint8Array(userComment);
                    // Skip ASCII prefix (8 bytes)
                    const textBytes = bytes.slice(8);
                    jsonStr = new TextDecoder().decode(textBytes).replace(/\0/g, '').trim();
                } else {
                    // Convert to string if it's another type
                    jsonStr = String(userComment).replace(/\0/g, '').trim();
                }
                
                // Validate that it looks like JSON before parsing
                if (typeof jsonStr !== 'string' || (!jsonStr.startsWith('{') && !jsonStr.startsWith('['))) {

                    resolve(false);
                    return;
                }
                
                const data = JSON.parse(jsonStr);

                    
                    // Load points
                    if (data.points && data.points.length > 0) {
                        // Convert EXIF point format to internal format
                        addedPoints = data.points.map(p => {
                            // Convert world coordinates from Lambert 93 to lat/lon
                            const geodetic = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world);
                            
                            // Add to points database if not already there
                            if (!pointsDatabase[p.desc]) {
                                pointsDatabase[p.desc] = {
                                    lat: geodetic.lat,
                                    lon: geodetic.lon,
                                    alt: geodetic.alt,
                                    x: p.x_world,
                                    y: p.y_world,
                                    z: p.z_world
                                };
                                saveDatabase();
                            }
                            
                            return {
                                x_img: p.x_img,
                                y_img: p.y_img,
                                x_world: p.x_world,
                                y_world: p.y_world,
                                z_world: p.z_world,
                                lat: geodetic.lat,
                                lon: geodetic.lon,
                                desc: p.desc
                            };
                        });
                    }
                    
                    // Load camera parameters
                    if (data.camera_position) {
                        document.getElementById('camPos').value = data.camera_position;
                    }
                    if (data.camera_position_tolerances) {
                        document.getElementById('camPosTol').value = data.camera_position_tolerances;
                    }
                    if (data.camera_angles) {
                        document.getElementById('camAng').value = data.camera_angles;
                    }
                    if (data.camera_angles_tolerance) {
                        document.getElementById('camAngTol').value = data.camera_angles_tolerance;
                    }
                    if (data.camera_sensor_size) {
                        document.getElementById('camSensor').value = data.camera_sensor_size;
                    }
                    if (data.camera_focal) {
                        document.getElementById('camFocal').value = data.camera_focal;
                    }
                    if (data.camera_distortion) {
                        document.getElementById('camDist').value = data.camera_distortion;
                    }
                    
                    // Sync hidden fields to visible individual fields
                    syncFromHiddenFields();
                    
                    // Convert camera position from Lambert 93 to WGS84
                    if (data.camera_position) {
                        const posParts = data.camera_position.split(/\s+/);
                        if (posParts.length >= 3) {
                            const [x, y, z] = posParts.map(p => parseFloat(p.replace('*', '')));
                            if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                                const geodetic = lambert93ToGeodetic(x, y, z);
                                cameraPosition = geodetic;

                            }
                    }
                }
                
                statusMessage.textContent += ' (EXIF data loaded)';
                resolve(true);
                return;
            }            // Also extract GPS position if available
            const lat = EXIF.getTag(this, "GPSLatitude");
            const latRef = EXIF.getTag(this, "GPSLatitudeRef");
            const lon = EXIF.getTag(this, "GPSLongitude");
            const lonRef = EXIF.getTag(this, "GPSLongitudeRef");
            const alt = EXIF.getTag(this, "GPSAltitude");
            
            if (lat && lon && !cameraPosition) {
                // Convert GPS to decimal degrees
                const latDec = convertDMSToDD(lat[0], lat[1], lat[2], latRef);
                const lonDec = convertDMSToDD(lon[0], lon[1], lon[2], lonRef);
                const altMeters = alt ? alt : 0;
                

                // Note: Don't auto-set cameraPosition from GPS unless user opts in
            }
            
            resolve(false);
        } catch (e) {
            console.warn('Error parsing EXIF data:', e);
            resolve(false);
        }
    });
    });
}

function convertDMSToDD(degrees, minutes, seconds, direction) {
    let dd = degrees + minutes / 60 + seconds / 3600;
    if (direction === 'S' || direction === 'W') {
        dd = -dd;
    }
    return dd;
}

function loadAssociatedData(filename) {
    const key = `photogeo_${filename}`;
    const stored = localStorage.getItem(key);
    
    if (stored) {
        const data = JSON.parse(stored);
        addedPoints = (data.points || []).map(p => {
            // Ensure points have lat/lon fields for map display
            if (!p.lat || !p.lon) {
                // Convert from Lambert 93 if world coordinates exist
                if (p.x_world != null && p.y_world != null && p.z_world != null) {
                    const geodetic = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world);
                    return {
                        ...p,
                        lat: geodetic.lat,
                        lon: geodetic.lon
                    };
                }
            }
            return p;
        });
        
        if (data.camera) {
            // Don't load camera position yet - will be set from camera_latlon
            document.getElementById('camPosTol').value = data.camera.position_tolerances || '100 100 100';
            document.getElementById('camAng').value = data.camera.angles || '0* 0* 0*';
            document.getElementById('camAngTol').value = data.camera.angles_tolerance || '30 10 5';
            document.getElementById('camSensor').value = data.camera.sensor_size || '36 24';
            document.getElementById('camFocal').value = data.camera.focal || '50*';
            document.getElementById('camFocalTol').value = data.camera.focal_tolerance || '50';
            document.getElementById('camDist').value = data.camera.distortion || '0';
        }
        
        // Restore cameraPosition from saved lat/lon/alt (like original)
        if (data.camera_latlon) {
            cameraPosition = data.camera_latlon;

            
            // Convert lat/lon/alt to Lambert 93 for the position field
            const lambert = geodeticToLambert93(cameraPosition.lat, cameraPosition.lon, cameraPosition.alt);
            const posOptimizable = (data.camera?.position || '').split(/\s+/).map(v => v.endsWith('*'));
            document.getElementById('camPos').value = `${lambert.x.toFixed(1)}${posOptimizable[0] ? '*' : ''} ${lambert.y.toFixed(1)}${posOptimizable[1] ? '*' : ''} ${lambert.z.toFixed(1)}${posOptimizable[2] ? '*' : ''}`;

        } else {
            cameraPosition = null;

            // Fallback to stored Lambert coordinates if no lat/lon available
            if (data.camera) {
                document.getElementById('camPos').value = data.camera.position || '0 0 0';
            }
        }
        
        // Sync hidden fields to visible individual fields
        syncFromHiddenFields();
        
        projectedPoints = data.projectedPoints || [];
        
        statusMessage.textContent = `Loaded ${addedPoints.length} points from storage`;
        statusMessage.className = 'success';
        return true;
    } else {
        // No data in localStorage - keep defaults or let EXIF/txt file load data
        addedPoints = [];
        projectedPoints = [];
        // Don't resetCamera() - let EXIF or .txt file set camera params
        return false;
    }
}

function resetCamera() {
    document.getElementById('camPos').value = '0 0 0';
    document.getElementById('camPosTol').value = '100 100 100';
    document.getElementById('camAng').value = '0* 0* 0*';
    document.getElementById('camAngTol').value = '30 10 5';
    document.getElementById('camSensor').value = '36 24';
    document.getElementById('camFocal').value = '50*';
    document.getElementById('camDist').value = '0';
}

async function tryLoadTxtFile(imageName) {
    // Try to automatically load a .txt file with the same base name as the image
    // This requires the user to have the .txt file available
    // Since we can't read files from disk automatically in browser, we'll return false
    // The user needs to manually load the .txt file using the file input

    return false;
}

// Canvas interaction handlers
function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left - offsetX) / scale;
    const y = (e.clientY - rect.top - offsetY) / scale;
    return { x, y };
}

function handleMouseDown(e) {
    if (!currentImage) return;
    
    const pos = getMousePos(e);
    startX = e.clientX;
    startY = e.clientY;
    startMousePos = { x: pos.x, y: pos.y };
    
    if (e.button === 0) { // Left click
        const hitIndex = findPointAt(pos.x, pos.y);
        if (hitIndex !== -1) {
            // Don't allow dragging inactive points on the image
            if (!addedPoints[hitIndex].inactive) {
                isDraggingPoint = true;
                draggedPointIndex = hitIndex;
            }
        }
        // Don't set isDragging for left click - let mouseup handle point addition
    } else if (e.button === 1 || e.button === 2) { // Middle or right click - pan
        isDragging = true;
    }
}

function handleMouseMove(e) {
    if (!currentImage) return;
    
    const pos = getMousePos(e);
    cursorPos.textContent = `${Math.round(pos.x)}, ${Math.round(pos.y)}`;
    
    if (isDraggingPoint && draggedPointIndex !== -1) {
        addedPoints[draggedPointIndex].x_img = pos.x;
        addedPoints[draggedPointIndex].y_img = pos.y;
        draw();
    } else if (isDragging) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        offsetX += dx;
        offsetY += dy;
        startX = e.clientX;
        startY = e.clientY;
        draw();
    } else if (e.buttons === 1 && startMousePos) {
        // Left button dragging without hitting a point - enable panning
        const moved = Math.abs(pos.x - startMousePos.x) > 5 || Math.abs(pos.y - startMousePos.y) > 5;
        if (moved && !isDraggingPoint) {
            isDragging = true;
        }
    }
}

function handleMouseUp(e) {
    if (!currentImage) return;
    
    // Only process if we had a mousedown on this canvas
    if (startMousePos === null) {
        // Mouse down happened elsewhere (e.g., on map), ignore this mouseup
        return;
    }
    
    const pos = getMousePos(e);
    // Check if mouse moved in image coordinates
    const hasMoved = Math.abs(pos.x - startMousePos.x) > 5 || Math.abs(pos.y - startMousePos.y) > 5;
    
    // Left click without drag = add point or select existing point

    if (e.button === 0 && !hasMoved && !isDragging) {
        const hitIndex = findPointAt(pos.x, pos.y);

        if (hitIndex !== -1) {
            // Clicked on existing point - show edit menu
            const point = addedPoints[hitIndex];

            showEditPointMenu(hitIndex, point, pos, e);
        } else {
            // Clicked on empty space - show point selection modal

            showPointSelectionModal(pos);
        }
    }
    
    // Right click disabled - use left click context menu instead
    
    isDragging = false;
    const wasPointDragged = isDraggingPoint && hasMoved;
    const draggedPoint = draggedPointIndex !== -1 ? addedPoints[draggedPointIndex] : null;
    isDraggingPoint = false;
    draggedPointIndex = -1;
    startMousePos = null;
    
    // Auto-save and zoom map after dragging a point (only if actually moved)
    if (wasPointDragged && draggedPoint) {

        autoSaveCurrentImage();
        
        // Zoom map to the dragged point's new position
        if (map && draggedPoint.lat && draggedPoint.lon) {

            map.setView([draggedPoint.lat, draggedPoint.lon], 16);
        }
    }
}

function handleWheel(e) {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    zoom(delta);
}

function zoom(factor) {
    if (!currentImage) return;
    
    const newScale = scale * factor;
    if (newScale < 0.1 || newScale > 10) return;
    
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    
    offsetX = cx - (cx - offsetX) * (newScale / scale);
    offsetY = cy - (cy - offsetY) * (newScale / scale);
    
    scale = newScale;
    draw();
}

function resetZoom() {
    if (!currentImage) return;
    
    const container = canvas.parentElement;
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    
    const scaleX = canvas.width / currentImage.width;
    const scaleY = canvas.height / currentImage.height;
    scale = Math.min(scaleX, scaleY) * 0.9;
    
    offsetX = (canvas.width - currentImage.width * scale) / 2;
    offsetY = (canvas.height - currentImage.height * scale) / 2;
    
    draw();
}

function findPointAt(x, y, threshold = 10) {
    for (let i = addedPoints.length - 1; i >= 0; i--) {
        const p = addedPoints[i];
        const dx = p.x_img - x;
        const dy = p.y_img - y;
        if (Math.sqrt(dx * dx + dy * dy) < threshold / scale) {
            return i;
        }
    }
    return -1;
}

function draw() {
    if (!currentImage) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    
    ctx.drawImage(currentImage, 0, 0);
    
    // Draw added points (blue or grey if inactive)
    addedPoints.forEach((p, i) => {
        ctx.fillStyle = p.inactive ? '#808080' : 'blue';
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2 / scale;
        ctx.beginPath();
        ctx.arc(p.x_img, p.y_img, 5 / scale, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        
        // Label
        ctx.fillStyle = 'white';
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 3 / scale;
        ctx.font = `${14 / scale}px Arial`;
        const labelSuffix = p.inactive ? ' (inactive)' : '';
        ctx.strokeText(p.desc + labelSuffix, p.x_img + 8 / scale, p.y_img - 8 / scale);
        ctx.fillText(p.desc + labelSuffix, p.x_img + 8 / scale, p.y_img - 8 / scale);
    });
    
    // Draw projected points (red box + line)
    if (showProjectedCheckbox.checked && projectedPoints.length > 0) {
        projectedPoints.forEach(p => {
            if (p.x !== null && p.y !== null) {
                // Find corresponding added point for source position
                const addedPoint = addedPoints.find(ap => ap.desc === p.desc);
                if (addedPoint) {
                    // Calculate reprojection error
                    const dx = p.x - addedPoint.x_img;
                    const dy = p.y - addedPoint.y_img;
                    const error = Math.sqrt(dx * dx + dy * dy);
                    
                    // Color based on error: green (<10px), orange (10-50px), red (>50px)
                    let lineColor, boxColor;
                    if (error < 10) {
                        lineColor = 'rgba(0, 200, 0, 0.7)';
                        boxColor = 'rgba(0, 200, 0, 0.3)';
                    } else if (error < 50) {
                        lineColor = 'rgba(255, 140, 0, 0.7)';
                        boxColor = 'rgba(255, 140, 0, 0.3)';
                    } else {
                        lineColor = 'rgba(255, 0, 0, 0.7)';
                        boxColor = 'rgba(255, 0, 0, 0.3)';
                    }
                    
                    // Draw line from source (added point) to target (projected point)
                    ctx.strokeStyle = lineColor;
                    ctx.lineWidth = 2 / scale;
                    ctx.beginPath();
                    ctx.moveTo(addedPoint.x_img, addedPoint.y_img);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                    
                    // Draw transparent box at PROJECTED location (optimized result)
                    ctx.fillStyle = boxColor;
                    ctx.strokeStyle = lineColor.replace('0.7', '0.8');
                    ctx.lineWidth = 2 / scale;
                    const boxSize = 10 / scale;
                    ctx.fillRect(p.x - boxSize/2, p.y - boxSize/2, boxSize, boxSize);
                    ctx.strokeRect(p.x - boxSize/2, p.y - boxSize/2, boxSize, boxSize);
                    
                    // Draw error text
                    ctx.fillStyle = 'white';
                    ctx.strokeStyle = 'black';
                    ctx.lineWidth = 3 / scale;
                    ctx.font = `${12 / scale}px Arial`;
                    const errorText = `${error.toFixed(1)}px`;
                    ctx.strokeText(errorText, p.x + 8 / scale, p.y + 15 / scale);
                    ctx.fillText(errorText, p.x + 8 / scale, p.y + 15 / scale);
                }
            }
        });
    }
    
    ctx.restore();
}

function highlightMarkerForPoint(pointIndex) {
    // Find the green marker corresponding to this point
    const point = addedPoints[pointIndex];
    if (!point || !map) return;
    
    // Find marker in mapMarkers array
    // Green markers for selected points start after blue markers from database
    const dbPointCount = Object.keys(pointsDatabase).length;
    const markerIndex = dbPointCount + pointIndex;
    
    if (markerIndex < mapMarkers.length) {
        highlightedMarker = mapMarkers[markerIndex];
        originalMarkerIcon = highlightedMarker.options.icon;
        
        // Create red icon with double size
        const redIcon = L.icon({
            iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" fill="#dc3545" stroke="white" stroke-width="2"/>
            </svg>`),
            iconSize: [24, 24],
            iconAnchor: [12, 12],
            popupAnchor: [0, -12]
        });
        
        highlightedMarker.setIcon(redIcon);
        highlightedMarker.setZIndexOffset(2000); // Bring to front

    }
}

function restoreMarkerHighlight() {
    if (highlightedMarker && originalMarkerIcon) {
        highlightedMarker.setIcon(originalMarkerIcon);
        highlightedMarker.setZIndexOffset(1000); // Restore original z-index

        highlightedMarker = null;
        originalMarkerIcon = null;
    }
}

function showEditPointMenu(pointIndex, point, imagePos, mouseEvent) {

    
    // Highlight the corresponding marker on map
    highlightMarkerForPoint(pointIndex);
    
    // Zoom map to the point
    if (map && point.lat && point.lon) {
        map.setView([point.lat, point.lon], 16);
    }
    
    // Create a simple context menu at the mouse position
    const menu = document.createElement('div');
    menu.style.position = 'fixed';
    menu.style.left = mouseEvent.clientX + 'px';
    menu.style.top = mouseEvent.clientY + 'px';
    menu.style.background = 'white';
    menu.style.border = '1px solid #ccc';
    menu.style.borderRadius = '4px';
    menu.style.boxShadow = '0 2px 10px rgba(0,0,0,0.2)';
    menu.style.zIndex = '10001';
    menu.style.minWidth = '150px';
    
    const altDisplay = point.z_world ? point.z_world.toFixed(1) + 'm' : 'N/A';
    const menuContent = `
        <div style="padding: 8px;">
            <div style="font-weight: bold; padding: 4px 8px; border-bottom: 1px solid #eee;">${point.desc} (${altDisplay})</div>
            <div style="padding: 4px 8px; cursor: pointer; hover: background: #f0f0f0;" onmouseover="this.style.background='#f0f0f0'" onmouseout="this.style.background=''" onclick="editPointCoordinatesFromImage(${pointIndex})">Edit Coordinates</div>
            <div style="padding: 4px 8px; display: flex; align-items: center; gap: 8px;">
                <label style="cursor: pointer; display: flex; align-items: center; gap: 5px; user-select: none;">
                    <input type="checkbox" id="inactiveCheckbox_${pointIndex}" ${point.inactive ? 'checked' : ''} style="cursor: pointer;" onchange="togglePointInactive(${pointIndex}, this.checked)">
                    <span>Inactive (no optimization)</span>
                </label>
            </div>
            <div style="padding: 4px 8px; cursor: pointer; color: #dc3545;" onmouseover="this.style.background='#f0f0f0'" onmouseout="this.style.background=''" onclick="deletePointFromImage(${pointIndex})">Remove Point</div>
        </div>
    `;
    
    menu.innerHTML = menuContent;
    document.body.appendChild(menu);
    
    // Remove menu when clicking outside
    const removeMenu = (e) => {
        if (!menu.contains(e.target)) {
            menu.remove();
            document.removeEventListener('click', removeMenu);
            restoreMarkerHighlight();
        }
    };
    setTimeout(() => document.addEventListener('click', removeMenu), 100);
    
    // Store handlers globally
    window.editPointCoordinatesFromImage = (idx) => {
        menu.remove();
        restoreMarkerHighlight();
        const pt = addedPoints[idx];
        if (pt.lat && pt.lon) {
            showMapClickModal(pt.lat, pt.lon, pt.z_world || 0, { point: pt, pointName: pt.desc });
        }
    };
    
    window.deletePointFromImage = (idx) => {
        menu.remove();
        restoreMarkerHighlight();
        removePoint(idx);
    };
    
    window.togglePointInactive = async (idx, isInactive) => {
        if (addedPoints[idx]) {
            addedPoints[idx].inactive = isInactive;
            // If switching to inactive, update its position through projection
            if (isInactive) {
                await projectCurrentPoints();
            }
            draw();  // Redraw to update color
            autoSaveCurrentImage();

        }
    };
}

function showPointSelectionModal(imagePos) {
    const modal = document.getElementById('pointModal');
    const list = document.getElementById('pointModalList');
    const searchInput = document.getElementById('pointSearchInput');
    const coordInfo = document.getElementById('modalCoordInfo');
    
    if (!modal || !list || !searchInput || !coordInfo) {
        console.error('Point modal elements not found');
        return;
    }
    
    coordInfo.textContent = `Image coordinates: (${Math.round(imagePos.x)}, ${Math.round(imagePos.y)})`;
    
    // Filter out already added points
    const availablePoints = {};
    Object.keys(pointsDatabase).forEach(desc => {
        const alreadyAdded = addedPoints.some(p => p.desc === desc);
        if (!alreadyAdded) {
            availablePoints[desc] = pointsDatabase[desc];
        }
    });
    
    // Populate available points
    list.innerHTML = '';
    // Sort points alphabetically by description
    const sortedDescs = Object.keys(availablePoints).sort();
    sortedDescs.forEach(desc => {
        const point = availablePoints[desc];
        const item = document.createElement('div');
        item.className = 'point-list-item';
        item.textContent = `${desc} (${Math.round(point.alt)}m)`;
        item.onclick = async () => {
            // Directly add point on click
            addedPoints.push({
                x_img: imagePos.x,
                y_img: imagePos.y,
                x_world: point.x,
                y_world: point.y,
                z_world: point.z,
                lat: point.lat,
                lon: point.lon,
                desc: desc
            });
            
            // Zoom map to the selected point
            if (map && point.lat && point.lon) {
                map.setView([point.lat, point.lon], 16);
            }
            
            updatePointsList();
            updateMap();
            draw();
            
            // Update projections with new point
            await projectCurrentPoints();
            
            // Auto-save after adding point
            autoSaveCurrentImage();
            
            modal.style.display = 'none';
        };
        list.appendChild(item);
    });
    
    if (Object.keys(availablePoints).length === 0) {
        list.innerHTML = '<div style="padding: 20px; text-align: center; color: #999;">No available points. All database points are already added.</div>';
    }
    
    searchInput.value = '';
    searchInput.oninput = () => {
        const query = searchInput.value.toLowerCase();
        list.querySelectorAll('.point-list-item').forEach(item => {
            item.style.display = item.textContent.toLowerCase().includes(query) ? 'block' : 'none';
        });
    };
    
    document.getElementById('addPointBtn').onclick = async () => {
        const selected = list.querySelector('.point-list-item.selected');
        if (selected) {
            const desc = selected.textContent.split('(')[0].trim();
            const point = pointsDatabase[desc];
            
            addedPoints.push({
                x_img: imagePos.x,
                y_img: imagePos.y,
                x_world: point.x,
                y_world: point.y,
                z_world: point.z,
                lat: point.lat,
                lon: point.lon,
                desc: desc
            });
            
            // Zoom map to the selected point
            if (map && point.lat && point.lon) {
                map.setView([point.lat, point.lon], 16);
            }
            
            updatePointsList();
            updateMap();
            draw();
            
            // Update projections with new point
            await projectCurrentPoints();
            
            // Auto-save after adding point
            autoSaveCurrentImage();
            
            modal.style.display = 'none';
        }
    };
    
    modal.querySelector('.point-modal-close').onclick = () => modal.style.display = 'none';
    
    // Show modal

    modal.style.display = 'flex';
    
    // Auto-focus search input for immediate typing
    setTimeout(() => {
        searchInput.focus();
        searchInput.select();
    }, 200);
}

async function showPointSelectionModalForProjection(imagePos) {
    const modal = document.getElementById('pointModal');
    const list = document.getElementById('pointModalList');
    const searchInput = document.getElementById('pointSearchInput');
    const coordInfo = document.getElementById('modalCoordInfo');
    
    coordInfo.textContent = `Adding at projected position - Image: (${Math.round(imagePos.x)}, ${Math.round(imagePos.y)})`;
    
    // Filter out already added points
    const availablePoints = {};
    Object.keys(pointsDatabase).forEach(desc => {
        const alreadyAdded = addedPoints.some(p => p.desc === desc);
        if (!alreadyAdded) {
            availablePoints[desc] = pointsDatabase[desc];
        }
    });
    
    // Populate available points
    list.innerHTML = '';
    const sortedDescs = Object.keys(availablePoints).sort();
    sortedDescs.forEach(desc => {
        const point = availablePoints[desc];
        const item = document.createElement('div');
        item.className = 'point-list-item';
        item.textContent = `${desc} (${Math.round(point.alt)}m)`;
        item.onclick = async () => {
            // Project the point to get its image coordinates
            const projectedPos = await projectSinglePoint(point);
            
            if (projectedPos) {
                // Add point at its PROJECTED position
                addedPoints.push({
                    x_img: projectedPos.x,
                    y_img: projectedPos.y,
                    x_world: point.x,
                    y_world: point.y,
                    z_world: point.z,
                    lat: point.lat,
                    lon: point.lon,
                    desc: desc
                });
                
                // Zoom map to the selected point
                if (map && point.lat && point.lon) {
                    map.setView([point.lat, point.lon], 16);
                }
                
                updatePointsList();
                updateMap();
                draw();
                
                // Auto-save after adding point
                autoSaveCurrentImage();
                
                modal.style.display = 'none';
            } else {
                alert('Cannot project point - check camera parameters');
            }
        };
        list.appendChild(item);
    });
    
    if (Object.keys(availablePoints).length === 0) {
        list.innerHTML = '<div style="padding: 20px; text-align: center; color: #999;">No available points. All database points are already added.</div>';
    }
    
    searchInput.value = '';
    searchInput.oninput = () => {
        const query = searchInput.value.toLowerCase();
        list.querySelectorAll('.point-list-item').forEach(item => {
            item.style.display = item.textContent.toLowerCase().includes(query) ? 'block' : 'none';
        });
    };
    
    document.getElementById('addPointBtn').onclick = async () => {
        const selected = list.querySelector('.point-list-item.selected');
        if (selected) {
            const desc = selected.textContent.split('(')[0].trim();
            const point = pointsDatabase[desc];
            
            // Project the point to get its image coordinates
            const projectedPos = await projectSinglePoint(point);
            
            if (projectedPos) {
                addedPoints.push({
                    x_img: projectedPos.x,
                    y_img: projectedPos.y,
                    x_world: point.x,
                    y_world: point.y,
                    z_world: point.z,
                    lat: point.lat,
                    lon: point.lon,
                    desc: desc
                });
                
                // Zoom map to the selected point
                if (map && point.lat && point.lon) {
                    map.setView([point.lat, point.lon], 16);
                }
                
                updatePointsList();
                updateMap();
                draw();
                
                // Auto-save after adding point
                autoSaveCurrentImage();
                
                modal.style.display = 'none';
            } else {
                alert('Cannot project point - check camera parameters');
            }
        }
    };
    
    modal.querySelector('.point-modal-close').onclick = () => modal.style.display = 'none';
    modal.style.display = 'flex';
    
    // Auto-focus search input
    setTimeout(() => {
        searchInput.focus();
        searchInput.select();
    }, 200);
}

async function projectSinglePoint(point) {
    // Get current camera parameters
    const camera = {
        position: document.getElementById('camPos').value,
        angles: document.getElementById('camAng').value,
        sensor_size: document.getElementById('camSensor').value,
        focal: document.getElementById('camFocal').value,
        distortion: document.getElementById('camDist').value
    };
    
    // Create a temporary point for projection
    const tempPoint = {
        x_img: 0,
        y_img: 0,
        x_world: point.x,
        y_world: point.y,
        z_world: point.z,
        desc: point.desc || 'temp'
    };
    
    // Generate txt content with just this point
    const txtContent = generateTxtFile({ points: [tempPoint], camera });
    const imageSize = currentImage ? [currentImage.width, currentImage.height] : [1000, 1000];
    
    try {
        // Use WASM to project the point
        const result = await optimizePhotoGeo(txtContent, imageSize, {
            maxIterations: 0  // No optimization, just projection
        });
        
        if (result.points && result.points.length > 0) {
            return {
                x: result.points[0].x_proj,
                y: result.points[0].y_proj
            };
        }
    } catch (error) {
        console.error('Projection error:', error);
    }
    
    return null;
}

function handleMapClick(e) {
    const lat = e.latlng.lat;
    const lon = e.latlng.lng;
    
    // Fetch elevation data from Open-Elevation API
    fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${lat},${lon}`)
        .then(response => response.json())
        .then(elevData => {
            let alt = 100; // Default fallback
            if (elevData.results && elevData.results.length > 0) {
                alt = Math.round(elevData.results[0].elevation);
            }
            
            // Show modal with options
            showMapClickModal(lat, lon, alt);
        })
        .catch(error => {
            console.error("Error fetching elevation:", error);
            // Default altitude to 100m if elevation service fails
            const alt = 100;
            showMapClickModal(lat, lon, alt);
        });
}

function showMapClickModal(lat, lon, alt, editMode = null) {
    const modal = document.getElementById('mapClickModal');
    const nameInput = document.getElementById('mapModalName');
    const latInput = document.getElementById('mapModalLat');
    const lonInput = document.getElementById('mapModalLon');
    const altInput = document.getElementById('mapModalAlt');
    const lambertDisplay = document.getElementById('mapModalLambert');
    
    // Set initial values
    if (editMode) {
        nameInput.value = editMode.pointName;
        nameInput.disabled = true; // Can't change name when editing
    } else {
        nameInput.value = '';
        nameInput.disabled = false;
    }
    latInput.value = lat.toFixed(6);
    lonInput.value = lon.toFixed(6);
    altInput.value = alt;
    
    // Function to update Lambert display
    const updateLambert = () => {
        const currentLat = parseFloat(latInput.value) || lat;
        const currentLon = parseFloat(lonInput.value) || lon;
        const currentAlt = parseFloat(altInput.value) || alt;
        const lambert = geodeticToLambert93(currentLat, currentLon, currentAlt);
        lambertDisplay.textContent = `${Math.round(lambert.x)}, ${Math.round(lambert.y)}, ${Math.round(lambert.z)}`;
    };
    
    // Update Lambert on input change
    latInput.oninput = updateLambert;
    lonInput.oninput = updateLambert;
    altInput.oninput = updateLambert;
    
    // Initial Lambert update
    updateLambert();
    
    // OK button - either sets camera or adds point based on name, or edits existing point
    document.getElementById('mapModalOkBtn').onclick = async () => {
        const currentLat = parseFloat(latInput.value);
        const currentLon = parseFloat(lonInput.value);
        const currentAlt = parseFloat(altInput.value);
        const pointName = nameInput.value.trim();
        
        if (isNaN(currentLat) || isNaN(currentLon) || isNaN(currentAlt)) {
            alert('Invalid coordinates. Please enter valid numbers.');
            return;
        }
        
        // Convert to Lambert
        const lambertWithAlt = geodeticToLambert93(currentLat, currentLon, currentAlt);
        
        if (editMode) {
            // Edit mode - update existing selected point
            const p = editMode.point;
            
            // Update this added point (store real coordinates)
            p.lat = currentLat;
            p.lon = currentLon;
            p.x_world = lambertWithAlt.x;
            p.y_world = lambertWithAlt.y;
            p.z_world = lambertWithAlt.z;
            
            // Also update in database if it exists
            if (pointsDatabase[p.desc]) {
                pointsDatabase[p.desc] = {
                    lat: currentLat,
                    lon: currentLon,
                    alt: currentAlt,
                    x: lambertWithAlt.x,
                    y: lambertWithAlt.y,
                    z: lambertWithAlt.z
                };
                saveDatabase();
            }
            
            updatePointsList();
            updateMap();
            
            // Update projections after editing coordinates
            await projectCurrentPoints();
            
            // Auto-save after editing
            autoSaveCurrentImage();
            
            statusMessage.textContent = `Updated coordinates for "${p.desc}"`;
            statusMessage.className = 'success';
            
            modal.style.display = 'none';
            return;
        }
        
        if (pointName === '') {
            // No name provided - set camera position

            
            // Set camera position (NOT optimizable by default - user can add * if needed)
            document.getElementById('camPos').value = `${lambertWithAlt.x.toFixed(1)} ${lambertWithAlt.y.toFixed(1)} ${lambertWithAlt.z.toFixed(1)}`;
            
            // Estimate camera angles if we have points
            const angles = estimateCameraAngles(document.getElementById('camPos').value);
            if (angles) {
                document.getElementById('camAng').value = `${angles.azimuth}* ${angles.tilt}* ${angles.roll}*`;
                document.getElementById('camAngTol').value = '30 10 5';
            } else {
                // Set defaults only if empty
                const currentAngles = document.getElementById('camAng').value;
                if (!currentAngles || currentAngles === '0 0 0') {
                    document.getElementById('camAng').value = '0* 0* 0*';
                    document.getElementById('camAngTol').value = '30 10 5';
                }
            }
            
            // Update camera position variable for map display
            cameraPosition = { lat: currentLat, lon: currentLon, alt: currentAlt };

            
            // Sync hidden fields to visible fields
            syncFromHiddenFields();
            
            mapViewInitialized = false; // Allow re-zoom to include camera
            updateMap();
            
            // Project points with new camera position if checkbox is active
            await projectCurrentPoints();
            
            statusMessage.textContent = `Camera position set to: ${Math.round(lambertWithAlt.x)}, ${Math.round(lambertWithAlt.y)}, ${Math.round(lambertWithAlt.z)}m`;
            statusMessage.className = 'success';
        } else {
            // Name provided - add database point
            if (pointsDatabase[pointName]) {
                alert(`A point named "${pointName}" already exists!`);
                return;
            }
            

            
            pointsDatabase[pointName] = {
                lat: currentLat,
                lon: currentLon,
                alt: currentAlt,
                x: lambertWithAlt.x,
                y: lambertWithAlt.y,
                z: lambertWithAlt.z
            };
            
            saveDatabase();
            updateMap();
            
            // Update projections in case point was added to image
            projectCurrentPoints();
            
            statusMessage.textContent = `Added new database point: ${pointName} at altitude ${Math.round(currentAlt)}m`;
            statusMessage.className = 'success';
        }
        
        modal.style.display = 'none';
    };
    
    modal.querySelector('.map-modal-close').onclick = () => modal.style.display = 'none';
    modal.style.display = 'flex';
    
    // Auto-focus name input for immediate typing
    setTimeout(() => {
        nameInput.focus();
        nameInput.select();
    }, 200);
}

function estimateCameraAngles(cameraPos) {
    // Estimate camera angles based on camera position and added points
    // Returns { azimuth, tilt, focal } or null if not enough points
    
    if (!addedPoints || addedPoints.length === 0) {
        return null;
    }
    
    // Get camera position
    const camParts = cameraPos.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (camParts.length !== 3) return null;
    
    const [cx, cy, cz] = camParts;
    
    // Calculate centroid of added points with valid world coordinates
    let sumX = 0, sumY = 0, sumZ = 0, count = 0;
    
    for (const p of addedPoints) {
        if (p.x_world != null && p.y_world != null && p.z_world != null) {
            sumX += p.x_world;
            sumY += p.y_world;
            sumZ += p.z_world;
            count++;
        }
    }
    
    if (count === 0) return null;
    
    const avgX = sumX / count;
    const avgY = sumY / count;
    const avgZ = sumZ / count;
    
    // Vector from camera to centroid
    const dx = avgX - cx;
    const dy = avgY - cy;
    const dz = avgZ - cz;
    
    // Azimuth: angle from North (Y axis)
    // In Lambert 93, Y points North, X points East
    const mathAngle = Math.atan2(dy, dx) * 180 / Math.PI;
    let azimuth = 90 - mathAngle;
    
    // Normalize to -180..180
    while (azimuth > 180) azimuth -= 360;
    while (azimuth < -180) azimuth += 360;
    
    // Tilt: angle from horizontal
    const dist2d = Math.sqrt(dx * dx + dy * dy);
    const tilt = Math.atan2(dz, dist2d) * 180 / Math.PI;
    
    return {
        azimuth: azimuth.toFixed(1),
        tilt: tilt.toFixed(1),
        roll: '0'
    };
}

function updatePointsList() {
    // Skip if points list UI elements don't exist
    if (!pointsList || !pointCount) {
        return;
    }
    
    pointsList.innerHTML = '';
    pointCount.textContent = addedPoints.length;
    
    // Sort points alphabetically by description
    const sortedPoints = [...addedPoints].sort((a, b) => (a.desc || '').localeCompare(b.desc || ''));
    
    sortedPoints.forEach((p) => {
        const originalIndex = addedPoints.indexOf(p);
        const li = document.createElement('li');
        li.innerHTML = `
            <span>${p.desc} (${Math.round(p.x_img)}, ${Math.round(p.y_img)}) - ${Math.round(p.z_world)}m</span>
            <span class="delete-btn">×</span>
        `;
        li.querySelector('.delete-btn').onclick = (e) => {
            e.stopPropagation();
            removePoint(originalIndex);
        };
        pointsList.appendChild(li);
    });
}

function removePoint(index) {
    const removed = addedPoints[index];
    addedPoints.splice(index, 1);
    
    // Remove corresponding projection
    const projIndex = projectedPoints.findIndex(p => p.desc === removed.desc);
    if (projIndex !== -1) {
        projectedPoints.splice(projIndex, 1);
    }
    
    updatePointsList();
    updateMap();
    draw();
    
    // Auto-save after removing point
    autoSaveCurrentImage();
}

/**
 * Project all added points using current camera parameters
 */
async function projectCurrentPoints() {
    if (!currentImage || addedPoints.length === 0) {
        projectedPoints = [];
        return;
    }
    
    try {
        const camera = {
            position: document.getElementById('camPos').value,
            angles: document.getElementById('camAng').value,
            sensor_size: document.getElementById('camSensor').value,
            focal: document.getElementById('camFocal').value
        };
        
        const txtContent = generateTxtFile({ points: addedPoints, camera });
        const imageSize = [currentImage.width, currentImage.height];
        
        // Use photogeo to project points
        const result = await optimizePhotoGeo(txtContent, imageSize, {
            maxIterations: 0  // Just project, don't optimize
        });
        
        projectedPoints = result.points.map(p => ({
            x: p.x_proj,
            y: p.y_proj,
            desc: p.desc
        }));
        
        // Update x_img and y_img for inactive points based on projection
        result.points.forEach((projPoint, idx) => {
            if (addedPoints[idx] && addedPoints[idx].inactive) {
                addedPoints[idx].x_img = projPoint.x_proj;
                addedPoints[idx].y_img = projPoint.y_proj;
            }
        });
        
        // Redraw to update inactive point positions
        draw();
    } catch (error) {
        console.error('Projection error:', error);
    }
}

function updateMap() {
    // Clear existing markers
    mapMarkers.forEach(m => map.removeLayer(m));
    mapMarkers = [];
    
    if (cameraMarker) {
        map.removeLayer(cameraMarker);
        cameraMarker = null;
    }
    
    const bounds = [];
    
    // Add points from database
    Object.keys(pointsDatabase).forEach(desc => {
        const point = pointsDatabase[desc];
        // Apply temporary offset for preview
        const displayCoords = lambert93ToGeodetic(point.x + mapOffsetX, point.y + mapOffsetY, point.z);
        const marker = L.marker([displayCoords.lat, displayCoords.lon], {
            draggable: true,
            icon: L.icon({
                iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12">
                    <circle cx="6" cy="6" r="5" fill="#007bff" stroke="white" stroke-width="1"/>
                </svg>`),
                iconSize: [12, 12],
                iconAnchor: [6, 6],
                popupAnchor: [0, -6]
            })
        }).addTo(map);
        
        // Create popup content with action buttons
        const popupContent = `
            <div style="min-width: 200px;">
                <b>${desc}</b><br>
                Lat: ${point.lat.toFixed(6)}<br>
                Lon: ${point.lon.toFixed(6)}<br>
                Alt: ${point.alt ? point.alt.toFixed(1) : 'N/A'}m<br>
                <div style="margin-top: 8px; display: flex; flex-direction: column; gap: 6px;">
                    <button onclick="addPointToImage_${desc.replace(/[^a-zA-Z0-9]/g, '_')}()" style="padding: 6px 10px; cursor: pointer; background: #28a745; color: white; border: none; border-radius: 4px;">Add to Image</button>
                    <button onclick="addInactivePointToImage_${desc.replace(/[^a-zA-Z0-9]/g, '_')}()" style="padding: 6px 10px; cursor: pointer; background: #6c757d; color: white; border: none; border-radius: 4px;">Add Inactive to Image</button>
                    <button onclick="editPointCoordinates_${desc.replace(/[^a-zA-Z0-9]/g, '_')}()" style="padding: 6px 10px; cursor: pointer; background: #17a2b8; color: white; border: none; border-radius: 4px;">Edit</button>
                    <div style="display: flex; gap: 6px;">
                        <button onclick="renamePoint_${desc.replace(/[^a-zA-Z0-9]/g, '_')}()" style="flex: 1; padding: 4px 8px; cursor: pointer; background: #007bff; color: white; border: none; border-radius: 4px;">Rename</button>
                        <button onclick="deletePoint_${desc.replace(/[^a-zA-Z0-9]/g, '_')}()" style="flex: 1; padding: 4px 8px; cursor: pointer; background: #dc3545; color: white; border: none; border-radius: 4px;">Delete</button>
                    </div>
                </div>
            </div>
        `;
        
        marker.bindPopup(popupContent);
        
        // Store event handlers on window to be accessible from popup buttons
        const safeName = desc.replace(/[^a-zA-Z0-9]/g, '_');
        
        window[`addPointToImage_${safeName}`] = async () => {
            // Check if point is already added
            const alreadyAdded = addedPoints.some(p => p.desc === desc);
            if (alreadyAdded) {
                alert(`Point "${desc}" is already in the image!`);
                return;
            }
            
            // Project the point to get its image coordinates
            const projectedPos = await projectSinglePoint(point);
            
            if (projectedPos) {
                addedPoints.push({
                    x_img: projectedPos.x,
                    y_img: projectedPos.y,
                    x_world: point.x,
                    y_world: point.y,
                    z_world: point.z,
                    lat: point.lat,
                    lon: point.lon,
                    desc: desc
                });
                
                updatePointsList();
                updateMap();
                draw();
                
                // Auto-save after adding point
                autoSaveCurrentImage();
                
                map.closePopup();
                
                statusMessage.textContent = `Added "${desc}" to image at projected position`;
                statusMessage.className = 'success';
            } else {
                alert('Cannot project point - check camera parameters');
            }
        };
        
        window[`addInactivePointToImage_${safeName}`] = async () => {
            // Check if point is already added
            const alreadyAdded = addedPoints.some(p => p.desc === desc);
            if (alreadyAdded) {
                alert(`Point "${desc}" is already in the image!`);
                return;
            }
            
            // Project the point to get its image coordinates
            const projectedPos = await projectSinglePoint(point);
            
            if (projectedPos) {
                addedPoints.push({
                    x_img: projectedPos.x,
                    y_img: projectedPos.y,
                    x_world: point.x,
                    y_world: point.y,
                    z_world: point.z,
                    lat: point.lat,
                    lon: point.lon,
                    desc: desc,
                    inactive: true  // Mark as inactive
                });
                
                updatePointsList();
                updateMap();
                draw();
                
                // Auto-save after adding point
                autoSaveCurrentImage();
                
                map.closePopup();
                
                statusMessage.textContent = `Added "${desc}" as inactive point to image at projected position`;
                statusMessage.className = 'success';
            } else {
                alert('Cannot project point - check camera parameters');
            }
        };
        
        window[`renamePoint_${safeName}`] = () => {
            const newName = prompt(`Rename point "${desc}":`, desc);
            if (newName && newName !== desc && newName.trim() !== '') {
                // Check if new name already exists
                if (pointsDatabase[newName]) {
                    alert(`A point named "${newName}" already exists!`);
                    return;
                }
                
                // Rename in database
                pointsDatabase[newName] = pointsDatabase[desc];
                delete pointsDatabase[desc];
                
                // Rename in added points
                addedPoints.forEach(p => {
                    if (p.desc === desc) {
                        p.desc = newName;
                    }
                });
                
                saveDatabase();
                updatePointsList();
                updateMap();
                draw();
                
                statusMessage.textContent = `Renamed "${desc}" to "${newName}"`;
                statusMessage.className = 'success';
            }
        };
        
        window[`editPointCoordinates_${safeName}`] = () => {
            // Show edit coordinates modal
            const modal = document.getElementById('editCoordsModal');
            if (modal) {
                document.getElementById('editCoordsName').textContent = desc;
                document.getElementById('editCoordsPointName').value = desc;
                document.getElementById('editCoordsX').value = point.x.toFixed(1);
                document.getElementById('editCoordsY').value = point.y.toFixed(1);
                document.getElementById('editCoordsZ').value = point.z.toFixed(1);
                document.getElementById('editCoordsLat').value = point.lat.toFixed(6);
                document.getElementById('editCoordsLon').value = point.lon.toFixed(6);
                modal.setAttribute('data-point-name', desc);
                modal.style.display = 'flex';
            }
        };
        
        window[`deletePoint_${safeName}`] = () => {
            if (confirm(`Delete point "${desc}" from database?\n\nThis will remove it from the reference points library.`)) {
                // Remove from database
                delete pointsDatabase[desc];
                
                // Remove from added points if present
                const indexesToRemove = [];
                addedPoints.forEach((p, idx) => {
                    if (p.desc === desc) {
                        indexesToRemove.push(idx);
                    }
                });
                
                // Remove in reverse order to maintain indices
                indexesToRemove.reverse().forEach(idx => {
                    addedPoints.splice(idx, 1);
                });
                
                saveDatabase();
                updatePointsList();
                updateMap();
                draw();
                
                statusMessage.textContent = `Deleted point "${desc}"`;
                statusMessage.className = 'success';
            }
        };
        
        // Handle database point dragging
        marker.on('dragend', async function (e) {
            const newPos = e.target.getLatLng();
            const autoAlt = document.getElementById('autoAltitudeCheckbox')?.checked ?? true;
            
            let alt = point.alt || 0;
            
            if (autoAlt) {
                // Auto altitude: fetch and use automatically
                try {
                    const response = await fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${newPos.lat},${newPos.lng}`);
                    const elevData = await response.json();
                    if (elevData.results && elevData.results.length > 0) {
                        alt = Math.round(elevData.results[0].elevation);

                    }
                } catch (error) {
                    console.warn('Error fetching elevation, keeping current altitude:', error);
                }
            }
            // else: keep existing altitude
            
            const lambertWithAlt = geodeticToLambert93(newPos.lat, newPos.lng, alt);
                        
                        // Update database point (store real coordinates)
                        pointsDatabase[desc] = {
                            lat: newPos.lat,
                            lon: newPos.lng,
                            alt: alt,
                            x: lambertWithAlt.x,
                            y: lambertWithAlt.y,
                            z: lambertWithAlt.z
                        };
                        
                        // Update any added points with same description
                        addedPoints.forEach(p => {
                            if (p.desc === desc) {
                                p.lat = newPos.lat;
                                p.lon = newPos.lng;
                                p.x_world = lambertWithAlt.x;
                                p.y_world = lambertWithAlt.y;
                                p.z_world = lambertWithAlt.z;
                            }
                        });
                        
                        saveDatabase();
                        updateMap();
                        
                        // Update projections after moving point
                        await projectCurrentPoints();
                        
                        statusMessage.textContent = `Updated position for ${desc}${autoAlt ? ' (auto altitude: ' + alt + 'm)' : ''}`;
                        statusMessage.className = 'success';
        });
        
        mapMarkers.push(marker);
        bounds.push([displayCoords.lat, displayCoords.lon]);
    });
    
    // Add selected/added points in green
    addedPoints.forEach((p, idx) => {
        if (p.lat && p.lon) {
            const isInDatabase = pointsDatabase.hasOwnProperty(p.desc);
            // Apply temporary offset for preview
            const displayCoords = lambert93ToGeodetic(p.x_world + mapOffsetX, p.y_world + mapOffsetY, p.z_world);
            const marker = L.marker([displayCoords.lat, displayCoords.lon], {
                draggable: true,  // All points can be dragged on the map
                icon: L.icon({
                    iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12">
                        <circle cx="6" cy="6" r="5" fill="#28a745" stroke="white" stroke-width="1"/>
                    </svg>`),
                    iconSize: [12, 12],
                    iconAnchor: [6, 6],
                    popupAnchor: [0, -6]
                }),
                zIndexOffset: 1000  // Put selected points on top
            }).addTo(map);
            
            const popupContent = `
                <div style="min-width: 150px;">
                    <b>${p.desc}</b> (Selected)<br>
                    Lat: ${p.lat.toFixed(6)}<br>
                    Lon: ${p.lon.toFixed(6)}<br>
                    Alt: ${p.z_world ? p.z_world.toFixed(1) : 'N/A'}m<br>
                    <div style="margin-top: 8px; display: flex; flex-direction: column; gap: 6px;">
                        <button onclick="editSelectedPointCoords_${idx}()" style="padding: 6px 12px; cursor: pointer; background: #007bff; color: white; border: none; border-radius: 4px; width: 100%;">Edit</button>
                        <button onclick="deselectPoint_${idx}()" style="padding: 6px 12px; cursor: pointer; background: #dc3545; color: white; border: none; border-radius: 4px; width: 100%;">Deselect</button>
                    </div>
                </div>
            `;
            marker.bindPopup(popupContent);
            
            // Store edit coordinates handler on window
            window[`editSelectedPointCoords_${idx}`] = () => {
                map.closePopup();
                showMapClickModal(
                    p.lat,
                    p.lon,
                    p.z_world || 0,
                    { point: p, pointName: p.desc } // Edit mode
                );
            };
            
            // Store deselect handler on window
            window[`deselectPoint_${idx}`] = () => {
                if (confirm(`Remove "${p.desc}" from selected points?`)) {
                    removePoint(idx);
                    map.closePopup();
                }
            };
            
            // Handle green point dragging
            marker.on('dragend', async function (e) {
                    const newPos = e.target.getLatLng();
                    const autoAlt = document.getElementById('autoAltitudeCheckbox')?.checked ?? true;
                    
                    let alt = p.z_world || 0;
                    
                    if (autoAlt) {
                        // Auto altitude: fetch and use automatically
                        try {
                            const response = await fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${newPos.lat},${newPos.lng}`);
                            const elevData = await response.json();
                            if (elevData.results && elevData.results.length > 0) {
                                alt = Math.round(elevData.results[0].elevation);

                            }
                        } catch (error) {
                            console.warn('Error fetching elevation, keeping current altitude:', error);
                        }
                    }
                    // else: keep existing altitude
                    
                    // Convert directly without offset
                    const lambertWithAlt = geodeticToLambert93(newPos.lat, newPos.lng, alt);
                                
                    // Update this added point
                    p.lat = newPos.lat;
                    p.lon = newPos.lng;
                    p.x_world = lambertWithAlt.x;
                    p.y_world = lambertWithAlt.y;
                    p.z_world = alt;
                    
                    // Also update in database if it exists
                    if (pointsDatabase[p.desc]) {
                        pointsDatabase[p.desc] = {
                            lat: newPos.lat,
                            lon: newPos.lng,
                            alt: alt,
                            x: lambertWithAlt.x,
                            y: lambertWithAlt.y,
                            z: alt
                        };
                        saveDatabase();
                    }
                    
                    updatePointsList();
                    updateMap();
                    
                    // Update projections after moving point
                    await projectCurrentPoints();
                    
                    // Auto-save
                    autoSaveCurrentImage();
                    
                    statusMessage.textContent = `Updated position for ${p.desc}${autoAlt ? ' (auto altitude: ' + alt + 'm)' : ''}`;
                    statusMessage.className = 'success';
                });
            
            mapMarkers.push(marker);
            bounds.push([displayCoords.lat, displayCoords.lon]);
        }
    });
    
    // Add camera position if available
    if (cameraPosition && cameraPosition.lat && cameraPosition.lon) {

        
        const cameraIcon = L.icon({
            iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="9" fill="red" stroke="white" stroke-width="1.5"/>
                <path d="M10 4 L16 16 L4 16 Z" fill="white"/>
            </svg>`),
            iconSize: [20, 20],
            iconAnchor: [10, 10],
            popupAnchor: [0, -10]
        });
        
        cameraMarker = L.marker([cameraPosition.lat, cameraPosition.lon], {
            icon: cameraIcon,
            draggable: true
        }).addTo(map);
        

        
        cameraMarker.bindPopup(`Camera Position<br>Lat: ${cameraPosition.lat.toFixed(6)}<br>Lon: ${cameraPosition.lon.toFixed(6)}<br>Alt: ${cameraPosition.alt.toFixed(1)}m`);
        
        // Handle camera marker dragging
        cameraMarker.on('dragend', async function (e) {
            const newPos = e.target.getLatLng();
            
            // Fetch elevation and prompt for altitude
            fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${newPos.lat},${newPos.lng}`)
                .then(response => response.json())
                .then(async elevData => {
                    let suggestedAlt = cameraPosition.alt || 0;
                    if (elevData.results && elevData.results.length > 0) {
                        suggestedAlt = Math.round(elevData.results[0].elevation);
                    }
                    
                    const altInput = prompt(`Enter camera altitude (meters):\n\nNew Position:\nLatitude: ${newPos.lat.toFixed(6)}\nLongitude: ${newPos.lng.toFixed(6)}\nSuggested altitude: ${suggestedAlt}m`, suggestedAlt);
                    if (altInput !== null) {
                        const alt = parseFloat(altInput) || suggestedAlt;
                        const lambertWithAlt = geodeticToLambert93(newPos.lat, newPos.lng, alt);
                        
                        // Update camera position (NOT optimizable by default)
                        document.getElementById('camPos').value = `${lambertWithAlt.x.toFixed(1)} ${lambertWithAlt.y.toFixed(1)} ${lambertWithAlt.z.toFixed(1)}`;
                        syncFromHiddenFields();
                        cameraPosition = { lat: newPos.lat, lon: newPos.lng, alt: alt };

                        
                        // Estimate camera angles
                        const angles = estimateCameraAngles(document.getElementById('camPos').value);
                        if (angles) {
                            document.getElementById('camAng').value = `${angles.azimuth}* ${angles.tilt}* ${angles.roll}*`;
                        }
                        
                        updateMap();
                        
                        // Project points with new camera position
                        await projectCurrentPoints();
                        
                        // Auto-save after camera drag
                        autoSaveCurrentImage();
                        
                        statusMessage.textContent = `Camera position updated to: ${Math.round(lambertWithAlt.x)}, ${Math.round(lambertWithAlt.y)}, ${Math.round(lambertWithAlt.z)}m`;
                        statusMessage.className = 'success';
                    } else {
                        // User cancelled - revert marker position
                        cameraMarker.setLatLng([cameraPosition.lat, cameraPosition.lon]);
                    }
                })
                .catch(async error => {
                    console.error('Error fetching elevation:', error);
                    const altInput = prompt(`Enter camera altitude (meters):\n\nNew Position:\nLatitude: ${newPos.lat.toFixed(6)}\nLongitude: ${newPos.lng.toFixed(6)}\n(Terrain data unavailable)`, cameraPosition.alt || 0);
                    if (altInput !== null) {
                        const alt = parseFloat(altInput) || 0;
                        const lambertWithAlt = geodeticToLambert93(newPos.lat, newPos.lng, alt);
                        
                        // Update camera position (NOT optimizable by default)
                        document.getElementById('camPos').value = `${Math.round(lambertWithAlt.x)} ${Math.round(lambertWithAlt.y)} ${Math.round(lambertWithAlt.z)}`;
                        syncFromHiddenFields();
                        cameraPosition = { lat: newPos.lat, lon: newPos.lng, alt: alt };

                        
                        // Estimate camera angles
                        const angles = estimateCameraAngles(document.getElementById('camPos').value);
                        if (angles) {
                            document.getElementById('camAng').value = `${angles.azimuth}* ${angles.tilt}* ${angles.roll}*`;
                        }
                        
                        updateMap();
                        
                        // Project points with new camera position
                        await projectCurrentPoints();
                        
                        // Auto-save after camera drag
                        autoSaveCurrentImage();
                        
                        statusMessage.textContent = `Camera position updated to: ${Math.round(lambertWithAlt.x)}, ${Math.round(lambertWithAlt.y)}, ${Math.round(lambertWithAlt.z)}m`;
                        statusMessage.className = 'success';
                    } else {
                        // User cancelled - revert marker position
                        cameraMarker.setLatLng([cameraPosition.lat, cameraPosition.lon]);
                    }
                });
        });
        
        // Apply offset for bounds
        const camDisplayCoords = lambert93ToGeodetic(cameraPosition.x + mapOffsetX, cameraPosition.y + mapOffsetY, cameraPosition.z);
        bounds.push([camDisplayCoords.lat, camDisplayCoords.lon]);
        
        // Draw field of view cone
        drawFOVCone();
    }
    
    // Auto-zoom to fit all markers on first load or when requested
    if (bounds.length > 0 && !mapViewInitialized) {
        map.fitBounds(bounds, { padding: [50, 50] });
        mapViewInitialized = true;
    }
}

function updateCameraMarkerOnMap() {
    if (!map) return;
    
    // Parse camera position from input
    const camPosStr = document.getElementById('camPos').value;
    if (!camPosStr) return;
    
    const posParts = camPosStr.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (posParts.length < 3) return;
    
    const [x, y, z] = posParts;
    
    // Apply temporary offset for preview
    const geodetic = lambert93ToGeodetic(x + mapOffsetX, y + mapOffsetY, z);
    if (!geodetic) return;
    
    // Update cameraPosition (this is for display on map)
    cameraPosition = { x: x, y: y, z: z, lat: geodetic.lat, lon: geodetic.lon, alt: geodetic.alt };
    
    // Update or create camera marker
    if (cameraMarker) {
        cameraMarker.setLatLng([cameraPosition.lat, cameraPosition.lon]);
        cameraMarker.getPopup().setContent(`Camera Position<br>Lat: ${cameraPosition.lat.toFixed(6)}<br>Lon: ${cameraPosition.lon.toFixed(6)}<br>Alt: ${cameraPosition.alt.toFixed(1)}m`);
    } else {
        // Create camera marker if it doesn't exist
        const cameraIcon = L.icon({
            iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="9" fill="red" stroke="white" stroke-width="1.5"/>
                <path d="M10 4 L16 16 L4 16 Z" fill="white"/>
            </svg>`),
            iconSize: [20, 20],
            iconAnchor: [10, 10],
            popupAnchor: [0, -10]
        });
        
        cameraMarker = L.marker([cameraPosition.lat, cameraPosition.lon], {
            icon: cameraIcon,
            draggable: true
        }).addTo(map);
        
        cameraMarker.bindPopup(`Camera Position<br>Lat: ${cameraPosition.lat.toFixed(6)}<br>Lon: ${cameraPosition.lon.toFixed(6)}<br>Alt: ${cameraPosition.alt.toFixed(1)}m`);
        
        // Handle camera marker dragging
        cameraMarker.on('dragend', async function (e) {
            const newPos = e.target.getLatLng();
            const autoAlt = document.getElementById('autoAltitudeCheckbox')?.checked ?? true;
            
            let alt = cameraPosition.alt || 0;
            
            if (autoAlt) {
                // Auto altitude: fetch and use automatically (add 1.5m for camera height)
                try {
                    const response = await fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${newPos.lat},${newPos.lng}`);
                    const elevData = await response.json();
                    if (elevData.results && elevData.results.length > 0) {
                        alt = Math.round(elevData.results[0].elevation) + 1.5;

                    }
                } catch (error) {
                    console.warn('Error fetching elevation, keeping current altitude:', error);
                }
            }
            // else: keep existing altitude
                    
                    cameraPosition = { lat: newPos.lat, lon: newPos.lng, alt: alt };
                    const lambert = geodeticToLambert93(newPos.lat, newPos.lng, alt);
                    
                    document.getElementById('camPos').value = `${Math.round(lambert.x)} ${Math.round(lambert.y)} ${Math.round(lambert.z)}`;
                    syncFromHiddenFields();
                    
                    cameraMarker.setLatLng([cameraPosition.lat, cameraPosition.lon]);
                    cameraMarker.getPopup().setContent(`Camera Position<br>Lat: ${cameraPosition.lat.toFixed(6)}<br>Lon: ${cameraPosition.lon.toFixed(6)}<br>Alt: ${cameraPosition.alt.toFixed(1)}m`);
                    
                    drawFOVCone();
                    await projectCurrentPoints();
                    autoSaveCurrentImage();
                    
                    statusMessage.textContent = `Camera position updated${autoAlt ? ' (auto altitude: ' + alt + 'm)' : ''}`;
                    statusMessage.className = 'success';
        });
    }
}

function drawFOVCone() {
    // Remove existing FOV cone
    if (fovCone) {
        map.removeLayer(fovCone);
        fovCone = null;
    }
    
    if (!cameraPosition) {

        return;
    }
    

    
    // Get camera parameters
    const anglesStr = document.getElementById('camAng').value;
    const sensorStr = document.getElementById('camSensor').value;
    const focalStr = document.getElementById('camFocal').value;
    
    const angleParts = anglesStr.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (angleParts.length < 2) return;
    
    const azimuth = angleParts[0]; // degrees
    const tilt = angleParts[1]; // degrees (positive = looking down, negative = looking up)
    const sensorParts = sensorStr.split(/\s+/).map(v => parseFloat(v));
    if (sensorParts.length < 2) return;
    
    const sensorWidth = sensorParts[0]; // mm (horizontal)
    const sensorHeight = sensorParts[1]; // mm (vertical)
    const focal = parseFloat(focalStr.replace('*', ''));
    
    // Calculate horizontal and vertical FOV in degrees
    const fovHorizRadians = 2 * Math.atan(sensorWidth / (2 * focal));
    const fovVertRadians = 2 * Math.atan(sensorHeight / (2 * focal));
    const fovHorizDegrees = fovHorizRadians * 180 / Math.PI;
    const fovVertDegrees = fovVertRadians * 180 / Math.PI;
    const halfFovH = fovHorizDegrees / 2;
    const halfFovV = fovVertDegrees / 2;
    

    
    // Find farthest point from camera
    let maxDistance = 1000; // Default 1km
    const camLat = cameraPosition.lat;
    const camLon = cameraPosition.lon;
    const camAlt = cameraPosition.alt || 0;
    
    if (addedPoints && addedPoints.length > 0) {
        for (const p of addedPoints) {
            if (p.lat && p.lon) {
                // Calculate distance in meters (approximation)
                const dLat = (p.lat - camLat) * 111320; // meters per degree latitude
                const dLon = (p.lon - camLon) * 111320 * Math.cos(camLat * Math.PI / 180);
                const distance = Math.sqrt(dLat * dLat + dLon * dLon);
                if (distance > maxDistance) {
                    maxDistance = distance;
                }
            }
        }
    }
    
    // Extend cone a bit beyond farthest point
    const maxRange = maxDistance * 1.5;
    
    // Project the 4 corners of the camera frustum onto the ground
    // We'll sample along the frustum edges at different distances
    const frustumPoints = [];
    const numSamples = 20; // Number of points to sample along each edge
    
    // Helper function to project a ray from camera through a point on the sensor plane to the ground
    function projectRayToGround(azimuthOffset, tiltOffset, range) {
        // Calculate the direction in camera space
        // azimuthOffset: horizontal angle offset from center (-halfFovH to +halfFovH)
        // tiltOffset: vertical angle offset from center (-halfFovV to +halfFovV)
        
        const totalAzimuth = azimuth + azimuthOffset;
        const totalTilt = tilt + tiltOffset;
        
        // Convert angles to radians
        const azRad = totalAzimuth * Math.PI / 180;
        const tiltRad = totalTilt * Math.PI / 180;
        
        // Use minimum point altitude as ground reference, or camera altitude - 100m if no points
        // This ensures the cone projects downward from the camera position
        let groundAlt = camAlt - 100; // Default: 100m below camera
        if (addedPoints && addedPoints.length > 0) {
            const pointAlts = addedPoints.map(p => p.z_world || 0).filter(z => z > 0);
            if (pointAlts.length > 0) {
                groundAlt = Math.min(...pointAlts, camAlt - 50); // Use lowest point or 50m below camera
            }
        }
        
        // Calculate intersection distance along ray to ground plane
        let intersectDist;
        if (Math.abs(Math.sin(tiltRad)) > 0.001) {
            // Ray has vertical component
            intersectDist = (camAlt - groundAlt) / Math.sin(tiltRad);
            if (intersectDist < 0) {
                // Intersection is behind camera (ray pointing up away from ground)
                return null;
            }
            if (intersectDist > maxRange * 3) {
                // Intersection too far away, clamp it
                intersectDist = maxRange * 3;
            }
        } else {
            // Ray is nearly horizontal
            if (Math.abs(camAlt - groundAlt) > 10) {
                // Camera not at ground level, horizontal ray won't hit ground at reasonable distance
                // Use maxRange instead of returning null
                intersectDist = maxRange;
            } else {
                intersectDist = maxRange;
            }
        }
        
        // Calculate horizontal distance and position
        const intersectHorizDist = intersectDist * Math.cos(tiltRad);
        const intersectNorth = intersectHorizDist * Math.cos(azRad);
        const intersectEast = intersectHorizDist * Math.sin(azRad);
        
        // Convert to lat/lon
        const dLat = intersectNorth / 111320;
        const dLon = intersectEast / (111320 * Math.cos(camLat * Math.PI / 180));
        
        return [camLat + dLat, camLon + dLon];
    }
    
    // Sample the four edges of the frustum
    const edges = [
        { azOffset: -halfFovH, tiltOffsets: [] },  // Left edge
        { azOffset: +halfFovH, tiltOffsets: [] },  // Right edge
    ];
    
    // Generate tilt offsets from top to bottom of frustum
    for (let i = 0; i <= numSamples; i++) {
        const tiltOffset = -halfFovV + (2 * halfFovV * i / numSamples);
        edges[0].tiltOffsets.push(tiltOffset);
        edges[1].tiltOffsets.push(tiltOffset);
    }
    
    // Collect points for left and right edges
    const leftEdgePoints = [];
    const rightEdgePoints = [];
    
    for (const tiltOffset of edges[0].tiltOffsets) {
        const pt = projectRayToGround(-halfFovH, tiltOffset, maxRange);
        if (pt) leftEdgePoints.push(pt);
    }
    
    for (const tiltOffset of edges[1].tiltOffsets) {
        const pt = projectRayToGround(+halfFovH, tiltOffset, maxRange);
        if (pt) rightEdgePoints.push(pt);
    }
    
    // Also add center line for reference
    const centerPoints = [];
    for (let i = 0; i <= numSamples; i++) {
        const tiltOffset = -halfFovV + (2 * halfFovV * i / numSamples);
        const pt = projectRayToGround(0, tiltOffset, maxRange);
        if (pt) centerPoints.push(pt);
    }
    
    // Create frustum polygon: camera -> left edge -> far edge -> right edge (reversed) -> back to camera
    if (leftEdgePoints.length > 0 && rightEdgePoints.length > 0) {
        const frustumPolygon = [
            [camLat, camLon],
            ...leftEdgePoints,
            // Connect far ends
            ...rightEdgePoints.reverse()
        ];
        
        fovCone = L.polygon(frustumPolygon, {
            color: '#FF8C00',
            weight: 3,
            fillColor: '#FFA500',
            fillOpacity: 0.3
        }).addTo(map);
    }
}

function saveData() {
    if (!currentImageFile) {
        alert('No image loaded');
        return;
    }
    
    const camera = {
        position: document.getElementById('camPos').value,
        position_tolerances: document.getElementById('camPosTol').value,
        angles: document.getElementById('camAng').value,
        angles_tolerance: document.getElementById('camAngTol').value,
        sensor_size: document.getElementById('camSensor').value,
        focal: document.getElementById('camFocal').value,
        distortion: document.getElementById('camDist').value
    };
    
    const data = {
        points: addedPoints,
        camera,
        projectedPoints,
        camera_latlon: cameraPosition  // Save camera lat/lon/alt directly
    };
    

    
    const key = `photogeo_${currentImageFile.name}`;
    localStorage.setItem(key, JSON.stringify(data));
    
    // Also create .txt file for download
    const txtContent = generateTxtFile(data);
    downloadFile(txtContent, currentImageFile.name.replace(/\.[^.]+$/, '.txt'));
    
    statusMessage.textContent = 'Data saved to localStorage and downloaded as .txt';
    statusMessage.className = 'success';
}

function generateTxtFile(data) {
    let content = '# PhotoGeo Data File\n';
    content += '# Coordinate System: Lambert 93 (EPSG:2154)\n';
    if (currentImageFile && currentImage) {
        content += `image_name: ${currentImageFile.name}\n`;
        content += `image_size: ${currentImage.width} ${currentImage.height}\n`;
    }
    content += '\n';
    
    content += 'Points\n';
    data.points.forEach(p => {
        content += `${p.x_img.toFixed(2)}\t${p.y_img.toFixed(2)}\t`;
        // Ensure world coordinates are formatted with decimals
        const xWorld = (typeof p.x_world === 'number') ? p.x_world.toFixed(1) : parseFloat(p.x_world).toFixed(1);
        const yWorld = (typeof p.y_world === 'number') ? p.y_world.toFixed(1) : parseFloat(p.y_world).toFixed(1);
        const zWorld = (typeof p.z_world === 'number') ? p.z_world.toFixed(1) : parseFloat(p.z_world).toFixed(1);
        content += `${xWorld}\t${yWorld}\t${zWorld}\t`;
        // Add asterisk after name if point is inactive
        const pointName = p.inactive ? `${p.desc}*` : p.desc;
        content += `${pointName}\n`;
    });
    
    content += '\nCamera\n';
    content += `camera_position: ${data.camera.position}\n`;
    content += `camera_position_tolerances: ${data.camera.position_tolerances}\n`;
    content += `camera_angles: ${data.camera.angles}\n`;
    content += `camera_angles_tolerance: ${data.camera.angles_tolerance}\n`;
    content += `camera_sensor_size: ${data.camera.sensor_size}\n`;
    content += `camera_focal: ${data.camera.focal}\n`;
    
    // Calculate and add FOVs
    try {
        const sensorStr = data.camera.sensor_size.replace(/\*/g, '');
        const sensorParts = sensorStr.split(/\s+/).map(s => parseFloat(s));
        const focalStr = data.camera.focal.replace(/\*/g, '');
        const focal = parseFloat(focalStr);
        
        if (sensorParts.length >= 2 && focal > 0) {
            const sensorWidth = sensorParts[0];
            const sensorHeight = sensorParts[1];
            const fovHoriz = 2 * Math.atan(sensorWidth / (2 * focal)) * 180 / Math.PI;
            const fovVert = 2 * Math.atan(sensorHeight / (2 * focal)) * 180 / Math.PI;
            const equiv35mm = (36 / sensorWidth) * focal;
            
            content += `camera_fov_horiz: ${fovHoriz.toFixed(2)}\n`;
            content += `camera_fov_vert: ${fovVert.toFixed(2)}\n`;
            content += `camera_equiv_35mm: ${equiv35mm.toFixed(1)}\n`;
        }
    } catch (e) {
        console.error('Error calculating FOV:', e);
    }
    if (data.camera.focal_tolerance) {
        content += `camera_focal_tolerance: ${data.camera.focal_tolerance}\n`;
    }
    content += `camera_distortion: ${data.camera.distortion}\n`;
    if (data.camera.distortion_tolerance) {
        content += `camera_distortion_tolerance: ${data.camera.distortion_tolerance}\n`;
    }
    
    return content;
}

function saveDataWithEXIF() {
    if (!currentImageFile || !currentImage) {
        alert('No image loaded');
        return;
    }
    
    const camera = {
        position: document.getElementById('camPos').value,
        position_tolerances: document.getElementById('camPosTol').value,
        angles: document.getElementById('camAng').value,
        angles_tolerance: document.getElementById('camAngTol').value,
        sensor_size: document.getElementById('camSensor').value,
        focal: document.getElementById('camFocal').value,
        distortion: document.getElementById('camDist').value
    };
    
    const data = {
        points: addedPoints,
        camera,
        projectedPoints,
        camera_latlon: cameraPosition
    };
    
    // Save to localStorage
    const key = `photogeo_${currentImageFile.name}`;
    localStorage.setItem(key, JSON.stringify(data));
    
    // Create .txt file for download
    const txtContent = generateTxtFile(data);
    downloadFile(txtContent, currentImageFile.name.replace(/\.[^.]+$/, '.txt'));
    
    // Create image with EXIF data embedded
    embedEXIFAndSaveImage(data, camera);
}

function embedEXIFAndSaveImage(data, camera) {
    statusMessage.textContent = 'Saving files...';
    statusMessage.className = '';
    
    // Create JSON data for metadata
    const exifData = {
        camera_position: camera.position.replace(/\*/g, ''),
        camera_position_tolerances: camera.position_tolerances,
        camera_angles: camera.angles.replace(/\*/g, ''),
        camera_angles_tolerance: camera.angles_tolerance,
        camera_sensor_size: camera.sensor_size.replace(/\*/g, ''),
        camera_focal: camera.focal.replace(/\*/g, ''),
        camera_focal_tolerance: camera.focal_tolerance,
        camera_distortion: camera.distortion.replace(/\*/g, ''),
        points: data.points.map(p => ({
            x_img: p.x_img,
            y_img: p.y_img,
            x_world: p.x_world,
            y_world: p.y_world,
            z_world: p.z_world,
            desc: p.desc
        }))
    };
    
    // Save metadata as JSON file
    const metadataFilename = currentImageFile.name.replace(/\.[^.]+$/, '_metadata.json');
    downloadFile(JSON.stringify(exifData, null, 2), metadataFilename);
    
    statusMessage.textContent = `✅ Saved .txt file and metadata.json\n\n⚠️ Browser Limitation: Cannot modify EXIF data in original JPEG file.\n\nTo embed EXIF data in the image:\n1. Use the Python version (PhotoGeoAnnotator with piexif)\n2. Or manually copy the .txt file alongside your image\n\nThe .txt file will be auto-loaded when you drag the image again.`;
    statusMessage.className = 'info';
}

async function runOptimization() {
    // Filter out inactive points for optimization
    const activePoints = addedPoints.filter(p => !p.inactive);
    
    if (!currentImage || activePoints.length < 3) {
        alert(`Need at least 3 active points to optimize (currently have ${activePoints.length} active)`);
        return;
    }
    
    statusMessage.textContent = 'Running optimization...';
    statusMessage.className = '';
    optimizeBtn.disabled = true;
    
    try {
        // Initialize camera position if not set
        if (!cameraPosition && activePoints.length > 0) {
            // Calculate centroid of active points in lat/lon
            let sumLat = 0, sumLon = 0, sumAlt = 0;
            activePoints.forEach(p => {
                sumLat += p.lat;
                sumLon += p.lon;
                sumAlt += (p.z_world || 0);
            });
            const centroidLat = sumLat / activePoints.length;
            const centroidLon = sumLon / activePoints.length;
            const centroidAlt = sumAlt / activePoints.length;
            
            // Set camera position to centroid
            cameraPosition = { lat: centroidLat, lon: centroidLon, alt: centroidAlt };
            
            // Convert to Lambert93 and update position field
            const lambert = geodeticToLambert93(centroidLat, centroidLon, centroidAlt);
            if (lambert) {
                const posField = document.getElementById('camPos');
                const currentPosStr = posField.value;
                const posOptimizable = currentPosStr.split(/\s+/).map(v => v.endsWith('*'));
                posField.value = `${Math.round(lambert.x)}${posOptimizable[0] ? '*' : ''} ${Math.round(lambert.y)}${posOptimizable[1] ? '*' : ''} ${Math.round(lambert.z)}${posOptimizable[2] ? '*' : ''}`;
                syncFromHiddenFields();
                updateCameraMarkerOnMap();
                drawFOVCone();
                updateMap();
            }
            

        }
        
        // Get current data
        const camera = {
            position: document.getElementById('camPos').value,
            position_tolerances: document.getElementById('camPosTol').value,
            angles: document.getElementById('camAng').value,
            angles_tolerance: document.getElementById('camAngTol').value,
            sensor_size: document.getElementById('camSensor').value,
            focal: document.getElementById('camFocal').value,
            focal_tolerance: document.getElementById('camFocalTol').value,
            distortion: document.getElementById('camDist').value
        };
        
        // DEBUG: Log camera position BEFORE optimization


        
        const txtContent = generateTxtFile({ points: activePoints, camera });
        const imageSize = [currentImage.width, currentImage.height];
        
        // DEBUG: Log points data

        activePoints.forEach((p, i) => {

        });

        
        // Validate all points have valid world coordinates
        const invalidPoints = addedPoints.filter(p => !p.x_world || !p.y_world || !p.z_world || 
                                                      isNaN(p.x_world) || isNaN(p.y_world) || isNaN(p.z_world) ||
                                                      !p.x_img || !p.y_img || isNaN(p.x_img) || isNaN(p.y_img));
        if (invalidPoints.length > 0) {
            console.error('Invalid points found:', invalidPoints);
            throw new Error(`${invalidPoints.length} point(s) have invalid coordinates. Please check: ${invalidPoints.map(p => p.desc).join(', ')}`);
        }
        
        // Validate camera parameters
        if (!camera.position || !camera.angles || !camera.sensor_size || !camera.focal) {
            throw new Error('Missing camera parameters. Please ensure all camera fields are filled.');
        }
        
        // Run WASM optimization






        
        const result = await optimizePhotoGeo(txtContent, imageSize, {
            maxIterations: 100,
            tolerance: 1e-6
        });
        
        // Update camera parameters - asterisks indicate optimizable parameters
        const cam = result.camera;
        const posStr = document.getElementById('camPos').value;
        const angStr = document.getElementById('camAng').value;
        const focalStr = document.getElementById('camFocal').value;
        
        // Update position (preserve asterisks for optimizable params, keep 1 decimal)
        const posOptimizable = posStr.split(/\s+/).map(v => v.endsWith('*'));
        document.getElementById('camPos').value = `${cam.position.x.toFixed(1)}${posOptimizable[0] ? '*' : ''} ${cam.position.y.toFixed(1)}${posOptimizable[1] ? '*' : ''} ${cam.position.z.toFixed(1)}${posOptimizable[2] ? '*' : ''}`;
        
        // Update angles (preserve asterisks for optimizable params)
        const angOptimizable = angStr.split(/\s+/).map(v => v.endsWith('*'));
        document.getElementById('camAng').value = `${cam.angles.azimuth.toFixed(2)}${angOptimizable[0] ? '*' : ''} ${cam.angles.tilt.toFixed(2)}${angOptimizable[1] ? '*' : ''} ${cam.angles.roll.toFixed(2)}${angOptimizable[2] ? '*' : ''}`;
        
        // Update sensor size (preserve asterisks for optimizable params)
        const sensorStr = document.getElementById('camSensor').value;
        const sensorOptimizable = sensorStr.split(/\s+/).map(v => v.endsWith('*'));
        document.getElementById('camSensor').value = `${cam.sensorSize[0].toFixed(2)}${sensorOptimizable[0] ? '*' : ''} ${cam.sensorSize[1].toFixed(2)}${sensorOptimizable[1] ? '*' : ''}`;
        
        // Update focal (preserve asterisk for optimizable param)
        const focalOptimizable = focalStr.endsWith('*');
        document.getElementById('camFocal').value = `${cam.focal.toFixed(2)}${focalOptimizable ? '*' : ''}`;
        
        // Update distortion (preserve asterisk for optimizable param)
        const distStr = document.getElementById('camDist').value;
        const distOptimizable = distStr.endsWith('*');
        if (cam.distortion !== undefined) {
            // Use scientific notation for very small values, otherwise 8 decimal places
            const distValue = Math.abs(cam.distortion) < 0.0001 ? cam.distortion.toExponential(4) : cam.distortion.toFixed(8);
            document.getElementById('camDist').value = `${distValue}${distOptimizable ? '*' : ''}`;
        }
        
        // DEBUG: Log optimized camera values





        
        // Update cameraPosition from optimized Lambert coordinates
        const geodetic = lambert93ToGeodetic(cam.position.x, cam.position.y, cam.position.z);
        if (geodetic) {
            cameraPosition = { lat: geodetic.lat, lon: geodetic.lon, alt: geodetic.alt };

        }
        
        // Sync hidden fields to visible individual fields
        syncFromHiddenFields();
        
        // Update projected points
        projectedPoints = result.points.map(p => ({
            x: p.x_proj,
            y: p.y_proj,
            desc: p.desc
        }));
        
        showProjectedCheckbox.checked = true;
        draw();
        
        // Update camera marker and FOV cone with optimized position
        updateCameraMarkerOnMap();
        drawFOVCone();
        
        // Pan to camera if it's outside current bounds (keep zoom level)
        if (cameraPosition) {
            const bounds = map.getBounds();
            if (!bounds.contains([cameraPosition.lat, cameraPosition.lon])) {
                // Camera is outside visible area, pan to it while keeping zoom
                map.panTo([cameraPosition.lat, cameraPosition.lon]);
            }
        }
        updateMap();
        
        // Update inactive points positions based on optimized camera parameters
        await projectCurrentPoints();
        
        // Auto-save after optimization
        autoSaveCurrentImage();
        
        statusMessage.textContent = `Optimization complete! Error: ${result.finalError.toFixed(2)} px (improved ${((1 - result.finalError / result.initialError) * 100).toFixed(1)}%)`;
        statusMessage.className = 'success';
        
    } catch (error) {
        statusMessage.textContent = `Error: ${error.message}`;
        statusMessage.className = 'error';
        console.error(error);
    } finally {
        optimizeBtn.disabled = false;
    }
}

function downloadFile(content, filename) {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function setupResizeHandlers() {
    const gutter = document.getElementById('gutter');
    const hGutter = document.getElementById('hGutter');
    const leftPanel = document.getElementById('leftPanel');
    const topSection = document.getElementById('topSection');
    const bottomSection = document.getElementById('bottomSection');
    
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
        if (map) map.invalidateSize();
    });
}
