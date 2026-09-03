/**
 * Camera Parameter Management
 * Functions for handling camera position, angles, sensor, focal length, and distortion
 */

import { lambert93ToGeodetic, geodeticToLambert93 } from '../../src/geodesy.js';
import * as State from './state.js';

export function getHiddenPositionOptimizableFlags(visibleFlags, coordinateSystem = State.coordinateSystem) {
    const flags = [Boolean(visibleFlags[0]), Boolean(visibleFlags[1]), Boolean(visibleFlags[2])];
    if (coordinateSystem === 'latlon') {
        return [flags[1], flags[0], flags[2]];
    }
    return flags;
}

export function getVisiblePositionOptimizableFlags(hiddenFlags, coordinateSystem = State.coordinateSystem) {
    const flags = [Boolean(hiddenFlags[0]), Boolean(hiddenFlags[1]), Boolean(hiddenFlags[2])];
    if (coordinateSystem === 'latlon') {
        return [flags[1], flags[0], flags[2]];
    }
    return flags;
}

// Get camera position as string with asterisks based on checkboxes
export function getCameraPositionString() {
    const x = parseFloat(document.getElementById('camPosX').value).toFixed(3);
    const y = parseFloat(document.getElementById('camPosY').value).toFixed(3);
    const z = parseFloat(document.getElementById('camPosZ').value).toFixed(3);
    const opt0 = document.getElementById('optPos0').checked;
    const opt1 = document.getElementById('optPos1').checked;
    const opt2 = document.getElementById('optPos2').checked;
    const hiddenFlags = getHiddenPositionOptimizableFlags([opt0, opt1, opt2], State.coordinateSystem);
    return `${x}${hiddenFlags[0]?'*':''} ${y}${hiddenFlags[1]?'*':''} ${z}${hiddenFlags[2]?'*':''}`;
}

// Set camera position from string (with asterisks)
export function setCameraPositionString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 3) {
        const x = parseFloat(parts[0].replace('*', ''));
        const y = parseFloat(parts[1].replace('*', ''));
        const z = parseFloat(parts[2].replace('*', ''));
        const altUnit = State.altitudeUnit || 'meters';
        // Internal `str` is always in Lambert93/meters. Display fields depend on selected coordinate system.
        if (State.coordinateSystem === 'latlon') {
            const geodetic = lambert93ToGeodetic(x, y, z);
            if (geodetic) {
                document.getElementById('camPosX').value = geodetic.lat.toFixed(6);
                document.getElementById('camPosY').value = geodetic.lon.toFixed(6);
                const altDisplay = (altUnit === 'feet') ? (geodetic.alt * 3.28084) : geodetic.alt;
                document.getElementById('camPosZ').value = altDisplay.toFixed(1);
            } else {
                document.getElementById('camPosX').value = '';
                document.getElementById('camPosY').value = '';
                document.getElementById('camPosZ').value = '';
            }
        } else {
            // Lambert93 display
            document.getElementById('camPosX').value = x.toFixed(1);
            document.getElementById('camPosY').value = y.toFixed(1);
            document.getElementById('camPosZ').value = z.toFixed(1);
        }
        // In lat/lon mode, the hidden Lambert string is intentionally stored as:
        // [LambertX (lon), LambertY (lat), Z]. The visible checkboxes are ordered as [Lat, Lon, Z].
        // So the internal star on LambertY must map back to optPos0 (Lat), and the star on LambertX must map back to optPos1 (Lon).
        const _optPos0 = document.getElementById('optPos0');
        const _optPos1 = document.getElementById('optPos1');
        const _optPos2 = document.getElementById('optPos2');
        if (State.coordinateSystem === 'latlon') {
            if (_optPos0) _optPos0.checked = parts[1].endsWith('*');
            if (_optPos1) _optPos1.checked = parts[0].endsWith('*');
        } else {
            if (_optPos0) _optPos0.checked = parts[0].endsWith('*');
            if (_optPos1) _optPos1.checked = parts[1].endsWith('*');
        }
        if (_optPos2) _optPos2.checked = parts[2].endsWith('*');
        // Ensure master "toggleAllPos" reflects the individual checkboxes' state
        try {
            const masterToggle = document.getElementById('toggleAllPos');
            if (masterToggle) {
                // dispatch change events so annotator.js listeners update the master checkbox
                _optPos0?.dispatchEvent(new Event('change'));
                _optPos1?.dispatchEvent(new Event('change'));
                _optPos2?.dispatchEvent(new Event('change'));
            }
        } catch (e) { /* ignore */ }
        updateCameraLatLonDisplay();
    }
}

