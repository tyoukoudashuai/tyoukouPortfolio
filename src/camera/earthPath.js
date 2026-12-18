import * as THREE from 'three';
import { cameraPoints, solarLayout } from './cameraConfig.js';

// BC 的末段靠近白球时放大速度很快。只调整时间分配，不动贝塞尔控制点。
// 进入减速段时速度连续，到 C 时速度为零。
export function approachProgress(t, amount) {
  const span = THREE.MathUtils.clamp(amount, 0, 1);
  if (span === 0 || t <= 1 - span) return t;
  const r = (1 - t) / span;
  return 1 - span * r ** 4 * (4 - 3 * r);
}

// 在太阳系实际旋转、缩放完成后生成路径。每次构造都不改写配置文件中的值。
export function earthPath(solarNeptuneWorld, cameraForward, solarRotation) {
  // 太阳系平面最终的法线方向
  const flightUp = new THREE.Vector3(0, 1, 0)
    .applyQuaternion(solarRotation)
    .normalize();
  // 太阳系平面内的侧向方向
  const flightRight = new THREE.Vector3()
    .crossVectors(cameraForward, flightUp)
    .normalize();
  // B 点的世界坐标
  const flightStart = new THREE.Vector3()
    .copy(cameraPoints.B.position);
  // B 点到海王星的距离
  const flightDistance = flightStart.distanceTo(
    solarNeptuneWorld
  );

  // ACT02 · 动态海王星抵达镜头
  // 根据海王星的实际世界坐标计算 C 点
  const arrivalPosition = solarNeptuneWorld.clone()
      .addScaledVector(
        cameraForward,
        -solarLayout.arrivalDistance
      )
      .addScaledVector(
        flightRight,
        solarLayout.arrivalSide
      )
      .addScaledVector(
        flightUp,
        solarLayout.arrivalLift
      );
  const flightControl2 = flightStart.clone()
    // 沿航行方向的距离
    .addScaledVector(
      cameraForward,
      flightDistance * solarLayout.control2Forward
    )
    // 沿太阳系平面的侧向距离
    .addScaledVector(
      flightRight,
      flightDistance * solarLayout.control2Side
    )
    // 垂直于太阳系平面的距离
    .addScaledVector(
      flightUp,
      flightDistance * solarLayout.control2Lift
    );
  const C = { position: arrivalPosition, lookAt: solarNeptuneWorld };
  const routes = {
    AB: { from: 'A', to: 'B', type: 'linear' },
    BC: { from: 'B', to: 'C', type: 'cubicBezier', control1: solarLayout.control1, control2: flightControl2 }
  };
  return { points: { ...cameraPoints, C }, routes };
}
