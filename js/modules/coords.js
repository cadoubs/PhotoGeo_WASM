import { lambert93ToGeodetic, geodeticToLambert93 } from '../../src/geodesy.js';

export function formatPointHeader(point, coordSystem = 'lambert93', altitudeUnit = 'meters') {
    // point may have x,y,z (lambert) and lat,lon
    const altMeters = (point.z != null) ? point.z : (point.z_world != null ? point.z_world : (point.alt != null ? point.alt : 0));
    const altDisplay = (altitudeUnit === 'feet') ? altMeters * 3.28084 : altMeters;
    const unitLabel = (altitudeUnit === 'feet') ? 'ft' : 'm';
    return `${altDisplay != null ? altDisplay.toFixed(1) + unitLabel : 'N/A'}`;
}

export function getDisplayCoords(point, coordSystem = 'lambert93', altitudeUnit = 'meters') {
    // Returns object with labels and values for UI
    if (coordSystem === 'latlon') {
        const lat = (point.lat != null) ? point.lat : (point.x != null ? lambert93ToGeodetic(point.x, point.y, point.z).lat : null);
        const lon = (point.lon != null) ? point.lon : (point.y != null ? lambert93ToGeodetic(point.x, point.y, point.z).lon : null);
        const altMeters = (point.z != null) ? point.z : (point.z_world != null ? point.z_world : null);
        const altDisplay = (altMeters != null) ? ((altitudeUnit === 'feet') ? altMeters * 3.28084 : altMeters) : null;
        return {
            label1: 'Lat (°)', value1: (lat != null) ? lat.toFixed(6) : '',
            label2: 'Lon (°)', value2: (lon != null) ? lon.toFixed(6) : '',
            altLabel: `Z (${altitudeUnit === 'feet' ? 'ft' : 'm'})`, altValue: (altDisplay != null) ? altDisplay.toFixed(1) : ''
        };
    } else {
        // Lambert or other projected
        const lamX = (point.x != null) ? point.x : point.x_world;
        const lamY = (point.y != null) ? point.y : point.y_world;
        const altMeters = (point.z != null) ? point.z : (point.z_world != null ? point.z_world : null);
        const altDisplay = (altMeters != null) ? ((altitudeUnit === 'feet') ? altMeters * 3.28084 : altMeters) : null;
        return {
            label1: 'X (m)', value1: (lamX != null) ? Math.round(lamX).toString() : '',
            label2: 'Y (m)', value2: (lamY != null) ? Math.round(lamY).toString() : '',
            altLabel: `Z (${altitudeUnit === 'feet' ? 'ft' : 'm'})`, altValue: (altDisplay != null) ? altDisplay.toFixed(1) : ''
        };
    }
}

export function convertDisplayToInternal(inputValues, coordSystem = 'lambert93', altitudeUnit = 'meters') {
    // inputValues: {v1, v2, alt}
    // returns {x, y, z, lat, lon}
    if (coordSystem === 'latlon' || coordSystem === 'geodetic') {
        const lat = parseFloat(inputValues.v1);
        const lon = parseFloat(inputValues.v2);
        let alt = parseFloat(inputValues.alt);
        if (altitudeUnit === 'feet') alt = alt / 3.28084;
        const lam = geodeticToLambert93(lat, lon, alt);
        return { x: lam.x, y: lam.y, z: lam.z, lat, lon };
    } else {
        const x = parseFloat(inputValues.v1);
        const y = parseFloat(inputValues.v2);
        let alt = parseFloat(inputValues.alt);
        if (altitudeUnit === 'feet') alt = alt / 3.28084;
        const geod = lambert93ToGeodetic(x, y, alt);
        return { x, y, z: alt, lat: geod.lat, lon: geod.lon };
    }
}