// Get camera angles as string with asterisks
export function getCameraAnglesString() {
    const az = document.getElementById('camAngAz').value;
    const tilt = document.getElementById('camAngTilt').value;
    const roll = document.getElementById('camAngRoll').value;
    const opt0 = document.getElementById('optAng0').checked;
    const opt1 = document.getElementById('optAng1').checked;
    const opt2 = document.getElementById('optAng2').checked;
    return `${az}${opt0?'*':''} ${tilt}${opt1?'*':''} ${roll}${opt2?'*':''}`;
}

// Set camera angles from string
export function setCameraAnglesString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 3) {
        document.getElementById('camAngAz').value = parseFloat(parts[0].replace('*', ''));
        document.getElementById('camAngTilt').value = parseFloat(parts[1].replace('*', ''));
        document.getElementById('camAngRoll').value = parseFloat(parts[2].replace('*', ''));
        const _optAng0 = document.getElementById('optAng0'); if (_optAng0) _optAng0.checked = parts[0].endsWith('*');
        const _optAng1 = document.getElementById('optAng1'); if (_optAng1) _optAng1.checked = parts[1].endsWith('*');
        const _optAng2 = document.getElementById('optAng2'); if (_optAng2) _optAng2.checked = parts[2].endsWith('*');
    }
}

// Get camera sensor as string with asterisks
export function getCameraSensorString() {
    const w = document.getElementById('camSensorW').value;
    const h = document.getElementById('camSensorH').value;
    const opt0 = document.getElementById('optSensor0').checked;
    const opt1 = document.getElementById('optSensor1').checked;
    return `${w}${opt0?'*':''} ${h}${opt1?'*':''}`;
}

// Set camera sensor from string
export function setCameraSensorString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 2) {
        document.getElementById('camSensorW').value = parseFloat(parts[0].replace('*', ''));
        document.getElementById('camSensorH').value = parseFloat(parts[1].replace('*', ''));
        const _optSensor0 = document.getElementById('optSensor0'); if (_optSensor0) _optSensor0.checked = parts[0].endsWith('*');
        const _optSensor1 = document.getElementById('optSensor1'); if (_optSensor1) _optSensor1.checked = parts[1].endsWith('*');
    }
}

// Get focal as string with asterisk
export function getCameraFocalString() {
    const val = document.getElementById('camFocalVal').value;
    const opt = document.getElementById('optFocal').checked;
    return `${val}${opt?'*':''}`;
}

// Set focal from string
export function setCameraFocalString(str) {
    document.getElementById('camFocalVal').value = parseFloat(str.replace('*', ''));
    const _optFocal = document.getElementById('optFocal'); if (_optFocal) _optFocal.checked = str.endsWith('*');
}

// Update FOV and equivalent 35mm display in the UI. Shows placeholders when values are invalid.
export function updateFOVDisplay() {
    try {
        const wStr = document.getElementById('camSensorW')?.value;
        const hStr = document.getElementById('camSensorH')?.value;
        const focalStr = document.getElementById('camFocalVal')?.value;
        const fovEl = document.getElementById('fovDisplay');
        const equivEl = document.getElementById('equiv35mmDisplay');

        const sensorW = parseFloat(wStr);
        const sensorH = parseFloat(hStr);
        const focal = parseFloat(focalStr);

        if (!isNaN(sensorW) && !isNaN(sensorH) && !isNaN(focal) && focal > 0) {
            const fovHoriz = 2 * Math.atan(sensorW / (2 * focal)) * 180 / Math.PI;
            const fovVert = 2 * Math.atan(sensorH / (2 * focal)) * 180 / Math.PI;
            const equiv35mm = (36 / sensorW) * focal;
            if (fovEl) fovEl.textContent = `FOV: H=${fovHoriz.toFixed(1)} V=${fovVert.toFixed(1)}`;
            if (equivEl) equivEl.textContent = `Equiv 35mm: ${equiv35mm.toFixed(0)}mm`;
        } else {
            if (fovEl) fovEl.textContent = 'FOV: H=-- V=--';
            if (equivEl) equivEl.textContent = 'Equiv 35mm: --mm';
        }
    } catch (e) {
        console.warn('updateFOVDisplay failed', e);
    }
}

