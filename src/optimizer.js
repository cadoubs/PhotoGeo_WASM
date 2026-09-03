/**
 * Levenberg-Marquardt optimizer for camera parameter optimization
 */

import { calculateReprojectionError, projectPoint } from './projections.js';

/**
 * Optimize camera parameters to minimize reprojection error
 * @param {Array<Object>} points - Observed points
 * @param {Object} initialCamera - Initial camera parameters
 * @param {number[]} imageSize - Image dimensions
 * @param {Object} options - Optimization options
 * @returns {Object} {camera, error, iterations}
 */
export function calculateOptimizationCost(points, camera, imageSize) {
    const reprojectionError = calculateReprojectionError(points, camera, imageSize);
    let behindCameraCount = 0;

    for (const point of points) {
        const projected = projectPoint(
            { x: point.x_world, y: point.y_world, z: point.z_world },
            camera,
            imageSize
        );

        if (!projected) {
            behindCameraCount++;
        }
    }

    if (behindCameraCount > 0) {
        const barrierPenalty = 1e6 * behindCameraCount;
        return Number.isFinite(reprojectionError) ? reprojectionError + barrierPenalty : barrierPenalty;
    }

    return reprojectionError;
}

export function optimizeCamera(points, initialCamera, imageSize, options = {}) {
    const {
        maxIterations = 100,
        tolerance = 1e-6,
        lambda = 0.01,
        verbose = false
    } = options;
    
    let camera = JSON.parse(JSON.stringify(initialCamera)); // Deep copy
    
    // Calculate initial error to adapt lambda
    let initialError = calculateOptimizationCost(points, camera, imageSize);
    
    // Adaptive lambda: start higher if initial error is large (helps convergence from bad initial values)
    let lambda_current = initialError > 200 ? lambda * 10 : (initialError > 100 ? lambda * 5 : lambda);
    
    // Adaptive max iterations: allow more iterations for difficult cases
    const actualMaxIterations = initialError > 200 ? maxIterations * 2 : maxIterations;
    
    if (verbose && initialError > 100) {
        console.log(`Large initial error (${initialError.toFixed(1)} px), using adaptive lambda: ${lambda_current.toFixed(4)}, max iterations: ${actualMaxIterations}`);
    }
    
    // Store initial values and tolerances for bounds
    const initialValues = {
        position: { ...initialCamera.position },
        angles: { ...initialCamera.angles },
        sensorSize: [...initialCamera.sensorSize],
        focal: initialCamera.focal
    };
    const tolerances = initialCamera.tolerances || {};
    
    // Extract parameters to optimize (marked with asterisk in original)
    const paramIndices = buildParameterMapping(initialCamera);
    let params = extractParameters(camera, paramIndices);
    
    let bestError = initialError;
    
    if (verbose) {
        console.log(`Initial error: ${bestError.toFixed(4)} pixels`);
        console.log(`Optimizing ${paramIndices.length} parameters:`, paramIndices.map(p => `${p.type}[${p.name}]`).join(', '));
        console.log(`Initial values:`, params);
        console.log(`Tolerances:`, tolerances);
        
        // Log focal bounds
        if (camera.optimizable?.focal && initialCamera.focal) {
            const focalMin = tolerances.focal ? Math.max(5, initialCamera.focal - tolerances.focal) : 5;
            const focalMax = tolerances.focal ? Math.min(300, initialCamera.focal + tolerances.focal) : 300;
            console.log(`Focal bounds: ${focalMin.toFixed(1)}mm to ${focalMax.toFixed(1)}mm`);
        }
    }
    
    for (let iter = 0; iter < actualMaxIterations; iter++) {
        // Calculate Jacobian matrix
        const J = calculateJacobian(points, camera, imageSize, paramIndices, params);
        
        // Calculate residuals
        const residuals = calculateResiduals(points, camera, imageSize);
        
        // Levenberg-Marquardt step
        const JtJ = multiplyTranspose(J, J);
        const Jtr = multiplyTransposeVector(J, residuals);
        
        // Add damping (λI)
        for (let i = 0; i < JtJ.length; i++) {
            JtJ[i][i] += lambda_current;
        }
        
        // Solve for parameter update
        const delta = solveLinearSystem(JtJ, Jtr);
        
        // Update parameters
        const newParams = params.map((p, i) => p + delta[i]);
        let newCamera = applyParameters(camera, paramIndices, newParams, imageSize);
        
        // Apply bounds based on tolerances to prevent divergence
        newCamera = applyParameterBounds(newCamera, initialValues, tolerances, verbose);
        
        // Calculate new error
        const newError = calculateOptimizationCost(points, newCamera, imageSize);
        
        if (newError < bestError) {
            // Accept step
            params = newParams;
            camera = newCamera;
            const improvement = bestError - newError;
            bestError = newError;
            
            // Adaptive damping reduction: decrease faster when improving well
            if (improvement > 10) {
                lambda_current *= 0.3; // Fast decrease for large improvements
            } else if (improvement > 1) {
                lambda_current *= 0.5; // Normal decrease
            } else {
                lambda_current *= 0.7; // Slow decrease for small improvements
            }
            
            if (verbose && (iter % 10 === 0 || iter < 3)) {
                console.log(`Iteration ${iter}: error = ${bestError.toFixed(4)} px, improvement = ${improvement.toFixed(4)} px, lambda = ${lambda_current.toFixed(6)}`);
            }
            
            if (improvement < tolerance) {
                if (verbose) {
                    console.log(`Converged at iteration ${iter}`);
                }
                break;
            }
        } else {
            // Reject step, increase damping more aggressively
            lambda_current *= 3.0;
            
            // If lambda gets too large, we're stuck - try random perturbation
            if (lambda_current > 1000 && iter > 20) {
                if (verbose) {
                    console.log(`Lambda too large (${lambda_current.toFixed(1)}), resetting to ${lambda * 10}`);
                }
                lambda_current = lambda * 10;
            }
        }
    }
    
    return {
        camera,
        error: bestError,
        iterations: maxIterations
    };
}

