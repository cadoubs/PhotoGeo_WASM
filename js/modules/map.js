/**
 * Map Module - Leaflet map operations and visualization
 * 
 * Responsibilities:
 * - Update map markers (database points, selected points, camera)
 * - Handle map interactions (clicks, marker dragging)
 * - Draw FOV cone visualization
 * - Manage map view and bounds
 * - Handle marker highlighting
 */

export {
    updateMap,
    updateCameraMarkerOnMap,
    drawFOVCone,
    highlightMarkerForPoint,
    restoreMarkerHighlight,
    handleMapClick,
    initializeMap,
    centerMapOnPoint,
    zoomToAllAndCamera,
    zoomToSelectedAndCamera,
    zoomToCamera
};

import * as State from './state.js';
import * as Coords from './coords.js';
import { fetchElevation } from './utils.js';

// Module-level state for highlighted markers
let highlightedMarker = null;
let originalMarkerIcon = null;

/**
 * Initialize Leaflet map with base layer
 */
function initializeMap(mapContainer, initialView = [45.9, 6.8], initialZoom = 13) {
    const map = L.map(mapContainer, { maxZoom: 23 }).setView(initialView, initialZoom);
    
    // Define base layers (added multiple high-zoom-friendly options)
    const baseLayers = {
        'OpenStreetMap': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 23,
            maxNativeZoom: 19
        }),
        'CartoDB Positron': L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
            attribution: '© OpenStreetMap contributors © CARTO',
            maxZoom: 23,
            maxNativeZoom: 19
        }),
        'Satellite (Esri)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri',
            maxZoom: 23,
            maxNativeZoom: 19
        }),
        'Esri Topo': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri',
            maxZoom: 23,
            maxNativeZoom: 19
        }),
        'Topo (OpenTopoMap)': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors, SRTM | © OpenTopoMap',
            maxZoom: 23,
            maxNativeZoom: 17
        }),
        'Wikimedia': L.tileLayer('https://maps.wikimedia.org/osm-intl/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 23,
            maxNativeZoom: 19
        }),
        'IGN Ortho (Open Data)': L.tileLayer('https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&TILEMATRIXSET=PM&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILECOL={x}&TILEROW={y}&TILEMATRIX={z}', {
            attribution: '© IGN / Geoplateforme',
            maxZoom: 23,
            maxNativeZoom: 19
        }),
        'IGN Plan V2 (Open Data)': L.tileLayer('https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&TILEMATRIXSET=PM&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILECOL={x}&TILEROW={y}&TILEMATRIX={z}', {
            attribution: '© IGN / Geoplateforme',
            maxZoom: 23,
            maxNativeZoom: 19
        }),
        'IGN LIDAR HD MNT (Open Data)': L.tileLayer('https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&TILEMATRIXSET=PM&LAYER=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW&STYLE=normal&FORMAT=image/png&TILECOL={x}&TILEROW={y}&TILEMATRIX={z}', {
            attribution: '© IGN / Geoplateforme',
            maxZoom: 23,
            maxNativeZoom: 18
        }),
        // Optional: IGN / Geoportail entries will be appended below if a valid key exists in localStorage
        // Stamen Terrain PNG variant (use PNG endpoint which is more reliable for some CDNs)
        'Terrain (Stamen)': L.tileLayer('https://stamen-tiles.a.ssl.fastly.net/terrain/{z}/{x}/{y}.png', {
            attribution: 'Map tiles by Stamen Design, under CC BY 3.0. Data by OpenStreetMap, under ODbL.',
            maxZoom: 23,
            maxNativeZoom: 18
        })
    };
    
    // Define overlay layers
    const overlayLayers = {
        'Labels': L.tileLayer('https://stamen-tiles.a.ssl.fastly.net/terrain-labels/{z}/{x}/{y}.png', {
            attribution: 'Map tiles by Stamen Design',
            maxZoom: 23
        })
    };
    
    // Add default layer
    baseLayers['OpenStreetMap'].addTo(map);
    
    // Add layer control
    // Append IGN layers only when user set a valid key in localStorage to avoid 403/broken tiles
    try {
        const storedIGN = (typeof localStorage !== 'undefined') ? localStorage.getItem('photogeo_ign_key') : null;
        if (storedIGN && storedIGN !== '' && storedIGN !== 'YOUR_IGN_API_KEY') {
            baseLayers['IGN Ortho (Geoportail)'] = L.tileLayer(`https://wxs.ign.fr/${storedIGN}/geoportail/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TileMatrixSet=PM&TileMatrix={z}&TileRow={y}&TileCol={x}`, { attribution: '© IGN / Geoportail', maxZoom: 23, maxNativeZoom: 19 });
            baseLayers['IGN Carto (Geoportail)'] = L.tileLayer(`https://wxs.ign.fr/${storedIGN}/geoportail/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.MAPS&STYLE=normal&FORMAT=image/png&TileMatrixSet=PM&TileMatrix={z}&TileRow={y}&TileCol={x}`, { attribution: '© IGN / Geoportail', maxZoom: 23, maxNativeZoom: 19 });
        }
    } catch (e) { /* ignore localStorage errors */ }

    L.control.layers(baseLayers, overlayLayers, { position: 'topright' }).addTo(map);
    
    return map;
}

/**
 * Update all map markers (database points, selected points, camera)
 * @param {Object} state - Global state object
 * @param {Function} saveDatabase - Database save function
 * @param {Function} updatePointsList - Points list update function
 * @param {Function} draw - Canvas draw function
 * @param {Function} projectCurrentPoints - Projection function
 * @param {Function} autoSaveCurrentImage - Auto-save function
 * @param {Function} lambert93ToGeodetic - Coordinate conversion
 * @param {Function} geodeticToLambert93 - Coordinate conversion
 * @param {Function} projectSinglePoint - Single point projection
 * @param {Function} showMapClickModal - Modal display function
 * @param {Function} syncFromHiddenFields - Camera sync function
 * @param {Function} estimateCameraAngles - Angle estimation function
 * @param {HTMLElement} statusMessage - Status message element
 */