// Get distortion as string with asterisk
export function getCameraDistortionString() {
    const val = document.getElementById('camDistVal').value;
    const opt = document.getElementById('optDist').checked;
    return `${val}${opt?'*':''}`;
}

// Set distortion from string
export function setCameraDistortionString(str) {
    const val = parseFloat(str.replace('*', ''));
    document.getElementById('camDistVal').value = val;
    const _optDist = document.getElementById('optDist'); if (_optDist) _optDist.checked = str.endsWith('*');
}

// Update lat/lon/alt display from XYZ
export function updateCameraLatLonDisplay() {
    const altUnit = State.altitudeUnit || 'meters';
    // The small Lat/Lon/Alt UI elements may be removed; guard their usage.
    const camLatEl = document.getElementById('camLat');
    const camLonEl = document.getElementById('camLon');
    const camAltEl = document.getElementById('camAlt');
    if (!camLatEl || !camLonEl || !camAltEl) return; // nothing to update

    if (State.coordinateSystem === 'latlon') {
        const lat = parseFloat(document.getElementById('camPosX')?.value);
        const lon = parseFloat(document.getElementById('camPosY')?.value);
        const z = parseFloat(document.getElementById('camPosZ')?.value);
        if (!isNaN(lat) && !isNaN(lon) && !isNaN(z)) {
            camLatEl.textContent = lat.toFixed(6);
            camLonEl.textContent = lon.toFixed(6);
            camAltEl.textContent = z.toFixed(1) + (altUnit === 'feet' ? 'ft' : 'm');
            return;
        }
    } else {
        const x = parseFloat(document.getElementById('camPosX')?.value);
        const y = parseFloat(document.getElementById('camPosY')?.value);
        const z = parseFloat(document.getElementById('camPosZ')?.value);
        if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
            const geodetic = lambert93ToGeodetic(x, y, z);
            if (geodetic) {
                camLatEl.textContent = geodetic.lat.toFixed(6);
                camLonEl.textContent = geodetic.lon.toFixed(6);
                const altDisplay = (altUnit === 'feet') ? (geodetic.alt * 3.28084) : geodetic.alt;
                camAltEl.textContent = altDisplay.toFixed(1) + (altUnit === 'feet' ? 'ft' : 'm');
                return;
            }
        }
    }
    camLatEl.textContent = '-';
    camLonEl.textContent = '-';
    camAltEl.textContent = '-';
}

// Get position tolerances as string
export function getPositionTolerancesString() {
    const x = document.getElementById('camPosTolX').value;
    const y = document.getElementById('camPosTolY').value;
    const z = document.getElementById('camPosTolZ').value;
    return `${x} ${y} ${z}`;
}

