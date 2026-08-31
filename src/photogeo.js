/**
 * PhotoGeo main module - JavaScript/WebAssembly version
 * Runs entirely in the browser, no backend needed
 */

import { lambert93ToGeodetic, geodeticToLambert93 } from './geodesy.js';
import { projectPoint, calculateReprojectionError } from './projections.js';
import { optimizeCamera } from './optimizer.js';

/**
 * Parse PhotoGeo .txt file format
 * @param {string} content - File content
 * @returns {Object} Parsed data with points and camera parameters
 */
export function parsePhotoGeoFile(content) {
    const lines = content.split('\n');
    const points = [];
    const camera = {
        position: { x: 0, y: 0, z: 0 },
        angles: { azimuth: 0, tilt: 0, roll: 0 },
        sensorSize: [36, 24],
        focal: 50,
        distortion: 0,
        optimizable: {},
        tolerances: {}
    };
    
    let section = null;
    
    for (const line of lines) {
        const trimmed = line.trim();
        
        if (!trimmed || trimmed.startsWith('#')) continue;
        
        if (trimmed === 'Points') {
            section = 'points';
            continue;
        } else if (trimmed === 'Camera') {
            section = 'camera';
            continue;
        }
        
        if (section === 'points') {
            const parts = trimmed.split(/\s+/);
            if (parts.length >= 6) {
                points.push({
                    x_img: parseFloat(parts[0]),
                    y_img: parseFloat(parts[1]),
                    x_world: parseFloat(parts[2]),
                    y_world: parseFloat(parts[3]),
                    z_world: parseFloat(parts[4]),
                    desc: parts.slice(5).join(' ')
                });
            }
        } else if (section === 'camera') {
            const match = trimmed.match(/^([^:]+):\s*(.+)$/);
            if (match) {
                const key = match[1].trim();
                const value = match[2].trim();
                
                if (key === 'camera_position') {
                    const vals = value.split(/\s+/).map(v => {
                        const opt = v.endsWith('*');
                        return { val: parseFloat(v.replace('*', '')), opt };
                    });
                    camera.position = { x: vals[0].val, y: vals[1].val, z: vals[2].val };
                    // Track each position component separately
                    camera.optimizable.positionX = vals[0].opt;
                    camera.optimizable.positionY = vals[1].opt;
                    camera.optimizable.positionZ = vals[2].opt;
                } else if (key === 'camera_position_tolerances') {
                    const vals = value.split(/\s+/).map(v => parseFloat(v));
                    camera.tolerances.position = { x: vals[0], y: vals[1], z: vals[2] };
                } else if (key === 'camera_angles') {
                    const vals = value.split(/\s+/).map(v => {
                        const opt = v.endsWith('*');
                        return { val: parseFloat(v.replace('*', '')), opt };
                    });
                    camera.angles = {
                        azimuth: vals[0].val,
                        tilt: vals[1].val,
                        roll: vals[2].val
                    };
                    camera.optimizable.azimuth = vals[0].opt;
                    camera.optimizable.tilt = vals[1].opt;
                    camera.optimizable.roll = vals[2].opt;
                } else if (key === 'camera_angles_tolerance') {
                    const vals = value.split(/\s+/).map(v => parseFloat(v));
                    camera.tolerances.angles = { azimuth: vals[0], tilt: vals[1], roll: vals[2] };
                } else if (key === 'camera_sensor_size') {
                    const parts = value.split(/\s+/);
                    camera.optimizable.sensorWidth = parts[0].endsWith('*');
                    camera.optimizable.sensorHeight = parts.length > 1 && parts[1].endsWith('*');
                    camera.sensorSize = [
                        parseFloat(parts[0].replace('*', '')),
                        parseFloat(parts[1].replace('*', ''))
                    ];
                } else if (key === 'camera_sensor_size_tolerance') {
                    const vals = value.split(/\s+/).map(v => parseFloat(v));
                    camera.tolerances.sensor = vals;
                } else if (key === 'camera_focal') {
                    camera.optimizable.focal = value.endsWith('*');
                    camera.focal = parseFloat(value.replace('*', ''));
                } else if (key === 'camera_focal_tolerance') {
                    camera.tolerances.focal = parseFloat(value);
                    console.log('Parsed focal tolerance:', camera.tolerances.focal);
                } else if (key === 'camera_distortion') {
                    camera.optimizable.distortion = value.endsWith('*');
                    camera.distortion = parseFloat(value.replace('*', ''));
                } else if (key === 'camera_distortion_tolerance') {
                    camera.tolerances.distortion = parseFloat(value);
                }
            }
        }
    }
    
    return { points, camera };
}