function updateMap(
    state,
    saveDatabase,
    updatePointsList,
    draw,
    projectCurrentPoints,
    autoSaveCurrentImage,
    lambert93ToGeodetic,
    geodeticToLambert93,
    projectSinglePoint,
    showMapClickModal,
    syncFromHiddenFields,
    estimateCameraAngles,
    statusMessage
) {
    if (!state || !state.map) return;
    
    const { map, mapMarkers, cameraMarker, pointsDatabase, addedPoints, mapViewInitialized } = state;
    
    // Clear existing markers
    mapMarkers.forEach(m => map.removeLayer(m));
    mapMarkers.length = 0;
    
    if (cameraMarker) {
        map.removeLayer(cameraMarker);
        state.cameraMarker = null;
    }
    
    const bounds = [];
    
    // Add points from database (blue markers)
    Object.keys(pointsDatabase).forEach(desc => {
        const point = pointsDatabase[desc];
        // Skip invalid database points without finite world coordinates
        if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
        const displayCoords = lambert93ToGeodetic(point.x, point.y, point.z);
        if (!displayCoords || !Number.isFinite(displayCoords.lat) || !Number.isFinite(displayCoords.lon)) return;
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
        
        createDatabasePointPopup(marker, desc, point, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, statusMessage);
        
        marker.on('dragend', createDatabasePointDragHandler(desc, point, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage));
        
        mapMarkers.push(marker);
        if (!isNaN(displayCoords.lat) && !isNaN(displayCoords.lon)) {
            bounds.push([displayCoords.lat, displayCoords.lon]);
        }
    });
    
    // Add selected points (green markers)
    addedPoints.forEach((p, idx) => {
        // Only add selected points that have valid world coordinates
        if (!Number.isFinite(p.x_world) || !Number.isFinite(p.y_world)) return;

        const displayCoords = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world);
        if (!displayCoords || !Number.isFinite(displayCoords.lat) || !Number.isFinite(displayCoords.lon)) return;

        const fillColor = p.inactive ? '#808080' : '#28a745';
        const marker = L.marker([displayCoords.lat, displayCoords.lon], {
            draggable: true,
            icon: L.icon({
                iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12">
                    <circle cx="6" cy="6" r="5" fill="${fillColor}" stroke="white" stroke-width="1"/>
                </svg>`),
                iconSize: [12, 12],
                iconAnchor: [6, 6],
                popupAnchor: [0, -6]
            }),
            zIndexOffset: 1000
        }).addTo(map);

        createSelectedPointPopup(marker, p, idx, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage, map);

        marker.on('dragend', createSelectedPointDragHandler(p, idx, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage));

        mapMarkers.push(marker);
        if (!isNaN(displayCoords.lat) && !isNaN(displayCoords.lon)) {
            bounds.push([displayCoords.lat, displayCoords.lon]);
        }
    });
    
    // Add camera marker (red)
    if (state.cameraPosition && state.cameraPosition.lat && state.cameraPosition.lon) {
        const cameraIcon = L.icon({
            iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="9" fill="red" stroke="white" stroke-width="1.5"/>
                <path d="M10 4 L16 16 L4 16 Z" fill="white"/>
            </svg>`),
            iconSize: [20, 20],
            iconAnchor: [10, 10],
            popupAnchor: [0, -10]
        });
        
        state.cameraMarker = L.marker([state.cameraPosition.lat, state.cameraPosition.lon], {
            icon: cameraIcon,
            draggable: true
        }).addTo(map);
        
        const altValue = state.cameraPosition.alt || state.cameraPosition.z || 0;
        const camAltUnit = State.altitudeUnit || 'meters';
        const camDisplayAlt = camAltUnit === 'feet' ? (altValue * 3.28084) : altValue;
        state.cameraMarker.bindPopup(`Camera Position<br>Lat: ${state.cameraPosition.lat.toFixed(6)}<br>Lon: ${state.cameraPosition.lon.toFixed(6)}<br>Alt: ${camDisplayAlt.toFixed(1)}${camAltUnit === 'feet' ? 'ft' : 'm'}`);
        
        state.cameraMarker.on('dragend', createCameraDragHandler(state, syncFromHiddenFields, estimateCameraAngles, updateMap, projectCurrentPoints, autoSaveCurrentImage, saveDatabase, updatePointsList, draw, showMapClickModal, projectSinglePoint, lambert93ToGeodetic, geodeticToLambert93, statusMessage));
        
        const camDisplayCoords = lambert93ToGeodetic(state.cameraPosition.x, state.cameraPosition.y, state.cameraPosition.z);
        if (!isNaN(camDisplayCoords.lat) && !isNaN(camDisplayCoords.lon)) {
            bounds.push([camDisplayCoords.lat, camDisplayCoords.lon]);
        }
        
        drawFOVCone(state, lambert93ToGeodetic);
    }

    // On first load, apply the saved magnifier zoom mode instead of always fitting all markers
    if (bounds.length > 0 && !mapViewInitialized) {
        state.mapViewInitialized = true;
        const savedMs = parseInt((typeof localStorage !== 'undefined' ? localStorage.getItem('photogeo_magnifierState') : null) || '0', 10);
        if (savedMs === 1) {
            zoomToSelectedAndCamera(state, lambert93ToGeodetic);
        } else if (savedMs === 2) {
            zoomToCamera(state);
        } else {
            map.fitBounds(bounds, { padding: [50, 50] });
        }
    }
}

// Helper functions for popup creation
function createDatabasePointPopup(marker, desc, point, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, statusMessage) {
    const coordSystem = State.coordinateSystem || 'latlon';
    const altUnit = State.altitudeUnit || 'meters';
    const disp = Coords.getDisplayCoords(point, coordSystem, altUnit);

    const safeName = desc.replace(/[^a-zA-Z0-9]/g, '_');
    const popupContent = `
        <div style="min-width: 200px;">
            <b>${desc}</b> ${disp.altValue ? `(${disp.altValue}${altUnit === 'feet' ? 'ft' : 'm'})` : ''}<br>
            <div style="margin-top: 8px; display: flex; flex-direction: column; gap: 6px;">
                <button data-action="add" data-safe="${safeName}" style="padding: 6px 10px; cursor: pointer; background: #28a745; color: white; border: none; border-radius: 4px;">Add to Image</button>
                <button data-action="add-inactive" data-safe="${safeName}" style="padding: 6px 10px; cursor: pointer; background: #6c757d; color: white; border: none; border-radius: 4px;">Add Inactive to Image</button>
                <button data-action="edit" data-safe="${safeName}" style="padding: 6px 10px; cursor: pointer; background: #17a2b8; color: white; border: none; border-radius: 4px;">Edit</button>
                <div style="display: flex; gap: 6px;">
                    <button data-action="rename" data-safe="${safeName}" style="flex: 1; padding: 4px 8px; cursor: pointer; background: #007bff; color: white; border: none; border-radius: 4px;">Rename</button>
                    <button data-action="delete" data-safe="${safeName}" style="flex: 1; padding: 4px 8px; cursor: pointer; background: #dc3545; color: white; border: none; border-radius: 4px;">Delete</button>
                </div>
            </div>
        </div>
    `;
    
    marker.bindPopup(popupContent);
    
    // keep legacy window helpers for backwards compatibility
    const safeNameLocal = safeName;
    window[`addPointToImage_${safeNameLocal}`] = async () => {
        console.debug('addPointToImage called for', desc, point);
        if (state.addedPoints.some(p => p.desc === desc)) {
            alert(`Point "${desc}" is already in the image!`);
            return;
        }
        
        const projectedPos = await projectSinglePoint(point);
        console.debug('projectedPos for', desc, projectedPos);
        if (projectedPos && Number.isFinite(projectedPos.x) && Number.isFinite(projectedPos.y)) {
            state.addedPoints.push({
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
            updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, statusMessage);
            draw();
            autoSaveCurrentImage();
            state.map.closePopup();
            
            statusMessage.textContent = `Added "${desc}" to image at projected position`;
            statusMessage.className = 'success';
        } else {
            alert('Cannot project point - check camera parameters');
        }
    };
    
    window[`addInactivePointToImage_${safeName}`] = async () => {
        if (state.addedPoints.some(p => p.desc === desc)) {
            alert(`Point "${desc}" is already in the image!`);
            return;
        }
        
        const projectedPos = await projectSinglePoint(point);
        if (projectedPos) {
            state.addedPoints.push({
                x_img: projectedPos.x,
                y_img: projectedPos.y,
                x_world: point.x,
                y_world: point.y,
                z_world: point.z,
                lat: point.lat,
                lon: point.lon,
                desc: desc,
                inactive: true
            });
            
            updatePointsList();
            updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, statusMessage);
            draw();
            autoSaveCurrentImage();
            state.map.closePopup();
            
            statusMessage.textContent = `Added "${desc}" as inactive point to image at projected position`;
            statusMessage.className = 'success';
        } else {
            alert('Cannot project point - check camera parameters');
        }
    };
    
    window[`renamePoint_${safeName}`] = () => {
        const newName = prompt(`Rename point "${desc}":`, desc);
        if (newName && newName !== desc && newName.trim() !== '') {
            if (state.pointsDatabase[newName]) {
                alert(`A point named "${newName}" already exists!`);
                return;
            }
            
            state.pointsDatabase[newName] = state.pointsDatabase[desc];
            delete state.pointsDatabase[desc];
            
            state.addedPoints.forEach(p => {
                if (p.desc === desc) p.desc = newName;
            });
            
            saveDatabase();
            updatePointsList();
            updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, statusMessage);
            draw();
            
            statusMessage.textContent = `Renamed "${desc}" to "${newName}"`;
            statusMessage.className = 'success';
        }
    };
    
    window[`editPointCoordinates_${safeName}`] = () => {
        const modal = document.getElementById('editCoordsModal');
        if (modal) {
            // Populate edit modal with point values, converting altitude to preferred unit
            const altUnit = State.altitudeUnit || 'meters';
            const altVal = altUnit === 'feet' ? (point.z * 3.28084) : point.z;
            modal.querySelector('#editCoordsName').textContent = desc;
            modal.querySelector('#editCoordsPointName').value = desc;
            const xInput = modal.querySelector('#editCoordsX'); if (xInput) xInput.value = point.x.toFixed(1);
            const yInput = modal.querySelector('#editCoordsY'); if (yInput) yInput.value = point.y.toFixed(1);
            const zInput = modal.querySelector('#editCoordsZ'); if (zInput) zInput.value = altVal != null ? altVal.toFixed(1) : '';
            const latInput = modal.querySelector('#editCoordsLat'); if (latInput) latInput.value = point.lat.toFixed(6);
            const lonInput = modal.querySelector('#editCoordsLon'); if (lonInput) lonInput.value = point.lon.toFixed(6);
            modal.setAttribute('data-point-name', desc);
            modal.style.display = 'flex';
        }
    };
    
    window[`deletePoint_${safeName}`] = () => {
        if (confirm(`Delete point "${desc}" from database?\n\nThis will remove it from the reference points library.`)) {
            delete state.pointsDatabase[desc];
            
            const indexesToRemove = [];
            state.addedPoints.forEach((p, idx) => {
                if (p.desc === desc) indexesToRemove.push(idx);
            });
            
            indexesToRemove.reverse().forEach(idx => {
                state.addedPoints.splice(idx, 1);
            });
            
            saveDatabase();
            updatePointsList();
            updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, statusMessage);
            draw();
            
            statusMessage.textContent = `Deleted point "${desc}"`;
            statusMessage.className = 'success';
        }
    };

    // Attach event listeners to popup buttons when opened
    marker.on('popupopen', () => {
        try {
            const popupEl = marker.getPopup().getElement();
            if (!popupEl) return;
            popupEl.querySelectorAll('button[data-action]').forEach(btn => {
                const action = btn.getAttribute('data-action');
                btn.onclick = (e) => {
                    e.preventDefault();
                    const s = btn.getAttribute('data-safe');
                    if (action === 'add') {
                        const fn = window[`addPointToImage_${s}`]; if (typeof fn === 'function') fn();
                    } else if (action === 'add-inactive') {
                        const fn = window[`addInactivePointToImage_${s}`]; if (typeof fn === 'function') fn();
                    } else if (action === 'edit') {
                        const fn = window[`editPointCoordinates_${s}`]; if (typeof fn === 'function') fn();
                    } else if (action === 'rename') {
                        const fn = window[`renamePoint_${s}`]; if (typeof fn === 'function') fn();
                    } else if (action === 'delete') {
                        const fn = window[`deletePoint_${s}`]; if (typeof fn === 'function') fn();
                    }
                };
            });
        } catch (e) { console.warn('Failed to attach popup button handlers', e); }
    });
}

