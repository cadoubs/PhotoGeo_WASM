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
            position_tolerances: document.getElementById('camPosTol').value,
            angles: document.getElementById('camAng').value,
            angles_tolerance: document.getElementById('camAngTol').value,
            sensor_size: document.getElementById('camSensor').value,
            focal: document.getElementById('camFocal').value,
            focal_tolerance: document.getElementById('camFocalTol').value,
            distortion: document.getElementById('camDist').value
        };
        console.log('[projectCurrentPoints] camAng:', camera.angles);
        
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
export function estimateCameraAngles(cameraPos, imageSize = null) {
    const camParts = cameraPos.split(/\s+/).map(v => parseFloat(v.replace('*', '')));
    if (camParts.length !== 3) return null;

    const [cx, cy, cz] = camParts;

    // Build point list: prefer selected/added points; if none, fall back to database points.
    let pointsToUse = [];
    if (State.addedPoints && State.addedPoints.length > 0) {
        pointsToUse = State.addedPoints.map(p => ({
            x: p.x_world,
            y: p.y_world,
            z: p.z_world,
            x_img: p.x_img,
            y_img: p.y_img
        }));
    } else if (State.pointsDatabase) {
        pointsToUse = Object.values(State.pointsDatabase).map(p => ({ x: p.x, y: p.y, z: p.z }));
    }

    if (!pointsToUse || pointsToUse.length === 0) return null;

    let sumX = 0, sumY = 0, sumZ = 0, count = 0;
    let sumImgX = 0, sumImgY = 0, countImg = 0;
    for (const p of pointsToUse) {
        if (p && p.x != null && p.y != null && p.z != null && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) {
            sumX += p.x;
            sumY += p.y;
            sumZ += (p.z != null ? p.z : 0);
            count++;
        }
        if (p && p.x_img != null && p.y_img != null && Number.isFinite(p.x_img) && Number.isFinite(p.y_img)) {
            sumImgX += p.x_img;
            sumImgY += p.y_img;
            countImg++;
        }
    }

    if (count === 0) return null;

    const avgX = sumX / count;
    const avgY = sumY / count;
    const avgZ = sumZ / count;
    const imgW = Number.isFinite(imageSize?.[0]) ? imageSize[0] : 2000;
    const imgH = Number.isFinite(imageSize?.[1]) ? imageSize[1] : 1500;
    const avgImgX = countImg > 0 ? sumImgX / countImg : imgW / 2;
    const avgImgY = countImg > 0 ? sumImgY / countImg : imgH / 2;
    const imgCenterX = imgW / 2;
    const imgCenterY = imgH / 2;
    const screenOffsetX = avgImgX - imgCenterX;
    const screenOffsetY = avgImgY - imgCenterY;

    const dxBase = avgX - cx;
    const dyBase = avgY - cy;
    const dzBase = avgZ - cz;
    const baseDist = Math.hypot(dxBase, dyBase, dzBase) || 1;
    const targetX = avgX + (screenOffsetX / Math.max(imgW, 1)) * baseDist * 1.5;
    const targetY = avgY - (screenOffsetY / Math.max(imgH, 1)) * baseDist * 1.5;
    const targetZ = avgZ;

    const dx = targetX - cx;
    const dy = targetY - cy;
    const dz = targetZ - cz;
    const dist2d = Math.sqrt(dx * dx + dy * dy);

    let azimuth = Math.atan2(dx, dy) * 180 / Math.PI;
    azimuth = ((azimuth + 540) % 360) - 180;
    const tilt = Math.atan2(dz, dist2d || 1e-4) * 180 / Math.PI;

    return {
        azimuth: azimuth.toFixed(1),
        tilt: tilt.toFixed(1),
        roll: '0'
    };
}
