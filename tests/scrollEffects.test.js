import { firstViewConfig, MOTION } from '../src/camera/cameraConfig.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { phaseProgress, flicker, scramble, dialProgress } from '../src/ui/scrollEffects.js'
import { uiConfig as cfg } from '../src/ui/uiConfig.js'

test('入场的每一档由滚动位置决定，结束后常亮', () => {
  const { tv } = cfg
  const sample = p => flicker(p, tv.header, tv, false)
  assert.equal(sample(0), 0)
  tv.levels.forEach((v, i) => assert.equal(sample(tv.header + (i + .5) * tv.interval), v))
  assert.equal(sample(1), 1)
  assert.equal(flicker(tv.header, tv.header, tv, true), 1)
})

test('回到同一位置重现原乱码，锁定后恢复全部观测值', () => {
  for (const text of [cfg.data.ra, cfg.data.dec, cfg.data.date, cfg.data.time]) {
    const read = (tick, solved) => scramble(text, cfg.data.glyphs, tick, 100, solved, true)
    const first = read(4, 0)
    assert.notEqual(first, read(11, 0))
    assert.equal(read(99, 1), text)
    assert.equal(read(4, 0), first)
  }
})

test('仪表在每个章节边界准确跨过一格', () => {
  const stops = cfg.dial.sections
  stops.forEach((p, i) => assert.equal(dialProgress(p, stops), i / (stops.length - 1)))
})

test('锁定后保留星芒，再切换到望远镜，起飞与太阳系淡入同步', () => {
  const { phase, data } = cfg
  const at = p => phaseProgress(p, phase, data.lock, false)
  assert.equal(phase.departure, 1 + firstViewConfig.revealHold)
  assert.equal(phase.departure, 1 + firstViewConfig.solarFadeStart)
  assert.ok(Math.abs((1 - firstViewConfig.revealHold) * MOTION.BC.scroll - 9.75) < 1e-8)
  assert.equal(at(.7).state, 'atom')
  const peak = at(data.lock + (phase.departure - data.lock) * .5)
  assert.equal(peak.state, 'insight')
  assert.equal(peak.drop, phase.drop)
  assert.ok(peak.strength > .9)
  assert.equal(peak.atom + peak.scope, 0)
  const voyage = at(phase.departure + .04)
  assert.equal(voyage.state, 'telescope')
  assert.equal(voyage.strength, 0)
  assert.equal(voyage.scope, 1)
  assert.deepEqual(at(data.lock + (phase.departure - data.lock) * .5), peak)
})

test('减少动态效果时灵感星保持原位，亮度平稳上升', () => {
  const { phase, data } = cfg
  let prev = 0
  for (let p = phase.sparkStart; p < phase.departure; p += .001) {
    const icon = phaseProgress(p, phase, data.lock, true)
    assert.equal(icon.drop, 0)
    assert.ok(icon.strength >= prev)
    prev = icon.strength
  }
})