/**
 * Build mapping of which parameters to optimize
 */
function buildParameterMapping(camera) {
    const map = [];
    
    // Position parameters (check each component individually)
    if (camera.optimizable?.positionX) {
        map.push({ type: 'position', index: 0, name: 'x' });
    }
    if (camera.optimizable?.positionY) {
        map.push({ type: 'position', index: 1, name: 'y' });
    }
    if (camera.optimizable?.positionZ) {
        map.push({ type: 'position', index: 2, name: 'z' });
    }
    
    // Angle parameters
    if (camera.optimizable?.azimuth) {
        map.push({ type: 'angles', index: 0, name: 'azimuth' });
    }
    if (camera.optimizable?.tilt) {
        map.push({ type: 'angles', index: 1, name: 'tilt' });
    }
    if (camera.optimizable?.roll) {
        map.push({ type: 'angles', index: 2, name: 'roll' });
    }
    
    // Sensor size
    if (camera.optimizable?.sensorWidth) {
        map.push({ type: 'sensor', index: 0, name: 'width' });
    }
    if (camera.optimizable?.sensorHeight) {
        map.push({ type: 'sensor', index: 1, name: 'height' });
    }
    
    // Focal length
    if (camera.optimizable?.focal) {
        map.push({ type: 'focal', index: 0, name: 'focal' });
    }
    
    // Distortion
    if (camera.optimizable?.distortion) {
        map.push({ type: 'distortion', index: 0, name: 'distortion' });
    }
    
    return map;
}

function extractParameters(camera, paramIndices) {
    return paramIndices.map(p => {
        if (p.type === 'position') {
            return [camera.position.x, camera.position.y, camera.position.z][p.index];
        } else if (p.type === 'angles') {
            return [camera.angles.azimuth, camera.angles.tilt, camera.angles.roll][p.index];
        } else if (p.type === 'sensor') {
            return camera.sensorSize[p.index];
        } else if (p.type === 'focal') {
            return camera.focal;
        } else if (p.type === 'distortion') {
            return camera.distortion || 0;
        }
    });
}

/**
 * Apply optimized parameters back to camera
 * Only updates the parameters that were marked as optimizable
 */
function applyParameters(camera, paramIndices, params, imageSize) {
    const newCamera = JSON.parse(JSON.stringify(camera));
    
    paramIndices.forEach((p, i) => {
        if (p.type === 'position') {
            const keys = ['x', 'y', 'z'];
            newCamera.position[keys[p.index]] = params[i];
        } else if (p.type === 'angles') {
            const keys = ['azimuth', 'tilt', 'roll'];
            newCamera.angles[keys[p.index]] = params[i];
        } else if (p.type === 'sensor') {
            newCamera.sensorSize[p.index] = params[i];
        } else if (p.type === 'focal') {
            newCamera.focal = params[i];
        } else if (p.type === 'distortion') {
            newCamera.distortion = params[i];
        }
    });
    
    // Note: We do NOT adjust non-starred sensor dimensions
    // Each parameter is optimized independently as marked with asterisks
    
    return newCamera;
}

