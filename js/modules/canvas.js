/**
 * Canvas Drawing and Interaction
 * Handles image display, point visualization, and mouse interactions
 */

import * as State from './state.js';
import * as UI from './ui.js';

// Track selected points
export const selectedIndices = new Set();
// Track initial positions for multi-point dragging
const initialPointPositions = new Map();

// Get mouse position in image coordinates
export function getMousePos(e) {
    const rect = UI.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left - State.offsetX) / State.scale;
    const y = (e.clientY - rect.top - State.offsetY) / State.scale;
    return { x, y };
}

// Draw the canvas with image and points
export function draw() {
    if (!State.currentImage) {
        console.debug('Canvas.draw: no currentImage available');
        return;
    }
    // Ensure we have a drawing context (recover after hot reloads)
    if (!UI.ctx && UI.canvas) {
        try {
            UI.setCtx(UI.canvas.getContext('2d'));
            console.debug('Canvas.draw: recovered canvas context');
        } catch (e) {
            console.warn('Canvas.draw: failed to recover canvas context', e);
        }
    }
    if (!UI.ctx) {
        console.warn('Canvas.draw: no canvas context - cannot draw');
        return;
    }
    
    
    UI.ctx.clearRect(0, 0, UI.canvas.width, UI.canvas.height);
    
    UI.ctx.save();
    UI.ctx.translate(State.offsetX, State.offsetY);
    UI.ctx.scale(State.scale, State.scale);
    
    UI.ctx.drawImage(State.currentImage, 0, 0);
    
    // Draw added points (blue or grey if inactive)
    State.addedPoints.forEach((p, i) => {
        // Check selection status
        const isSelected = selectedIndices.has(i);
        
        // Determine fill color
        if (isSelected) {
            UI.ctx.fillStyle = '#FF0000'; // Red for selected points
        } else {
            UI.ctx.fillStyle = p.inactive ? '#808080' : 'blue';
        }
        
        UI.ctx.strokeStyle = isSelected ? 'black' : 'white';
        UI.ctx.lineWidth = (isSelected ? 3 : 2) / State.scale;
        
        UI.ctx.beginPath();
        UI.ctx.arc(p.x_img, p.y_img, 5 / State.scale, 0, 2 * Math.PI);
        UI.ctx.fill();
        UI.ctx.stroke();
        
        // Label
        UI.ctx.fillStyle = isSelected ? '#FF0000' : 'white';
        UI.ctx.strokeStyle = 'black';
        UI.ctx.lineWidth = 3 / State.scale;
        UI.ctx.font = `${14 / State.scale}px Arial`;
        let label = p.desc;
        // Use z_world if z is undefined
        let altitude = (typeof p.z === 'number') ? p.z : (typeof p.z_world === 'number' ? p.z_world : undefined);
        if (State.displayAltitude && typeof altitude === 'number') {
            let displayAlt = altitude;
            let unit = 'm';
            if (State.altitudeUnit === 'feet') {
                displayAlt = altitude * 3.28084;
                unit = 'ft';
            }
            label += ` (${displayAlt.toFixed(1)} ${unit})`;
        }
        UI.ctx.strokeText(label, p.x_img + 8 / State.scale, p.y_img - 8 / State.scale);
        UI.ctx.fillText(label, p.x_img + 8 / State.scale, p.y_img - 8 / State.scale);
    });
    
    // Draw projected points (red box + line)
    if (UI.showProjectedCheckbox.checked && State.projectedPoints.length > 0) {
        State.projectedPoints.forEach(p => {
            if (p.x !== null && p.y !== null) {
                // Find corresponding added point for source position
                const addedPoint = State.addedPoints.find(ap => ap.desc === p.desc);
                if (addedPoint) {
                    // Calculate reprojection error
                    const dx = p.x - addedPoint.x_img;
                    const dy = p.y - addedPoint.y_img;
                    const error = Math.sqrt(dx * dx + dy * dy);
                    
                    // Color based on error: green (<10px), orange (10-50px), red (>50px)
                    let lineColor, boxColor;
                    if (error < 10) {
                        lineColor = 'rgba(0, 200, 0, 0.7)';
                        boxColor = 'rgba(0, 200, 0, 0.3)';
                    } else if (error < 50) {
                        lineColor = 'rgba(255, 140, 0, 0.7)';
                        boxColor = 'rgba(255, 140, 0, 0.3)';
                    } else {
                        lineColor = 'rgba(255, 0, 0, 0.7)';
                        boxColor = 'rgba(255, 0, 0, 0.3)';
                    }
                    
                    // Draw line and transparent box at PROJECTED location (optimized result)
                    UI.ctx.strokeStyle = lineColor;
                    UI.ctx.lineWidth = 2 / State.scale;
                    UI.ctx.beginPath();
                    UI.ctx.moveTo(addedPoint.x_img, addedPoint.y_img);
                    UI.ctx.lineTo(p.x, p.y);
                    UI.ctx.stroke();

                    UI.ctx.fillStyle = boxColor;
                    UI.ctx.strokeStyle = lineColor.replace('0.7', '0.8');
                    UI.ctx.lineWidth = 2 / State.scale;
                    const boxSize = 10 / State.scale;
                    UI.ctx.fillRect(p.x - boxSize/2, p.y - boxSize/2, boxSize, boxSize);
                    UI.ctx.strokeRect(p.x - boxSize/2, p.y - boxSize/2, boxSize, boxSize);
                    
                    // Draw error text (optional)
                    // Draw error text only when enabled
                    if (State.showPixelErrors) {
                        UI.ctx.fillStyle = 'white';
                        UI.ctx.strokeStyle = 'black';
                        UI.ctx.lineWidth = 3 / State.scale;
                        UI.ctx.font = `${12 / State.scale}px Arial`;
                        const errorText = `${error.toFixed(1)}px`;
                        UI.ctx.strokeText(errorText, p.x + 8 / State.scale, p.y + 15 / State.scale);
                        UI.ctx.fillText(errorText, p.x + 8 / State.scale, p.y + 15 / State.scale);
                    }
                }
            }
        });
    }
    
    UI.ctx.restore();
}

