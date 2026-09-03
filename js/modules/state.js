/**
 * Global State Management
 * All shared state variables across the application
 */

// Image state
export let currentImage = null;
export let currentImageFile = null;
export let scale = 1.0;
export let offsetX = 0;
export let offsetY = 0;

// Interaction state
export let isDragging = false;
export let isDraggingPoint = false;
export let draggedPointIndex = -1;
export let startX = 0;
export let startY = 0;
export let startMousePos = null;

// Points data
export let addedPoints = [];
export let projectedPoints = [];
export let pointsDatabase = {};

// Map state
export let map = null;
export let mapMarkers = [];
export let cameraMarker = null;
export let fovCone = null;
export let fovSightLine = null;
export let errorCircle = null;
export let positionErrorXY = null;
export let highlightedMarker = null;
export let originalMarkerIcon = null;
export let cameraPosition = null;
export let mapViewInitialized = false;

// Map display offsets
// (Offsets removed) previously supported mapOffsetX/mapOffsetY

// Coordinate system preferences
export let coordinateSystem = 'latlon'; // 'latlon' or 'lambert93'
export let altitudeUnit = 'meters'; // 'meters' or 'feet'

// Canonical numeric camera object (populated by camera sync functions)
export let currentCameraNumeric = null;

export function setCurrentCameraNumeric(cam) { currentCameraNumeric = cam; }

// Altitude display toggle
// Load display defaults from localStorage when available
const _storedDisplayAltitude = (typeof localStorage !== 'undefined') ? localStorage.getItem('photogeo_displayAltitude') : null;
export let displayAltitude = _storedDisplayAltitude !== null ? (_storedDisplayAltitude === 'true') : true;

// Whether to display pixel reprojection error text on the image
const _storedShowPixelErrors = (typeof localStorage !== 'undefined') ? localStorage.getItem('photogeo_showPixelErrors') : null;
export let showPixelErrors = _storedShowPixelErrors !== null ? (_storedShowPixelErrors === 'true') : true;

// Setters for state that needs to be updated from other modules
export function setCurrentImage(img) { currentImage = img; }
export function setCurrentImageFile(file) { currentImageFile = file; }
export function setScale(s) { scale = s; }
export function setOffsetX(x) { offsetX = x; }
export function setOffsetY(y) { offsetY = y; }
export function setIsDragging(val) { isDragging = val; }
export function setIsDraggingPoint(val) { isDraggingPoint = val; }
export function setDraggedPointIndex(idx) { draggedPointIndex = idx; }
export function setStartX(x) { startX = x; }
export function setStartY(y) { startY = y; }
export function setStartMousePos(pos) { startMousePos = pos; }
export function setAddedPoints(points) { addedPoints = points; }
export function setProjectedPoints(points) { projectedPoints = points; }
export function setPointsDatabase(db) { pointsDatabase = db; }
export function setMap(m) { map = m; }
export function setMapMarkers(markers) { mapMarkers = markers; }
export function setCameraMarker(marker) { cameraMarker = marker; }
export function setFOVCone(cone) { fovCone = cone; }
export function setFOVSightLine(line) { fovSightLine = line; }
export function setErrorCircle(c) { errorCircle = c; }
export function setPositionErrorXY(val) { positionErrorXY = val; }
export function setHighlightedMarker(marker) { highlightedMarker = marker; }
export function setOriginalMarkerIcon(icon) { originalMarkerIcon = icon; }
export function setCameraPosition(pos) { cameraPosition = pos; }
export function setMapViewInitialized(val) { mapViewInitialized = val; }
// offset setters removed
export function setCoordinateSystem(sys) { coordinateSystem = sys; }
export function setAltitudeUnit(unit) { altitudeUnit = unit; }
export function setDisplayAltitude(val) { displayAltitude = val; }
export function setShowPixelErrors(val) { showPixelErrors = val; if (typeof localStorage !== 'undefined') localStorage.setItem('photogeo_showPixelErrors', val.toString()); }

// Undo stack for simple actions (e.g., point moves)
export let undoStack = [];
export function pushUndo(action) {
	if (!undoStack) undoStack = [];
	// keep stack limited
	const MAX = 200;
	undoStack.push(action);
	if (undoStack.length > MAX) undoStack.shift();
}
export function popUndo() {
	if (!undoStack || undoStack.length === 0) return null;
	return undoStack.pop();
}
export function clearUndo() {
	undoStack = [];
}
