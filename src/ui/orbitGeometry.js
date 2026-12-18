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

// 第三幕：长轴两端同时是实线、椭圆和测量直径的交点。
// 单一三次函数穿过两端与原点，整条线连续，避免分段曲线接缝。
export function inferenceGeometry({ semiMajor, semiMinor, tilt, bend }) {
  const shape = ellipse(semiMajor, semiMinor, tilt)
  const right = shape.at(0)
  const left = { x: -right.x, y: -right.y }
  const extent = right.x * 1.42
  const slope = right.y / right.x - bend
  const cubic = bend / (right.x * right.x)
  const endY = extent * (slope + cubic * extent * extent)
  const handleY = 2 * extent * (slope + 3 * cubic * extent * extent) / 3 - endY
  return {
    left, right,
    diameter: 'M' + coord(right) + ' L' + coord(left),
    curve: 'M' + (-extent) + ' ' + (-endY) + ' C' + (-extent/3) + ' ' + handleY +
      ' ' + (extent/3) + ' ' + (-handleY) + ' ' + extent + ' ' + endY,
  }
}
