// 所有长度均为 SVG 内部坐标。正角为屏幕顺时针方向。
export function ellipse(a, b, angle, cx = 0, cy = 0) {
  const theta = angle * Math.PI / 180
  const cos = Math.cos(theta), sin = Math.sin(theta)
  function at(t) {
    const u = a * Math.cos(t), v = b * Math.sin(t)
    return { x: cx + u*cos - v*sin, y: cy + u*sin + v*cos }
  }
  return { at, a, b, angle, cx, cy }
}

// 第二幕：取下半椭圆的一段作为计算轨迹，两条线从同一点、同一方向出发。
const orbit = ellipse(258, 78, -21.4, 265, 159)
const begin = 2.116
const finish = Math.PI - begin
const predictedAt = t => orbit.at(begin + (finish - begin) * t)
const coord = p => p.x + ' ' + p.y

export function calculationArc() {
  const start = orbit.at(Math.PI), end = orbit.at(0)
  const arc = ' A' + orbit.a + ' ' + orbit.b + ' ' + orbit.angle + ' 0 '
  // 拆成四分之一弧，避免浏览器从直径端点反推圆心时放大舍入误差。
  function half(mid, sweep) {
    const segment = arc + sweep + ' '
    return 'M' + coord(start) + segment + coord(orbit.at(mid)) + segment + coord(end)
  }
  return { lower: half(Math.PI / 2, 0), upper: half(-Math.PI / 2, 1) }
}

// 沿椭圆两端的切线构建三次贝塞尔，观测偏差沿曲线逐渐放大。
// 观测点与路径末端共用同一个坐标，反向滚动也不会脱离。
export function geometry(t, gap) {
  const start = predictedAt(0), predicted = predictedAt(t)
  const mid = predictedAt(t / 2)
  const halfAngle = (finish - begin) * t / 2
  const weight = 1 / Math.cos(halfAngle)
  const control = {
    x: orbit.cx + (mid.x - orbit.cx) * weight,
    y: orbit.cy + (mid.y - orbit.cy) * weight,
  }
  const observed = { x: predicted.x, y: predicted.y - gap }
  const k = 4 / (3 * (1 + weight))
  const c1 = { x: start.x + k * (control.x - start.x), y: start.y + k * (control.y - start.y) }
  const c2 = { x: predicted.x + k * (control.x - predicted.x), y: predicted.y + k * (control.y - predicted.y) - gap / 3 }
  const path = 'M' + coord(start) + ' C' + coord(c1) + ' ' + coord(c2) + ' ' + coord(observed)
  return { predicted, observed, path }
}

// 第三幕：从标记位置向两个方向各画半圈，两个半弧共用起点和终点。
// 每段只跨 90°，调倾角或参数角不会产生直径反解误差。
function orbitHalves({ semiMajor, semiMinor, tilt, phase }) {
  const shape = ellipse(semiMajor, semiMinor, tilt)
  const t = phase * Math.PI / 180
  const point = shape.at(t)
  const opposite = shape.at(t + Math.PI)
  function half(direction) {
    const middle = shape.at(t + direction * Math.PI / 2)
    const sweep = direction > 0 ? '1 ' : '0 '
    const arc = ' A' + semiMajor + ' ' + semiMinor + ' ' + tilt + ' 0 ' + sweep
    return 'M' + coord(point) + arc + coord(middle) + arc + coord(opposite)
  }
  const front = Math.cos(t) >= 0 ? 1 : -1
  return { point, near: half(front), far: half(-front) }
}

export function inferenceGeometry(cfg) {
  const known = orbitHalves(cfg)
  const unknown = orbitHalves(cfg.unknown)
  const predicted = ellipse(cfg.semiMajor, cfg.semiMinor, cfg.tilt)
    .at((cfg.phase + cfg.difference) * Math.PI / 180)
  return { known, unknown, predicted }
}