/**
 * Main optimization function
 * @param {string} fileContent - Content of .txt file
 * @param {number[]} imageSize - [width, height] of image
 * @param {Object} options - Optimization options
 * @returns {Object} Optimization results
 */
export function optimizePhotoGeo(fileContent, imageSize, options = {}) {
    const data = parsePhotoGeoFile(fileContent);
    
    console.log(`Loaded ${data.points.length} points`);
    console.log('Initial camera:', data.camera);
    
    // DEBUG: Test projection of first point
    if (data.points.length > 0) {
        console.log('\n=== DEBUG: Testing first point projection ===');
        const testPoint = data.points[0];
        console.log('Point:', testPoint.desc, 'Observed at:', `(${testPoint.x_img}, ${testPoint.y_img})`);
        const projected = projectPoint(
            { x: testPoint.x_world, y: testPoint.y_world, z: testPoint.z_world },
            data.camera,
            imageSize,
            true  // debug flag
        );
        if (projected) {
            const dx = projected.x - testPoint.x_img;
            const dy = projected.y - testPoint.y_img;
            const error = Math.sqrt(dx * dx + dy * dy);
            console.log('Initial projection error for first point:', error.toFixed(2), 'pixels');
        }
        console.log('===========================================\n');
    }
    
    const initialError = calculateReprojectionError(data.points, data.camera, imageSize);
    console.log(`Initial reprojection error: ${initialError.toFixed(4)} pixels`);
    
    if (initialError > 500) {
        console.warn(`⚠️ Very large initial error (${initialError.toFixed(0)} pixels)!`);
        console.warn('Possible issues:');
        console.warn('  - Wrong sensor size (check if it matches your camera/image)');
        console.warn('  - Camera position far from actual location');
        console.warn('  - Camera angles (azimuth/tilt) incorrect');
        console.warn('  - Image may be cropped/scaled from original');
    }
    
    const result = optimizeCamera(data.points, data.camera, imageSize, {
        ...options,
        verbose: true
    });
    
    console.log(`Final reprojection error: ${result.error.toFixed(4)} pixels`);
    console.log('Optimized camera:', result.camera);
    
    // Project all points with optimized camera
    const projectedPoints = data.points.map(point => {
        const proj = projectPoint(
            { x: point.x_world, y: point.y_world, z: point.z_world },
            result.camera,
            imageSize
        );
        return {
            ...point,
            x_proj: proj ? proj.x : null,
            y_proj: proj ? proj.y : null
        };
    });
    
    return {
        camera: result.camera,
        points: projectedPoints,
        initialError,
        finalError: result.error,
        iterations: result.iterations
    };
}

/**
 * Generate output file content
 * @param {Object} result - Optimization result
 * @returns {string} File content in PhotoGeo format
 */
export function generateOutputFile(result) {
    let output = '# PhotoGeo Optimization Results\n';
    output += '# Coordinate System: Lambert 93 (EPSG:2154)\n\n';
    
    output += 'Points\n';
    for (const point of result.points) {
        if (point.x_proj !== null) {
            output += `${point.x_proj.toFixed(2)}\t${point.y_proj.toFixed(2)}\t`;
            output += `${Math.round(point.x_world)}\t${Math.round(point.y_world)}\t${Math.round(point.z_world)}\t`;
            output += `${point.desc}\n`;
        }
    }
    
    output += '\nCamera\n';
    const cam = result.camera;
    output += `camera_position: ${Math.round(cam.position.x)} ${Math.round(cam.position.y)} ${Math.round(cam.position.z)}\n`;
    output += `camera_angles: ${cam.angles.azimuth.toFixed(2)} ${cam.angles.tilt.toFixed(2)} ${cam.angles.roll.toFixed(2)}\n`;
    output += `camera_sensor_size: ${cam.sensorSize[0]} ${cam.sensorSize[1]}\n`;
    output += `camera_focal: ${cam.focal.toFixed(2)}\n`;
    
    output += `\n# Optimization Statistics\n`;
    output += `# Initial Error: ${result.initialError.toFixed(4)} pixels\n`;
    output += `# Final Error: ${result.finalError.toFixed(4)} pixels\n`;
    output += `# Improvement: ${((1 - result.finalError / result.initialError) * 100).toFixed(1)}%\n`;
    
    return output;
}