// Export canvas as PNG image
export function exportCanvasAsImage(filename = null) {
    if (!UI.canvas || !State.currentImage) {
        console.error('Canvas.exportCanvasAsImage: no canvas or image available');
        return false;
    }
    
    try {
        // Get canvas as data URL
        const dataURL = UI.canvas.toDataURL('image/png');
        
        // Generate filename from current image or use default
        const exportFilename = filename || 
            (State.currentImageFile?.name?.replace(/\.[^.]+$/, '') + '_annotated.png') ||
            'annotated_image.png';
        
        // Create download link
        const link = document.createElement('a');
        link.href = dataURL;
        link.download = exportFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        return true;
    } catch (e) {
        console.error('Canvas.exportCanvasAsImage failed:', e);
        return false;
    }
}

// Export the original-resolution image with all visible points as a JPG
export function exportImageWithPointsAsJpg(filename = null) {
    if (!State.currentImage) {
        console.error('Canvas.exportImageWithPointsAsJpg: no image available');
        return false;
    }

    try {
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = State.currentImage.width;
        exportCanvas.height = State.currentImage.height;
        const ctx = exportCanvas.getContext('2d');
        if (!ctx) {
            console.error('Canvas.exportImageWithPointsAsJpg: could not create 2D context');
            return false;
        }

        ctx.drawImage(State.currentImage, 0, 0, exportCanvas.width, exportCanvas.height);

        // Draw point markers at original image resolution
        State.addedPoints.forEach((p, i) => {
            const isSelected = selectedIndices.has(i);
            const fillStyle = isSelected ? '#FF0000' : (p.inactive ? '#808080' : 'blue');
            ctx.fillStyle = fillStyle;
            ctx.strokeStyle = isSelected ? 'black' : 'white';
            ctx.lineWidth = isSelected ? 3 : 2;
            ctx.beginPath();
            ctx.arc(p.x_img, p.y_img, 5, 0, 2 * Math.PI);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = isSelected ? '#FF0000' : 'white';
            ctx.strokeStyle = 'black';
            ctx.lineWidth = 3;
            ctx.font = '14px Arial';
            let label = p.desc;
            const altitude = (typeof p.z === 'number') ? p.z : (typeof p.z_world === 'number' ? p.z_world : undefined);
            if (State.displayAltitude && typeof altitude === 'number') {
                let displayAlt = altitude;
                let unit = 'm';
                if (State.altitudeUnit === 'feet') {
                    displayAlt = altitude * 3.28084;
                    unit = 'ft';
                }
                label += ` (${displayAlt.toFixed(1)} ${unit})`;
            }
            ctx.strokeText(label, p.x_img + 8, p.y_img - 8);
            ctx.fillText(label, p.x_img + 8, p.y_img - 8);
        });

        if (UI.showProjectedCheckbox?.checked && State.projectedPoints.length > 0) {
            State.projectedPoints.forEach(p => {
                if (p.x !== null && p.y !== null) {
                    const addedPoint = State.addedPoints.find(ap => ap.desc === p.desc);
                    if (!addedPoint) return;

                    const dx = p.x - addedPoint.x_img;
                    const dy = p.y - addedPoint.y_img;
                    const error = Math.sqrt(dx * dx + dy * dy);

                    let lineColor, boxColor;
                    if (error < 10) {
                        lineColor = 'rgba(0, 200, 0, 0.7)';
                        boxColor = 'rgba(0, 200, 0, 0.3)';
                    } else if (error < 50) {
                        lineColor = 'rgba(255, 140, 0, 0.7)';
                        boxColor = 'rgba(255, 140, 0, 0.3)';
                    } else {
                        lineColor = 'rgba(255, 0, 0, 0.7)';
                        boxColor = 'rgba(255, 0, 0, 0.3)';
                    }

                    ctx.strokeStyle = lineColor;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(addedPoint.x_img, addedPoint.y_img);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();

                    ctx.fillStyle = boxColor;
                    ctx.strokeStyle = lineColor.replace('0.7', '0.8');
                    ctx.lineWidth = 2;
                    const boxSize = 10;
                    ctx.fillRect(p.x - boxSize / 2, p.y - boxSize / 2, boxSize, boxSize);
                    ctx.strokeRect(p.x - boxSize / 2, p.y - boxSize / 2, boxSize, boxSize);

                    if (State.showPixelErrors) {
                        ctx.fillStyle = 'white';
                        ctx.strokeStyle = 'black';
                        ctx.lineWidth = 3;
                        ctx.font = '12px Arial';
                        const errorText = `${error.toFixed(1)}px`;
                        ctx.strokeText(errorText, p.x + 8, p.y + 15);
                        ctx.fillText(errorText, p.x + 8, p.y + 15);
                    }
                }
            });
        }

        const exportFilename = filename ||
            (State.currentImageFile?.name?.replace(/\.[^.]+$/, '') + '_with_points.jpg') ||
            'image_with_points.jpg';

        const link = document.createElement('a');
        link.href = exportCanvas.toDataURL('image/jpeg', 0.92);
        link.download = exportFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return true;
    } catch (e) {
        console.error('Canvas.exportImageWithPointsAsJpg failed:', e);
        return false;
    }
}

