// 用多层白色描边生成静态遮罩。越靠近端点，覆盖的层数越少，线也越细。
// 原路径保留给红点取样，滚动和红点移动时不重建遮罩。
function taperLines(svg, cfg) {
  const ns = svg.namespaceURI
  const defs = svg.querySelector('defs')
  for (const line of svg.querySelectorAll('.solid')) {
    const id = line.id + '-fade'
    if (svg.querySelector('#' + id)) continue

    const mask = document.createElementNS(ns, 'mask')
    mask.id = id
    mask.setAttribute('maskUnits', 'userSpaceOnUse')
    const box = line.getBBox()
    const pad = cfg.lineWidth * 2
    mask.setAttribute('x', box.x - pad)
    mask.setAttribute('y', box.y - pad)
    mask.setAttribute('width', box.width + 2 * pad)
    mask.setAttribute('height', box.height + 2 * pad)
    const length = line.getTotalLength()
    const taper = Math.min(cfg.taper, length * 0.4)
    const layers = 20
    for (let i = 0; i < layers; i++) {
      const edge = document.createElementNS(ns, 'path')
      const t = (i + 0.5) / layers
      const inset = taper * t
      edge.setAttribute('d', line.getAttribute('d'))
      edge.setAttribute('fill', 'none')
      edge.setAttribute('stroke', 'white')
      edge.setAttribute('stroke-opacity', 0.09 + 0.24 * t)
      edge.setAttribute('stroke-width', cfg.lineWidth * Math.min(1, 1.6 * t))
      edge.setAttribute('stroke-dasharray', `0 ${inset} ${length - 2 * inset} ${length}`)
      mask.append(edge)
    }
    defs.append(mask)
    line.style.strokeWidth = cfg.lineWidth
    line.setAttribute('mask', 'url(#' + id + ')')
  }
}

// 复用主渲染时钟。初始化时采样红点的完整轨迹，动画期间不再查询路径长度。
export function createOrbit(cfg) {
  const svg = document.querySelector('#missing-orbit')
  const dot = svg.querySelector('#anomaly')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  svg.removeAttribute('hidden')
  taperLines(svg, cfg)
  const track = svg.querySelector('#anomaly-track')
  const length = track.getTotalLength()
  const steps = 1024
  const samples = Array.from({ length: steps + 1 }, (_, i) =>
    track.getPointAtLength(length * i / steps))
  dot.setAttribute('fill', cfg.color)
  dot.setAttribute('r', cfg.radius)
  let phase = 0
  // 淡出由 first-view-art 统一处理，此处只移动首屏红点。
  return (dt) => {
    if (!reduced.matches) phase += dt * 2 * Math.PI / cfg.period
    const t = (1 + Math.cos(phase)) * steps / 2
    const i = Math.min(steps - 1, Math.floor(t))
    const a = samples[i], b = samples[i+1]
    dot.setAttribute('cx', a.x + (b.x-a.x)*(t-i))
    dot.setAttribute('cy', a.y + (b.y-a.y)*(t-i))
  }
}

