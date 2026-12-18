import test from 'node:test'
import assert from 'node:assert/strict'
import { calculationArc, geometry, inferenceGeometry } from '../src/ui/orbitGeometry.js'
import { uiConfig } from '../src/ui/uiConfig.js'

const numbers = path => path.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number)
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' ≠ ' + y)

function localPoint(x, y, tilt) {
  const angle = tilt * Math.PI / 180
  return [x * Math.cos(angle) + y * Math.sin(angle), y * Math.cos(angle) - x * Math.sin(angle)]
}

test('计算点走下半椭圆，观测点与实线端点一致', () => {
  const arc = numbers(calculationArc().lower)
  const [x0, y0, a, b, tilt] = arc
  const cx = (x0 + arc.at(-2)) / 2
  const cy = (y0 + arc.at(-1)) / 2
  for (let i = 0; i <= 100; i++) {
    const gap = i / 100 * uiConfig.deviation.offset
    const { predicted, observed, path } = geometry(i / 100, gap)
    const [u, v] = localPoint(predicted.x - cx, predicted.y - cy, tilt)
    near((u / a) ** 2 + (v / b) ** 2, 1)
    assert.ok(v > 0)
    near(observed.x, predicted.x)
    near(predicted.y - observed.y, gap)
    assert.deepEqual(numbers(path).slice(-2), [observed.x, observed.y])
  }
})

test('调节椭圆或曲率后，实线仍经过左右长轴端点及中心', () => {
  for (const cfg of [uiConfig.inference, { semiMajor: 210, semiMinor: 115, tilt: -33, bend: .22 }]) {
    const { left, right, curve, diameter } = inferenceGeometry(cfg)
    assert.deepEqual(numbers(diameter), [right.x, right.y, left.x, left.y])
    const p = numbers(curve)
    for (const {x, y} of [left, { x: 0, y: 0 }, right]) {
      const [u, v] = localPoint(x, y, cfg.tilt)
      near(v, 0)
      near(Math.abs(u), x === 0 ? 0 : cfg.semiMajor)
      const t = (x - p[0]) / (p[6] - p[0])
      const s = 1 - t
      const at = i => s**3*p[i] + 3*s*s*t*p[i+2] + 3*s*t*t*p[i+4] + t**3*p[i+6]
      near(at(0), x)
      near(at(1), y)
    }
  }
})
