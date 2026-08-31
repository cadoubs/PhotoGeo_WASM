/**
 * Optimization Module
 * WASM-based photogrammetric optimization
 */

import * as State from './state.js';
import * as UI from './ui.js';
import * as Camera from './camera.js';
import { optimizePhotoGeo } from '../../src/photogeo.js';
import { lambert93ToGeodetic, geodeticToLambert93 } from '../../src/geodesy.js';
import { projectPoint } from '../../src/projections.js';

/**
 * Estimate position error in world coordinates (meters, x/y/z)
 * @param {number} pixelError - RMS reprojection error in pixels
 * @param {Array<Object>} points - Array of points with world coordinates
 * @param {Object} camera - Optimized camera parameters
 * @param {number[]} imageSize - [width, height] in pixels
 * @returns {Object} {x_err, y_err, z_err} in meters
 */
function estimatePositionError(pixelError, points, camera, imageSize) {
    if (!points || points.length === 0 || !camera) {
        return { x_err: 0, y_err: 0, z_err: 0 };
    }
    
    // Calculate average distance from camera to points
    let sumDist = 0;
    let validPoints = 0;
    let avgHeight = 0;
    
    for (const point of points) {
        const dx = point.x_world - camera.position.x;
        const dy = point.y_world - camera.position.y;
        const dz = point.z_world - camera.position.z;
        const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
        
        if (dist > 0 && dist < 10000) { // Sanity check: < 10km away
            sumDist += dist;
            avgHeight += Math.abs(dz);
            validPoints++;
        }
    }
    
    if (validPoints === 0) {
        return { x_err: 0, y_err: 0, z_err: 0 };
    }
    
    const avgDistance = sumDist / validPoints;
    const avgZ = avgHeight / validPoints;
    
    // Pixel-to-meter scale factor at average distance
    // GSD (Ground Sample Distance) = (distance_to_point * sensor_width_mm) / (focal_length_mm * image_width_px)
    const sensorWidth = camera.sensorSize[0];  // mm
    const sensorHeight = camera.sensorSize[1]; // mm
    const focalLength = camera.focal;           // mm
    const imageWidth = imageSize[0];            // pixels
    const imageHeight = imageSize[1];           // pixels
    
    // GSD in mm/pixel at average distance
    const gsdX = (avgDistance * sensorWidth * 1000) / (focalLength * imageWidth);  // mm -> m
    const gsdY = (avgDistance * sensorHeight * 1000) / (focalLength * imageHeight); // mm -> m
    
    // Vertical error (Z/altitude) is more sensitive - scales with angle
    // Average vertical component scales with tilt angle
    const tiltRad = (camera.angles.tilt * Math.PI) / 180;
    const verticalScale = Math.cos(tiltRad) + 0.5 * Math.abs(Math.sin(tiltRad));
    const gsdZ = gsdX * verticalScale;
    
    // Apply pixel error to get position error
    const x_err = pixelError * gsdX / 1000;  // Convert mm to meters
    const y_err = pixelError * gsdY / 1000;  // Convert mm to meters
    const z_err = pixelError * gsdZ / 1000;  // Convert mm to meters
    
    return {
        x_err: Math.max(0.01, x_err),  // At least 1cm uncertainty
        y_err: Math.max(0.01, y_err),
        z_err: Math.max(0.01, z_err)
    };
}

