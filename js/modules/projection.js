/**
 * Point Projection
 * Functions for projecting 3D world points to 2D image coordinates
 */

import * as State from './state.js';
import { optimizePhotoGeo } from '../../src/photogeo.js';

// Project all added points using current camera parameters
export async function projectCurrentPoints(generateTxtFileFunc, drawFunc) {
    if (!State.currentImage || State.addedPoints.length === 0) {
        State.setProjectedPoints([]);
        return;
    }
    
    try {
        const camera = {
            position: document.getElementById('camPos').value,
            angles: document.getElementById('camAng').value,
            sensor_size: document.getElementById('camSensor').value,
            focal: document.getElementById('camFocal').value
        };
        
        const txtContent = generateTxtFileFunc({ points: State.addedPoints, camera });
        const imageSize = [State.currentImage.width, State.currentImage.height];
        
        // Use photogeo to project points
        const result = await optimizePhotoGeo(txtContent, imageSize, {
            maxIterations: 0  // Just project, don't optimize
        });
        
        State.setProjectedPoints(result.points.map(p => ({
            x: p.x_proj,
            y: p.y_proj,
            desc: p.desc
        })));
        
        // Update x_img and y_img for inactive points based on projection
        result.points.forEach((projPoint, idx) => {
            if (State.addedPoints[idx] && State.addedPoints[idx].inactive) {
                State.addedPoints[idx].x_img = projPoint.x_proj;
                State.addedPoints[idx].y_img = projPoint.y_proj;
            }
        });
        
        // Redraw to update inactive point positions
        drawFunc();
    } catch (error) {
        console.error('Projection error:', error);
    }
}

// Project a single point using current camera parameters
export async function projectSinglePoint(point, generateTxtFileFunc) {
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
    const txtContent = generateTxtFileFunc({ points: [tempPoint], camera });
    const imageSize = State.currentImage ? [State.currentImage.width, State.currentImage.height] : [1000, 1000];
    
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

// Estimate camera angles based on camera position and added points
export function estimateCameraAngles(cameraPos) {
    const camParts = cameraPos.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (camParts.length !== 3) return null;

    const [cx, cy, cz] = camParts;

    // Build point list: prefer selected/added points; if none, fall back to database points
    let pointsToUse = [];
    if (State.addedPoints && State.addedPoints.length > 0) {
        pointsToUse = State.addedPoints.map(p => ({ x: p.x_world, y: p.y_world, z: p.z_world }));
    } else if (State.pointsDatabase) {
        pointsToUse = Object.values(State.pointsDatabase).map(p => ({ x: p.x, y: p.y, z: p.z }));
    }

    if (!pointsToUse || pointsToUse.length === 0) return null;

    // Calculate centroid of chosen points with valid world coordinates
    let sumX = 0, sumY = 0, sumZ = 0, count = 0;
    for (const p of pointsToUse) {
        if (p && p.x != null && p.y != null && p.z != null && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            sumX += p.x;
            sumY += p.y;
            sumZ += (p.z != null ? p.z : 0);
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
