import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, createTimeline, cut, frameSampler, sample, validateFrames } from '../src/camera/timeline.js';
import { MOTION, arrivalFrames } from '../src/camera/cameraConfig.js';

test('滚动与镜头进度互逆，包括 Works 压缩的首尾和不同窗口高度', () => {
  for (const height of [540, 843, 1080]) {
    const t = createTimeline(height);
    for (let i = 0; i <= 6; i++) assert.equal(t.toPosition(t.stops[i]), i);
    for (let px = 0; px <= t.total; px++) {
      assert.ok(Math.abs(t.toPixels(t.toPosition(px)) - px) < 1e-8);
    }
    assert.equal(t.toPosition(-120), 0);
    assert.equal(t.toPosition(t.total + 120), 6);
    assert.equal(t.stops[5] - t.stops[4], MOTION.work.scroll);
    assert.ok(t.toPosition(t.stops[3] + 10) > 3);
  }
});

test('C 完整停住后渐白，入场首镜等到白色退尽后才开始推进', () => {
  assert.equal(sample(2).white, 0);
  assert.equal(sample(cut).white, 1);
  assert.equal(sample(3).white, 0);
  for (let i = 0; i <= 100; i++) {
    const s = sample(2 + i / 100);
    assert.equal(s.bc, 1);
    assert.equal(s.flight, -1);
    assert.equal(s.orbit, 0);
  }
  assert.equal(sample(4).flight, 0);
  assert.equal(sample(5).flight, 0);
  assert.equal(sample(6).flight, 1);
  assert.equal(sample(6).orbit, 1);
});

test('快速滚动跨越全片，正反向都只在全白切换一次', () => {
  for (const fps of [12, 30, 60, 144]) {
    for (const goal of [6, 0]) {
      let p = 6 - goal, switches = 0, hits = 0;
      for (let i = 0; p !== goal && i < fps * 25; i++) {
        const q = advance(p, goal, 1 / fps);
        assert.ok(Math.abs(q - goal) < Math.abs(p - goal));
        if (sample(q).neptune !== sample(p).neptune) {
          switches++;
          assert.equal(Math.max(sample(p).white, sample(q).white), 1);
        }
        if (q === cut) hits++;
        p = q;
      }
      assert.equal(p, goal);
      assert.equal(hits, 1);
      assert.equal(switches, 1);
    }
  }
});

test('资源未到时保持白场，可倒退，加载完成后继续到原目标', () => {
  let p = 2.43;
  for (let i = 0; i < 100; i++) p = advance(p, 4.2, 0.02, false);
  assert.equal(p, cut);
  assert.equal(sample(p).white, 1);
  assert.ok(advance(p, 2, 0.02, false) < cut);
  for (let i = 0; i < 400; i++) p = advance(p, 4.2, 0.02, true);
  assert.equal(p, 4.2);
});

test('五镜经过全部节点，调整 at 后不会超出相邻构图', () => {
  const frames = arrivalFrames.map(f => ({ ...f }));
  Object.assign(frames.at(-1), { arc: 0, size: 1, fov: 9 });
  for (const timing of [0.25, 0.12, 0.44]) {
    frames[1].at = timing;
    validateFrames(frames);
    for (const key of ['arc', 'size', 'fov']) {
      frames.forEach(f => assert.ok(Math.abs(frameSampler(frames, f.at)(key) - f[key]) < 1e-10));
      for (let j = 1; j < frames.length; j++) {
        const a = frames[j - 1], b = frames[j];
        for (let i = 1; i < 100; i++) {
          const value = frameSampler(frames, a.at + (b.at - a.at) * i / 100)(key);
          assert.ok(value >= Math.min(a[key], b[key]) && value <= Math.max(a[key], b[key]));
        }
      }
    }
  }
  frames[1].at = 0.55;
  assert.throws(() => validateFrames(frames));
});