// Find point at coordinates
export function findPointAt(x, y, threshold = 10) {
    for (let i = State.addedPoints.length - 1; i >= 0; i--) {
        const p = State.addedPoints[i];
        const dx = p.x_img - x;
        const dy = p.y_img - y;
        if (Math.sqrt(dx * dx + dy * dy) < threshold / State.scale) {
            return i;
        }
    }
    return -1;
}

// Mouse event handlers
export function handleMouseDown(e, showEditPointMenuFunc, showPointSelectionModalFunc) {
    if (!State.currentImage) return;
    
    const pos = getMousePos(e);
    State.setStartX(e.clientX);
    State.setStartY(e.clientY);
    State.setStartMousePos({ x: pos.x, y: pos.y });
    
    if (e.button === 0) { // Left click
        const hitIndex = findPointAt(pos.x, pos.y);
        
        if (hitIndex !== -1) {
            // Handle Selection Logic
            if (e.ctrlKey || e.shiftKey) {
                // Toggle selection
                if (selectedIndices.has(hitIndex)) {
                    selectedIndices.delete(hitIndex);
                } else {
                    selectedIndices.add(hitIndex);
                }
            } else {
                // Determine if we should clear previous selection
                // If clicking an unselected point, clear others and select this one
                if (!selectedIndices.has(hitIndex)) {
                    selectedIndices.clear();
                    selectedIndices.add(hitIndex);
                }
                // If clicking a selected point, keep selection (to allow group drag)
            }
        } else {
            // Clicked empty space: clear selection unless modifier held
            if (!e.ctrlKey && !e.shiftKey) {
                selectedIndices.clear();
            }
        }

        draw(); // Refresh colors

        if (hitIndex !== -1) {
            // Don't allow dragging inactive points on the image
            if (!State.addedPoints[hitIndex].inactive) {
                State.setIsDraggingPoint(true);
                State.setDraggedPointIndex(hitIndex);
                
                // Prepare for multi-drag: store initial positions for ALL selected points
                initialPointPositions.clear();
                selectedIndices.forEach(idx => {
                    const p = State.addedPoints[idx];
                    if (p) { // Safety check
                        initialPointPositions.set(idx, { x: p.x_img, y: p.y_img });
                    }
                });
            }
        }
    } else if (e.button === 1 || e.button === 2) { // Middle or right click - pan
        State.setIsDragging(true);
    }
}

