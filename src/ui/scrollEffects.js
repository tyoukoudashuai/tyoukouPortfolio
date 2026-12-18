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
