/**
 * I/O Module - File input/output operations
 * 
 * Responsibilities:
 * - Load images with associated data
 * - Parse and load .txt annotation files
 * - Generate .txt output files
 * - Save data with EXIF metadata
 * - Extract EXIF data from images
 * - Handle file downloads
 * - Manage localStorage caching
 */

export {
    loadImage,
    handleTxtFileLoad,
    parseTxtFile,
    generateTxtFile,
    saveData,
    saveDataWithEXIF,
    embedEXIFAndSaveImage,
    extractEXIFData,
    loadAssociatedData,
    downloadFile,
    clearOldCachedImages,
    tryLoadTxtFile,
    convertDMSToDD
};

import * as ImageStore from './imageStore.js';
/**
 * Load an image file and associated data
 */
function loadImage(
    file,
    state,
    resetZoom,
    loadAssociatedData,
    extractEXIFData,
    tryLoadTxtFile,
    updatePointsList,
    updateMap,
    draw,
    syncFromHiddenFields,
    statusMessage
) {
    state.currentImageFile = file;
    state.currentFilename.textContent = file.name;
    
    const reader = new FileReader();
    reader.onload = async (e) => {
        const img = new Image();
        img.onload = async () => {
            console.debug('IO.loadImage: image loaded into Image object', file.name, 'size', img.width, img.height);
            state.currentImage = img;
            resetZoom();
            
            const lastImageName = localStorage.getItem('photogeo_last_image');
            const isRestoringSession = (lastImageName === file.name) && 
                                       (state.addedPoints.length > 0 || document.getElementById('camPos').value !== '0 0 0');
            
            if (!isRestoringSession) {
                state.addedPoints = [];
                document.getElementById('camPos').value = '0 0 0';
                document.getElementById('camPosTol').value = '100 100 100';
                document.getElementById('camAng').value = '0* 0* 0*';
                document.getElementById('camAngTol').value = '30 10 5';
                document.getElementById('camSensor').value = '36 24';
                document.getElementById('camFocal').value = '50*';
                document.getElementById('camDist').value = '0';
                syncFromHiddenFields();
                
                const hasLocalStorage = await loadAssociatedData(file.name);
                
                if (!hasLocalStorage) {
                    const hasExif = await extractEXIFData(img, file.name);
                    
                    if (!hasExif) {
                        await tryLoadTxtFile(file.name);
                    }
                }
            }
            
            updatePointsList();
            updateMap();
            draw();
            
            localStorage.setItem('photogeo_last_image', file.name);
            
            try {
                // Estimate dataURL size in bytes
                const dataURL = e.target.result;
                const approxBytes = Math.ceil((dataURL.length - dataURL.indexOf(',') - 1) * 3 / 4);
                const threshold = 5 * 1024 * 1024; // 5 MB threshold for localStorage
                if (approxBytes < threshold) {
                    localStorage.setItem(`photogeo_image_${file.name}`, dataURL);
                } else {
                    console.warn(`Image ${file.name} too large to cache in localStorage (${(approxBytes / 1024 / 1024).toFixed(1)}MB). Saving to IndexedDB instead.`);
                    try {
                        await ImageStore.saveImage(file.name, dataURL);
                        // mark that image is stored in IDB
                        localStorage.setItem(`photogeo_image_idb_${file.name}`, '1');
                    } catch (idbErr) {
                        console.warn('Failed to save image to IndexedDB:', idbErr);
                    }
                }
            } catch (quotaError) {
                console.warn('Failed to cache image in localStorage (quota exceeded):', quotaError);
                clearOldCachedImages();
            }
            
            statusMessage.textContent = `Loaded: ${file.name}`;
            statusMessage.className = 'success';
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

/**
 * Handle .txt file selection and load
 */
function handleTxtFileLoad(
    e,
    parseTxtFile,
    updatePointsList,
    updateMap,
    draw,
    statusMessage
) {
    const file = e.target.files[0];
    if (!file) {
        return;
    }
    
    
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const content = event.target.result;
            parseTxtFile(content, file.name);
            
            updatePointsList();
            updateMap();
            draw();
            
            statusMessage.textContent = `Loaded .txt file: ${file.name}`;
            statusMessage.className = 'success';
        } catch (error) {
            console.error('Error parsing .txt file:', error);
            statusMessage.textContent = `Error parsing .txt file: ${error.message}`;
            statusMessage.className = 'error';
        }
    };
    reader.readAsText(file);
    
    e.target.value = '';
}

/**
 * Parse .txt annotation file
 */
function parseTxtFile(
    content,
    filename,
    state,
    saveDatabase,
    syncFromHiddenFields,
    lambert93ToGeodetic,
    geodeticToLambert93
) {
    const lines = content.split('\n').map(line => line.trim()).filter(line => line.length > 0);
    let currentSection = null;
    const newPoints = [];
    let cameraData = {
        position: null,
        position_tolerances: null,
        angles: null,
        angles_tolerance: null,
        sensor_size: null,
        focal: null,
        distortion: null
    };
    
    let txtImageWidth = null;
    let txtImageHeight = null;
    let txtImageName = null;
    let fileCoordSystem = 'lambert93'; // Default if not specified
    let fileAltUnit = 'meters'; // Default if not specified
    
    for (const line of lines) {
        // Parse coordinate system from comment line
        if (line.startsWith('# Coordinate System:')) {
            if (line.toLowerCase().includes('latlon') || line.toLowerCase().includes('lat/lon') || line.toLowerCase().includes('wgs84')) {
                fileCoordSystem = 'latlon';
            } else if (line.toLowerCase().includes('lambert') || line.toLowerCase().includes('2154')) {
                fileCoordSystem = 'lambert93';
            }
            continue;
        }
        
        // Parse elevation unit from comment line
        if (line.startsWith('# Elevation Unit:')) {
            if (line.toLowerCase().includes('feet') || line.toLowerCase().includes('ft')) {
                fileAltUnit = 'feet';
            } else {
                fileAltUnit = 'meters';
            }
            continue;
        }
        
        if (line.startsWith('image_size:') || line.startsWith('# image_size:')) {
            const parts = line.replace(/^#\s*/, '').substring(11).trim().split(/\s+/);
            txtImageWidth = parseInt(parts[0]);
            txtImageHeight = parseInt(parts[1]);
            continue;
        }
        if (line.startsWith('image_name:') || line.startsWith('# image_name:')) {
            txtImageName = line.replace(/^#\s*/, '').substring(11).trim();
            continue;
        }
        if (line.startsWith('#')) continue;
        
        if (line === 'Points' || line.trim() === 'Points') {
            currentSection = 'points';
            continue;
        } else if (line === 'Camera' || line.trim() === 'Camera') {
            currentSection = 'camera';
            continue;
        }
        
        if (currentSection === 'points') {
            const parts = line.split(/\s+/);
            if (parts.length >= 5) {
                const x_world = parseFloat(parts[2]);
                const y_world = parseFloat(parts[3]);
                const z_world = parseFloat(parts[4]);
                
                let descStartIndex = 5;
                if (parts.length >= 7) {
                    const col5 = parseFloat(parts[5]);
                    const col6 = parseFloat(parts[6]);
                    if (!isNaN(col5) && !isNaN(col6)) {
                        descStartIndex = 7;
                    }
                }
                
                const desc = parts.slice(descStartIndex).filter(p => isNaN(parseFloat(p))).join(' ') || 'Point';
                
                const inactive = desc.endsWith('*');
                const cleanDesc = inactive ? desc.slice(0, -1).trim() : desc;
                
                // Convert altitude if file unit differs from current unit
                let altitudeConverted = z_world;
                if (fileAltUnit === 'feet' && state.altitudeUnit === 'meters') {
                    // Convert feet to meters
                    altitudeConverted = z_world / 3.28084;
                } else if (fileAltUnit === 'meters' && state.altitudeUnit === 'feet') {
                    // Convert meters to feet
                    altitudeConverted = z_world * 3.28084;
                }
                
                // Convert coordinates if needed
                let finalX = x_world, finalY = y_world, finalZ = altitudeConverted;
                let geodetic;
                
                if (fileCoordSystem === state.coordinateSystem) {
                    // Same system, no conversion needed
                    if (state.coordinateSystem === 'lambert93') {
                        // File is Lambert93, system is Lambert93 - use as is
                        geodetic = lambert93ToGeodetic(x_world, y_world, altitudeConverted);
                        finalX = x_world;
                        finalY = y_world;
                        finalZ = altitudeConverted;
                    } else {
                        // File is in latlon and system is latlon - convert to Lambert for internal storage
                        geodetic = { lat: x_world, lon: y_world, alt: altitudeConverted };
                        const lambert = geodeticToLambert93(x_world, y_world, altitudeConverted);
                        finalX = lambert.x;  // Store Lambert93 in x_world
                        finalY = lambert.y;  // Store Lambert93 in y_world
                        finalZ = altitudeConverted;  // Store altitude in meters
                    }
                } else if (fileCoordSystem === 'lambert93' && state.coordinateSystem === 'latlon') {
                    // File is Lambert93, system is LatLon - convert from Lambert to LatLon for display
                    geodetic = lambert93ToGeodetic(x_world, y_world, altitudeConverted);
                    // Still store Lambert93 internally for consistency
                    finalX = x_world;
                    finalY = y_world;
                    finalZ = altitudeConverted;
                } else {
                    // File is LatLon, system is Lambert93 - convert from LatLon to Lambert
                    const lambert = geodeticToLambert93(x_world, y_world, altitudeConverted);
                    finalX = lambert.x;
                    finalY = lambert.y;
                    finalZ = altitudeConverted;
                    geodetic = { lat: x_world, lon: y_world, alt: altitudeConverted };
                }
                
                let x_img = parseFloat(parts[0]);
                let y_img = parseFloat(parts[1]);
                
                if (state.currentImage && txtImageWidth && txtImageHeight) {
                    if (state.currentImage.width !== txtImageWidth || state.currentImage.height !== txtImageHeight) {
                        const scaleX = state.currentImage.width / txtImageWidth;
                        const scaleY = state.currentImage.height / txtImageHeight;
                        x_img = x_img * scaleX;
                        y_img = y_img * scaleY;
                    }
                }
                
                // Round image positions to integer pixels
                x_img = Math.round(x_img);
                y_img = Math.round(y_img);
                
                const point = {
                    x_img: x_img,
                    y_img: y_img,
                    x_world: finalX,
                    y_world: finalY,
                    z_world: finalZ,
                    lat: geodetic.lat,
                    lon: geodetic.lon,
                    desc: cleanDesc,
                    inactive: inactive
                };
                newPoints.push(point);
                
                if (!state.pointsDatabase[cleanDesc]) {
                    state.pointsDatabase[cleanDesc] = {
                        lat: geodetic.lat,
                        lon: geodetic.lon,
                        alt: geodetic.alt,
                        x: finalX,
                        y: finalY,
                        z: finalZ
                    };
                }
            }
        }
        
        if (currentSection === 'camera') {
            const [keyWithColon, ...valueParts] = line.split(/\s+/);
            const key = keyWithColon.replace(':', ''); // Remove trailing colon
            const value = valueParts.join(' ');
            
            switch (key) {
                case 'camera_position':
                    cameraData.position = value;
                    break;
                case 'camera_position_tolerances':
                    cameraData.position_tolerances = value;
                    break;
                case 'camera_angles':
                    cameraData.angles = value;
                    break;
                case 'camera_angles_tolerance':
                    cameraData.angles_tolerance = value;
                    break;
                case 'camera_sensor_size':
                case 'sensor_size':
                    cameraData.sensor_size = value;
                    break;
                case 'camera_focal':
                case 'focal':
                    cameraData.focal = value;
                    break;
                case 'camera_distortion':
                case 'distortion':
                    cameraData.distortion = value;
                    break;
            }
        }
    }
    
    if (newPoints.length > 0) {
        state.addedPoints = newPoints;
    }
    
    if (cameraData.position) {
        document.getElementById('camPos').value = cameraData.position;
    }
    if (cameraData.position_tolerances) {
        // Sanitize parsed tolerances: treat zeros for X/Y as "unset" and replace with sensible defaults (100 m)
        try {
            const parts = (cameraData.position_tolerances || '').split(/\s+/).map(v => parseFloat(v));
            if (parts.length >= 3) {
                const x = (parts[0] === 0 || !Number.isFinite(parts[0])) ? 100 : parts[0];
                const y = (parts[1] === 0 || !Number.isFinite(parts[1])) ? 100 : parts[1];
                const z = Number.isFinite(parts[2]) ? parts[2] : 100;
                document.getElementById('camPosTol').value = `${x} ${y} ${z}`;
            } else {
                document.getElementById('camPosTol').value = cameraData.position_tolerances;
            }
        } catch (e) {
            document.getElementById('camPosTol').value = cameraData.position_tolerances;
        }
    }
    if (cameraData.angles) {
        document.getElementById('camAng').value = cameraData.angles;
    }
    if (cameraData.angles_tolerance) {
        document.getElementById('camAngTol').value = cameraData.angles_tolerance;
    }
    if (cameraData.sensor_size) {
        document.getElementById('camSensor').value = cameraData.sensor_size;
    }
    if (cameraData.focal) {
        document.getElementById('camFocal').value = cameraData.focal;
    }
    if (cameraData.distortion) {
        document.getElementById('camDist').value = cameraData.distortion;
    }
    
    syncFromHiddenFields();
    
    if (cameraData.position) {
        const posParts = cameraData.position.split(/\s+/);
        if (posParts.length >= 3) {
            let [x, y, z] = posParts.map(p => parseFloat(p.replace('*', '')));
            if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                // Convert altitude if file unit differs from current unit
                if (fileAltUnit === 'feet' && state.altitudeUnit === 'meters') {
                    z = z / 3.28084; // Convert feet to meters
                } else if (fileAltUnit === 'meters' && state.altitudeUnit === 'feet') {
                    z = z * 3.28084; // Convert meters to feet
                }
                
                let geodetic, finalX, finalY, finalZ;
                
                // Convert coordinates based on file system vs current system
                if (fileCoordSystem === 'lambert93' && state.coordinateSystem === 'latlon') {
                    // File is Lambert93, system is LatLon - keep Lambert93 internally
                    geodetic = lambert93ToGeodetic(x, y, z);
                    finalX = x;  // Keep Lambert93
                    finalY = y;
                    finalZ = z;
                    // Update UI to show in current display preference (would need conversion if displayed)
                    document.getElementById('camPos').value = `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
                    state.cameraPosition = { ...geodetic, x: finalX, y: finalY, z: finalZ };
                } else if (fileCoordSystem === 'latlon' && state.coordinateSystem === 'lambert93') {
                    // File is LatLon, system is Lambert93 - convert to Lambert
                    geodetic = { lat: x, lon: y, alt: z };
                    const lambert = geodeticToLambert93(x, y, z);
                    finalX = lambert.x;
                    finalY = lambert.y;
                    finalZ = z;
                    // Update UI to show Lambert93
                    document.getElementById('camPos').value = `${finalX.toFixed(1)} ${finalY.toFixed(1)} ${finalZ.toFixed(1)}`;
                    state.cameraPosition = { ...geodetic, x: finalX, y: finalY, z: finalZ };
                } else if (fileCoordSystem === 'latlon' && state.coordinateSystem === 'latlon') {
                    // Both LatLon - convert to Lambert93 for internal storage
                    geodetic = { lat: x, lon: y, alt: z };
                    const lambert = geodeticToLambert93(x, y, z);
                    finalX = lambert.x;
                    finalY = lambert.y;
                    finalZ = z;
                    document.getElementById('camPos').value = `${finalX.toFixed(1)} ${finalY.toFixed(1)} ${finalZ.toFixed(1)}`;
                    state.cameraPosition = { ...geodetic, x: finalX, y: finalY, z: finalZ };
                } else {
                    // Both Lambert93 - use as is
                    geodetic = lambert93ToGeodetic(x, y, z);
                    finalX = x;
                    finalY = y;
                    finalZ = z;
                    state.cameraPosition = { ...geodetic, x: finalX, y: finalY, z: finalZ };
                }
            }
        }
    }
    
    if (newPoints.length > 0) {
        saveDatabase();
    }
}

/**
 * Generate .txt annotation file content
 */
function generateTxtFile(data, currentImageFile, currentImage, coordinateSystem, altitudeUnit) {
    let content = '# PhotoGeo Data File\n';
    if (coordinateSystem === 'latlon') {
        content += '# Coordinate System: Lat/Lon (WGS84)\n';
    } else {
        content += '# Coordinate System: Lambert 93 (EPSG:2154)\n';
    }
    content += `# Elevation Unit: ${altitudeUnit === 'feet' ? 'Feet' : 'Meters'}\n`;
    if (currentImageFile && currentImage) {
        content += `image_name: ${currentImageFile.name}\n`;
        content += `image_size: ${currentImage.width} ${currentImage.height}\n`;
    }
    content += '\n';
    
    content += 'Points\n';
    data.points.forEach(p => {
        // Round image positions to integers
        content += `${Math.round(p.x_img)}\t${Math.round(p.y_img)}\t`;
        
        let xWorld, yWorld, zWorld;
        let altitude = (typeof p.z_world === 'number') ? p.z_world : parseFloat(p.z_world);
        
        // Convert altitude if writing in feet
        if (altitudeUnit === 'feet') {
            altitude = altitude * 3.28084; // Meters to feet
        }
        
        if (coordinateSystem === 'latlon') {
            // Write as lat/lon
            xWorld = (typeof p.lat === 'number') ? p.lat.toFixed(7) : parseFloat(p.lat).toFixed(7);
            yWorld = (typeof p.lon === 'number') ? p.lon.toFixed(7) : parseFloat(p.lon).toFixed(7);
            zWorld = altitude.toFixed(1);
        } else {
            // Write as Lambert93
            xWorld = (typeof p.x_world === 'number') ? p.x_world.toFixed(1) : parseFloat(p.x_world).toFixed(1);
            yWorld = (typeof p.y_world === 'number') ? p.y_world.toFixed(1) : parseFloat(p.y_world).toFixed(1);
            zWorld = altitude.toFixed(1);
        }
        content += `${xWorld}\t${yWorld}\t${zWorld}\t`;
        const pointName = p.inactive ? `${p.desc}*` : p.desc;
        content += `${pointName}\n`;
    });
    
    content += '\nCamera\n';
    
    // Write camera position in the selected coordinate system
    const camPosValue = data.camera.position;
    if (camPosValue && data.camera_latlon) {
        const posParts = camPosValue.split(/\s+/);
        const posValues = posParts.map(p => parseFloat(p.replace('*', '')));
        const posOptimizable = posParts.map(p => p.includes('*'));
        
        if (posValues.length >= 3 && !isNaN(posValues[0])) {
            let camPosStr;
            let camAltitude = data.camera_latlon.alt || data.camera_latlon.z;
            
            // Convert altitude if writing in feet
            if (altitudeUnit === 'feet') {
                camAltitude = camAltitude * 3.28084; // Meters to feet
            }
            
            if (coordinateSystem === 'latlon') {
                // Write as lat/lon
                camPosStr = `${data.camera_latlon.lat.toFixed(7)}${posOptimizable[0] ? '*' : ''} ${data.camera_latlon.lon.toFixed(7)}${posOptimizable[1] ? '*' : ''} ${camAltitude.toFixed(1)}${posOptimizable[2] ? '*' : ''}`;
            } else {
                // Write as Lambert93
                camPosStr = `${data.camera_latlon.x.toFixed(1)}${posOptimizable[0] ? '*' : ''} ${data.camera_latlon.y.toFixed(1)}${posOptimizable[1] ? '*' : ''} ${camAltitude.toFixed(1)}${posOptimizable[2] ? '*' : ''}`;
            }
            content += `camera_position: ${camPosStr}\n`;
        } else {
            content += `camera_position: ${camPosValue}\n`;
        }
    } else {
        content += `camera_position: ${camPosValue}\n`;
    }
    
    content += `camera_position_tolerances: ${data.camera.position_tolerances}\n`;
    content += `camera_angles: ${data.camera.angles}\n`;
    content += `camera_angles_tolerance: ${data.camera.angles_tolerance}\n`;
    content += `camera_sensor_size: ${data.camera.sensor_size}\n`;
    content += `camera_focal: ${data.camera.focal}\n`;
    
    try {
        const sensorStr = data.camera.sensor_size.replace(/\*/g, '');
        const sensorParts = sensorStr.split(/\s+/).map(s => parseFloat(s));
        const focalStr = data.camera.focal.replace(/\*/g, '');
        const focal = parseFloat(focalStr);
        
        if (sensorParts.length >= 2 && focal > 0) {
            const sensorWidth = sensorParts[0];
            const sensorHeight = sensorParts[1];
            const fovHoriz = 2 * Math.atan(sensorWidth / (2 * focal)) * 180 / Math.PI;
            const fovVert = 2 * Math.atan(sensorHeight / (2 * focal)) * 180 / Math.PI;
            const equiv35mm = (36 / sensorWidth) * focal;
            
            content += `camera_fov_horiz: ${fovHoriz.toFixed(2)}\n`;
            content += `camera_fov_vert: ${fovVert.toFixed(2)}\n`;
            content += `camera_equiv_35mm: ${equiv35mm.toFixed(1)}\n`;
        }
    } catch (e) {
        console.error('Error calculating FOV:', e);
    }
    
    if (data.camera.focal_tolerance) {
        content += `camera_focal_tolerance: ${data.camera.focal_tolerance}\n`;
    }
    content += `camera_distortion: ${data.camera.distortion}\n`;
    if (data.camera.distortion_tolerance) {
        content += `camera_distortion_tolerance: ${data.camera.distortion_tolerance}\n`;
    }
    
    return content;
}

/**
 * Save data to localStorage and download .txt file
 */
function saveData(state, generateTxtFile, downloadFile, statusMessage) {
    if (!state.currentImageFile && !state.currentImage) {
        alert('No image loaded');
        return;
    }
    
    // If we don't have a File object but have an image, create a placeholder filename
    const filename = state.currentImageFile ? state.currentImageFile.name : (state.currentFilename?.textContent || 'photo.jpg');
    
    const camera = {
        position: document.getElementById('camPos').value,
        position_tolerances: document.getElementById('camPosTol').value,
        angles: document.getElementById('camAng').value,
        angles_tolerance: document.getElementById('camAngTol').value,
        sensor_size: document.getElementById('camSensor').value,
        focal: document.getElementById('camFocal').value,
        distortion: document.getElementById('camDist').value
    };
    
    const data = {
        points: state.addedPoints,
        camera,
        projectedPoints: state.projectedPoints,
        camera_latlon: state.cameraPosition
    };
    
    const key = `photogeo_${filename}`;
    localStorage.setItem(key, JSON.stringify(data));
    
    // Create a file-like object if we don't have the original File
    const fileObj = state.currentImageFile || { name: filename };
    const txtContent = generateTxtFile(data, fileObj, state.currentImage, state.coordinateSystem, state.altitudeUnit);
    downloadFile(txtContent, filename.replace(/\.[^.]+$/, '.txt'));
    
    statusMessage.textContent = 'Data saved to localStorage and downloaded as .txt';
    statusMessage.className = 'success';
}

/**
 * Save data with EXIF metadata
 */
function saveDataWithEXIF(state, generateTxtFile, downloadFile, embedEXIFAndSaveImage) {
    if (!state.currentImageFile || !state.currentImage) {
        alert('No image loaded');
        return;
    }
    
    const camera = {
        position: document.getElementById('camPos').value,
        position_tolerances: document.getElementById('camPosTol').value,
        angles: document.getElementById('camAng').value,
        angles_tolerance: document.getElementById('camAngTol').value,
        sensor_size: document.getElementById('camSensor').value,
        focal: document.getElementById('camFocal').value,
        distortion: document.getElementById('camDist').value
    };
    
    const data = {
        points: state.addedPoints,
        camera,
        projectedPoints: state.projectedPoints,
        camera_latlon: state.cameraPosition
    };
    
    const key = `photogeo_${state.currentImageFile.name}`;
    localStorage.setItem(key, JSON.stringify(data));
    
    const txtContent = generateTxtFile(data, state.currentImageFile, state.currentImage, state.coordinateSystem, state.altitudeUnit);
    downloadFile(txtContent, state.currentImageFile.name.replace(/\.[^.]+$/, '.txt'));
    
    embedEXIFAndSaveImage(data, camera, state.currentImageFile, downloadFile, statusMessage);
}

/**
 * Embed EXIF metadata and save image
 */
function embedEXIFAndSaveImage(data, camera, currentImageFile, downloadFile, statusMessage) {
    statusMessage.textContent = 'Saving files...';
    statusMessage.className = '';
    
    const exifData = {
        camera_position: camera.position.replace(/\*/g, ''),
        camera_position_tolerances: camera.position_tolerances,
        camera_angles: camera.angles.replace(/\*/g, ''),
        camera_angles_tolerance: camera.angles_tolerance,
        camera_sensor_size: camera.sensor_size.replace(/\*/g, ''),
        camera_focal: camera.focal.replace(/\*/g, ''),
        camera_focal_tolerance: camera.focal_tolerance,
        camera_distortion: camera.distortion.replace(/\*/g, ''),
        points: data.points.map(p => ({
            x_img: p.x_img,
            y_img: p.y_img,
            x_world: p.x_world,
            y_world: p.y_world,
            z_world: p.z_world,
            desc: p.desc
        }))
    };
    
    const metadataFilename = currentImageFile.name.replace(/\.[^.]+$/, '_metadata.json');
    downloadFile(JSON.stringify(exifData, null, 2), metadataFilename);
    
    statusMessage.textContent = `✅ Saved .txt file and metadata.json\n\n⚠️ Browser Limitation: Cannot modify EXIF data in original JPEG file.\n\nTo embed EXIF data in the image:\n1. Use the Python version (PhotoGeoAnnotator with piexif)\n2. Or manually copy the .txt file alongside your image\n\nThe .txt file will be auto-loaded when you drag the image again.`;
    statusMessage.className = 'info';
}

/**
 * Extract EXIF data from image
 */
function extractEXIFData(img, filename, state, saveDatabase, syncFromHiddenFields, lambert93ToGeodetic, statusMessage) {
    if (typeof EXIF === 'undefined') {
        console.warn('EXIF library not loaded');
        return Promise.resolve(false);
    }
    
    return new Promise((resolve) => {
        EXIF.getData(img, function() {
            try {
                const userComment = EXIF.getTag(this, "UserComment");
                
                if (userComment) {
                    let jsonStr = userComment;
                    
                    if (typeof userComment === 'string') {
                        if (userComment.startsWith('ASCII')) {
                            jsonStr = userComment.substring(8);
                        }
                        jsonStr = jsonStr.replace(/\0/g, '').trim();
                    } else if (userComment instanceof ArrayBuffer || userComment instanceof Uint8Array) {
                        const bytes = new Uint8Array(userComment);
                        const textBytes = bytes.slice(8);
                        jsonStr = new TextDecoder().decode(textBytes).replace(/\0/g, '').trim();
                    } else {
                        jsonStr = String(userComment).replace(/\0/g, '').trim();
                    }
                    
                    if (typeof jsonStr !== 'string' || (!jsonStr.startsWith('{') && !jsonStr.startsWith('['))) {
                        resolve(false);
                        return;
                    }
                    
                    const data = JSON.parse(jsonStr);
                    
                    if (data.points && data.points.length > 0) {
                        state.addedPoints = data.points.map(p => {
                            const geodetic = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world);
                            
                            if (!state.pointsDatabase[p.desc]) {
                                state.pointsDatabase[p.desc] = {
                                    lat: geodetic.lat,
                                    lon: geodetic.lon,
                                    alt: geodetic.alt,
                                    x: p.x_world,
                                    y: p.y_world,
                                    z: p.z_world
                                };
                                saveDatabase();
                            }
                            
                            return {
                                x_img: p.x_img,
                                y_img: p.y_img,
                                x_world: p.x_world,
                                y_world: p.y_world,
                                z_world: p.z_world,
                                lat: geodetic.lat,
                                lon: geodetic.lon,
                                desc: p.desc
                            };
                        });
                    }
                    
                    if (data.camera_position) {
                        document.getElementById('camPos').value = data.camera_position;
                    }
                    if (data.camera_position_tolerances) {
                        document.getElementById('camPosTol').value = data.camera_position_tolerances;
                    }
                    if (data.camera_angles) {
                        document.getElementById('camAng').value = data.camera_angles;
                    }
                    if (data.camera_angles_tolerance) {
                        document.getElementById('camAngTol').value = data.camera_angles_tolerance;
                    }
                    if (data.camera_sensor_size) {
                        document.getElementById('camSensor').value = data.camera_sensor_size;
                    }
                    if (data.camera_focal) {
                        document.getElementById('camFocal').value = data.camera_focal;
                    }
                    if (data.camera_distortion) {
                        document.getElementById('camDist').value = data.camera_distortion;
                    }
                    
                    syncFromHiddenFields();
                    
                    if (data.camera_position) {
                        const posParts = data.camera_position.split(/\s+/);
                        if (posParts.length >= 3) {
                            const [x, y, z] = posParts.map(p => parseFloat(p.replace('*', '')));
                            if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                                const geodetic = lambert93ToGeodetic(x, y, z);
                                state.cameraPosition = geodetic;
                            }
                        }
                    }
                    
                    statusMessage.textContent += ' (EXIF data loaded)';
                    resolve(true);
                    return;
                }
                
                resolve(false);
            } catch (e) {
                console.warn('Error parsing EXIF data:', e);
                resolve(false);
            }
        });
    });
}

/**
 * Load associated data from localStorage
 */
function loadAssociatedData(filename, state, lambert93ToGeodetic, geodeticToLambert93, syncFromHiddenFields, statusMessage) {
    const key = `photogeo_metadata_${filename}`;
    let stored = localStorage.getItem(key);
    
    
    // If not found, try old key format for migration
    if (!stored) {
        const oldKey = `photogeo_${filename}`;
        stored = localStorage.getItem(oldKey);
        if (stored) {
            // Migrate to new key
            localStorage.setItem(key, stored);
            localStorage.removeItem(oldKey);
        }
    }
    
    
    if (stored) {
        try {
            const data = JSON.parse(stored);
            
            // Skip old format data that has imageData field
            if (data.imageData || typeof data !== 'object' || !data.timestamp) {
                console.log('Skipping old format cached data for', filename);
                state.addedPoints = [];
                state.projectedPoints = [];
                return false;
            }
            
            state.addedPoints = (data.points || []).map(p => {
            if (!p.lat || !p.lon) {
                if (p.x_world != null && p.y_world != null && p.z_world != null) {
                    const geodetic = lambert93ToGeodetic(p.x_world, p.y_world, p.z_world);
                    return {
                        ...p,
                        lat: geodetic.lat,
                        lon: geodetic.lon
                    };
                }
            }
            return p;
        });
        
        if (data.camera) {
            // Sanitize loaded position tolerances: treat zeros for X/Y as unset and replace with sensible defaults (100 m)
            try {
                const raw = data.camera.position_tolerances || '100 100 100';
                const parts = (raw + '').split(/\s+/).map(v => parseFloat(v));
                if (parts.length >= 3) {
                    const x = (parts[0] === 0 || !Number.isFinite(parts[0])) ? 100 : parts[0];
                    const y = (parts[1] === 0 || !Number.isFinite(parts[1])) ? 100 : parts[1];
                    const z = Number.isFinite(parts[2]) ? parts[2] : 100;
                    document.getElementById('camPosTol').value = `${x} ${y} ${z}`;
                } else {
                    document.getElementById('camPosTol').value = raw;
                }
            } catch (e) {
                document.getElementById('camPosTol').value = data.camera.position_tolerances || '100 100 100';
            }
            document.getElementById('camAng').value = data.camera.angles || '0* 0* 0*';
            document.getElementById('camAngTol').value = data.camera.angles_tolerance || '30 10 5';
            document.getElementById('camSensor').value = data.camera.sensor_size || '36 24';
            document.getElementById('camFocal').value = data.camera.focal || '50*';
            document.getElementById('camFocalTol').value = data.camera.focal_tolerance || '50';
            document.getElementById('camDist').value = data.camera.distortion || '0';
        }
        
        // Also load from cameraParams (new format)
        if (data.cameraParams) {
            if (data.cameraParams.position_tolerances) {
                try {
                    const raw = data.cameraParams.position_tolerances;
                    const parts = (raw + '').split(/\s+/).map(v => parseFloat(v));
                    if (parts.length >= 3) {
                        const x = (parts[0] === 0 || !Number.isFinite(parts[0])) ? 100 : parts[0];
                        const y = (parts[1] === 0 || !Number.isFinite(parts[1])) ? 100 : parts[1];
                        const z = Number.isFinite(parts[2]) ? parts[2] : 100;
                        document.getElementById('camPosTol').value = `${x} ${y} ${z}`;
                    } else {
                        document.getElementById('camPosTol').value = raw;
                    }
                } catch (e) {
                    document.getElementById('camPosTol').value = data.cameraParams.position_tolerances;
                }
            }
            if (data.cameraParams.angles) document.getElementById('camAng').value = data.cameraParams.angles;
            if (data.cameraParams.angles_tolerance) document.getElementById('camAngTol').value = data.cameraParams.angles_tolerance;
            if (data.cameraParams.sensor_size) document.getElementById('camSensor').value = data.cameraParams.sensor_size;
            if (data.cameraParams.focal) document.getElementById('camFocal').value = data.cameraParams.focal;
            if (data.cameraParams.focal_tolerance) document.getElementById('camFocalTol').value = data.cameraParams.focal_tolerance;
            if (data.cameraParams.distortion) document.getElementById('camDist').value = data.cameraParams.distortion;
            if (data.cameraParams.distortion_tolerance) document.getElementById('camDistTol').value = data.cameraParams.distortion_tolerance;
        }
        
        // Load camera position from cameraPosition (new) or camera_latlon (old)
        const camPos = data.cameraPosition || data.camera_latlon;
        if (camPos) {
            state.cameraPosition = camPos;
            
            const lambert = geodeticToLambert93(state.cameraPosition.lat, state.cameraPosition.lon, state.cameraPosition.alt);
            const posOptimizable = (data.camera?.position || data.cameraParams?.position || '').split(/\s+/).map(v => v.endsWith('*'));
            document.getElementById('camPos').value = `${lambert.x.toFixed(1)}${posOptimizable[0] ? '*' : ''} ${lambert.y.toFixed(1)}${posOptimizable[1] ? '*' : ''} ${lambert.z.toFixed(1)}${posOptimizable[2] ? '*' : ''}`;
        } else {
            console.log('loadAssociatedData: No camera position in data');
            state.cameraPosition = null;
            if (data.camera) {
                document.getElementById('camPos').value = data.camera.position || '0 0 0';
            }
        }
        
        syncFromHiddenFields();
        
        state.projectedPoints = data.projectedPoints || [];
        
        statusMessage.textContent = `Loaded ${state.addedPoints.length} points from storage`;
        statusMessage.className = 'success';
        
        // Return the data so caller can update UI
        return true;
        } catch (e) {
            // Invalid JSON (old format with data URL), skip it
            state.addedPoints = [];
            state.projectedPoints = [];
            return false;
        }
    } else {
        state.addedPoints = [];
        state.projectedPoints = [];
        return false;
    }
}

/**
 * Try to load .txt file automatically
 */
async function tryLoadTxtFile(imageName) {
    return false;
}

/**
 * Download file
 */
function downloadFile(content, filename) {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

/**
 * Clear old cached images from localStorage
 */
function clearOldCachedImages() {
    try {
        const keys = Object.keys(localStorage);
        const imageKeys = keys.filter(k => k.startsWith('photogeo_image_'));
        
        imageKeys.sort((a, b) => {
            const timeA = localStorage.getItem(`${a}_time`) || 0;
            const timeB = localStorage.getItem(`${b}_time`) || 0;
            return timeA - timeB;
        });
        
        for (let i = 0; i < Math.min(5, imageKeys.length); i++) {
            localStorage.removeItem(imageKeys[i]);
            console.log(`Cleared old cached image: ${imageKeys[i]}`);
        }
    } catch (e) {
        console.error('Error clearing old cached images:', e);
    }
}

/**
 * Convert GPS DMS to decimal degrees
 */
function convertDMSToDD(degrees, minutes, seconds, direction) {
    let dd = degrees + minutes / 60 + seconds / 3600;
    if (direction === 'S' || direction === 'W') {
        dd = -dd;
    }
    return dd;
}
