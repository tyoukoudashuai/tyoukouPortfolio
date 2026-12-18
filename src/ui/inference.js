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
  const translate = (x, y) => 'translate(' + x + ' ' + y + ')'
  const get = selector => root.querySelector(selector)
  const plate = get('.inference-plate')
  const dot = get('.relay')
  const lines = get('.inference-lines')
  const ray = get('.projection')
  const inferredNear = get('#inferred-near')
  const inferredFar = get('.inferred-far')
  const field = get('.search-field')
  const circle = get('.locator')
  const graduations = get('.graduations')
  const sights = get('.sights')
  const star = get('.sighting')
  const copy = get('.inference-copy')
  get('.signal').textContent = cfg.label
  get('h2').textContent = cfg.text
  dot.setAttribute('fill', deviation.color)
  for (const key of ['width', 'size', 'chartY', 'textY']) {
    root.style.setProperty('--inference-' + key, cfg[key])
  }

  const { known, unknown, predicted } = inferenceGeometry(cfg)
  const anchor = known.point
  const target = unknown.point
  get('#known-near').setAttribute('d', known.near)
  get('#known-far').setAttribute('d', known.far)
  inferredNear.setAttribute('d', unknown.near)
  inferredFar.setAttribute('d', unknown.far)
  get('.deviation-mark').setAttribute('transform', translate(predicted.x, predicted.y))

  const start = deviation.leave
  const end = Math.min(data.lock, cfg.leave + tv.interval * tv.levels.length)
  let origin, width, height
  return (p, quiet) => {
    if (p < start || p >= data.lock) {
      if (!root.hidden) {
        root.hidden = true
        copy.style.opacity = 0
      }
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
    const x = move === 1 ? anchor.x : origin.x + (anchor.x - origin.x) * move
    const y = move === 1 ? anchor.y : origin.y + (anchor.y - origin.y) * move - cfg.drift * 4 * move * (1 - move)
    dot.setAttribute('r', 5.5 * (move === 1 ? 1 : origin.scale + (1 - origin.scale) * move))
    // 红点交接的最后几帧，图版随红点一同归位，避免短暂脱轨。
    lines.setAttribute('transform', 'translate(' + (x - anchor.x) + ' ' + (y - anchor.y) + ')')
    dot.setAttribute('cx', x)
    dot.setAttribute('cy', y)

    // 复用电视闪烁档位。图版在 B 点前退尽。
    const enter = flicker(p, cfg.enter, tv, quiet)
    copy.style.opacity = p >= end ? 0 : enter * flicker(end - p, 0, tv, quiet)
    const lock = fade(p, [cfg.converge, data.lock])
    const draw = fade(p, cfg.draw)
    const vanish = fade(lock, [.74, 1])
    dot.style.opacity = 1 - vanish
    lines.style.opacity = enter * (1 - vanish)
    // 先指向候选位置，再从这一点向两侧描出第二个椭圆。停滚时全部停住。
    const reach = fade(draw, [0, .43])
    const ink = fade(draw, [.36, 1])
    const tipX = anchor.x + (target.x - anchor.x) * reach
    const tipY = anchor.y + (target.y - anchor.y) * reach
    ray.setAttribute('d', 'M' + anchor.x + ' ' + anchor.y + 'L' + tipX + ' ' + tipY)
    for (const arc of [inferredNear, inferredFar]) {
      arc.setAttribute('stroke-dasharray', ink + ' 2')
      arc.style.opacity = ink === 0 ? 0 : 1
    }

    // 搜索圈锁定第二条轨道上的未知位置，锁定星只在原地亮起、随图版退场。
    const r = cfg.radius * (1 - lock) + 9
    circle.setAttribute('r', r)
    graduations.setAttribute('r', r + 6)
    sights.setAttribute('d', `M-${r + 13} 0h20 M${r + 13} 0h-20 M0 -${r + 13}v20 M0 ${r + 13}v-20`)
    field.style.opacity = fade(draw, [.32, .49])
    field.setAttribute('transform', translate(target.x, target.y) + ' rotate(' + (quiet ? 0 : 22 * (1 - lock)) + ')')
    const fixed = fade(lock, [.26, .63])
    star.style.opacity = fixed * (1 - vanish)
    star.setAttribute('transform', translate(target.x, target.y) + ' scale(' + (cfg.lockSize * (.5 + .5 * fixed)) + ')')
  }
}