function createSelectedPointPopup(marker, point, idx, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage, map) {
    const coordSystem = State.coordinateSystem || 'latlon';
    const altUnit = State.altitudeUnit || 'meters';
    const disp = Coords.getDisplayCoords(point, coordSystem, altUnit);

    const popupContent = `
        <div style="min-width: 150px;">
            <b>${point.desc}</b> (Selected) ${disp.altValue ? `(${disp.altValue}${altUnit === 'feet' ? 'ft' : 'm'})` : ''}<br>
            <div style="margin-top: 8px; display: flex; flex-direction: column; gap: 6px;">
                <button onclick="editSelectedPointCoords_${idx}()" style="padding: 6px 12px; cursor: pointer; background: #007bff; color: white; border: none; border-radius: 4px; width: 100%;">Edit</button>
                <button onclick="deselectPoint_${idx}()" style="padding: 6px 12px; cursor: pointer; background: #dc3545; color: white; border: none; border-radius: 4px; width: 100%;">Deselect</button>
            </div>
        </div>
    `;
    marker.bindPopup(popupContent);
    
    window[`editSelectedPointCoords_${idx}`] = () => {
        map.closePopup();
        showMapClickModal(point.lat, point.lon, point.z_world || 0, { point: point, pointName: point.desc });
    };
    
    window[`deselectPoint_${idx}`] = () => {
        state.addedPoints.splice(idx, 1);
        updatePointsList();
        updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage);
        draw();
        autoSaveCurrentImage();
        map.closePopup();
    };
}

