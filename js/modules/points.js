/**
 * Points Management
 * Functions for managing annotation points
 */

import * as State from './state.js';
import * as UI from './ui.js';

// Update the points list display
export function updatePointsList(removePointFunc) {
    if (!UI.pointsList || !UI.pointCount) {
        return;
    }
    
    UI.pointsList.innerHTML = '';
    UI.pointCount.textContent = State.addedPoints.length;
    
    // Sort points alphabetically by description
    const sortedPoints = [...State.addedPoints].sort((a, b) => (a.desc || '').localeCompare(b.desc || ''));
    
    sortedPoints.forEach((p) => {
        const originalIndex = State.addedPoints.indexOf(p);
        const li = document.createElement('li');
        li.innerHTML = `
            <span>${p.desc} (${Math.round(p.x_img)}, ${Math.round(p.y_img)}) - ${Math.round(p.z_world)}m</span>
            <span class="delete-btn">×</span>
        `;
        li.querySelector('.delete-btn').onclick = (e) => {
            e.stopPropagation();
            removePointFunc(originalIndex);
        };
        UI.pointsList.appendChild(li);
    });
}

// Remove a point by index
export function removePoint(index, updateMapFunc, drawFunc, autoSaveFunc) {
    const removed = State.addedPoints[index];
    State.addedPoints.splice(index, 1);
    
    // Remove corresponding projection
    const projIndex = State.projectedPoints.findIndex(p => p.desc === removed.desc);
    if (projIndex !== -1) {
        State.projectedPoints.splice(projIndex, 1);
    }
    
    updatePointsList();
    updateMapFunc();
    drawFunc();
    autoSaveFunc();
}

// Add a point to the image
export function addPoint(desc, x_img, y_img, x_world, y_world, z_world, lat, lon, inactive = false) {
    State.addedPoints.push({
        x_img,
        y_img,
        x_world,
        y_world,
        z_world,
        lat,
        lon,
        desc,
        inactive
    });
}

// Find point by description
export function findPointByDesc(desc) {
    return State.addedPoints.find(p => p.desc === desc);
}

// Get active points (exclude inactive)
export function getActivePoints() {
    return State.addedPoints.filter(p => !p.inactive);
}

// Validate point has required coordinates
export function validatePoint(point) {
    return point.x_world && point.y_world && point.z_world &&
           !isNaN(point.x_world) && !isNaN(point.y_world) && !isNaN(point.z_world) &&
           point.x_img && point.y_img && !isNaN(point.x_img) && !isNaN(point.y_img);
}
