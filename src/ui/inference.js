import { fade, flicker } from './scrollEffects.js'
import { geometry, inferenceGeometry } from './orbitGeometry.js'
import '../styles/inference.css'

// 从第二幕 SVG 坐标系转换到当前图版。只在交接开始或窗口变化时读取布局。
function projectPoint(source, plate, cfg) {
  const trace = fade(cfg.leave, cfg.trace)
  const gap = cfg.offset * fade(cfg.leave, cfg.split)
  const { x, y } = geometry(trace, gap).observed
  const matrix = plate.getScreenCTM().inverse().multiply(source.getScreenCTM())
  const point = new DOMPoint(x, y).matrixTransform(matrix)
  return { x: point.x, y: point.y, scale: Math.hypot(matrix.a, matrix.b) }
}

export function createInference(root, source, { inference: cfg, deviation, tv, data }) {
  const get = selector => root.querySelector(selector)
  const plate = get('.inference-plate')
  const dot = get('.relay')
  const lines = get('.inference-lines')
  const ray = get('.projection')
  const opposite = get('.opposite')
  const field = get('.search-field')
  const circle = get('.locator')
  const graduations = get('.graduations')
  const sights = get('.sights')
  const mark = get('.therefore')
  const star = get('.sighting')
  const copy = get('.inference-copy')
  mark.textContent = cfg.mark
  get('.signal').textContent = cfg.label
  get('h2').textContent = cfg.text
  dot.setAttribute('fill', deviation.color)
  for (const key of ['width', 'size', 'chartY', 'textY']) {
    root.style.setProperty('--inference-' + key, cfg[key])
  }

  const model = inferenceGeometry(cfg)
  const {left, right} = model
  const ellipse = get('.inference-ellipse')
  ellipse.setAttribute('rx', cfg.semiMajor)
  ellipse.setAttribute('ry', cfg.semiMinor)
  ellipse.setAttribute('transform', 'rotate(' + cfg.tilt + ')')
  get('.inference-curve').setAttribute('d', model.curve)
  ray.setAttribute('d', model.diameter)
  opposite.setAttribute('transform', 'translate(' + left.x + ' ' + left.y + ')')

  const start = deviation.leave
  const end = Math.min(data.lock, cfg.leave + tv.interval * tv.levels.length)
  let origin, width, height
  return (p, quiet) => {
    if (p < start || p >= cfg.clear) {
      if (!root.hidden) root.hidden = true
      origin = null
      return
    }
    root.hidden = false
    const move = fade(p, [start, cfg.arrive])
    if (move < 1 && (!origin || width !== innerWidth || height !== innerHeight)) {
      origin = projectPoint(source, plate, deviation)
      width = innerWidth
      height = innerHeight
    }
    const x = move === 1 ? right.x : origin.x + (right.x - origin.x) * move
    const y = move === 1 ? right.y : origin.y + (right.y - origin.y) * move - cfg.drift * 4 * move * (1 - move)
    dot.setAttribute('r', 5.5 * (move === 1 ? 1 : origin.scale + (1 - origin.scale) * move))
    // 红点交接的最后几帧，图版随红点一同归位，避免短暂脱轨。
    lines.setAttribute('transform', 'translate(' + (x - right.x) + ' ' + (y - right.y) + ')')
    dot.setAttribute('cx', x)
    dot.setAttribute('cy', y)

    // 复用电视闪烁档位。中间星芒保留到 BC 起步再收掉。
    const enter = flicker(p, cfg.enter, tv, quiet)
    copy.style.opacity = p >= end ? 0 : enter * flicker(end - p, 0, tv, quiet)
    const lock = fade(p, [cfg.converge, data.lock])
    const draw = fade(p, cfg.draw)
    const release = fade(p, [data.lock, cfg.clear])
    const vanish = fade(lock, [.74, 1])
    dot.style.opacity = 1 - vanish
    lines.style.opacity = enter * (1 - vanish)
    ray.setAttribute('stroke-dasharray', draw + ' 2')
    opposite.style.opacity = fade(draw, [.91, 1])

    const r = cfg.radius * (1 - lock) + 9
    circle.setAttribute('r', r)
    graduations.setAttribute('r', r + 8)
    sights.setAttribute('d', `M-${r + 15} 0h25 M${r + 15} 0h-25 M0 -${r + 15}v25 M0 ${r + 15}v-25`)
    mark.setAttribute('transform', `translate(${-r - 38} ${r * .81})`)
    field.setAttribute('transform', 'rotate(' + (quiet ? 0 : 22 * (1 - lock)) + ')')
    star.style.opacity = fade(lock, [.60, .96]) * (1 - release)
    star.setAttribute('transform', 'scale(' + (.35 + .65 * lock + release) + ')')
  }
}