export function handleMouseMove(e) {
    if (!State.currentImage) return;
    
    const pos = getMousePos(e);
    UI.cursorPos.textContent = `${Math.round(pos.x)}, ${Math.round(pos.y)}`;
    
    if (State.isDraggingPoint && State.draggedPointIndex !== -1) {
        // Calculate movement delta from start
        const dx = pos.x - State.startMousePos.x;
        const dy = pos.y - State.startMousePos.y;

        // Apply delta to all selected points
        selectedIndices.forEach(idx => {
            const initial = initialPointPositions.get(idx);
            const point = State.addedPoints[idx];
            
            // Only move if we have initial data and point isn't inactive
            if (initial && point && !point.inactive) {
                point.x_img = initial.x + dx;
                point.y_img = initial.y + dy;
            }
        });
        
        draw();
    } else if (State.isDragging) {
        const dx = e.clientX - State.startX;
        const dy = e.clientY - State.startY;
        State.setOffsetX(State.offsetX + dx);
        State.setOffsetY(State.offsetY + dy);
        State.setStartX(e.clientX);
        State.setStartY(e.clientY);
        draw();
    } else if (e.buttons === 1 && State.startMousePos) {
        const moved = Math.abs(pos.x - State.startMousePos.x) > 5 || Math.abs(pos.y - State.startMousePos.y) > 5;
        if (moved && !State.isDraggingPoint) {
            State.setIsDragging(true);
        }
    }
}

