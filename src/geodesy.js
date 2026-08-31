/**
 * Geodesy functions for coordinate transformations
 * Lambert 93 (EPSG:2154) <-> WGS84 conversion
 */

// GRS80 Ellipsoid parameters
const GRS80_A = 6378137.0;
const GRS80_F = 1.0 / 298.257222101;
const GRS80_B = GRS80_A * (1.0 - GRS80_F);
const GRS80_E2 = 2.0 * GRS80_F - GRS80_F * GRS80_F;
const GRS80_E = Math.sqrt(GRS80_E2);

// Lambert 93 (EPSG:2154) parameters
const L93_LON0 = 3.0 * Math.PI / 180;  // Central meridian
const L93_LAT0 = 46.5 * Math.PI / 180; // Reference latitude
const L93_LAT1 = 44.0 * Math.PI / 180; // First standard parallel
const L93_LAT2 = 49.0 * Math.PI / 180; // Second standard parallel
const L93_X0 = 700000.0;               // False easting
const L93_Y0 = 6600000.0;              // False northing

/**
 * Calculate isometric latitude
 */
function latitudeIsometrique(phi) {
    return Math.log(Math.tan(Math.PI / 4 + phi / 2) * 
           Math.pow((1 - GRS80_E * Math.sin(phi)) / (1 + GRS80_E * Math.sin(phi)), GRS80_E / 2));
}

/**
 * Convert Lambert 93 coordinates to WGS84 geodetic coordinates
 * @param {number} x - Lambert 93 easting (meters)
 * @param {number} y - Lambert 93 northing (meters)
 * @param {number} z - Height (meters)
 * @returns {Object} {lat, lon, alt} in degrees and meters
 */
export function lambert93ToGeodetic(x, y, z) {
    // Calculate projection constant n
    const n = 0.5 * (Math.sin(L93_LAT1) + Math.sin(L93_LAT2));
    
    // Calculate projection constant c
    const N1 = GRS80_A / Math.sqrt(1 - GRS80_E2 * Math.sin(L93_LAT1) * Math.sin(L93_LAT1));
    const c = N1 * Math.cos(L93_LAT1) / n * Math.exp(n * latitudeIsometrique(L93_LAT1));
    
    // Calculate pole coordinates
    const Xs = L93_X0;
    const Ys = L93_Y0 + c * Math.exp(-n * latitudeIsometrique(L93_LAT0));
    
    // Inverse projection
    const R = Math.sqrt((x - Xs) * (x - Xs) + (y - Ys) * (y - Ys));
    const gamma = Math.atan2(x - Xs, Ys - y);
    
    const lonRad = L93_LON0 + gamma / n;
    const latIso = -1 / n * Math.log(R / c);
    
    // Solve for latitude from isometric latitude (iterative)
    let phi = 2 * Math.atan(Math.exp(latIso)) - Math.PI / 2;
    for (let i = 0; i < 5; i++) {
        phi = 2 * Math.atan(
            Math.pow((1 + GRS80_E * Math.sin(phi)) / (1 - GRS80_E * Math.sin(phi)), GRS80_E / 2) * 
            Math.exp(latIso)
        ) - Math.PI / 2;
    }
    
    const result = {
        lat: phi * 180 / Math.PI,
        lon: lonRad * 180 / Math.PI,
        alt: z
    };
    
    // DEBUG: Log all conversions to track down Italy bug
    if (Math.abs(x - 1007235) < 100 || Math.abs(x - 1002140) < 100) {
        console.log(`Lambert→Geodetic: (${x.toFixed(1)}, ${y.toFixed(1)}, ${z}) → (${result.lat.toFixed(6)}, ${result.lon.toFixed(6)})`);
    }
    
    return result;
}

/**
 * Convert WGS84 geodetic coordinates to Lambert 93
 * @param {number} lat - Latitude in degrees
 * @param {number} lon - Longitude in degrees
 * @param {number} alt - Altitude in meters
 * @returns {Object} {x, y, z} in Lambert 93 meters
 */
export function geodeticToLambert93(lat, lon, alt) {
    const phi = lat * Math.PI / 180;
    const lambda = lon * Math.PI / 180;
    
    // Calculate projection constant n
    const n = 0.5 * (Math.sin(L93_LAT1) + Math.sin(L93_LAT2));
    
    // Calculate projection constant c
    const N1 = GRS80_A / Math.sqrt(1 - GRS80_E2 * Math.sin(L93_LAT1) * Math.sin(L93_LAT1));
    const c = N1 * Math.cos(L93_LAT1) / n * Math.exp(n * latitudeIsometrique(L93_LAT1));
    
    // Calculate pole coordinates
    const Xs = L93_X0;
    const Ys = L93_Y0 + c * Math.exp(-n * latitudeIsometrique(L93_LAT0));
    
    // Direct projection
    const R = c * Math.exp(-n * latitudeIsometrique(phi));
    const gamma = n * (lambda - L93_LON0);
    
    const x = Xs + R * Math.sin(gamma);
    const y = Ys - R * Math.cos(gamma);
    const z = alt;
    
    // DEBUG: Test round-trip conversion
    if (Math.abs(lat - 45.96353543) < 0.001 && Math.abs(lon - 6.88026398) < 0.001) {
        console.log('=== GEODETIC TO LAMBERT DEBUG ===');
        console.log(`Input: Lat=${lat.toFixed(8)}, Lon=${lon.toFixed(8)}, Alt=${alt}`);
        console.log(`Output: X=${x.toFixed(1)}, Y=${y.toFixed(1)}, Z=${z}`);
        console.log(`Expected from Julia: X=1000397, Y=6547794, Z=2069`);
        
        // Test reverse conversion
        const reverse = lambert93ToGeodetic(x, y, z);
        console.log(`Reverse: Lat=${reverse.lat.toFixed(8)}, Lon=${reverse.lon.toFixed(8)}, Alt=${reverse.alt}`);
        console.log('=================================');
    }
    
    return { x, y, z };
}
