import { createInference } from './inference.js'
import { createDeviation } from './deviation.js'
import { uiConfig as cfg } from './uiConfig.js'
import { createOrbit } from './orbit.js'
import { clamp, fade, flicker, noise, scramble, dialProgress, phaseProgress } from './scrollEffects.js'
import '../styles/ui.css'
import '../styles/activation.css'

// 乱码字体宽度不一，逐字锁定格宽，避免切换时挤动相邻字符。
function createField(el, text) {
  const cells = [...text].map(() => el.appendChild(document.createElement('span')))
  return value => {
    cells.forEach((cell, i) => {
      if (cell.textContent !== value[i]) cell.textContent = value[i]
    })
  }
}

function createStripes(root, signal) {
  const sides = [...root.querySelectorAll('.noise')]
  const rows = sides.map(side => Array.from({ length: signal.stripes }, () =>
    side.appendChild(document.createElement('i'))))
  let last = -1
  return frame => {
    if (frame === last) return
    last = frame
    rows.forEach((bars, side) => {
      sides[side].hidden = frame < 0
      if (frame < 0) return
      bars.forEach((bar, i) => {
        const rand = n => noise(frame, 1000 + side * 500 + i * 5 + n)
        bar.style.top = (i + rand(0) * 0.6) * 100 / bars.length + '%'
        bar.style.height = (0.1 + rand(1) * 0.84) * 100 / bars.length + '%'
        bar.style.width = Math.ceil((0.18 + rand(2) * 0.82) * signal.thickness) + 'px'
        bar.style.opacity = rand(3) < 0.35 ? 0 : 0.36 + rand(4) * 0.64
      })
    })
  }
}

function createDial(dial) {
  const divisions = dial.querySelector('.divisions')
  const needle = dial.querySelector('.needle')
  const ring = dial.querySelector('.attitude')
  const { sections, tilt, swing } = cfg.dial
  const count = sections.length - 1
  const ns = dial.namespaceURI
  // 每段分开绘制，留出缺口。短刻度固定，外圈与指针表示航程。
  const arcs = Array.from({ length: count }, (_, i) => {
    const arc = document.createElementNS(ns, 'circle')
    arc.setAttribute('r', 51)
    arc.setAttribute('pathLength', count)
    arc.setAttribute('stroke-dasharray', '0.91 ' + count)
    arc.setAttribute('transform', 'rotate(' + (-90 + (i + 0.045) * 360 / count) + ')')
    divisions.append(arc)
    return arc
  })
  return p => {
    const progress = dialProgress(p, sections)
    needle.setAttribute('transform', 'rotate(' + progress * 360 + ')')
    ring.setAttribute('transform', 'rotate(' + (tilt + swing * Math.sin(progress * count * Math.PI)) + ')')
    arcs.forEach((arc, i) => {
      arc.style.opacity = i <= progress * count ? 1 : 0.28
    })
  }
}