// Drag handlers
function createDatabasePointDragHandler(desc, point, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage) {
    return async function(e) {
        const newPos = e.target.getLatLng();
        const autoAlt = document.getElementById('groundedCheckbox')?.checked ?? false;

        // capture previous values for undo
        const prev = {
            lat: point.lat,
            lon: point.lon,
            alt: point.alt,
            x: point.x,
            y: point.y,
            z: point.z
        };

        let alt = point.alt || 0;

        if (autoAlt) {
            const terrain = await fetchElevation(newPos.lat, newPos.lng);
            if (terrain !== null) alt = terrain;
        }

        const lambertWithAlt = geodeticToLambert93(newPos.lat, newPos.lng, alt);
        
        state.pointsDatabase[desc] = {
            lat: newPos.lat,
            lon: newPos.lng,
            alt: alt,
            x: lambertWithAlt.x,
            y: lambertWithAlt.y,
            z: lambertWithAlt.z
        };

        // push undo entry for this database point move
        try {
            State.pushUndo({ type: 'move-database', desc, prev, next: { lat: newPos.lat, lon: newPos.lng, alt: alt, x: lambertWithAlt.x, y: lambertWithAlt.y, z: lambertWithAlt.z }, timestamp: Date.now() });
        } catch (err) { console.warn('pushUndo failed', err); }
        
        state.addedPoints.forEach(p => {
            if (p.desc === desc) {
                p.lat = newPos.lat;
                p.lon = newPos.lng;
                p.x_world = lambertWithAlt.x;
                p.y_world = lambertWithAlt.y;
                p.z_world = lambertWithAlt.z;
            }
        });
        
        saveDatabase();
        updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage);
        projectCurrentPoints();
        
        statusMessage.textContent = `Updated position for ${desc}${autoAlt ? ' (auto altitude: ' + alt + 'm)' : ''}`;
        statusMessage.className = 'success';
    };
}

