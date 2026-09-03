/**
 * Rotation matrices and transformations
 */

/**
 * Create rotation matrix around Z axis (azimuth)
 * @param {number} angle - Angle in radians
 * @returns {Array<Array<number>>} 3x3 rotation matrix
 */
export function rotationZ(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
        [c, -s, 0],
        [s,  c, 0],
        [0,  0, 1]
    ];
}

/**
 * Create rotation matrix around Y axis (tilt)
 * @param {number} angle - Angle in radians
 * @returns {Array<Array<number>>} 3x3 rotation matrix
 */
export function rotationY(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
        [ c, 0, -s],
        [ 0, 1,  0],
        [ s, 0,  c]
    ];
}

/**
 * Create rotation matrix around X axis (roll)
 * @param {number} angle - Angle in radians
 * @returns {Array<Array<number>>} 3x3 rotation matrix
 */
export function rotationX(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
        [1,  0,  0],
        [0,  c, -s],
        [0,  s,  c]
    ];
}

/**
 * Create combined rotation matrix from azimuth, tilt, and roll
 * @param {number} azimuth - Azimuth angle in degrees (geographic convention)
 * @param {number} tilt - Tilt angle in degrees
 * @param {number} roll - Roll angle in degrees
 * @returns {Array<Array<number>>} 3x3 rotation matrix
 */
export function createRotationMatrix(azimuth, tilt, roll) {
    // Geographic azimuth convention: 0° = North, 90° = East.
    // The camera model expects world-to-camera rotation where forward is +X,
    // left is +Y and up is +Z. A positive tilt means the camera is pitched up,
    // so the pitch sign is opposite the raw rotation matrix convention.
    // For a point directly north of the camera, the local X axis should be positive,
    // which corresponds to rotating by -90° in standard mathematical coordinates.
    const azRad = (azimuth - 90.0) * Math.PI / 180;
    const tiltRad = -tilt * Math.PI / 180;
    const rollRad = -roll * Math.PI / 180;
    
    const Rz = rotationZ(azRad);
    const Ry = rotationY(tiltRad);
    const Rx = rotationX(rollRad);
    
    // Combined rotation: R = Rz * Ry * Rx
    return matmul(matmul(Rz, Ry), Rx);
}

/**
 * Multiply two 3x3 matrices
 * @param {Array<Array<number>>} A
 * @param {Array<Array<number>>} B
 * @returns {Array<Array<number>>}
 */
export function matmul(A, B) {
    const result = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            for (let k = 0; k < 3; k++) {
                result[i][j] += A[i][k] * B[k][j];
            }
        }
    }
    return result;
}

/**
 * Multiply 3x3 matrix by 3D vector
 * @param {Array<Array<number>>} M - 3x3 matrix
 * @param {Array<number>} v - 3D vector
 * @returns {Array<number>} Transformed vector
 */
export function matvec(M, v) {
    return [
        M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
        M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
        M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]
    ];
}
