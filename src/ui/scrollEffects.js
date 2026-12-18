// 每一帧只依赖镜头位置。按同一距离往回滚，会得到完全相同的字符和条纹。
export const clamp = n => Math.max(0, Math.min(1, n))

export function fade(p, [a, b]) {
  const t = clamp((p - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function flicker(p, start, tv, reduced) {
  if (p < start) return 0
  if (reduced) return 1
  const frame = Math.floor((p - start) / tv.interval)
  return tv.levels[frame] ?? 1
}

// 整数散列代替 Math.random()，不同通道用不同 seed。
export function noise(frame, seed) {
  let n = Math.imul(frame + 1, 0x9e3779b1) ^ Math.imul(seed + 1, 0x85ebca6b)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

export function scramble(text, glyphs, frame, seed, progress = 0, digitsOnly = false) {
  const locked = Math.floor(progress * text.length)
  return [...text].map((ch, i) => {
    if (i < locked || ch === ' ' || (digitsOnly && !/\d/.test(ch))) return ch
    return glyphs[Math.floor(noise(frame, seed + i) * glyphs.length)]
  }).join('')
}

export function dialProgress(p, stops) {
  const i = stops.findIndex(stop => stop > p)
  if (i < 0) return 1
  if (i === 0) return 0
  const t = (p - stops[i - 1]) / (stops[i] - stops[i - 1])
  return (i - 1 + t) / (stops.length - 1)
}

// 顶栏灵感动画。用滚动位置在亮度关键帧间平滑插值，回滚时完全可逆。
export function phaseProgress(p, cfg, lock, quiet) {
  const rise = fade(p, [cfg.sparkStart, lock])
  const exit = fade(p, [cfg.departure, cfg.departure + cfg.scopeSpan])
  const state = p < cfg.calculate ? 'question' : p < cfg.sparkStart ? 'atom'
    : p < cfg.departure ? 'insight' : 'telescope'
  const atom = 1 - fade(rise, [0, .43])
  const scope = fade(exit, [.25, 1])
  const light = fade(rise, [.08, 1])
  const keys = cfg.pulses
  const settledAt = lock + (cfg.departure - lock) * cfg.settle
  const index = clamp((p - cfg.sparkStart) / (settledAt - cfg.sparkStart)) * (keys.length - 1)
  const i = Math.floor(index)
  const mix = fade(index, [i, i + 1])
  const pulse = quiet ? light : keys[i] + ((keys[i + 1] ?? keys[i]) - keys[i]) * mix
  const strength = pulse * (1 - fade(exit, [0, .79]))
  const drop = quiet ? 0 : cfg.drop * light * (1 - exit)
  const size = cfg.sparkSize * (.28 + .9 * strength)
  return { state, atom, scope, strength, drop, size }
}
