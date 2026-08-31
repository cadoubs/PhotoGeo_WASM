/**
 * Points Database Management
 * LocalStorage CRUD operations for the points database
 */

import { pointsDatabase, setPointsDatabase } from './state.js';
import * as State from './state.js';

// Load database from localStorage
export function loadDatabase() {
    const stored = localStorage.getItem('photogeo_points_database');
    const db = stored ? JSON.parse(stored) : {};
    setPointsDatabase(db);
    return db;
}

// Save database to localStorage
export function saveDatabase() {
    localStorage.setItem('photogeo_points_database', JSON.stringify(State.pointsDatabase));
}

// Export database to JSON file
export function exportDatabase(statusMessage) {
    const dbJson = JSON.stringify(State.pointsDatabase, null, 2);
    const blob = new Blob([dbJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `photogeo_database_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    statusMessage.textContent = `Exported ${Object.keys(State.pointsDatabase).length} points to JSON file`;
    statusMessage.className = 'success';
}

// Import database from JSON file
export function importDatabase(e, statusMessage, updateMapFunc) {
    // Support two modes:
    // - called with a File input event (e.target.files[0]) -> async FileReader flow
    // - called with a JSON string (e.g. annotator reads file and passes result) -> synchronous parse and return
    try {
        // If first arg is a string, parse and return the imported object (caller will handle replacing state)
        if (typeof e === 'string') {
            const imported = JSON.parse(e);

            // If the file is an empty object, clear the database
            if (!imported || Object.keys(imported).length === 0) {
                // Return empty object to caller so they can clear state
                return {};
            }

            // Validate structure
            let validPoints = 0;
            for (const [desc, point] of Object.entries(imported)) {
                if (Number.isFinite(point.lat) || Number.isFinite(point.lon) || (point.alt !== undefined && point.alt !== null) || Number.isFinite(point.x) || Number.isFinite(point.y) || Number.isFinite(point.z)) {
                    validPoints++;
                } else {
                    console.warn(`Invalid point structure for "${desc}":`, point);
                }
            }

            if (Object.keys(imported).length === 0) {
                return {};
            }

            if (validPoints === 0) {
                throw new Error('No valid points found in file');
            }

            return imported;
        }
    } catch (err) {
        // Parsing failed for string mode
        if (statusMessage) {
            statusMessage.textContent = `Import failed: ${err.message}`;
            statusMessage.className = 'error';
        }
        throw err;
    }

    // Otherwise assume `e` is a file input event
    const file = e.target && e.target.files ? e.target.files[0] : null;
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const imported = JSON.parse(event.target.result);

            // If empty object => clear database
            if (!imported || Object.keys(imported).length === 0) {
                setPointsDatabase({});
                saveDatabase();
                if (typeof updateMapFunc === 'function') updateMapFunc();
                if (statusMessage) {
                    statusMessage.textContent = 'Imported empty database — database cleared';
                    statusMessage.className = 'success';
                }
                return;
            }

            // Validate structure (be permissive with numeric 0 values)
            let validPoints = 0;
            for (const [desc, point] of Object.entries(imported)) {
                if ((point.lat !== undefined && point.lat !== null) || (point.lon !== undefined && point.lon !== null) || (point.alt !== undefined && point.alt !== null) || (point.x !== undefined && point.x !== null) || (point.y !== undefined && point.y !== null) || (point.z !== undefined && point.z !== null)) {
                    validPoints++;
                } else {
                    console.warn(`Invalid point structure for "${desc}":`, point);
                }
            }

            if (validPoints === 0) {
                if (statusMessage) {
                    statusMessage.textContent = 'Import failed: No valid points found in file';
                    statusMessage.className = 'error';
                }
                return;
            }

            // Confirm import
            const proceed = confirm(`Import ${validPoints} points? This will replace your current database (${Object.keys(State.pointsDatabase).length} points).`);
            if (!proceed) {
                if (statusMessage) {
                    statusMessage.textContent = 'Import cancelled';
                    statusMessage.className = 'info';
                }
                return;
            }

            // Replace database
            setPointsDatabase(imported);
            saveDatabase();
            if (typeof updateMapFunc === 'function') updateMapFunc();

            if (statusMessage) {
                statusMessage.textContent = `Imported ${validPoints} points successfully`;
                statusMessage.className = 'success';
            }
        } catch (error) {
            console.error('Import error:', error);
            if (statusMessage) {
                statusMessage.textContent = `Import failed: ${error.message}`;
                statusMessage.className = 'error';
            }
        }
    };
    reader.readAsText(file);
    
    // Reset file input
    if (e && e.target) e.target.value = '';
}

// Auto-save current image to localStorage
export function autoSaveCurrentImage(currentImageFile, addedPoints, projectedPoints, cameraPosition) {
    if (!currentImageFile) return;
    
    const imageKey = `photogeo_metadata_${currentImageFile.name}`;
    const data = {
        timestamp: Date.now(),
        filename: currentImageFile.name,
        points: addedPoints,
        projectedPoints: projectedPoints,
        cameraPosition: cameraPosition,
        cameraParams: {
            position: document.getElementById('camPos')?.value,
            position_tolerances: document.getElementById('camPosTol')?.value,
            angles: document.getElementById('camAng')?.value,
            angles_tolerance: document.getElementById('camAngTol')?.value,
            sensor_size: document.getElementById('camSensor')?.value,
            focal: document.getElementById('camFocal')?.value,
            focal_tolerance: document.getElementById('camFocalTol')?.value,
            distortion: document.getElementById('camDist')?.value,
            distortion_tolerance: document.getElementById('camDistTol')?.value
        }
    };
    
    localStorage.setItem(imageKey, JSON.stringify(data));
    clearOldCachedImages();
}

// Load last image data if available
export function loadLastImageData() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('photogeo_metadata_')) {
            try {
                const data = JSON.parse(localStorage.getItem(key));
                // Only use new format data (without large imageData field)
                if (data && typeof data === 'object' && data.timestamp && !data.imageData) {
                    keys.push({ key, data });
                }
                // Skip old format data but don't remove it
            } catch (e) {
                // Invalid JSON (old format data URL string), skip it but don't remove
                console.log(`Skipping old format cached data: ${key}`);
            }
        }
    }
    
    if (keys.length === 0) return null;
    
    // Get most recent
    keys.sort((a, b) => b.data.timestamp - a.data.timestamp);
    return keys[0].data;
}

// Clear old cached images (keep only last 10)
function clearOldCachedImages() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('photogeo_metadata_')) {
            keys.push(key);
        }
    }
    
    if (keys.length > 10) {
        const sorted = keys.map(k => ({
            key: k,
            data: JSON.parse(localStorage.getItem(k))
        })).sort((a, b) => b.data.timestamp - a.data.timestamp);
        
        sorted.slice(10).forEach(item => localStorage.removeItem(item.key));
    }
}
