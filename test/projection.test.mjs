import test from 'node:test';
import assert from 'node:assert/strict';

import { projectPoint } from '../src/projections.js';
import { calculateOptimizationCost } from '../src/optimizer.js';
import * as Camera from '../js/modules/camera.js';

function makeCamera(azimuth = 0, tilt = 0, roll = 0) {
  return {
    position: { x: 0, y: 0, z: 0 },
    angles: { azimuth, tilt, roll },
    focal: 50,
    sensorSize: [36, 24],
    distortion: 0,
  };
}

test('camera-local left/right is mirrored correctly onto image pixels', () => {
  const imageSize = [1000, 1000];
  const forwardCam = makeCamera(0, 0, 0);
  const eastCam = makeCamera(90, 0, 0);

  const forwardLeft = projectPoint({ x: -500, y: 1000, z: 0 }, forwardCam, imageSize);
  const forwardRight = projectPoint({ x: 500, y: 1000, z: 0 }, forwardCam, imageSize);
  const eastRight = projectPoint({ x: 1000, y: -500, z: 0 }, eastCam, imageSize);
  const eastLeft = projectPoint({ x: 1000, y: 500, z: 0 }, eastCam, imageSize);

  assert.ok(forwardLeft && forwardLeft.x < 500, 'left-of-center world point must land left of the image center');
  assert.ok(forwardRight && forwardRight.x > 500, 'right-of-center world point must land right of the image center');
  assert.ok(eastRight && eastRight.x > 500, 'east-right point must map to the right half of the image');
  assert.ok(eastLeft && eastLeft.x < 500, 'east-left point must map to the left half of the image');
});

test('Lat/Lon optimization flags stay attached to the correct visible axis in lat/lon mode', () => {
  const visible = [true, false, false];
  const hidden = Camera.getHiddenPositionOptimizableFlags(visible, 'latlon');
  const roundTrip = Camera.getVisiblePositionOptimizableFlags(hidden, 'latlon');

  assert.deepEqual(hidden, [false, true, false], 'Lat must map to hidden Y and Lon must map to hidden X');
  assert.deepEqual(roundTrip, visible, 'Round-tripping must preserve the original selection');
});

test('camera poses with points behind the camera are strongly penalized', () => {
  const imageSize = [1000, 1000];
  const validPoint = { x_world: 0, y_world: 1000, z_world: 0, x_img: 500, y_img: 500 };
  const invalidPoint = { x_world: 0, y_world: -1000, z_world: 0, x_img: 500, y_img: 500 };

  const facingCamera = {
    position: { x: 0, y: 0, z: 0 },
    angles: { azimuth: 0, tilt: 0, roll: 0 },
    focal: 50,
    sensorSize: [36, 24],
    distortion: 0
  };

  const behindCamera = {
    position: { x: 0, y: 0, z: 0 },
    angles: { azimuth: 0, tilt: 0, roll: 0 },
    focal: 50,
    sensorSize: [36, 24],
    distortion: 0
  };

  assert.ok(projectPoint({ x: 0, y: 1000, z: 0 }, facingCamera, imageSize), 'point should be in front of the camera in the valid pose');
  assert.equal(projectPoint({ x: 0, y: -1000, z: 0 }, behindCamera, imageSize), null, 'point should be behind the camera in the invalid pose');

  const validCost = calculateOptimizationCost([validPoint], facingCamera, imageSize);
  const invalidCost = calculateOptimizationCost([invalidPoint], facingCamera, imageSize);

  assert.ok(Number.isFinite(validCost), 'valid pose should not be rejected');
  assert.ok(invalidCost > validCost, 'behind-camera pose should incur a strong penalty');
  assert.ok(invalidCost > 1e5, 'barrier penalty should be large enough to keep invalid poses out of optimization');
});
