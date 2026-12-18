import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cameraPoints, solarLayout } from '../src/camera/cameraConfig.js';
import { createCameraController } from '../src/camera/cameraController.js';
import { approachProgress, earthPath } from '../src/camera/earthPath.js';

const vector = point => new THREE.Vector3().copy(point);
const forward = vector(cameraPoints.B.lookAt).sub(cameraPoints.B.position).normalize();
const neptune = new THREE.Vector3(-153.5726986702, 341.9143392118, -108.9140750879);
const { points, routes } = earthPath(neptune, forward, new THREE.Quaternion());
const camera = new THREE.PerspectiveCamera();
const controller = createCameraController(camera, points, routes);

test('AB 的位置、观察目标可独立控制，B 两边的姿态相同', () => {
  controller.updateRoute('AB', 0.5, 0.25);
  assert.ok(camera.position.distanceTo(vector(points.A.position).lerp(points.B.position, 0.5)) < 1e-9);
  assert.ok(controller.getState().lookAt.distanceTo(vector(points.A.lookAt).lerp(points.B.lookAt, 0.25)) < 1e-9);
  controller.updateRoute('AB', 1);
  const b = controller.getState();
  controller.updateRoute('BC', 0);
  assert.deepEqual(controller.getState(), b);
});

test('BC 的来回采样符合三次贝塞尔，C 永远瞄准白色海王星', () => {
  const { control1, control2 } = routes.BC;
  for (const t of [0, 0.3, 0.8, 1, 0.8, 0.3, 0]) {
    const s = 1 - t;
    const ref = vector(points.B.position).multiplyScalar(s ** 3)
      .addScaledVector(control1, 3 * s * s * t)
      .addScaledVector(control2, 3 * s * t * t)
      .addScaledVector(points.C.position, t ** 3);
    controller.updateRoute('BC', t);
    assert.ok(camera.position.distanceTo(ref) < 1e-9);
  }
  controller.jumpTo('C');
  assert.deepEqual(controller.getState().lookAt, neptune);
  const range = Math.hypot(solarLayout.arrivalDistance, solarLayout.arrivalSide);
  assert.ok(Math.abs(camera.position.distanceTo(neptune) - range) < 1e-9);
  assert.equal(cameraPoints.C, undefined);
});

test('BC 末段减速不倒行，开关不影响起止点', () => {
  for (const amount of [0, 0.18, 1]) {
    let last = 0;
    for (let i = 0; i <= 1000; i++) {
      const p = approachProgress(i / 1000, amount);
      assert.ok(p >= last && p <= 1);
      if (i / 1000 <= 1 - amount) assert.equal(p, i / 1000);
      last = p;
    }
    assert.equal(last, 1);
  }
});
