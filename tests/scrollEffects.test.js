import test from 'node:test'
import assert from 'node:assert/strict'
import { flicker, scramble, dialProgress } from '../src/ui/scrollEffects.js'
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
