/**
 * Camera projection functions
 */

import { createRotationMatrix, matvec } from './rotations.js';

/**
 * Project 3D world point to 2D image coordinates
 * @param {Object} worldPoint - {x, y, z} in Lambert 93
 * @param {Object} camera - Camera parameters
 * @param {number[]} imageSize - [width, height] in pixels
 * @returns {Object|null} {x, y} in image pixels, or null if behind camera
 */
export function projectPoint(worldPoint, camera, imageSize, debug = false) {
    // 1. Transform to camera space
    const cameraPoint = worldToCameraSpace(worldPoint, camera);
    
    if (debug) {
        console.log('  World point:', worldPoint);
        console.log('  Camera space:', cameraPoint);
    }
    
    // 2. Project to sensor plane (mm)
    const sensorPoint = cameraToSensorSpace(cameraPoint, camera.focal);
    
    // 3. Check if projection failed (behind camera)
    if (!sensorPoint) {
        if (debug) console.log('  Behind camera!');
        return null;
    }
    
    if (debug) {
        console.log('  Sensor (mm) before distortion:', sensorPoint);
    }
    
    // 4. Apply radial distortion if present
    let distortedPoint = sensorPoint;
    if (camera.distortion && camera.distortion !== 0) {
        distortedPoint = applyRadialDistortion(sensorPoint, camera.distortion, camera.sensorSize);
        if (debug) {
            console.log('  Sensor (mm) after distortion:', distortedPoint);
            console.log('  Distortion coefficient:', camera.distortion);
        }
    }
    
    // 5. Transform to image coordinates (pixels)
    const imagePoint = sensorToImageSpace(distortedPoint, camera.sensorSize, imageSize);
    
    if (debug) {
        console.log('  Image (pixels):', imagePoint);
    }
    
    return imagePoint;
}

/**
 * Transform world coordinates to camera space
 * @param {Object} worldPoint - {x, y, z}
 * @param {Object} camera - {position: {x,y,z}, angles: {azimuth, tilt, roll}}
 * @returns {number[]} [x, y, z] in camera space
 */
function worldToCameraSpace(worldPoint, camera) {
    // Translate to camera origin
    const translated = [
        worldPoint.x - camera.position.x,
        worldPoint.y - camera.position.y,
        worldPoint.z - camera.position.z
    ];
    
    // Rotate to camera orientation.
    // The camera model uses +X as forward, +Y as left, +Z as up, so we use the
    // direct rotation matrix instead of the inverse transpose.
    const R = createRotationMatrix(
        camera.angles.azimuth,
        camera.angles.tilt,
        camera.angles.roll
    );
    try { console.debug('DEBUG worldToCameraSpace -> angles used:', camera.angles, 'rotation matrix R:', R); } catch(e){}
    
    return matvec(R, translated);
}

/**
 * Transpose a 3x3 matrix
 */
function transpose(m) {
    return [
        [m[0][0], m[1][0], m[2][0]],
        [m[0][1], m[1][1], m[2][1]],
        [m[0][2], m[1][2], m[2][2]]
    ];
}

/**
 * Project camera space to sensor plane using pinhole camera model
 * @param {number[]} cameraPoint - [x, y, z] in camera space
 * @param {number} focal - Focal length in mm
 * @returns {number[]} [x, y] on sensor in mm
 */
function cameraToSensorSpace(cameraPoint, focal) {
    const [x, y, z] = cameraPoint;
    
    // Camera axes: X=forward, Y=left, Z=up.
    // Reject points too close to the camera plane or behind the camera.
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    if (x <= 1e-6) return null;
    
    // Pinhole projection onto sensor.
    // Camera-local Y is positive to the left, so a point on the right side of the frame
    // must produce a negative sensor x coordinate before conversion to image pixels.
    const sensorX = -focal * y / x;
    const sensorY = focal * z / x;
    
    if (!Number.isFinite(sensorX) || !Number.isFinite(sensorY)) return null;
    return [sensorX, sensorY];
}

/**
 * Apply radial distortion to sensor coordinates
 * @param {number[]} sensorPoint - [x, y] in mm (undistorted)
 * @param {number} k - Radial distortion coefficient
 * @param {number[]} sensorSize - [width, height] in mm
 * @returns {number[]} [x, y] in mm (distorted)
 */
function applyRadialDistortion(sensorPoint, k, sensorSize) {
    const [x, y] = sensorPoint;
    
    // Normalize coordinates to sensor size for distortion calculation
    const maxDim = Math.max(sensorSize[0], sensorSize[1]);
    const xn = x / maxDim;
    const yn = y / maxDim;
    
    // Calculate radial distance from center
    const r2 = xn * xn + yn * yn;
    
    // Apply radial distortion: r' = r * (1 + k * r^2)
    const distortionFactor = 1 + k * r2;
    
    // Apply distortion
    const xd = x * distortionFactor;
    const yd = y * distortionFactor;
    
    return [xd, yd];
}

/**
 * Transform sensor coordinates to image pixel coordinates
 * @param {number[]} sensorPoint - [x, y] in mm
 * @param {number[]} sensorSize - [width, height] in mm
 * @param {number[]} imageSize - [width, height] in pixels
 * @returns {Object} {x, y} in pixels
 */
function sensorToImageSpace(sensorPoint, sensorSize, imageSize) {
    const [sensorX, sensorY] = sensorPoint;
    const [sensorW, sensorH] = sensorSize;
    const [imageW, imageH] = imageSize;

    if (!Number.isFinite(sensorX) || !Number.isFinite(sensorY)) {
        return { x: NaN, y: NaN };
    }
    if (!Number.isFinite(sensorW) || sensorW <= 0 || !Number.isFinite(sensorH) || sensorH <= 0) {
        return { x: NaN, y: NaN };
    }
    
    // Convert mm to normalized coordinates (-0.5 to 0.5)
    const normX = sensorX / sensorW;
    const normY = sensorY / sensorH;
    
    // Convert to pixel coordinates (origin at top-left)
    const pixelX = imageW * (0.5 + normX);
    const pixelY = imageH * (0.5 - normY); // Y is inverted
    
    if (!Number.isFinite(pixelX) || !Number.isFinite(pixelY)) {
        return { x: NaN, y: NaN };
    }
    return { x: pixelX, y: pixelY };
}

/**
 * Calculate reprojection error between observed and projected points
 * @param {Array<Object>} points - Array of {x_img, y_img, x_world, y_world, z_world}
 * @param {Object} camera - Camera parameters
 * @param {number[]} imageSize - [width, height]
 * @returns {number} RMS reprojection error in pixels
 */
export function calculateReprojectionError(points, camera, imageSize) {
    let sumSquaredError = 0;
    let count = 0;
    
    for (const point of points) {
        const projected = projectPoint(
            { x: point.x_world, y: point.y_world, z: point.z_world },
            camera,
            imageSize
        );
        
        if (projected) {
            const dx = projected.x - point.x_img;
            const dy = projected.y - point.y_img;
            sumSquaredError += dx * dx + dy * dy;
            count++;
        }
    }
    
    return count > 0 ? Math.sqrt(sumSquaredError / count) : Infinity;
}