// Set position tolerances from string
export function setPositionTolerancesString(str) {
    try { console.debug('Camera.setPositionTolerancesString input:', str); } catch (e) {}
    const parts = (str || '').split(/\s+/);
    if (parts.length >= 3) {
        try {
            const tolX_m = parseFloat(parts[0]);
            const tolY_m = parseFloat(parts[1]);
            let tolZ_m = parseFloat(parts[2]);
            const altUnit = State.altitudeUnit || 'meters';
            // If camera position is displayed as Lat/Lon, convert meters->degrees for display
            if (State.coordinateSystem === 'latlon') {
                const camLat = (State.cameraPosition && typeof State.cameraPosition.lat === 'number') ? State.cameraPosition.lat : 45.9;
                const latRad = camLat * Math.PI / 180;
                const tolLatDeg = !isNaN(tolX_m) ? (tolX_m / 111320) : '';
                const tolLonDeg = !isNaN(tolY_m) ? (tolY_m / (111320 * Math.cos(latRad))) : '';
                const tolAltDisplay = !isNaN(tolZ_m) ? (altUnit === 'feet' ? (tolZ_m * 3.28084) : tolZ_m) : '';
                const elX = document.getElementById('camPosTolX'); if (elX) elX.value = tolLatDeg !== '' ? parseFloat(tolLatDeg.toFixed(6)) : '';
                const elY = document.getElementById('camPosTolY'); if (elY) elY.value = tolLonDeg !== '' ? parseFloat(tolLonDeg.toFixed(6)) : '';
                const elZ = document.getElementById('camPosTolZ'); if (elZ) elZ.value = tolAltDisplay !== '' ? parseFloat(tolAltDisplay.toFixed(1)) : '';
            } else {
                // Lambert93 display: show meters (alt converted to chosen unit for Z field)
                const elX = document.getElementById('camPosTolX'); if (elX) elX.value = !isNaN(tolX_m) ? parseFloat(tolX_m.toFixed(1)) : '';
                const elY = document.getElementById('camPosTolY'); if (elY) elY.value = !isNaN(tolY_m) ? parseFloat(tolY_m.toFixed(1)) : '';
                const elZ = document.getElementById('camPosTolZ'); if (elZ) elZ.value = !isNaN(tolZ_m) ? parseFloat((altUnit === 'feet' ? tolZ_m * 3.28084 : tolZ_m).toFixed(1)) : '';
            }
        } catch (e) {
                console.warn('setPositionTolerancesString failed', e);
            }
        }
    }

    // Get angles tolerances as string
export function getAnglesTolerancesString() {
    const az = document.getElementById('camAngTolAz').value;
    const tilt = document.getElementById('camAngTolTilt').value;
    const roll = document.getElementById('camAngTolRoll').value;
    return `${az} ${tilt} ${roll}`;
}

// Set angles tolerances from string
export function setAnglesTolerancesString(str) {
    const parts = str.split(/\s+/);
    if (parts.length >= 3) {
        document.getElementById('camAngTolAz').value = parseFloat(parts[0]);
        document.getElementById('camAngTolTilt').value = parseFloat(parts[1]);
        document.getElementById('camAngTolRoll').value = parseFloat(parts[2]);
    }
}

