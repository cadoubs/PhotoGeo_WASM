/**
 * Modals Module - UI dialog management
 * 
 * Responsibilities:
 * - Show and manage point selection modal
 * - Show and manage map click modal
 * - Show and manage edit point menu
 * - Handle modal interactions and data entry
 */
import * as Coords from './coords.js';
import { geodeticToLambert93 } from '../../src/geodesy.js';

export {
    showEditPointMenu,
    showPointSelectionModal,
    showPointSelectionModalForProjection,
    showMapClickModal,
    projectSinglePoint,
    estimateCameraAngles
};

/**
 * Show context menu for editing point on image
 */
function showEditPointMenu(
    pointIndex,
    point,
    imagePos,
    mouseEvent,
    state,
    highlightMarkerForPoint,
    restoreMarkerHighlight,
    removePoint,
    projectCurrentPoints,
    autoSaveCurrentImage,
    draw,
    showMapClickModal
) {
    highlightMarkerForPoint(pointIndex, state);
    
    if (state.map && point.lat && point.lon) {
        state.map.setView([point.lat, point.lon], 16);
    }
    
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
    
    const coordSystem = state?.coordinateSystem || 'lambert93';
    const altUnit = state?.altitudeUnit || 'meters';
    const disp = Coords.getDisplayCoords(point, coordSystem, altUnit);
    const menuContent = `
        <div style="padding: 8px;">
            <div style="font-weight: bold; padding: 4px 8px; border-bottom: 1px solid #eee;">${point.desc} ${disp.altValue ? `(${disp.altValue}${altUnit === 'feet' ? 'ft' : 'm'})` : ''}</div>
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
    
    const removeMenu = (e) => {
        if (!menu.contains(e.target)) {
            menu.remove();
            document.removeEventListener('click', removeMenu);
            restoreMarkerHighlight();
        }
    };
    setTimeout(() => document.addEventListener('click', removeMenu), 100);
    
    window.editPointCoordinatesFromImage = (idx) => {
        menu.remove();
        restoreMarkerHighlight();
        const pt = state.addedPoints[idx];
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
        if (state.addedPoints[idx]) {
            state.addedPoints[idx].inactive = isInactive;
            if (isInactive) {
                await projectCurrentPoints();
            }
            draw();
            autoSaveCurrentImage();
        }
    };
}

/**
 * Show modal to select point from database
 */
function showPointSelectionModal(
    imagePos,
    state,
    updatePointsList,
    updateMap,
    draw,
    projectCurrentPoints,
    autoSaveCurrentImage,
    showMapClickModalCallback
) {
    const modal = document.getElementById('pointModal');
    const list = document.getElementById('pointModalList');
    const searchInput = document.getElementById('pointSearchInput');
    const coordInfo = document.getElementById('modalCoordInfo');
    
    if (!modal || !list || !searchInput || !coordInfo) {
        console.error('Point modal elements not found');
        return;
    }
    
    coordInfo.textContent = `Image coordinates: (${Math.round(imagePos.x)}, ${Math.round(imagePos.y)})`;
    
    // Close modal with ESC key
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            modal.style.display = 'none';
            document.removeEventListener('keydown', escHandler);
        }
    };
    document.addEventListener('keydown', escHandler);
    
    const availablePoints = {};
    Object.keys(state.pointsDatabase).forEach(desc => {
        const alreadyAdded = state.addedPoints.some(p => p.desc === desc);
        if (!alreadyAdded) {
            availablePoints[desc] = state.pointsDatabase[desc];
        }
    });
    
    list.innerHTML = '';
    const sortedDescs = Object.keys(availablePoints).sort();
    sortedDescs.forEach(desc => {
        const point = availablePoints[desc];
        const item = document.createElement('div');
        item.className = 'point-list-item';
        item.textContent = `${desc} (${Math.round(point.alt)}m)`;
        item.onclick = async () => {
            state.addedPoints.push({
                x_img: imagePos.x,
                y_img: imagePos.y,
                x_world: point.x,
                y_world: point.y,
                z_world: point.z,
                lat: point.lat,
                lon: point.lon,
                desc: desc
            });
            
            if (state.map && point.lat && point.lon) {
                state.map.setView([point.lat, point.lon], 16);
            }
            
            updatePointsList();
            updateMap();
            draw();
            await projectCurrentPoints();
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
    
    // Wire Add Point button to open the map click / edit coordinates modal
    const addBtn = document.getElementById('addPointBtn');
    if (addBtn) {
        addBtn.onclick = () => {
            modal.style.display = 'none';
            document.removeEventListener('keydown', escHandler);
            if (typeof showMapClickModalCallback === 'function') {
                // Open map click modal without pre-filled coordinates so user can create a new DB point
                showMapClickModalCallback(null, null, null);
            }
        };
    }

    modal.querySelector('.point-modal-close').onclick = () => {
        modal.style.display = 'none';
        document.removeEventListener('keydown', escHandler);
    };
    modal.style.display = 'flex';
    
    setTimeout(() => {
        searchInput.focus();
        searchInput.select();
    }, 50);
}

/**
 * Show modal to select point with projected position
 */
async function showPointSelectionModalForProjection(
    imagePos,
    state,
    updatePointsList,
    updateMap,
    draw,
    autoSaveCurrentImage,
    projectSinglePoint,
    currentImage,
    generateTxtFile,
    optimizePhotoGeo
) {
    // optional callback to open map click / add-point modal
    let showMapClickModalCallback = null;
    if (arguments.length >= 11) {
        showMapClickModalCallback = arguments[10];
    }
    const modal = document.getElementById('pointModal');
    const list = document.getElementById('pointModalList');
    const searchInput = document.getElementById('pointSearchInput');
    const coordInfo = document.getElementById('modalCoordInfo');
    
    coordInfo.textContent = `Adding at projected position - Image: (${Math.round(imagePos.x)}, ${Math.round(imagePos.y)})`;
    
    // Close modal with ESC key
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            modal.style.display = 'none';
            document.removeEventListener('keydown', escHandler);
        }
    };
    document.addEventListener('keydown', escHandler);
    
    const availablePoints = {};
    Object.keys(state.pointsDatabase).forEach(desc => {
        const alreadyAdded = state.addedPoints.some(p => p.desc === desc);
        if (!alreadyAdded) {
            availablePoints[desc] = state.pointsDatabase[desc];
        }
    });
    
    list.innerHTML = '';
    const sortedDescs = Object.keys(availablePoints).sort();
    sortedDescs.forEach(desc => {
        const point = availablePoints[desc];
        const item = document.createElement('div');
        item.className = 'point-list-item';
        item.textContent = `${desc} (${Math.round(point.alt)}m)`;
        item.onclick = async () => {
            const projectedPos = await projectSinglePoint(point, currentImage, generateTxtFile, optimizePhotoGeo);
            
            if (projectedPos) {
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
                
                if (state.map && point.lat && point.lon) {
                    state.map.setView([point.lat, point.lon], 16);
                }
                
                updatePointsList();
                updateMap();
                draw();
                autoSaveCurrentImage();
                
                modal.style.display = 'none';
                document.removeEventListener('keydown', escHandler);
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
    
    modal.querySelector('.point-modal-close').onclick = () => {
        modal.style.display = 'none';
        document.removeEventListener('keydown', escHandler);
    };
    // Wire Add Point button to open map click / edit coordinates modal
    const addBtn = document.getElementById('addPointBtn');
    if (addBtn) {
        addBtn.onclick = () => {
            modal.style.display = 'none';
            document.removeEventListener('keydown', escHandler);
            if (typeof showMapClickModalCallback === 'function') {
                showMapClickModalCallback(null, null, null);
            }
        };
    }

    modal.style.display = 'flex';
    
    setTimeout(() => {
        searchInput.focus();
        searchInput.select();
    }, 200);
}

/**
 * Project single point to image coordinates
 */
async function projectSinglePoint(point, state, currentImage, generateTxtFile, optimizePhotoGeo) {
    const camera = {
        position: document.getElementById('camPos').value,
        position_tolerances: document.getElementById('camPosTol').value || '0',
        angles: document.getElementById('camAng').value,
        angles_tolerance: document.getElementById('camAngTol').value || '0',
        sensor_size: document.getElementById('camSensor').value,
        focal: document.getElementById('camFocal').value,
        focal_tolerance: document.getElementById('camFocalTol').value || '0',
        distortion: document.getElementById('camDist').value
    };
    
    // Build internal Lambert coordinates for the point. Prefer explicit lat/lon if present
    // (covers cases where stored x/y are actually geodetic values).
    let px = point.x;
    let py = point.y;
    let pz = point.z;

    const altForConv = (point.z != null) ? point.z : (point.alt != null ? point.alt : 0);
    if (point.lat != null && point.lon != null) {
        try {
            const lam = geodeticToLambert93(point.lat, point.lon, altForConv);
            px = lam.x; py = lam.y; pz = lam.z;
        } catch (convErr) {
            console.warn('Failed to convert lat/lon to Lambert for projection', convErr);
        }
    } else if ((px == null || isNaN(px)) && (point.lat != null && point.lon != null)) {
        // fallback (shouldn't normally happen)
        try {
            const lam = geodeticToLambert93(point.lat, point.lon, altForConv);
            px = lam.x; py = lam.y; pz = lam.z;
        } catch (convErr) {
            console.warn('Failed fallback conversion to Lambert for projection', convErr);
        }
    }

    const tempPoint = {
        x_img: 0,
        y_img: 0,
        x_world: px,
        y_world: py,
        z_world: pz,
        lat: point.lat,
        lon: point.lon,
        desc: point.desc || 'temp'
    };

    // Ensure camera_latlon contains Lambert coordinates when generating the txt for projection
    let cameraLatLon = state && state.cameraPosition ? state.cameraPosition : null;
    if (cameraLatLon && (cameraLatLon.x == null || cameraLatLon.y == null) && cameraLatLon.lat != null && cameraLatLon.lon != null) {
        try {
            const camLam = geodeticToLambert93(cameraLatLon.lat, cameraLatLon.lon, cameraLatLon.alt || cameraLatLon.z || 0);
            cameraLatLon = { x: camLam.x, y: camLam.y, z: camLam.z, lat: cameraLatLon.lat, lon: cameraLatLon.lon };
        } catch (e) {
            // leave as-is
        }
    }

    const data = {
        points: [tempPoint],
        camera,
        camera_latlon: cameraLatLon
    };

    // Force generation in Lambert93 (internal canonical system) so WASM receives metric coordinates
    const txtContent = generateTxtFile(data, null, null, 'lambert93', state.altitudeUnit);
    const imageSize = currentImage ? [currentImage.width, currentImage.height] : [1000, 1000];
    
    try {
        const result = await optimizePhotoGeo(txtContent, imageSize, {
            maxIterations: 0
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

/**
 * Show modal for map click (create point or set camera)
 */
function showMapClickModal(
    lat,
    lon,
    alt,
    editMode,
    preferredCoordSystem,
    state,
    saveDatabase,
    updatePointsList,
    updateMap,
    draw,
    projectCurrentPoints,
    autoSaveCurrentImage,
    geodeticToLambert93,
    lambert93ToGeodetic,
    syncFromHiddenFields,
    estimateCameraAngles,
    statusMessage
) {
    // Use the shared edit coordinates modal for map clicks
    const editModal = document.getElementById('editCoordsModal');
    if (!editModal) return;

    // Populate shared edit modal fields
    const nameSpan = editModal.querySelector('#editCoordsName');
    const nameInput = editModal.querySelector('#editCoordsPointName');
    if (nameSpan) nameSpan.textContent = editMode ? editMode.pointName : '';
    if (nameInput) nameInput.value = editMode ? editMode.pointName : '';

    // Altitude displayed according to user's unit; show fields depending on global coordinate system
    const altUnit = state && state.altitudeUnit ? state.altitudeUnit : 'meters';
    const displayAlt = (alt != null) ? (altUnit === 'feet' ? (alt * 3.28084) : alt) : null;

    const coord = state && state.coordinateSystem ? state.coordinateSystem : 'lambert93';
    // Scope field groups to the edit modal to avoid colliding with other modals that reuse the same ids
    const latlonFields = editModal.querySelector('#latlonFields');
    const lambertFields = editModal.querySelector('#lambertFields');

    if (coord === 'latlon') {
        if (latlonFields) latlonFields.style.display = 'block';
        if (lambertFields) lambertFields.style.display = 'none';
        const latInput = editModal.querySelector('#editCoordsLat');
        const lonInput = editModal.querySelector('#editCoordsLon');
        const zInput = editModal.querySelector('#editCoordsZ');
        if (latInput) latInput.value = lat != null ? lat.toFixed(6) : '';
        if (lonInput) lonInput.value = lon != null ? lon.toFixed(6) : '';
        if (zInput) zInput.value = displayAlt != null ? displayAlt.toFixed(1) : '';
    } else {
        if (latlonFields) latlonFields.style.display = 'none';
        if (lambertFields) lambertFields.style.display = 'block';
        const xInput = editModal.querySelector('#editCoordsX');
        const yInput = editModal.querySelector('#editCoordsY');
        const zInput = editModal.querySelector('#editCoordsZ');
        // If lat/lon are provided, convert to Lambert; otherwise leave fields empty for user input
        if (lat != null && lon != null) {
            try {
                const lambert = geodeticToLambert93(lat, lon, alt);
                if (xInput) xInput.value = (Number.isFinite(lambert.x) ? lambert.x.toFixed(1) : '');
                if (yInput) yInput.value = (Number.isFinite(lambert.y) ? lambert.y.toFixed(1) : '');
            } catch (e) {
                if (xInput) xInput.value = '';
                if (yInput) yInput.value = '';
            }
        } else {
            if (xInput) xInput.value = '';
            if (yInput) yInput.value = '';
        }
        if (zInput) zInput.value = displayAlt != null ? displayAlt.toFixed(1) : '';
    }

    // store whether this invocation is for editing an existing point
    if (editMode) {
        editModal.setAttribute('data-point-name', editMode.pointName);
    } else {
        editModal.removeAttribute('data-point-name');
    }

    editModal.style.display = 'flex';
    // Focus name input for convenience when creating a new point
    setTimeout(() => {
        const nameField = editModal.querySelector('#editCoordsPointName');
        if (nameField) {
            nameField.focus();
            nameField.select && nameField.select();
        }
    }, 100);
    // Mark modal as opened by a map click and store coords so callers can act on cancel
    try {
        if (lat != null && lon != null) {
            editModal.dataset.mapClick = 'true';
            editModal.dataset.mapClickLat = lat;
            editModal.dataset.mapClickLon = lon;
            editModal.dataset.mapClickAlt = alt;
        } else {
            delete editModal.dataset.mapClick;
            delete editModal.dataset.mapClickLat;
            delete editModal.dataset.mapClickLon;
            delete editModal.dataset.mapClickAlt;
        }
    } catch (e) { /* ignore */ }
    // Ensure the 'Set camera position' checkbox exists and default it to unchecked
    try {
        const setCam = editModal.querySelector('#setCameraCheckbox');
        if (setCam) setCam.checked = false;
    } catch (e) { /* ignore */ }
    return;
}

/**
 * Estimate camera angles from camera position and added points
 */
function estimateCameraAngles(cameraPos, addedPoints, imageSize = null) {
    if (!addedPoints || addedPoints.length === 0) {
        return null;
    }

    const camParts = cameraPos.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (camParts.length !== 3 || !camParts.every(v => Number.isFinite(v))) return null;

    const [cx, cy, cz] = camParts;
    const imageW = Number.isFinite(imageSize?.[0]) ? imageSize[0] : 2000;
    const imageH = Number.isFinite(imageSize?.[1]) ? imageSize[1] : 1500;

    // Collect valid world points and their image locations.
    let sumX = 0, sumY = 0, sumZ = 0, count = 0;
    let sumImgX = 0, sumImgY = 0, countImg = 0;
    const validPointsList = [];

    for (const p of addedPoints) {
        if (p.x_world != null && p.y_world != null && p.z_world != null &&
            Number.isFinite(p.x_world) && Number.isFinite(p.y_world) && Number.isFinite(p.z_world)) {
            sumX += p.x_world;
            sumY += p.y_world;
            sumZ += p.z_world;
            count++;
            validPointsList.push(p);
        }
        if (p.x_img != null && p.y_img != null && Number.isFinite(p.x_img) && Number.isFinite(p.y_img)) {
            sumImgX += p.x_img;
            sumImgY += p.y_img;
            countImg++;
        }
    }

    if (count === 0) return null;

    const avgX = sumX / count;
    const avgY = sumY / count;
    const avgZ = sumZ / count;

    // The centroid of world points is only a rough guess. When the points are clustered
    // in one part of the image, the true viewing direction is biased by the image center.
    // Use the image centroid as a correction term so the estimate tracks the actual frame.
    const avgImgX = countImg > 0 ? sumImgX / countImg : imageW / 2;
    const avgImgY = countImg > 0 ? sumImgY / countImg : imageH / 2;
    const imgCenterX = imageW / 2;
    const imgCenterY = imageH / 2;
    const screenOffsetX = avgImgX - imgCenterX;
    const screenOffsetY = avgImgY - imgCenterY;

    const dxBase = avgX - cx;
    const dyBase = avgY - cy;
    const dzBase = avgZ - cz;
    const baseDist = Math.hypot(dxBase, dyBase, dzBase) || 1;

    // Convert image-space offset into a small world-space correction. The factor is kept
    // moderate so a top-heavy cluster cannot dominate the azimuth/tilt estimate.
    const xCorrection = (screenOffsetX / Math.max(imageW, 1)) * baseDist * 1.5;
    const yCorrection = -(screenOffsetY / Math.max(imageH, 1)) * baseDist * 1.5;

    const targetX = avgX + xCorrection;
    const targetY = avgY + yCorrection;
    const targetZ = avgZ;

    const dx = targetX - cx;
    const dy = targetY - cy;
    const dz = targetZ - cz;
    const horizDist = Math.hypot(dx, dy);
    const safeHorizDist = Math.max(horizDist, 1e-4);

    let azimuth = Math.atan2(dx, dy) * 180 / Math.PI;
    azimuth = ((azimuth + 540) % 360) - 180;

    const tilt = Math.atan2(dz, safeHorizDist) * 180 / Math.PI;

    try {
        if (console && console.debug) {
            const pointDebugStr = validPointsList.slice(0, 3).map(p => `${p.desc}:[${p.x_world.toFixed(0)},${p.y_world.toFixed(0)},${p.z_world.toFixed(0)}]`).join(', ');
            console.debug(`[estimateCameraAngles] World centroid + image-center bias from ${count}/${addedPoints.length} valid points:
Camera: [${cx.toFixed(0)}, ${cy.toFixed(0)}, ${cz.toFixed(0)}] | World centroid: [${avgX.toFixed(0)}, ${avgY.toFixed(0)}, ${avgZ.toFixed(0)}] | Image centroid: [${avgImgX.toFixed(1)}, ${avgImgY.toFixed(1)}] / [${imageW}, ${imageH}]
Sample points: ${pointDebugStr}${count > 3 ? '...' : ''}
Correction: dx=${xCorrection.toFixed(1)}, dy=${yCorrection.toFixed(1)} | Vector: dx=${dx.toFixed(1)}, dy=${dy.toFixed(1)}, dz=${dz.toFixed(1)}, horizDist=${horizDist.toFixed(1)}
Calculation: azimuth=atan2(dx, dy)=${azimuth.toFixed(1)}°, tilt=${tilt.toFixed(1)}°`);
        }
    } catch (e) { /* ignore */ }

    return {
        azimuth: Number(azimuth.toFixed(1)),
        tilt: Number(tilt.toFixed(1)),
        roll: 0
    };
}
