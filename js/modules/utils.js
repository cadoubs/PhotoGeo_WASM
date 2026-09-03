/**
 * Utility Functions
 * Helper functions used across the application
 */

// Debounce utility function
export function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

/**
 * Fetch terrain elevation at a lat/lon point.
 * Primary: IGN Géoportail altimetry REST API (ign_rge_alti_wld, 1 m resolution in France).
 * Fallback: Open-Elevation global service.
 * @returns {Promise<number|null>} rounded elevation in metres, or null on complete failure
 */
export async function fetchElevation(lat, lon) {
    try {
        const resp = await fetch(
            `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${lon}&lat=${lat}&resource=ign_rge_alti_wld&zonly=true`
        );
        const data = await resp.json();
        if (data?.elevations?.length > 0 && Number.isFinite(data.elevations[0])) {
            return Math.round(data.elevations[0]);
        }
    } catch (e) { /* fall through to fallback */ }
    try {
        const resp = await fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${lat},${lon}`);
        const data = await resp.json();
        if (data?.results?.length > 0) return Math.round(data.results[0].elevation);
    } catch (e) { console.warn('fetchElevation fallback failed:', e); }
    return null;
}