// Sync individual fields to hidden fields (for backward compatibility)
export function syncToHiddenFields() {
    // Convert displayed inputs to internal Lambert93/meters before storing in hidden field
    try {
        const altUnit = State.altitudeUnit || 'meters';
        let lambertX, lambertY, lambertZ;
        const opt0 = document.getElementById('optPos0')?.checked;
        const opt1 = document.getElementById('optPos1')?.checked;
        const opt2 = document.getElementById('optPos2')?.checked;

        if (State.coordinateSystem === 'latlon') {
            const lat = parseFloat(document.getElementById('camPosX').value);
            const lon = parseFloat(document.getElementById('camPosY').value);
            let z = parseFloat(document.getElementById('camPosZ').value);
            if (isNaN(lat) || isNaN(lon) || isNaN(z)) {
                document.getElementById('camPos').value = '0 0 0';
            } else {
                if (altUnit === 'feet') z = z / 3.28084;
                const lam = geodeticToLambert93(lat, lon, z);
                lambertX = lam.x;
                lambertY = lam.y;
                lambertZ = z;
                const hiddenFlags = getHiddenPositionOptimizableFlags([opt0, opt1, opt2], State.coordinateSystem);
                const posStr = `${lambertX.toFixed(3)}${hiddenFlags[0] ? '*' : ''} ${lambertY.toFixed(3)}${hiddenFlags[1] ? '*' : ''} ${lambertZ.toFixed(3)}${hiddenFlags[2] ? '*' : ''}`;
                document.getElementById('camPos').value = posStr;
                        try { console.debug('DEBUG syncToHiddenFields -> camPos (hidden):', posStr, 'visibleX/Y/Z:', {x: document.getElementById('camPosX').value, y: document.getElementById('camPosY').value, z: document.getElementById('camPosZ').value}); } catch(e){}
            }
        } else {
            // Lambert display already
            const x = parseFloat(document.getElementById('camPosX').value);
            const y = parseFloat(document.getElementById('camPosY').value);
            let z = parseFloat(document.getElementById('camPosZ').value);
            if (isNaN(x) || isNaN(y) || isNaN(z)) {
                document.getElementById('camPos').value = '0 0 0';
            } else {
                const posStr = `${x.toFixed(3)}${opt0 ? '*' : ''} ${y.toFixed(3)}${opt1 ? '*' : ''} ${z.toFixed(3)}${opt2 ? '*' : ''}`;
                document.getElementById('camPos').value = posStr;
            }
        }
        // Position tolerances: convert display values to internal meters when needed
        try {
            const tolXEl = document.getElementById('camPosTolX');
            const tolYEl = document.getElementById('camPosTolY');
            const tolZEl = document.getElementById('camPosTolZ');
            let tolX = tolXEl ? parseFloat(tolXEl.value) : NaN;
            let tolY = tolYEl ? parseFloat(tolYEl.value) : NaN;
            let tolZ = tolZEl ? parseFloat(tolZEl.value) : NaN;
            const altUnit = State.altitudeUnit || 'meters';
            if (State.coordinateSystem === 'latlon') {
                const camLat = parseFloat(document.getElementById('camPosX')?.value) || (State.cameraPosition && State.cameraPosition.lat) || 45.9;
                const latRad = camLat * Math.PI / 180;
                if (!isNaN(tolX)) tolX = tolX * 111320; // deg -> meters (lat)
                if (!isNaN(tolY)) tolY = tolY * 111320 * Math.cos(latRad); // deg -> meters (lon)
            }
            if (!isNaN(tolZ) && altUnit === 'feet') tolZ = tolZ / 3.28084;
            // Prevent overwriting hidden tolerances with zeros when inputs are empty/invalid.
            const currentHidden = document.getElementById('camPosTol')?.value || '100 100 100';
            const currentParts = (currentHidden || '').split(/\s+/).map(v => parseFloat(v));
            // Treat 0 or non-finite values as "unset" (fallback to sensible defaults)
            const fallbackX = (Number.isFinite(currentParts[0]) && currentParts[0] !== 0) ? currentParts[0] : 100;
            const fallbackY = (Number.isFinite(currentParts[1]) && currentParts[1] !== 0) ? currentParts[1] : 100;
            const fallbackZ = (Number.isFinite(currentParts[2]) && currentParts[2] !== 0) ? currentParts[2] : 100;
            const outX = !isNaN(tolX) ? tolX : fallbackX;
            const outY = !isNaN(tolY) ? tolY : fallbackY;
            const outZ = !isNaN(tolZ) ? tolZ : fallbackZ;
            const tolStr = `${outX.toFixed(1)} ${outY.toFixed(1)} ${outZ.toFixed(1)}`;
            document.getElementById('camPosTol').value = tolStr;
        } catch (e) {
            console.warn('Failed to sync position tolerances to hidden field', e);
        }
    } catch (e) {
        console.warn('syncToHiddenFields failed', e);
        document.getElementById('camPos').value = getCameraPositionString();
    }
    // Hidden fields were updated above for `camPosTol` (converted to internal meters)
    // Do not overwrite `camPosTol` with the raw visible string which may be in display units
    // and could be empty/zero; keep the converted `camPosTol` value set earlier.
    document.getElementById('camAng').value = getCameraAnglesString();
    document.getElementById('camAngTol').value = getAnglesTolerancesString();
    document.getElementById('camSensor').value = getCameraSensorString();
    document.getElementById('camFocal').value = getCameraFocalString();
    try {
        const distStr = getCameraDistortionString();
        const distNum = parseFloat(distStr.replace('*', ''));
        document.getElementById('camDist').value = Number.isFinite(distNum) ? `${distNum}` + (distStr.endsWith('*') ? '*' : '') : '0';
    } catch (e) {
        document.getElementById('camDist').value = '0';
    }
    // Populate canonical numeric camera in State
    try {
        // Build canonical numeric camera from visible inputs (convert lat/lon->Lambert93 when needed)
        try {
            const visX = parseFloat(document.getElementById('camPosX')?.value);
            const visY = parseFloat(document.getElementById('camPosY')?.value);
            let visZ = parseFloat(document.getElementById('camPosZ')?.value);
            const angAz = parseFloat(document.getElementById('camAngAz')?.value);
            const angTilt = parseFloat(document.getElementById('camAngTilt')?.value);
            const angRoll = parseFloat(document.getElementById('camAngRoll')?.value);
            const sensorHidden = document.getElementById('camSensor').value || '36 24';
            const focalHidden = parseFloat((document.getElementById('camFocal').value || '50').replace('*',''));
            const distHidden = parseFloat((document.getElementById('camDist').value || '0').replace('*',''));
            const sParts = String(sensorHidden).split(/\s+/).map(v=>parseFloat(v));

            let lamX = 0, lamY = 0, lamZ = 0;
            if (State.coordinateSystem === 'latlon') {
                // visible X=lat, Y=lon, Z=alt (in display units)
                const altUnit = State.altitudeUnit || 'meters';
                if (!isNaN(visX) && !isNaN(visY) && !isNaN(visZ)) {
                    if (altUnit === 'feet') visZ = visZ / 3.28084;
                    const lam = geodeticToLambert93(visX, visY, visZ);
                    lamX = lam.x; lamY = lam.y; lamZ = visZ;
                }
            } else {
                // Lambert display: visible fields already Lambert X/Y/Z
                lamX = Number.isFinite(visX) ? visX : 0;
                lamY = Number.isFinite(visY) ? visY : 0;
                lamZ = Number.isFinite(visZ) ? visZ : 0;
            }

            const numericCam = {
                position: { x: lamX, y: lamY, z: lamZ },
                angles: { azimuth: Number.isFinite(angAz)?angAz:0, tilt: Number.isFinite(angTilt)?angTilt:0, roll: Number.isFinite(angRoll)?angRoll:0 },
                sensorSize: [ Number.isFinite(sParts[0])?sParts[0]:36, Number.isFinite(sParts[1])?sParts[1]:24 ],
                focal: Number.isFinite(focalHidden)?focalHidden:50,
                distortion: Number.isFinite(distHidden)?distHidden:0
            };
            State.setCurrentCameraNumeric(numericCam);
        } catch(e) {
            /* don't block on numeric camera build */
        }
    } catch(e) {}
    updateCameraLatLonDisplay();
}

// Sync hidden fields to individual fields (when loading data)
// Sync hidden fields to individual fields (when loading data)
// Optional parameter `opts` can include `{ skipPositionTolerances: true }` to avoid
// overwriting the visible tolerance inputs (they should remain user-controlled).
export function syncFromHiddenFields(opts) {
    const skip = opts && opts.skipPositionTolerances;
    const hiddenPos = document.getElementById('camPos').value;
    try { console.debug('DEBUG syncFromHiddenFields <- camPos (hidden):', hiddenPos); } catch(e){}
    // Populate visible fields from hidden BEFORE setCameraPositionString, which dispatches
    // 'change' on optPos checkboxes → syncToHiddenFields → getCameraAnglesString() reads
    // visible fields. They must be current or the just-loaded/just-optimised values get overwritten.
    setCameraAnglesString(document.getElementById('camAng').value);
    setAnglesTolerancesString(document.getElementById('camAngTol').value);
    setCameraSensorString(document.getElementById('camSensor').value);
    setCameraFocalString(document.getElementById('camFocal').value);
    setCameraDistortionString(document.getElementById('camDist').value);
    setCameraPositionString(hiddenPos);
    if (!skip) setPositionTolerancesString(document.getElementById('camPosTol').value);
}
