import { fade, flicker, noise } from './scrollEffects.js'
import '../styles/deviation.css'

import { calculationArc, geometry } from './orbitGeometry.js'

export function createDeviation(root, cfg, tv, handoffEnd) {
  const get = selector => root.querySelector(selector)
  const bars = get('.interference')
  const copy = get('.deviation-copy')
  const chart = get('.orbit-study')
  const separation = get('.separation')
  const bracket = get('.bracket')
  const actual = get('.actual-path')
  const observed = get('.observed')
  const predicted = get('.predicted')
  const delta = get('.delta')
  const calcLabel = get('.predicted-label')
  const obsLabel = get('.actual-label')
  const arc = calculationArc()
  get('.orbit-back').setAttribute('d', arc.upper)
  get('.orbit-front').setAttribute('d', arc.lower)
  const math = get('.study-math')
  math.style.display = cfg.formulas ? '' : 'none'
  math.style.setProperty('--formula-size', cfg.formulaSize + 'px')
  const notes = [...math.children]
  get('.plate-index').textContent = cfg.label
  get('h2').textContent = cfg.text
  for (const key of ['left', 'top', 'size', 'chartWidth', 'chartX', 'chartY', 'color']) {
    root.style.setProperty('--study-' + key, cfg[key])
  }

  const blocks = Array.from({length: 12}, () => bars.appendChild(document.createElement('i')))
  const rulers = [...root.querySelectorAll('.ruler')]
  for (const ruler of rulers) {
    for (let i = -cfg.ticks; i <= cfg.ticks; i++) {
      const tick = ruler.appendChild(document.createElement('i'))
      tick.style.width = i === 0 ? '100%' : i % 4 === 0 ? '60%' : '26%'
    }
  }

  let lastFrame = -1
  let lastLight
  const end = cfg.leave + tv.interval * tv.levels.length
  return (p, quiet) => {
    const show = p >= cfg.start && p <= Math.max(end, handoffEnd)
    if (!show) {
      if (!root.hidden) root.hidden = true
      return
    }
    root.hidden = false
    observed.style.visibility = p >= cfg.leave ? "hidden" : "visible"
    const glitch = !quiet && p < cfg.start + cfg.burst
    bars.hidden = !glitch
    const frame = Math.floor((p - cfg.start) / cfg.step)
    if (glitch && frame !== lastFrame) {
      lastFrame = frame
      blocks.forEach((block, i) => {
        const random = seed => noise(frame, seed + i * 7)
        block.style.flexGrow = 0.2 + random(1) ** 3 * 4
        block.style.opacity = random(2) < .34 ? 0 : .35 + random(3) * .65
        block.style.height = 30 + random(4) * 70 + '%'
      })
    }

    const exit = flicker(end - p, 0, tv, quiet)
    const enter = flicker(p, cfg.enter, tv, quiet)
    if (lastLight !== enter * exit) {
      lastLight = enter * exit
      copy.style.opacity = chart.style.opacity = lastLight
    }
    const rulerLight = flicker(p, cfg.start, tv, quiet) * exit
    for (const ruler of rulers) ruler.style.opacity = rulerLight * .66
    if (!lastLight) return

    const trace = fade(p, cfg.trace)
    const split = fade(p, cfg.split)
    const gap = cfg.offset * split
    const { predicted: {x, y}, observed: point, path } = geometry(trace, gap)
    if (cfg.formulas) notes.forEach((note, i) => {
      note.style.opacity = flicker(p, cfg.trace[0] + i * cfg.formulaStep, tv, quiet)
    })
    actual.setAttribute('d', path)
    predicted.setAttribute('cx', x)
    predicted.setAttribute('cy', y)
    observed.setAttribute('cx', point.x)
    observed.setAttribute('cy', point.y)
    observed.style.opacity = split
    separation.style.opacity = fade(split, [.56, 1])
    bracket.setAttribute('d', `M${x+10} ${y}h19 m-9 0v${-gap} m-10 0h19`)
    delta.setAttribute('transform', `translate(${x+29} ${y-gap/2+6})`)
    calcLabel.setAttribute('transform', `translate(${x+38} ${y+6})`)
    obsLabel.setAttribute('transform', `translate(${x+38} ${y-gap+6})`)
  }
}

