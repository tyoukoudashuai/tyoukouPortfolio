import { uiConfig as cfg } from './uiConfig.js'
import '../styles/ui.css'

const clamp = n => Math.max(0, Math.min(1, n))
function fade(p, [a,b]) {
  const t = clamp((p-a)/(b-a))
  return t*t*(3-2*t)
}
const number = n => String(n).padStart(2,'0')

export function createUI() {
  const root = document.querySelector('#voyage-ui')
  const name = root.querySelector('#act-name')
  const count = root.querySelector('#act-count')
  const guide = root.querySelector('.guide')
  const route = root.querySelector('.route')
  const tracks = root.querySelector('.segments')
  const fills = cfg.chapters.map(() =>
    tracks.appendChild(document.createElement('span')).appendChild(document.createElement('b')))
  let last, active = -1
  function update({position:p, shot, waiting}) {
    if (last === p && root.hidden === waiting) return
    last = p
    root.hidden = waiting
    if (waiting) return
    const index = cfg.chapters.findLastIndex(([,start]) => p >= start)
    const [label,start,end] = cfg.chapters[index]
    if (index !== active) {
      active = index
      name.textContent = 'ACT ' + number(index+1) + ' — ' + label
      count.textContent = number(index+1) + ' / ' + number(fills.length)
      root.dataset.chapter = label
      fills.forEach((el,i) => el.style.transform = 'scaleX(' + Number(i < index) + ')')
    }
    fills[index].style.transform = 'scaleX(' + clamp((p-start)/(end-start)) + ')'
    root.style.opacity = (1-shot.white)*(1-fade(p,cfg.hide)+fade(p,cfg.reveal))
    const t = fade(p,cfg.guide.fade)
    guide.hidden = t === 1
    guide.style.opacity = 1-t
    guide.style.transform = 'translate(-50%,' + t*cfg.guide.moveY + 'px)'
    route.style.opacity = 1-(1-cfg.workDim)*(fade(p,[3.88,4])-fade(p,[5,5.12]))
  }
  return { update }
}
