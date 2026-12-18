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

function checkOrbit({x, y}, cfg) {
  const [u, v] = localPoint(x, y, cfg.tilt)
  near((u / cfg.semiMajor) ** 2 + (v / cfg.semiMinor) ** 2, 1)
}

test('两条椭圆各自闭合，计算点、观测点和未知位置落在相应的轨道上', () => {
  const base = uiConfig.inference
  const variant = {
    ...base, semiMajor: 210, semiMinor: 115, tilt: -33, phase: 117,
    unknown: { semiMajor: 266, semiMinor: 60, tilt: 12, phase: -38 },
  }
  for (const cfg of [base, variant]) {
    const { known, unknown, predicted } = inferenceGeometry(cfg)
    checkOrbit(predicted, cfg)
    for (const [orbit, settings] of [[known, cfg], [unknown, cfg.unknown]]) {
      const { x, y } = orbit.point
      checkOrbit(orbit.point, settings)
      const [front, back] = [numbers(orbit.near), numbers(orbit.far)]
      assert.notEqual(front[6], back[6])
      for (const arc of [front, back]) {
        assert.deepEqual(arc.slice(0, 2), [x, y])
        checkOrbit({ x: arc[7], y: arc[8] }, settings)
        near(arc.at(-2), -x)
        near(arc.at(-1), -y)
      }
    }
  }
})