export async function runOptimization(
    generateTxtFileFunc,
    syncFromHiddenFieldsFunc,
    updateCameraMarkerOnMapFunc,
    drawFOVConeFunc,
    updateMapFunc,
    drawFunc,
    projectCurrentPointsFunc,
    autoSaveFunc
) {
    // Filter out inactive points and points without image coordinates for optimization
    const activePoints = State.addedPoints.filter(p => !p.inactive && Number.isFinite(p.x_img) && Number.isFinite(p.y_img));
    
    if (!State.currentImage || activePoints.length < 3) {
        alert(`Need at least 3 active points to optimize (currently have ${activePoints.length} active)`);
        return;
    }
    
    UI.statusMessage.textContent = 'Running optimization...';
    UI.statusMessage.className = '';
    UI.optimizeBtn.disabled = true;
    // Capture hidden tolerance values immediately to avoid overwrite by later syncs
    let _preserved_camPosTol = document.getElementById('camPosTol')?.value;
    let _preserved_camAngTol = document.getElementById('camAngTol')?.value;
    let _preserved_camFocalTol = document.getElementById('camFocalTol')?.value;
    // Also capture visible individual tolerance fields so we can restore them if needed
    const _visible_camPosTolX = document.getElementById('camPosTolX')?.value;
    const _visible_camPosTolY = document.getElementById('camPosTolY')?.value;
    const _visible_camPosTolZ = document.getElementById('camPosTolZ')?.value;
    // If hidden preserves have zero X/Y (legacy), prefer visible captured values or defaults
    try {
        const parts = (_preserved_camPosTol || '').split(/\s+/).map(v => parseFloat(v));
        if (parts.length >= 2 && (parts[0] === 0 || parts[1] === 0)) {
            const useX = (_visible_camPosTolX && parseFloat(_visible_camPosTolX) !== 0) ? _visible_camPosTolX : '100';
            const useY = (_visible_camPosTolY && parseFloat(_visible_camPosTolY) !== 0) ? _visible_camPosTolY : '100';
            const useZ = (_visible_camPosTolZ && parseFloat(_visible_camPosTolZ) !== 0) ? _visible_camPosTolZ : (parts[2] || '100');
            const newPres = `${useX} ${useY} ${useZ}`;
            try { console.debug('OPT: adjusting preserved camPosTol from', _preserved_camPosTol, 'to', newPres); } catch (e) {}
            _preserved_camPosTol = newPres;
        }
    } catch (e) { /* ignore */ }
    try { console.debug('OPT: initially preserved hidden tolerances', { _preserved_camPosTol, _preserved_camAngTol, _preserved_camFocalTol }); } catch (e) {}
    
        try { console.debug('OPT: runOptimization start - preserved hidden tolerances', { _preserved_camPosTol, _preserved_camAngTol, _preserved_camFocalTol }); } catch (e) {}
        try {
        // Initialize camera position if not set
        if (!State.cameraPosition && activePoints.length > 0) {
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
            State.setCameraPosition({ lat: centroidLat, lon: centroidLon, alt: centroidAlt });
            
            // Convert to Lambert93 and update position field
            const lambert = geodeticToLambert93(centroidLat, centroidLon, centroidAlt);
            if (lambert) {
                const posField = document.getElementById('camPos');
                const currentPosStr = posField.value;
                const posOptimizable = currentPosStr.split(/\s+/).map(v => v.endsWith('*'));
                posField.value = `${Math.round(lambert.x)}${posOptimizable[0] ? '*' : ''} ${Math.round(lambert.y)}${posOptimizable[1] ? '*' : ''} ${Math.round(lambert.z)}${posOptimizable[2] ? '*' : ''}`;
                // Sync hidden fields but do NOT overwrite visible position tolerances
                syncFromHiddenFieldsFunc({ skipPositionTolerances: true });
                updateCameraMarkerOnMapFunc();
                drawFOVConeFunc();
                updateMapFunc();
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
        
        const txtContent = generateTxtFileFunc({ points: activePoints, camera });
        const imageSize = [State.currentImage.width, State.currentImage.height];
        
        // Validate all points have valid world coordinates
        // Validate that all required coordinates are finite numbers for the points
        // that will actually be used in the optimization (activePoints).
        const invalidPoints = activePoints.filter(p => 
            !Number.isFinite(p.x_world) || !Number.isFinite(p.y_world) || !Number.isFinite(p.z_world) ||
            !Number.isFinite(p.x_img) || !Number.isFinite(p.y_img)
        );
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
        // Read directly from checkboxes to avoid coordinate system conversion issues
        const posOptimizable = [
            document.getElementById('optPos0')?.checked || false,
            document.getElementById('optPos1')?.checked || false,
            document.getElementById('optPos2')?.checked || false
        ];
        // Write optimized Lambert coordinates back into hidden `camPos` string
        try {
            const posEl = document.getElementById('camPos');
            if (posEl && cam && cam.position) {
                posEl.value = `${cam.position.x.toFixed(1)}${posOptimizable[0] ? '*' : ''} ${cam.position.y.toFixed(1)}${posOptimizable[1] ? '*' : ''} ${cam.position.z.toFixed(1)}${posOptimizable[2] ? '*' : ''}`;
            }
        } catch (e) { console.debug('OPT: failed to write camPos', e); }

        // Sync hidden fields but don't overwrite user tolerances
        syncFromHiddenFieldsFunc({ skipPositionTolerances: true });
        // NOTE: Don't update tolerances - they should remain as set by the user
        
        // Update angles (preserve asterisks for optimizable params)
        // Read directly from checkboxes to avoid conversion issues
        const angOptimizable = [
            document.getElementById('optAng0')?.checked || false,
            document.getElementById('optAng1')?.checked || false,
            document.getElementById('optAng2')?.checked || false
        ];
        document.getElementById('camAng').value = `${cam.angles.azimuth.toFixed(2)}${angOptimizable[0] ? '*' : ''} ${cam.angles.tilt.toFixed(2)}${angOptimizable[1] ? '*' : ''} ${cam.angles.roll.toFixed(2)}${angOptimizable[2] ? '*' : ''}`;
        
        // Update sensor size (preserve asterisks for optimizable params)
        // Read directly from checkboxes to avoid conversion issues
        const sensorOptimizable = [
            document.getElementById('optSensor0')?.checked || false,
            document.getElementById('optSensor1')?.checked || false
        ];
        document.getElementById('camSensor').value = `${cam.sensorSize[0].toFixed(2)}${sensorOptimizable[0] ? '*' : ''} ${cam.sensorSize[1].toFixed(2)}${sensorOptimizable[1] ? '*' : ''}`;
        try { Camera.updateFOVDisplay(); } catch (e) { /* ignore */ }
        
        // Update focal (preserve asterisk for optimizable param)
        // Read directly from checkbox to avoid conversion issues
        const focalOptimizable = document.getElementById('optFocal')?.checked || false;
        document.getElementById('camFocal').value = `${cam.focal.toFixed(2)}${focalOptimizable ? '*' : ''}`;
        try { Camera.updateFOVDisplay(); } catch (e) { /* ignore */ }
        
        // Update distortion (preserve asterisk for optimizable param)
        // Read directly from checkbox to avoid conversion issues
        const distOptimizable = document.getElementById('optDist')?.checked || false;
        if (cam.distortion !== undefined) {
            const distValue = Math.abs(cam.distortion) < 0.0001 ? cam.distortion.toExponential(4) : cam.distortion.toFixed(8);
            document.getElementById('camDist').value = `${distValue}${distOptimizable ? '*' : ''}`;
        }
        
        // Update cameraPosition from optimized Lambert coordinates
        const geodetic = lambert93ToGeodetic(cam.position.x, cam.position.y, cam.position.z);
        if (geodetic) {
            State.setCameraPosition({ lat: geodetic.lat, lon: geodetic.lon, alt: geodetic.alt });
        }
        
        // Use preserved tolerance values captured at start
        const posTolValue = _preserved_camPosTol;
        const angTolValue = _preserved_camAngTol;
        const focalTolValue = _preserved_camFocalTol;
        try { console.debug('OPT: using preserved hidden tolerances', { posTolValue, angTolValue, focalTolValue, visibleX: _visible_camPosTolX, visibleY: _visible_camPosTolY }); } catch (e) {}

        // Log visible tolerance fields before sync
        try { console.debug('OPT: visible tolerances BEFORE sync', {
            camPosTolX: document.getElementById('camPosTolX')?.value,
            camPosTolY: document.getElementById('camPosTolY')?.value,
            camPosTolZ: document.getElementById('camPosTolZ')?.value,
            hidden_camPosTol: document.getElementById('camPosTol')?.value
        }); } catch (e) {}

        // Sync hidden fields to visible individual fields
        syncFromHiddenFieldsFunc();
        // Ensure FOV/equiv display reflects optimized values
        try { Camera.updateFOVDisplay(); } catch (e) { /* ignore */ }

        // Restore tolerance values after sync (diagnostic logging)
        try { console.debug('OPT: restoring hidden tolerances to', { posTolValue, angTolValue, focalTolValue }); } catch (e) {}
        if (document.getElementById('camPosTol')) document.getElementById('camPosTol').value = posTolValue || document.getElementById('camPosTol').value;
        if (document.getElementById('camAngTol')) document.getElementById('camAngTol').value = angTolValue || document.getElementById('camAngTol').value;
        if (document.getElementById('camFocalTol')) document.getElementById('camFocalTol').value = focalTolValue || document.getElementById('camFocalTol').value;

        try { console.debug('OPT: visible tolerances AFTER restore', {
            camPosTolX: document.getElementById('camPosTolX')?.value,
            camPosTolY: document.getElementById('camPosTolY')?.value,
            camPosTolZ: document.getElementById('camPosTolZ')?.value,
            hidden_camPosTol: document.getElementById('camPosTol')?.value
        }); } catch (e) {}

        // Do NOT overwrite visible position tolerance inputs here — they are user-controlled.
        // Leave angles and focal conversions to update visible fields if needed.
        try {
            Camera.setAnglesTolerancesString(document.getElementById('camAngTol')?.value);
        } catch (e) { console.debug('OPT: setAnglesTolerancesString failed', e); }
        try {
            Camera.setCameraFocalString(document.getElementById('camFocal')?.value);
        } catch (e) { console.debug('OPT: setCameraFocalString failed', e); }

        // Fallback: if visible X/Y tolerance fields are empty or zero, restore from hidden string parts
        try {
            const txEl = document.getElementById('camPosTolX');
            const tyEl = document.getElementById('camPosTolY');
            const tzEl = document.getElementById('camPosTolZ');
            // If we captured visible non-empty values before optimization, prefer them
            if (txEl && _visible_camPosTolX && _visible_camPosTolX !== '' && parseFloat(_visible_camPosTolX) !== 0) txEl.value = _visible_camPosTolX;
            if (tyEl && _visible_camPosTolY && _visible_camPosTolY !== '' && parseFloat(_visible_camPosTolY) !== 0) tyEl.value = _visible_camPosTolY;
            if (tzEl && _visible_camPosTolZ && _visible_camPosTolZ !== '' && parseFloat(_visible_camPosTolZ) !== 0) tzEl.value = _visible_camPosTolZ;
            if ((txEl && (!txEl.value || parseFloat(txEl.value) === 0)) || (tyEl && (!tyEl.value || parseFloat(tyEl.value) === 0))) {
                const parts = (document.getElementById('camPosTol')?.value || '').split(/\s+/).map(v => parseFloat(v));
                if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
                    if (txEl) txEl.value = parts[0];
                    if (tyEl) tyEl.value = parts[1];
                } else {
                    if (txEl) txEl.value = 100;
                    if (tyEl) tyEl.value = 100;
                }
            }
        } catch (e) { /* ignore fallback errors */ }
        
        // Update projected points
        State.setProjectedPoints(result.points.map(p => ({
            x: p.x_proj,
            y: p.y_proj,
            desc: p.desc
        })));
        
        UI.showProjectedCheckbox.checked = true;
        drawFunc();
        
        // Update camera marker and FOV cone with optimized position
        updateCameraMarkerOnMapFunc();
        drawFOVConeFunc();
        
        // Pan to camera if it's outside current bounds (keep zoom level)
        if (State.cameraPosition) {
            const bounds = State.map.getBounds();
            if (!bounds.contains([State.cameraPosition.lat, State.cameraPosition.lon])) {
                State.map.panTo([State.cameraPosition.lat, State.cameraPosition.lon]);
            }
        }
        updateMapFunc();
        
        // Update inactive points positions based on optimized camera parameters
        await projectCurrentPointsFunc();
        
        // Auto-save after optimization
        autoSaveFunc();

        // Final delayed restore to ensure tolerances persist if any UI syncs run after optimization
        try {
            setTimeout(() => {
                try { console.debug('OPT: final delayed restore of tolerances', { posTolValue, angTolValue, focalTolValue }); } catch (e) {}
                const finalPos = posTolValue || document.getElementById('camPosTol')?.value || '100 100 100';
                const finalAng = angTolValue || document.getElementById('camAngTol')?.value || '';
                const finalFocal = focalTolValue || document.getElementById('camFocalTol')?.value || '';
                const posEl = document.getElementById('camPosTol'); if (posEl) posEl.value = finalPos;
                const angEl = document.getElementById('camAngTol'); if (angEl) angEl.value = finalAng;
                const focEl = document.getElementById('camFocalTol'); if (focEl) focEl.value = finalFocal;
                // Do NOT call setPositionTolerancesString(finalPos) to avoid changing user inputs.
                try { Camera.setAnglesTolerancesString(finalAng); } catch (e) { /* ignore */ }
                try { Camera.setCameraFocalString(document.getElementById('camFocal').value); } catch (e) { /* ignore */ }
            }, 150);
        } catch (e) { /* ignore scheduling errors */ }
        
        // Estimate position error in meters
        const posError = estimatePositionError(result.finalError, activePoints, result.camera, imageSize);
        const improvement = ((1 - result.finalError / result.initialError) * 100).toFixed(1);
        
        UI.statusMessage.textContent = `Optimization complete! Error: ${result.finalError.toFixed(2)} px | Position: ±${posError.x_err.toFixed(2)}m (X/Y) ±${posError.z_err.toFixed(2)}m (Z) | Improved ${improvement}%`;
        UI.statusMessage.className = 'success';
    } catch (error) {
        UI.statusMessage.textContent = `Error: ${error.message}`;
        UI.statusMessage.className = 'error';
        console.error(error);
    } finally {
        UI.optimizeBtn.disabled = false;
    }
}