function calculateJacobian(points, camera, imageSize, paramIndices, params) {
    const epsilon = 1e-5;
    const J = [];
    
    if (!paramIndices || paramIndices.length === 0) {
        console.warn('No parameters to optimize');
        return [];
    }
    
    for (const point of points) {
        const projected = projectPoint(
            { x: point.x_world, y: point.y_world, z: point.z_world },
            camera,
            imageSize
        );
        
        if (!projected) continue;
        
        const rowX = [];
        const rowY = [];
        
        for (let i = 0; i < params.length; i++) {
            const paramsPlus = [...params];
            paramsPlus[i] += epsilon;
            const cameraPlus = applyParameters(camera, paramIndices, paramsPlus);
            const projectedPlus = projectPoint(
                { x: point.x_world, y: point.y_world, z: point.z_world },
                cameraPlus,
                imageSize
            );
            
            if (projectedPlus) {
                rowX.push((projectedPlus.x - projected.x) / epsilon);
                rowY.push((projectedPlus.y - projected.y) / epsilon);
            } else {
                rowX.push(0);
                rowY.push(0);
            }
        }
        
        J.push(rowX);
        J.push(rowY);
    }
    
    return J;
}

function calculateResiduals(points, camera, imageSize) {
    const residuals = [];
    
    for (const point of points) {
        const projected = projectPoint(
            { x: point.x_world, y: point.y_world, z: point.z_world },
            camera,
            imageSize
        );
        
        if (projected) {
            residuals.push(point.x_img - projected.x);
            residuals.push(point.y_img - projected.y);
        }
    }
    
    return residuals;
}

/**
 * Apply parameter bounds based on tolerances to prevent divergence
 */
function applyParameterBounds(camera, initialValues, tolerances, verbose = false) {
    const bounded = JSON.parse(JSON.stringify(camera));
    
    // Apply position bounds if tolerances specified
    if (tolerances.position) {
        if (initialValues.position && tolerances.position.x) {
            bounded.position.x = Math.max(
                initialValues.position.x - tolerances.position.x,
                Math.min(initialValues.position.x + tolerances.position.x, bounded.position.x)
            );
        }
        if (initialValues.position && tolerances.position.y) {
            bounded.position.y = Math.max(
                initialValues.position.y - tolerances.position.y,
                Math.min(initialValues.position.y + tolerances.position.y, bounded.position.y)
            );
        }
        if (initialValues.position && tolerances.position.z) {
            bounded.position.z = Math.max(
                initialValues.position.z - tolerances.position.z,
                Math.min(initialValues.position.z + tolerances.position.z, bounded.position.z)
            );
        }
    }
    
    // Apply angle bounds if tolerances specified
    if (bounded.angles) {
        if (tolerances.angles?.azimuth) {
            const azimuthMin = initialValues.angles.azimuth - tolerances.angles.azimuth;
            const azimuthMax = initialValues.angles.azimuth + tolerances.angles.azimuth;
            bounded.angles.azimuth = Math.max(azimuthMin, Math.min(azimuthMax, bounded.angles.azimuth));
        } else {
            // Default: normalize azimuth to -180 to 180
            bounded.angles.azimuth = normalizeAngle(bounded.angles.azimuth, -180, 180);
        }
        
        if (tolerances.angles?.tilt) {
            const tiltMin = Math.max(-90, initialValues.angles.tilt - tolerances.angles.tilt);
            const tiltMax = Math.min(90, initialValues.angles.tilt + tolerances.angles.tilt);
            bounded.angles.tilt = Math.max(tiltMin, Math.min(tiltMax, bounded.angles.tilt));
        } else {
            // Default: tilt -90 to 90
            bounded.angles.tilt = Math.max(-90, Math.min(90, bounded.angles.tilt));
        }
        
        if (tolerances.angles?.roll) {
            const rollMin = initialValues.angles.roll - tolerances.angles.roll;
            const rollMax = initialValues.angles.roll + tolerances.angles.roll;
            bounded.angles.roll = Math.max(rollMin, Math.min(rollMax, bounded.angles.roll));
        } else {
            // Default: normalize roll to -180 to 180
            bounded.angles.roll = normalizeAngle(bounded.angles.roll, -180, 180);
        }
    }
    
    // Sensor size: must be positive and within reasonable range (5-300mm for virtual sensors)
    if (bounded.sensorSize) {
        for (let i = 0; i < 2; i++) {
            if (tolerances.sensor && initialValues.sensorSize) {
                const minSize = Math.max(5, initialValues.sensorSize[i] - (tolerances.sensor[i] || 50));
                const maxSize = Math.min(300, initialValues.sensorSize[i] + (tolerances.sensor[i] || 50));
                bounded.sensorSize[i] = Math.max(minSize, Math.min(maxSize, bounded.sensorSize[i]));
            } else {
                // Default bounds: 5mm to 300mm (allows virtual/composite sensors)
                bounded.sensorSize[i] = Math.max(5, Math.min(300, bounded.sensorSize[i]));
            }
        }
    }
    
    // Focal length: must be positive and within reasonable camera lens range
    if (bounded.focal) {
        if (tolerances.focal && initialValues.focal) {
            // Use tolerance if specified
            const focalMin = Math.max(5, initialValues.focal - tolerances.focal);
            const focalMax = Math.min(300, initialValues.focal + tolerances.focal);
            const originalFocal = bounded.focal;
            bounded.focal = Math.max(focalMin, Math.min(focalMax, bounded.focal));
            
            if (verbose && originalFocal !== bounded.focal) {
                console.log(`Focal clamped: ${originalFocal.toFixed(2)} → ${bounded.focal.toFixed(2)} (bounds: ${focalMin.toFixed(2)}-${focalMax.toFixed(2)})`);
            }
        } else {
            // Default bounds: 5mm to 300mm (realistic camera lens range)
            const originalFocal = bounded.focal;
            bounded.focal = Math.max(5, Math.min(300, bounded.focal));
            
            if (verbose && originalFocal !== bounded.focal) {
                console.log(`Focal clamped (no tolerance): ${originalFocal.toFixed(2)} → ${bounded.focal.toFixed(2)} (bounds: 5-300)`);
            }
        }
    }
    
    // Distortion: typically small values around 0
    if (bounded.distortion !== undefined) {
        if (tolerances.distortion && initialValues.distortion !== undefined) {
            const distMin = initialValues.distortion - tolerances.distortion;
            const distMax = initialValues.distortion + tolerances.distortion;
            bounded.distortion = Math.max(distMin, Math.min(distMax, bounded.distortion));
        } else {
            // Default bounds: -1 to 1 (covers typical distortion coefficients)
            bounded.distortion = Math.max(-1, Math.min(1, bounded.distortion));
        }
    }
    
    return bounded;
}

