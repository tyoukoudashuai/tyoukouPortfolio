import * as THREE from 'three';

// 仅负责镜头几何和最终姿态，不感知 GSAP、滚动、材质或场景切换。
// 可传入另一套 points/routes，便于独立测试或复用。
export function createCameraController(camera, points, routes) {
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const start = new THREE.Vector3();
  const end =   new THREE.Vector3();
  const curve = new THREE.QuadraticBezierCurve3();
  const cubicCurve = new THREE.CubicBezierCurve3();

  function getPoint(name) {
    const point = points[name];
    if (!point) throw new Error(`镜头点位不存在：${name}`);
    return point;
  }

  // 唯一写入相机位置和朝向的入口，调试跳转也通过这里执行。
  function applyPose() {
    camera.position.copy(position);
    camera.lookAt(target);
  }

  function updateRoute(name, positionProgress, lookAtProgress = positionProgress) {
    const route = routes[name];
    if (!route) throw new Error(`镜头路线不存在：${name}`);
    const from = getPoint(route.from);
    const to = getPoint(route.to);
    const t = THREE.MathUtils.clamp(positionProgress, 0, 1);
    const lookT = THREE.MathUtils.clamp(lookAtProgress, 0, 1);

    // 每次读取最新点位，避免修改 C 后仍使用创建曲线时的旧终点。
    start.copy(from.position);
    end.copy(to.position);
    if (route.type === 'linear') {
      position.lerpVectors(start, end, t);
    } else if (route.type === 'quadraticBezier') {
      if (!route.control) throw new Error(`贝塞尔路线缺少 control：${name}`);
      curve.v0.copy(start);
      curve.v1.copy(route.control);
      curve.v2.copy(end);
      curve.getPoint(t, position);
    } else if (route.type === 'cubicBezier') {
      cubicCurve.v0.copy(start);
      cubicCurve.v1.copy(route.control1);
      cubicCurve.v2.copy(route.control2);
      cubicCurve.v3.copy(end);
      cubicCurve.getPoint(t, position);
    } else {
      throw new Error('不支持的镜头路线类型：' + route.type);
    }

    // 观察目标独立做线性插值；AB 可以传不同进度，BC 默认与位置共用进度。
    start.copy(from.lookAt);
    end.copy(to.lookAt);
    target.lerpVectors(start, end, lookT);
    applyPose();
  }

  function jumpTo(name) {
    const point = getPoint(name);
    position.copy(point.position);
    target.copy(point.lookAt);
    applyPose();
  }

  function getState() {
    // 返回副本，调试读取不会意外修改控制器内部状态。
    return { position: camera.position.clone(), lookAt: target.clone() };
  }

  function logState() {
    const state = getState();
    const format = (v) => `x: ${v.x.toFixed(2)}, y: ${v.y.toFixed(2)}, z: ${v.z.toFixed(2)}`;
    console.log('Camera position:', format(state.position));
    console.log('Camera lookAt / target:', format(state.lookAt));
  }

  return { updateRoute, jumpTo, getState, logState };
}
