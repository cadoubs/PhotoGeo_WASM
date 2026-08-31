# PhotoGeo WASM - Quick User Guide

## What You'll See After Optimization

When you click **"🎯 Optimize Parameters"**, the optimization completes and shows:

```
Optimization complete! Error: 0.45 px | Position: ±2.5m (X/Y) ±3.8m (Z) | Improved 87%
```

## What This Means

### 📊 Error: 0.45 px
- **Average pixel mismatch** in your image
- Basically: how well the points line up
- **Good result**: < 1.5 px
- **OK result**: 1.5 - 3 px  
- **Problem**: > 3 px (check your setup)

### 📍 Position: ±2.5m (X/Y) 
- **Horizontal accuracy** (realistic estimate)
- You're accurate to **within a few meters** horizontally
- Good enough for most practical uses
- Don't expect sub-meter precision from this tool

### 📏 ±3.8m (Z)
- **Altitude/height accuracy**
- Altitude is harder to estimate precisely
- Plan for **a few meters of uncertainty** vertically
- This is normal and expected

### 📈 Improved 87%
- **How much better** after optimization
- Reduction from initial error
- > 50% = Good improvement
- < 30% = Maybe your initial guess was already decent

## Realistic Examples

### ✅ Good Result
```
Optimization complete! Error: 0.6 px | Position: ±1.5m (X/Y) ±2.2m (Z) | Improved 76%
```
- Points match reasonably well
- Accurate to a few meters
- Solid practical result

### ⚠️ Acceptable Result  
```
Optimization complete! Error: 1.8 px | Position: ±3m (X/Y) ±4.5m (Z) | Improved 60%
```
- Moderate accuracy
- Within 5 meters likely
- OK for rough surveys

### ❌ Not Great
```
Optimization complete! Error: 4+ px | Position: ±6m (X/Y) ±9m (Z) | Improved 20%
```
- Poor alignment
- Large error margin
- Check your initial camera position and control points

## Getting Better Results

### 1. **Start with good initial position**
- Use GPS if you have it (±100m is fine)
- If not, make your best guess
- The better your starting point, the better the result

### 2. **Use enough control points**
- Minimum: 4-5 points
- Better: 8-10 points
- Spread them **across the whole image**, not clustered

### 3. **Verify your camera info**
- Focal length (from EXIF or specs)
- Sensor dimensions (not image size!)
- Image resolution

### 4. **Click carefully on points**
- Be consistent - click the same spot each time
- Use distinctive features (corners, edges, etc.)
- Avoid reflections and fuzzy areas

### 5. **Point geometry matters**
- Points should form a pattern, not a line
- Mix near and far points if possible
- Spread across entire image helps

## Typical Accuracy (Realistic)

This is a **JavaScript browser tool**, not professional photogrammetry software. Expect:

| Scenario | Expected Accuracy | Notes |
|---|---|---|
| Close building shots (10-30m) | ±1-3m | Easiest case |
| Aerial survey (100-300m) | ±3-10m | Altitude is harder |
| Landscape/distance (500m+) | ±5-20m | Thin margin of error |

**Key point**: A few meters of error is **success** for this tool!

## Troubleshooting

### Points don't align well (high pixel error)
- Make sure you're clicking on the SAME spot each time
- Use distinctive features (corners, marked points)
- Check that your control points are at the location you think they are
- Add more control points

### Position error seems very large
- This is **normal** for a JavaScript tool
- A few meters of error is expected
- Use results as a rough estimate, not precise coordinates
- For professional work, use dedicated photogrammetry software

### Only small improvement (<30%)
- Your initial position might already be close
- Check if you have enough control points (minimum 5)
- Verify control point accuracy - one bad point ruins it
- Spread points more across the image

### Optimization doesn't change anything
- All parameters might already be optimized
- Check: are you actually selecting parameters to optimize (checkboxes)?
- Try starting with a worse initial position on purpose

## What This Tool Is Good For

✅ **Quick rough positioning** from photos  
✅ **Ballpark camera location** estimates  
✅ **Relative measurements** between points  
✅ **No-backend alternative** to heavy software  
✅ **Learning photogrammetry** basics  

## What This Tool Is NOT

❌ Professional survey-grade accuracy  
❌ Sub-meter precision  
❌ Replacing licensed photogrammetry software  
❌ Production mapping systems  

---

## Quick Checklist

Before optimizing:
- [ ] Loaded an image
- [ ] Set reasonable initial camera position (GPS or guess)
- [ ] Entered camera focal length  
- [ ] Entered sensor size (not image size!)
- [ ] Clicked 5+ control points on the image
- [ ] Checked which parameters to optimize
- [ ] Confirmed control point coordinates are reasonable

After optimizing:
- [ ] Check pixel error is < 3 px (good) or < 5 px (acceptable)
- [ ] Position error in few meters = success
- [ ] Download results if happy
- [ ] Remember: these are estimates, not precise measurements