function createSelectedPointDragHandler(point, idx, state, saveDatabase, updatePointsList, updateMap, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage) {
    return async function(e) {
        const newPos = e.target.getLatLng();
        const autoAlt = document.getElementById('groundedCheckbox')?.checked ?? false;
        
        // capture previous values for undo
        const prev = {
            lat: point.lat,
            lon: point.lon,
            z_world: point.z_world,
            x_world: point.x_world,
            y_world: point.y_world
        };

        let alt = point.z_world || 0;

        if (autoAlt) {
            const terrain = await fetchElevation(newPos.lat, newPos.lng);
            if (terrain !== null) alt = terrain;
        }
        
        const lambertWithAlt = geodeticToLambert93(newPos.lat, newPos.lng, alt);
        
        point.lat = newPos.lat;
        point.lon = newPos.lng;
        point.x_world = lambertWithAlt.x;
        point.y_world = lambertWithAlt.y;
        point.z_world = alt;
        
        if (state.pointsDatabase[point.desc]) {
            state.pointsDatabase[point.desc] = {
                lat: newPos.lat,
                lon: newPos.lng,
                alt: alt,
                x: lambertWithAlt.x,
                y: lambertWithAlt.y,
                z: alt
            };
            saveDatabase();
        }

        // push undo entry for selected point move
        try {
            State.pushUndo({ type: 'move-selected', idx, desc: point.desc, prev, next: { lat: point.lat, lon: point.lon, z_world: point.z_world, x_world: point.x_world, y_world: point.y_world }, timestamp: Date.now() });
        } catch (err) { console.warn('pushUndo failed', err); }
        
        updatePointsList();
        updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage);
        projectCurrentPoints();
        autoSaveCurrentImage();
        
        statusMessage.textContent = `Updated position for ${point.desc}${autoAlt ? ' (auto altitude: ' + alt + 'm)' : ''}`;
        statusMessage.className = 'success';
    };
}

function createCameraDragHandler(state, syncFromHiddenFields, estimateCameraAngles, updateMap, projectCurrentPoints, autoSaveCurrentImage, saveDatabase, updatePointsList, draw, showMapClickModal, projectSinglePoint, lambert93ToGeodetic, geodeticToLambert93, statusMessage) {
    return async function(e) {
        const newPos = e.target.getLatLng();
        
        // Check Grounded checkbox
        const autoAlt = document.getElementById('groundedCheckbox')?.checked ?? false;
        // Determine base altitude (use existing cameraAltitude or 0)
        let alt = state.cameraPosition && typeof state.cameraPosition.alt === 'number' ? state.cameraPosition.alt : 0;
        if (autoAlt) {
            const terrain = await fetchElevation(newPos.lat, newPos.lng);
            if (terrain !== null) alt = terrain;
        }

        // Update camera position
        const lambertWithAlt = geodeticToLambert93(newPos.lat, newPos.lng, alt);
        
        // Preserve asterisks from current position
        const currentPosStr = document.getElementById('camPos').value;
        const posOptimizable = currentPosStr.split(/\s+/).map(v => v.endsWith('*'));
        
        // Use higher precision for internal hidden camPos to avoid rounding-induced projection shifts
        document.getElementById('camPos').value = `${lambertWithAlt.x.toFixed(3)}${posOptimizable[0] ? '*' : ''} ${lambertWithAlt.y.toFixed(3)}${posOptimizable[1] ? '*' : ''} ${lambertWithAlt.z.toFixed(3)}${posOptimizable[2] ? '*' : ''}`;
        syncFromHiddenFields();
        try { console.debug('DEBUG cameraDrag -> camPos hidden after set:', document.getElementById('camPos').value, 'camPosX/Y/Z visible:', document.getElementById('camPosX').value, document.getElementById('camPosY').value, document.getElementById('camPosZ').value); } catch(e){}
        state.cameraPosition = { lat: newPos.lat, lon: newPos.lng, alt: alt, x: lambertWithAlt.x, y: lambertWithAlt.y, z: lambertWithAlt.z };
        
        const optAng0 = document.getElementById('optAng0')?.checked ?? false;  // Azimuth optimized
        const optAng1 = document.getElementById('optAng1')?.checked ?? false;  // Tilt optimized
        const optAng2 = document.getElementById('optAng2')?.checked ?? false;  // Roll optimized

        // Apply centroid-based update per-angle according to the checkbox state.
        // This keeps fixed/manual angles fixed and only recalculates the angles marked as optimizable.
        const angles = estimateCameraAngles(document.getElementById('camPos').value, state.addedPoints, [
            state.currentImage?.width || 2000,
            state.currentImage?.height || 1500
        ]);
        if (angles) {
            const prevAngParts = (document.getElementById('camAng')?.value || '').split(/\s+/);
            const currentAz = parseFloat((document.getElementById('camAngAz')?.value ?? prevAngParts[0]?.replace('*', '') ?? '0')) || 0;
            const currentTilt = parseFloat((document.getElementById('camAngTilt')?.value ?? prevAngParts[1]?.replace('*', '') ?? '0')) || 0;
            const currentRoll = parseFloat((document.getElementById('camAngRoll')?.value ?? prevAngParts[2]?.replace('*', '') ?? '0')) || 0;

            const nextAz = optAng0 ? angles.azimuth : currentAz;
            const nextTilt = optAng1 ? angles.tilt : currentTilt;
            const nextRoll = currentRoll;

            const camAngInput = document.getElementById('camAng');
            if (camAngInput) {
                camAngInput.value = `${nextAz}${optAng0 ? '*' : ''} ${nextTilt}${optAng1 ? '*' : ''} ${nextRoll}${optAng2 ? '*' : ''}`;
            }

            const azEl = document.getElementById('camAngAz'); if (azEl) azEl.value = nextAz;
            const tiltEl = document.getElementById('camAngTilt'); if (tiltEl) tiltEl.value = nextTilt;
            const rollEl = document.getElementById('camAngRoll'); if (rollEl) rollEl.value = nextRoll;

            try {
                console.debug(`[cameraDrag] Updated camera angles from centroid look: azimuth=${nextAz.toFixed(1)}${optAng0 ? '*' : ''}, tilt=${nextTilt.toFixed(1)}${optAng1 ? '*' : ''}, roll=${nextRoll.toFixed(2)}${optAng2 ? '*' : ''}`);
            } catch (e) {}
        } else {
            try { console.debug('[cameraDrag] Could not estimate camera angles from centroid'); } catch (e) {}
        }
        
        updateMap(state, saveDatabase, updatePointsList, draw, projectCurrentPoints, autoSaveCurrentImage, lambert93ToGeodetic, geodeticToLambert93, projectSinglePoint, showMapClickModal, syncFromHiddenFields, estimateCameraAngles, statusMessage);
        await projectCurrentPoints();
        autoSaveCurrentImage();
        
        const altMsg = useAutoAlt ? ` (auto altitude: ${alt}m)` : '';
        statusMessage.textContent = `Camera position updated to: ${Math.round(lambertWithAlt.x)}, ${Math.round(lambertWithAlt.y)}, ${Math.round(lambertWithAlt.z)}m${altMsg}`;
        statusMessage.className = 'success';
    };
}

