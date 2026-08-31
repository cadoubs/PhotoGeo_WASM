# Position Error Estimation - User Guide

## What You'll See After Optimization

When you click **"🎯 Optimize Parameters"** and the optimization completes, you'll now see a detailed status message:

```
Optimization complete! Error: 0.45 px | Position: ±0.25m (X/Y) ±0.38m (Z) | Improved 87.3%
```

## Breaking Down the Status Message

### 📊 Error: 0.45 px
- **What it means**: Average distance between observed and predicted point locations in the image
- **Units**: Pixels
- **Interpretation**: 
  - < 0.5 px = Excellent optimization
  - 0.5 - 1.5 px = Good optimization
  - > 2 px = May need better initial parameters

### 📍 Position: ±0.25m (X/Y)
- **What it means**: Horizontal position uncertainty in Lambert93 coordinates
- **Units**: Meters (X and Y components)
- **Interpretation**: Your camera position is accurate to within ±0.25 meters horizontally
- **Depends on**:
  - Distance to control points
  - Focal length
  - Image resolution
  - Sensor size

### 📏 ±0.38m (Z)
- **What it means**: Altitude/elevation position uncertainty
- **Units**: Meters
- **Interpretation**: Your camera altitude is accurate to within ±0.38 meters vertically
- **Usually larger than X/Y** because altitude is more sensitive to small angle errors

### 📈 Improved 87.3%
- **What it means**: Reduction in reprojection error from initial to optimized state
- **Calculation**: (initial_error - final_error) / initial_error × 100%
- **Interpretation**:
  - > 80% = Excellent improvement
  - 50-80% = Good improvement
  - < 50% = Poor improvement (check initial parameters)

## Example Scenarios

### ✅ Good Result
```
Optimization complete! Error: 0.35 px | Position: ±0.15m (X/Y) ±0.22m (Z) | Improved 92%
```
- Low pixel error
- Sub-meter accuracy
- High confidence in results

### ⚠️ Moderate Result
```
Optimization complete! Error: 1.2 px | Position: ±0.80m (X/Y) ±1.10m (Z) | Improved 65%
```
- Acceptable pixel error
- Meter-level accuracy
- Moderate confidence

### ❌ Poor Result
```
Optimization complete! Error: 3.5 px | Position: ±2.40m (X/Y) ±3.20m (Z) | Improved 25%
```
- High pixel error
- Multi-meter uncertainty
- Low confidence - check your setup

## How to Improve Results

### 1. **More Control Points**
- Use at least 5-10 points
- Spread them across the entire image
- Ensures better camera parameter estimation

### 2. **Better Initial Camera Position**
- Start with accurate GPS coordinates (±100m)
- Use known reference points
- Rough initial position matters

### 3. **Accurate Camera Calibration**
- Verify focal length (use EXIF or camera specs)
- Check sensor size (not image size!)
- Ensure correct camera model

### 4. **High-Quality Image Annotations**
- Click precisely on point centers
- Avoid image edges where distortion is highest
- Use high-resolution images if possible

### 5. **Better Control Point Distribution**
- Points should form a triangle or larger polygon
- Avoid all points in a line
- Use points at different distances if possible

## Understanding Position Error

### When position error seems too large...
1. **Check your scale**: Error is in meters. A ±2m uncertainty might be acceptable for a 500m survey.
2. **Consider distance**: Errors scale with distance to camera. Farther objects = larger uncertainty.
3. **Review control points**: Are they accurately placed? Are they well-distributed?

### When position error seems too small...
1. **1cm minimum**: Error is floored at 1cm to prevent unrealistic estimates.
2. **Very close range**: Close-range photogrammetry (< 50m) naturally has lower error.
3. **High resolution**: High image resolution reduces per-pixel error.

## Typical Accuracy by Application

| Application | Distance | Expected Error | Notes |
|---|---|---|---|
| Aerial Survey | 100-500m | ±0.5-2m | Depends on altitude |
| Building Documentation | 10-50m | ±0.1-0.5m | Close-range precision |
| Street-Level Photos | 5-20m | ±0.05-0.2m | Very high accuracy possible |
| Landscape Photography | 50-1000m | ±1-5m | Long baseline increases error |

## Advanced: Interpreting GSD

The error estimation uses **Ground Sample Distance (GSD)**, which represents how many millimeters each image pixel represents in the real world.

Example:
- High-altitude aerial: 100 mm/pixel (each pixel represents 10cm on ground)
- Close-range building: 2 mm/pixel (each pixel represents 2mm on surface)
- Street-level: 1-5 mm/pixel

**Smaller GSD = Better accuracy at pixel level = Lower position error**

## Tips for Consistent Results

### ✅ Do This
- Use the same camera for all images
- Keep consistent zoom level
- Place control points on distinct, natural features
- Use multiple images from different angles
- Verify control point coordinates before optimization

### ❌ Don't Do This
- Mix different camera focal lengths
- Zoom in and out between shots
- Place points on edges or reflective surfaces
- Use only a few closely-spaced points
- Trust coordinates without verification

## Troubleshooting

### Very High Error After Optimization
**Possible causes:**
- Wrong focal length
- Wrong sensor size
- Wrong image resolution
- Bad initial camera position (>1000m away)
- Poor control point distribution
- Control points too close together

**Solution:**
- Double-check camera parameters
- Verify control point accuracy
- Use more points spread across image
- Start with better initial position estimate

### Minimal Error Reduction (<30%)
**Possible causes:**
- Initial camera parameters already accurate
- Control points have errors
- Too few control points (minimum 3, better 5+)
- Points all in one region of image

**Solution:**
- Check if initial error was already small
- Verify control point accuracy
- Add more points across full image
- Spread points more evenly

### Position Error Seems Unrealistic
**Possible causes:**
- Unusually high/low focal length
- Unusual sensor size (verify against specs)
- Very long baseline to control points
- Extreme camera angles

**Solution:**
- Verify camera intrinsics
- Check point distance calculations
- Review camera angles (tilt, azimuth, roll)
- Consult camera specifications

## Next Steps

1. **Export Results**: Download optimized `.txt` file
2. **Check EXIF**: If available, embed optimized parameters in image EXIF
3. **Use in GIS**: Import optimized coordinates into mapping software
4. **Compare**: Compare results with ground truth if available
5. **Iterate**: Refine with additional control points if needed

## For More Details

See:
- `ERROR_ESTIMATION.md` - Technical details of error calculation
- `IMPLEMENTATION_SUMMARY.md` - Implementation details
- `README.md` - General PhotoGeo documentation