export function createUI() {
  const root = document.querySelector('#voyage-ui')
  const get = selector => root.querySelector(selector)
  const guide = get('.guide')
  const header = get('.observatory')
  const act = get('#act-name')
  const phaseIcon = get('.phase')
  const atom = get('.atom')
  const frameRing = get('.phase-frame')
  const insight = get('.insight')
  const telescope = get('.telescope')
  get('.insight-halo').setAttribute('r', cfg.phase.bloom)
  const dial = get('.instrument')
  const readings = get('.readings')
  const art = document.querySelector("#first-view-art")
  const fields = ['ra', 'dec', 'date', 'time'].map(key => [createField(get('#' + key), cfg.data[key]), cfg.data[key]])
  const cursor = get('.time-scale b')
  const title = get('.prologue h1')
  const code = get('.signal')
  const { signal, tv, data, story, phase } = cfg
  const setCode = createField(code, signal.normal)
  const orbit = createOrbit(cfg.orbit)
  const stripes = createStripes(root, signal)
  const deviation = createDeviation(get("#deviation"), cfg.deviation, tv, cfg.inference.arrive)
  const inference = createInference(get('#inference'), get('.orbit-study'), cfg)
  const turnDial = createDial(dial)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  title.textContent = story.text

  // 布局参数只在初始化时同步一次，避免滚动时反复计算排版。
  const vars = {
    'stripe-inset': signal.inset,
    'text-y': story.y,
    'text-size': story.size,
    'data-x': data.left,
    'data-y': data.top,
    'data-width': data.width,
    'phase-size': phase.size,
    'phase-top': phase.top,
    'dial-size': cfg.dial.size,
    'dial-x': cfg.dial.right,
    'dial-y': cfg.dial.bottom,
  }
  for (const [name, value] of Object.entries(vars)) root.style.setProperty('--' + name, value)

  let last, lastReduced
  function update({position: p, shot, waiting, dt}) {
    // FV1 原有红点独立运行，FV2 以下所有信号只读 p。
    if (p < signal.start) orbit(dt)
    const quiet = reduced.matches
    if (last === p && root.hidden === waiting && quiet === lastReduced) return
    last = p
    lastReduced = quiet
    root.hidden = waiting
    if (waiting) return
    art.classList.toggle('in-observation', p >= signal.start)
    const visible = (1 - shot.white) * (1 - fade(p, cfg.hide) + fade(p, cfg.reveal))
    root.style.opacity = visible
    const t = fade(p, cfg.guide.fade)
    guide.hidden = t === 1
    guide.style.opacity = 1 - t
    guide.style.transform = 'translate(-50%,' + t * cfg.guide.moveY + 'px)'

    const light = start => flicker(p, start, tv, quiet)
    header.style.opacity = light(tv.header)
    const chapter = p < phase.departure ? '01 — EARTH' : p < 3 ? '02 — VOYAGE' : p < 5 ? '03 — NEPTUNE' : '04 — IDENTITY'
    if (act.textContent !== 'ACT ' + chapter) act.textContent = 'ACT ' + chapter
    const later = p >= 2
    phaseIcon.style.display = later ? 'none' : ''
    readings.hidden = later
    dial.style.display = later ? 'none' : ''
    const fault = p >= signal.start && p < signal.start + signal.duration && !quiet
    const frame = fault ? Math.floor((p - signal.start) / signal.step) : -1
    stripes(frame)
    deviation(p, quiet)
    inference(p, quiet)
    if (later) {
      title.parentElement.hidden = true
      return
    }

    // 轨道左上的锁定星独立留在原位，顶部原子收拢后单独闪出灵感星。
    const icon = phaseProgress(p, phase, data.lock, quiet)
    if (phaseIcon.dataset.state !== icon.state) phaseIcon.dataset.state = icon.state
    const rotation = clamp((p - phase.calculate) / (data.lock - phase.calculate))
    atom.setAttribute('transform', 'rotate(' + (quiet ? 0 : rotation * phase.turns * 360) + ') scale(' + icon.atom + ')')
    atom.style.opacity = icon.atom
    frameRing.style.opacity = Math.max(icon.atom, icon.scope)
    insight.style.opacity = Math.min(1, icon.strength * 1.3)
    insight.setAttribute('transform', 'translate(0 ' + icon.drop + ') scale(' + icon.size + ')')
    telescope.style.opacity = icon.scope
    telescope.setAttribute('transform', 'scale(' + (.68 + .32 * icon.scope) + ')')
    dial.style.opacity = light(tv.dial)
    turnDial(p)

    // 短码单独恢复，坐标和时间条继续计算。
    const end = story.leave + tv.levels.length * tv.interval
    const exit = flicker(end - p, 0, tv, quiet)
    title.parentElement.hidden = exit === 0 || p < signal.start
    code.style.opacity = light(signal.start) * exit
    title.style.opacity = light(tv.caption) * exit
    const label = fault ? scramble(signal.normal, signal.glyphs, frame, 10) : signal.normal
    setCode(label)

    readings.style.opacity = light(tv.readings)
    const tick = quiet ? 0 : Math.floor((p - tv.readings) / data.step)
    const solved = fade(p, [data.resolve, data.lock])
    fields.forEach(([write, text], i) => {
      const value = scramble(text, data.glyphs, tick, 100 + i * 40, solved, true)
      write(value)
    })
    const scan = noise(tick, 500) * (1 - solved) + solved
    cursor.style.left = scan * 100 + '%'
  }
  return { update }
}