/**
 * Update camera marker position on map
 */
function updateCameraMarkerOnMap(state, lambert93ToGeodetic) {
    if (!state.map) return;
    
    const camPosStr = document.getElementById('camPos').value;
    if (!camPosStr) return;
    
    const posParts = camPosStr.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (posParts.length < 3) return;
    
    const [x, y, z] = posParts;
    const geodetic = lambert93ToGeodetic(x, y, z);
    if (!geodetic) return;
    
    state.cameraPosition = { x: x, y: y, z: z, lat: geodetic.lat, lon: geodetic.lon, alt: geodetic.alt };
    
    if (state.cameraMarker) {
        state.cameraMarker.setLatLng([state.cameraPosition.lat, state.cameraPosition.lon]);
        const coordPref = State.coordinateSystem || 'latlon';
        const altUnit = State.altitudeUnit || 'meters';
        let popupContent;
        if (coordPref === 'lambert93') {
            const altVal = altUnit === 'feet' ? (state.cameraPosition.z * 3.28084) : state.cameraPosition.z;
            popupContent = `Camera Position<br>X: ${state.cameraPosition.x.toFixed(1)}<br>Y: ${state.cameraPosition.y.toFixed(1)}<br>Z: ${altVal.toFixed(1)}${altUnit === 'feet' ? 'ft' : 'm'}`;
        } else {
            const altVal = altUnit === 'feet' ? (state.cameraPosition.alt * 3.28084) : state.cameraPosition.alt;
            popupContent = `Camera Position<br>Lat: ${state.cameraPosition.lat.toFixed(6)}<br>Lon: ${state.cameraPosition.lon.toFixed(6)}<br>Alt: ${altVal.toFixed(1)}${altUnit === 'feet' ? 'ft' : 'm'}`;
        }
        state.cameraMarker.getPopup().setContent(popupContent);
    }

    // Update main UI display fields according to coordinate system
    try {
        const camLatEl = document.getElementById('camLat');
        const camLonEl = document.getElementById('camLon');
        const camAltEl = document.getElementById('camAlt');
        const coordPrefUI = State.coordinateSystem || 'latlon';
        const altUnitUI = State.altitudeUnit || 'meters';
        if (camLatEl && camLonEl && camAltEl) {
            if (coordPrefUI === 'lambert93') {
                camLatEl.textContent = state.cameraPosition.x.toFixed(1);
                camLonEl.textContent = state.cameraPosition.y.toFixed(1);
                const altVal = altUnitUI === 'feet' ? (state.cameraPosition.z * 3.28084) : state.cameraPosition.z;
                camAltEl.textContent = `${altVal.toFixed(1)}${altUnitUI === 'feet' ? 'ft' : 'm'}`;
            } else {
                camLatEl.textContent = state.cameraPosition.lat.toFixed(6);
                camLonEl.textContent = state.cameraPosition.lon.toFixed(6);
                const altVal = altUnitUI === 'feet' ? (state.cameraPosition.alt * 3.28084) : state.cameraPosition.alt;
                camAltEl.textContent = `${altVal.toFixed(1)}${altUnitUI === 'feet' ? 'ft' : 'm'}`;
            }
        }
    } catch (e) { /* ignore UI update errors */ }
}

/**
 * Draw FOV cone visualization on map
 */
