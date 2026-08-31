/**
 * UI Element References
 * All DOM element references used across the application
 */

// Canvas elements
export let canvasContainer = null;
export let canvas = null;
export let ctx = null;

// UI elements
export let pointsList = null;
export let pointCount = null;
export let saveBtn = null;
export let saveExifBtn = null;
export let optimizeBtn = null;
export let statusMessage = null;
export let cursorPos = null;
export let showProjectedCheckbox = null;
export let currentFilename = null;

// Setters
export function setCanvasContainer(el) { canvasContainer = el; }
export function setCanvas(el) { canvas = el; }
export function setCtx(context) { ctx = context; }
export function setPointsList(el) { pointsList = el; }
export function setPointCount(el) { pointCount = el; }
export function setSaveBtn(el) { saveBtn = el; }
export function setSaveExifBtn(el) { saveExifBtn = el; }
export function setOptimizeBtn(el) { optimizeBtn = el; }
export function setStatusMessage(el) { statusMessage = el; }
export function setCursorPos(el) { cursorPos = el; }
export function setShowProjectedCheckbox(el) { showProjectedCheckbox = el; }
export function setCurrentFilename(el) { currentFilename = el; }

// Getters
export function getCanvasContainer() { return canvasContainer; }
export function getCanvas() { return canvas; }
export function getCtx() { return ctx; }
export function getPointsList() { return pointsList; }
export function getPointCount() { return pointCount; }
export function getSaveBtn() { return saveBtn; }
export function getSaveExifBtn() { return saveExifBtn; }
export function getOptimizeBtn() { return optimizeBtn; }
export function getStatusMessage() { return statusMessage; }
export function getCursorPos() { return cursorPos; }
export function getShowProjectedCheckbox() { return showProjectedCheckbox; }
export function getCurrentFilename() { return currentFilename; }
export function getExportDbBtn() { return document.getElementById('exportDbBtn'); }
export function getImportDbBtn() { return document.getElementById('importDbBtn'); }
export function getLoadTxtBtn() { return document.querySelector('.load-txt-btn'); }
export function getResetZoomBtn() { return document.getElementById('resetZoom'); }
// offset-related UI removed

// Initialize all UI elements
export function initializeUIElements() {
    setCanvasContainer(document.getElementById('canvasContainer'));
    setCanvas(document.getElementById('imageCanvas'));
    setCtx(canvas?.getContext('2d'));
    setPointsList(document.getElementById('pointsList'));
    setPointCount(document.getElementById('pointCount'));
    setSaveBtn(document.getElementById('saveBtn'));
    setSaveExifBtn(document.getElementById('saveExifBtn'));
    setOptimizeBtn(document.getElementById('optimizeBtn'));
    setStatusMessage(document.getElementById('statusMessage'));
    setCursorPos(document.getElementById('cursorPos'));
    setShowProjectedCheckbox(document.getElementById('showProjected'));
    setCurrentFilename(document.getElementById('currentFilename'));
}
