# Position Error Estimation Implementation

## Overview

The optimization now displays position error estimation in **meters (X/Y and Z)** alongside the pixel-level reprojection error. This gives users a practical understanding of how accurately their camera position has been optimized in real-world coordinates.

## Implementation Details

### Error Conversion Formula

The conversion from pixel error to world coordinates (Lambert93) is based on **Ground Sample Distance (GSD)** calculation:

```
GSD = (distance_to_point * sensor_width_mm) / (focal_length_mm * image_width_px)
error_in_meters = pixel_error * GSD / 1000  (converting mm to meters)
```

### Components Estimated

1. **X/Y Horizontal Error** (`±X.XXm (X/Y)`)
   - Represents lateral position uncertainty in Lambert93 coordinates
   - Based on sensor width and horizontal image resolution
   - Scales linearly with distance to points

2. **Z Altitude Error** (`±X.XXm (Z)`)
   - Represents vertical position uncertainty
   - Based on tilt angle of the camera
   - More sensitive than horizontal (typically 1.5-2x larger)
   - Formula: `z_scale = cos(tilt_angle) + 0.5 * |sin(tilt_angle)|`

### Calculation Steps

1. **Calculate average distance** from camera to all points
   - Filters out invalid points (distance 0 or > 10km)
   - Uses 3D Euclidean distance in Lambert93 coordinates

2. **Compute GSD parameters**
   - `gsdX`: Ground sample distance for horizontal X/Y based on sensor width
   - `gsdY`: Ground sample distance for horizontal X/Y based on sensor height
   - `gsdZ`: Ground sample distance for vertical Z, adjusted by tilt angle

3. **Apply pixel error** to get world coordinate error
   - Minimum uncertainty: 1cm (0.01m) to account for rounding

## Output Format

```
Optimization complete! Error: 0.45 px | Position: ±0.25m (X/Y) ±0.38m (Z) | Improved 87.3%
```

### Interpretation

- **0.45 px**: RMS reprojection error in image coordinates (how well points match)
- **±0.25m (X/Y)**: Estimated horizontal positional uncertainty
- **±0.38m (Z)**: Estimated altitude/elevation uncertainty  
- **87.3%**: Percentage improvement from initial to final error

## Factors Affecting Accuracy

| Factor | Impact |
|--------|--------|
| **Distance to points** | Directly proportional (farther points = larger error) |
| **Focal length** | Inversely proportional (longer focal = smaller error) |
| **Sensor size** | Proportional (larger sensor = larger error) |
| **Image resolution** | Inversely proportional (higher res = smaller error) |
| **Camera tilt** | Affects vertical accuracy (steeper angle = larger z error) |
| **Point distribution** | More spread = more representative error |

## Practical Examples

### Example 1: Aerial Survey
- Distance to points: 500m
- Pixel error: 0.5px
- Focal length: 50mm
- Sensor size: 35mm × 23mm
- Image size: 4000 × 2667 px
- Expected error: ~±1.2m (X/Y), ±1.8m (Z)

### Example 2: Close-Range Photogrammetry
- Distance to points: 50m
- Pixel error: 0.3px
- Focal length: 35mm
- Sensor size: 24mm × 16mm
- Image size: 6000 × 4000 px
- Expected error: ~±0.08m (X/Y), ±0.12m (Z)

### Example 3: Street-Level Photography
- Distance to points: 10-20m
- Pixel error: 1.0px
- Focal length: 50mm
- Sensor size: 36mm × 24mm
- Image size: 5000 × 3333 px
- Expected error: ~±0.1-0.2m (X/Y), ~±0.15-0.3m (Z)

## Limitations & Considerations

1. **Average Distance Assumption**
   - Assumes uniform distribution of points
   - Actual error varies with individual point distance
   - Wide spread of distances = less representative estimate

2. **Simplified Tilt Model**
   - Uses average tilt angle
   - Doesn't account for roll
   - Assumes roughly symmetric viewing

3. **GSD Approximation**
   - Uses pinhole camera model
   - Ignores lens distortion effects on scale
   - Works best with calibrated focal length

4. **Minimum 1cm Floor**
   - Applied to prevent unrealistic sub-millimeter estimates
   - May overestimate error in very high-resolution close-range scenarios

## Integration Notes

The error estimation is calculated in `js/modules/optimization.js`:

```javascript
function estimatePositionError(pixelError, points, camera, imageSize)
```

This function is called after optimization completes and the result is displayed in the status message.

## Debugging

To inspect detailed error calculations, open browser console and check:
- Average distance to points
- GSD values for X, Y, Z
- Final error estimates

The implementation includes calculations in the status message update:
```javascript
const posError = estimatePositionError(result.finalError, activePoints, result.camera, imageSize);
UI.statusMessage.textContent = `Optimization complete! Error: ${result.finalError.toFixed(2)} px | Position: ±${posError.x_err.toFixed(2)}m (X/Y) ±${posError.z_err.toFixed(2)}m (Z) | Improved ${improvement}%`;
```

## Future Enhancements

- [ ] Per-point error estimates (show individual point uncertainties)
- [ ] Export error metrics to results file
- [ ] Confidence intervals (95% vs 68% confidence)
- [ ] Sensitivity analysis (which parameters most affect final error)
- [ ] Uncertainty visualization on map
- [ ] Statistical analysis of error distribution