/**
 * Normalize angle to specified range
 */
function normalizeAngle(angle, min, max) {
    const range = max - min;
    while (angle > max) angle -= range;
    while (angle < min) angle += range;
    return angle;
}

function multiplyTranspose(A, B) {
    if (!A || A.length === 0 || !A[0]) {
        return [];
    }
    
    const rows = A[0].length;
    const result = Array(rows).fill(0).map(() => Array(rows).fill(0));
    
    for (let i = 0; i < rows; i++) {
        for (let j = 0; j < rows; j++) {
            for (let k = 0; k < A.length; k++) {
                result[i][j] += A[k][i] * B[k][j];
            }
        }
    }
    
    return result;
}

function multiplyTransposeVector(A, v) {
    const result = Array(A[0].length).fill(0);
    
    for (let i = 0; i < A[0].length; i++) {
        for (let k = 0; k < A.length; k++) {
            result[i] += A[k][i] * v[k];
        }
    }
    
    return result;
}

function solveLinearSystem(A, b) {
    // Simple Gaussian elimination (for small systems)
    const n = A.length;
    const Ab = A.map((row, i) => [...row, b[i]]);
    
    // Forward elimination
    for (let i = 0; i < n; i++) {
        // Partial pivoting
        let maxRow = i;
        for (let k = i + 1; k < n; k++) {
            if (Math.abs(Ab[k][i]) > Math.abs(Ab[maxRow][i])) {
                maxRow = k;
            }
        }
        [Ab[i], Ab[maxRow]] = [Ab[maxRow], Ab[i]];
        
        // Eliminate column
        for (let k = i + 1; k < n; k++) {
            const factor = Ab[k][i] / Ab[i][i];
            for (let j = i; j <= n; j++) {
                Ab[k][j] -= factor * Ab[i][j];
            }
        }
    }
    
    // Back substitution
    const x = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
        x[i] = Ab[i][n];
        for (let j = i + 1; j < n; j++) {
            x[i] -= Ab[i][j] * x[j];
        }
        x[i] /= Ab[i][i];
    }
    
    return x;
}