function drawFOVCone(state, lambert93ToGeodetic) {
    if (state.fovCone) {
        state.map.removeLayer(state.fovCone);
        state.fovCone = null;
    }
    if (state.fovSightLine) {
        state.map.removeLayer(state.fovSightLine);
        state.fovSightLine = null;
    }
    if (state.errorCircle) {
        state.map.removeLayer(state.errorCircle);
        state.errorCircle = null;
    }
    
    if (!state.cameraPosition) return;
    
    const anglesStr = document.getElementById('camAng').value;
    const sensorStr = document.getElementById('camSensor').value;
    const focalStr = document.getElementById('camFocal').value;
    
    const angleParts = anglesStr.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (angleParts.length < 2) return;
    
    const azimuth = angleParts[0];
    const tilt = angleParts[1];
    const sensorParts = sensorStr.split(/\s+/).map(v => parseFloat(v));
    if (sensorParts.length < 2) return;
    
    const sensorWidth = sensorParts[0];
    const sensorHeight = sensorParts[1];
    const focal = parseFloat(focalStr.replace('*', ''));
    
    const fovHorizRadians = 2 * Math.atan(sensorWidth / (2 * focal));
    const fovVertRadians = 2 * Math.atan(sensorHeight / (2 * focal));
    const fovHorizDegrees = fovHorizRadians * 180 / Math.PI;
    const fovVertDegrees = fovVertRadians * 180 / Math.PI;
    const halfFovH = fovHorizDegrees / 2;
    const halfFovV = fovVertDegrees / 2;
    
    let maxDistance = 1000;
    const camLat = state.cameraPosition.lat;
    const camLon = state.cameraPosition.lon;
    const camAlt = state.cameraPosition.alt || 0;
    
    if (state.addedPoints && state.addedPoints.length > 0) {
        for (const p of state.addedPoints) {
            if (p.lat && p.lon) {
                const dLat = (p.lat - camLat) * 111320;
                const dLon = (p.lon - camLon) * 111320 * Math.cos(camLat * Math.PI / 180);
                const distance = Math.sqrt(dLat * dLat + dLon * dLon);
                if (distance > maxDistance) maxDistance = distance;
            }
        }
    }
    
    const maxRange = maxDistance * 1.5;
    
    function projectRayToGround(azimuthOffset, tiltOffset, range) {
        const totalAzimuth = azimuth + azimuthOffset;
        const totalTilt = tilt + tiltOffset;
        
        const azRad = totalAzimuth * Math.PI / 180;
        const tiltRad = totalTilt * Math.PI / 180;
        
        let groundAlt = camAlt - 100;
        if (state.addedPoints && state.addedPoints.length > 0) {
            const pointAlts = state.addedPoints.map(p => p.z_world || 0).filter(z => z > 0);
            if (pointAlts.length > 0) {
                groundAlt = Math.min(...pointAlts, camAlt - 50);
            }
        }
        
        let intersectDist;
        if (Math.abs(Math.sin(tiltRad)) > 0.001) {
            intersectDist = (camAlt - groundAlt) / Math.sin(tiltRad);
            if (intersectDist < 0) return null;
            if (intersectDist > maxRange * 3) intersectDist = maxRange * 3;
        } else {
            intersectDist = maxRange;
        }
        
        const intersectHorizDist = intersectDist * Math.cos(tiltRad);
        const intersectNorth = intersectHorizDist * Math.cos(azRad);
        const intersectEast = intersectHorizDist * Math.sin(azRad);
        
        const dLat = intersectNorth / 111320;
        const dLon = intersectEast / (111320 * Math.cos(camLat * Math.PI / 180));
        
        return [camLat + dLat, camLon + dLon];
    }
    
    const numSamples = 20;
    const leftEdgePoints = [];
    const rightEdgePoints = [];
    
    for (let i = 0; i <= numSamples; i++) {
        const tiltOffset = -halfFovV + (2 * halfFovV * i / numSamples);
        const ptLeft = projectRayToGround(-halfFovH, tiltOffset, maxRange);
        const ptRight = projectRayToGround(+halfFovH, tiltOffset, maxRange);
        if (ptLeft) leftEdgePoints.push(ptLeft);
        if (ptRight) rightEdgePoints.push(ptRight);
    }
    
    if (leftEdgePoints.length > 0 && rightEdgePoints.length > 0) {
        const frustumPolygon = [
            [camLat, camLon],
            ...leftEdgePoints,
            ...rightEdgePoints.reverse()
        ];
        
        state.fovCone = L.polygon(frustumPolygon, {
            color: '#FF8C00',
            weight: 3,
            fillColor: '#FFA500',
            fillOpacity: 0.3
        }).addTo(state.map);
    }

    // Draw the central line of sight bisecting the FOV cone up to the farthest point.
    const centerTarget = projectRayToGround(0, 0, maxRange);
    if (centerTarget) {
        state.fovSightLine = L.polyline([
            [camLat, camLon],
            centerTarget
        ], {
            color: '#FF8C00',
            weight: 2,
            opacity: 0.9,
            dashArray: '4 6'
        }).addTo(state.map);
    }

    // Draw position error circle when "Show Projected Points" is checked
    const showProjected = document.getElementById('showProjected');
    if (showProjected && showProjected.checked && state.cameraPosition &&
            Number.isFinite(state.positionErrorXY) && state.positionErrorXY > 0) {
        state.errorCircle = L.circle([state.cameraPosition.lat, state.cameraPosition.lon], {
            radius: state.positionErrorXY,
            color: '#e74c3c',
            weight: 2,
            fillColor: '#e74c3c',
            fillOpacity: 0.15,
            dashArray: '6 4'
        }).addTo(state.map);
        state.errorCircle.bindTooltip(`Position error: ±${state.positionErrorXY.toFixed(2)} m`, { permanent: false });
    }
}

/**
 * Zoom helpers
 */
function _fitBoundsIfValid(map, boundsArr) {
    if (!map || !boundsArr || boundsArr.length === 0) return false;
    try {
        const bounds = L.latLngBounds(boundsArr);
        map.fitBounds(bounds, { padding: [40, 40] });
        return true;
    } catch (e) { console.warn('fitBounds failed', e); return false; }
}

