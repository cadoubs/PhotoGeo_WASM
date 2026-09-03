import test from 'node:test';
import assert from 'node:assert/strict';

import { projectPoint } from '../src/projections.js';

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