export function handleMouseUp(e, showEditPointMenuFunc, showPointSelectionModalFunc, autoSaveFunc) {
    if (!State.currentImage) return;
    
    if (State.startMousePos === null) {
        return;
    }
    
    const pos = getMousePos(e);
    const hasMoved = Math.abs(pos.x - State.startMousePos.x) > 5 || Math.abs(pos.y - State.startMousePos.y) > 5;
    
    // Only handle click actions if we didn't drag
    if (e.button === 0 && !hasMoved && !State.isDragging) {
        const hitIndex = findPointAt(pos.x, pos.y);
        
        // If modifier key was used to toggle selection, do NOT show the edit menu
        const isSelectionToggle = e.ctrlKey || e.shiftKey;
        
        if (hitIndex !== -1) {
            if (!isSelectionToggle) {
                // Standard click: show menu
                const point = State.addedPoints[hitIndex];
                showEditPointMenuFunc(hitIndex, point, pos, e);
            }
        } else {
            // Check if click is within image bounds before showing selection modal
            const isWithinImageBounds = pos.x >= 0 && pos.y >= 0 && 
                                       pos.x <= State.currentImage.width && 
                                       pos.y <= State.currentImage.height;
            
            // Only add new point if not doing selection logic AND within image bounds
            if (!isSelectionToggle && isWithinImageBounds) {
                showPointSelectionModalFunc(pos);
            }
        }
    }
    
    State.setIsDragging(false);
    const wasPointDragged = State.isDraggingPoint && hasMoved;
    const draggedPoint = State.draggedPointIndex !== -1 ? State.addedPoints[State.draggedPointIndex] : null; // Keep reference for autoSave logic
    
    State.setIsDraggingPoint(false);
    State.setDraggedPointIndex(-1);
    State.setStartMousePos(null);
    initialPointPositions.clear(); // Clear drag cache
    
    if (wasPointDragged && draggedPoint) {
        autoSaveFunc();
        // Only center map if dragging a SINGLE point, to avoid chaos
        if (selectedIndices.size === 1 && draggedPoint.lat && draggedPoint.lon) {
             if (State.map) State.map.setView([draggedPoint.lat, draggedPoint.lon], 16);
        }
    }
}

export function handleWheel(e) {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    zoom(delta);
}

export function zoom(factor) {
    if (!State.currentImage) return;
    
    const newScale = State.scale * factor;
    if (newScale < 0.1 || newScale > 10) return;
    
    const cx = UI.canvas.width / 2;
    const cy = UI.canvas.height / 2;
    
    State.setOffsetX(cx - (cx - State.offsetX) * (newScale / State.scale));
    State.setOffsetY(cy - (cy - State.offsetY) * (newScale / State.scale));
    
    State.setScale(newScale);
    draw();
}

export function resetZoom() {
    if (!State.currentImage) return;
    
    const container = UI.canvas.parentElement;
    UI.canvas.width = container.clientWidth;
    UI.canvas.height = container.clientHeight;
    
    const scaleX = UI.canvas.width / State.currentImage.width;
    const scaleY = UI.canvas.height / State.currentImage.height;
    State.setScale(Math.min(scaleX, scaleY) * 0.9);
    
    State.setOffsetX((UI.canvas.width - State.currentImage.width * State.scale) / 2);
    State.setOffsetY((UI.canvas.height - State.currentImage.height * State.scale) / 2);
    
    draw();
}

export function handleKeyDown(e, onUpdate) {
    if (selectedIndices.size === 0) return false;
    
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' ? 0.5 : -0.5;
        let changed = false;
        
        selectedIndices.forEach(idx => {
            const p = State.addedPoints[idx];
            if (p) {
                // Update Z/Altitude
                // We prioritize z_world as the canonical 3D coordinate
                if (typeof p.z_world === 'number') {
                    p.z_world += delta;
                    // Keep other properties in sync if they exist
                    if (typeof p.z === 'number') p.z = p.z_world;
                    if (typeof p.alt === 'number') p.alt = p.z_world;
                    changed = true;
                } else if (typeof p.z === 'number') {
                    p.z += delta;
                    if (typeof p.z_world === 'undefined') p.z_world = p.z;
                    else p.z_world = p.z; // sync
                    if (typeof p.alt === 'number') p.alt = p.z;
                    changed = true;
                }
            }
        });
        
        if (changed) {
            if (onUpdate) onUpdate();
            draw();
        }
        return true;
    }
    return false;
}