function zoomToAllAndCamera(state, lambert93ToGeodetic) {
    if (!state || !state.map) return;
    const map = state.map;
    const bounds = [];
    // include all database points
    Object.values(state.pointsDatabase || {}).forEach(p => {
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            const g = lambert93ToGeodetic(p.x, p.y, p.z);
            if (g && Number.isFinite(g.lat) && Number.isFinite(g.lon)) bounds.push([g.lat, g.lon]);
        }
    });
    // include camera
    if (state.cameraPosition && Number.isFinite(state.cameraPosition.lat) && Number.isFinite(state.cameraPosition.lon)) {
        bounds.push([state.cameraPosition.lat, state.cameraPosition.lon]);
    }
    if (bounds.length === 0) return;
    try {
        const latLngBounds = L.latLngBounds(bounds);
        const padding = [20, 20];
        // compute the tightest zoom that still contains the bounds
        const tightZoom = Math.min(map.getBoundsZoom(latLngBounds, false), map.getMaxZoom ? map.getMaxZoom() : 21);
        map.setView(latLngBounds.getCenter(), tightZoom);
        // ensure full inclusion; if not included due to rounding, fallback to fitBounds with small padding
        if (!map.getBounds().contains(latLngBounds)) {
            map.fitBounds(latLngBounds, { padding });
        }
    } catch (e) {
        console.warn('zoomToAllAndCamera failed', e);
        zoomToCamera(state);
    }
}

function zoomToSelectedAndCamera(state, lambert93ToGeodetic) {
    if (!state || !state.map) return;
    const map = state.map;
    const bounds = [];
    (state.addedPoints || []).forEach(p => {
        if (p && Number.isFinite(p.x_world) && Number.isFinite(p.y_world)) {
            const g = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world || 0);
            if (g && Number.isFinite(g.lat) && Number.isFinite(g.lon)) bounds.push([g.lat, g.lon]);
        } else if (p && p.lat && p.lon) {
            bounds.push([p.lat, p.lon]);
        }
    });
    if (state.cameraPosition && Number.isFinite(state.cameraPosition.lat) && Number.isFinite(state.cameraPosition.lon)) {
        bounds.push([state.cameraPosition.lat, state.cameraPosition.lon]);
    }
    if (bounds.length === 0) {
        zoomToAllAndCamera(state, lambert93ToGeodetic);
        return;
    }
    try {
        const latLngBounds = L.latLngBounds(bounds);
        const padding = [20, 20];
        const tightZoom = Math.min(map.getBoundsZoom(latLngBounds, false), map.getMaxZoom ? map.getMaxZoom() : 21);
        map.setView(latLngBounds.getCenter(), tightZoom);
        if (!map.getBounds().contains(latLngBounds)) {
            map.fitBounds(latLngBounds, { padding });
        }
    } catch (e) {
        console.warn('zoomToSelectedAndCamera failed', e);
        zoomToAllAndCamera(state, lambert93ToGeodetic);
    }
}

function zoomToCamera(state) {
    if (!state || !state.map || !state.cameraPosition) return;
    try {
        const map = state.map;
        const lat = state.cameraPosition.lat;
        const lon = state.cameraPosition.lon;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        map.setView([lat, lon], 17);
    } catch (e) { console.warn('zoomToCamera failed', e); }
}

/**
 * Highlight marker for a point
 */
function highlightMarkerForPoint(pointIndex, state) {
    const point = state.addedPoints[pointIndex];
    if (!point || !state.map) return;
    
    const dbPointCount = Object.keys(state.pointsDatabase).length;
    const markerIndex = dbPointCount + pointIndex;
    
    if (markerIndex < state.mapMarkers.length) {
        highlightedMarker = state.mapMarkers[markerIndex];
        originalMarkerIcon = highlightedMarker.options.icon;
        
        const redIcon = L.icon({
            iconUrl: 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" fill="#dc3545" stroke="white" stroke-width="2"/>
            </svg>`),
            iconSize: [24, 24],
            iconAnchor: [12, 12],
            popupAnchor: [0, -12]
        });
        
        highlightedMarker.setIcon(redIcon);
        highlightedMarker.setZIndexOffset(2000);
    }
}

/**
 * Restore highlighted marker to original state
 */
function restoreMarkerHighlight() {
    if (highlightedMarker && originalMarkerIcon) {
        highlightedMarker.setIcon(originalMarkerIcon);
        highlightedMarker.setZIndexOffset(1000);
        highlightedMarker = null;
        originalMarkerIcon = null;
    }
}

/**
 * Handle map click event
 */
function handleMapClick(e, showMapClickModal) {
    const lat = e.latlng.lat;
    const lon = e.latlng.lng;
    const coordSystem = State.coordinateSystem || 'latlon';
    // Respect user's Grounded setting in Map Options; avoid slow/broken elevation calls when disabled
    const autoAlt = document.getElementById('groundedCheckbox')?.checked ?? false;
    if (!autoAlt) {
        // do not fetch elevation; pass null altitude so modal can leave field empty
        showMapClickModal(lat, lon, null, null, coordSystem);
        return;
    }

    fetchElevation(lat, lon).then(alt => {
        showMapClickModal(lat, lon, alt ?? 100, null, coordSystem);
    });
}

/**
 * Center map on a specific point with maximum zoom and red circle highlight
 */
function centerMapOnPoint(state, point, lambert93ToGeodetic) {
    if (!state.map || !point.lat || !point.lon) return;
    
    // Remove previous highlight circle if exists
    if (state.highlightCircle) {
        state.map.removeLayer(state.highlightCircle);
    }
    
    // Convert to display coordinates
    const displayCoords = lambert93ToGeodetic(point.x_world, point.y_world, point.z_world);
    
    // Center map on point with maximum zoom
    state.map.setView([displayCoords.lat, displayCoords.lon], 18);
    
    // Add red circle highlight
    state.highlightCircle = L.circle([displayCoords.lat, displayCoords.lon], {
        color: 'red',
        fillColor: '#ff0000',
        fillOpacity: 0.3,
        radius: 10,
        weight: 3
    }).addTo(state.map);
    
    // Optional: Remove highlight after 3 seconds
    setTimeout(() => {
        if (state.highlightCircle) {
            state.map.removeLayer(state.highlightCircle);
            state.highlightCircle = null;
        }
    }, 3000);
}
