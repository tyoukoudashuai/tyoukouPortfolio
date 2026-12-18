import * as THREE from 'three';
import { WHITE_COLOR } from './visualConfig.js';
import { createStarFields } from './scenes/starField.js';
import { createEarthSolar } from './scenes/earthSolar.js';
import { createNeptune } from './scenes/neptune.js';
import { advance, createTimeline, cut, sample, stages } from './camera/timeline.js';

const app = document.querySelector('#app');
const white = document.querySelector('#white');
white.style.backgroundColor = WHITE_COLOR;
const track = document.querySelector('#scroll-track');
const status = document.querySelector('#load-status');
const debug = import.meta.env.DEV || ['localhost', '127.0.0.1'].includes(location.hostname);

function message(text = '') {
  status.textContent = text;
  status.hidden = !text;
}

import { createUI } from './ui/uiController.js';
function start() {
  const ui = createUI();
  // 两套场景各自保留相机、材质和后期，只共享 renderer 和一帧时钟。
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  app.appendChild(renderer.domElement);

  let timeline = createTimeline(innerHeight);
  let position = 0, target = 0, lastScroll = 0;
  let earthReady = false, neptuneReady = false, neptuneFailed = false;
  let active = null;
  let resized = true;
  let previousTime = 0;
  let lastWhite = -1;
  let bufferWidth, bufferHeight, bufferDpr;
  let readout;
  const sky = createStarFields();
  const earth = createEarthSolar(renderer, sky.solar);
  const neptune = createNeptune(renderer, seek, sky);

  const loading = setTimeout(() => message('NEPTUNE   /   Loading Earth…'), 450);
  earth.ready.then(() => {
    clearTimeout(loading);
    earthReady = true;
    message();
  }).catch(error => {
    clearTimeout(loading);
    console.error(error);
    message('地球资源加载失败，请检查 public 目录并刷新。');
  });
  neptune.ready.then(() => {
    neptuneReady = true;
    if (earthReady) message();
  }).catch(error => {
    console.error(error);
    neptuneFailed = true;
  });

  // 实际滚动位置保存目标值，缓动位置控制画面。跳镜和 resize 同步两者，避免滚轮回弹。
  function syncScroll() {
    window.scrollTo({ top: timeline.toPixels(target), behavior: 'instant' });
    lastScroll = window.scrollY;
  }
  function seek(value) {
    target = THREE.MathUtils.clamp(value, 0, stages.length);
    position = neptuneReady ? target : Math.min(target, cut);
    syncScroll();
  }
  function resize() {
    timeline = createTimeline(innerHeight);
    track.style.height = (timeline.total + innerHeight) + 'px';
    syncScroll();
    resized = true;
  }
  history.scrollRestoration = 'manual';
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('scroll', () => {
    if (window.scrollY === lastScroll) return;
    const next = window.scrollY;
    const delta = next - lastScroll;
    // 原生滚动也沿用同一段返回补偿，跳过的距离同步回滚动条。
    const from = timeline.toPosition(lastScroll);
    lastScroll = next;
    target = timeline.scrollTarget(from, delta, earth.coveredTail);
    if (Math.abs(timeline.toPixels(target) - next) > 0.01) syncScroll();
  }, { passive: true });

  // 全片只有这一个滚轮入口。快速反向时从当前画面起步，不必抵消尚未播放的惯性。
  // 触屏和 PageUp / PageDown 直接由原生页面滚动驱动。
  window.addEventListener('wheel', e => {
    if (!e.deltaY || e.ctrlKey || e.metaKey || e.defaultPrevented || !e.cancelable) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 100 : 1;
    const delta = THREE.MathUtils.clamp(e.deltaY * unit, -120, 120);
    const from = (target - position) * delta < 0 ? position : target;
    target = timeline.scrollTarget(from, delta, earth.coveredTail);
    syncScroll();
  }, { passive: false });

  function state() {
    return { position, target, ...sample(position), earthReady, neptuneReady,
      stops: timeline.stops.slice(), camera: active?.state() };
  }
  if (debug) {
    window.neptuneLab = { seek, state };
    readout = document.createElement('output');
    readout.hidden = true;
    readout.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:10001;padding:9px 14px;' +
      'font:12px/1.7 monospace;color:#d5e4ff;background:#060e20ed;white-space:pre-line;pointer-events:none';
    document.body.appendChild(readout);
    const jumps = { Home: 0, KeyA: 0, KeyB: 1, KeyC: 2, KeyW: cut,
      Digit0: 3, Digit1: 4, End: 5, Digit2: 6 };
    let workBookmark = null;
    window.addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
          e.target.isContentEditable || e.target.matches?.('textarea,select,input:not([type=range])')) return;
      if (e.code === 'KeyS') sky.neptune.visible = !sky.neptune.visible;
      if (e.code === 'KeyP') console.log(state());
      if (e.code === 'KeyG') readout.hidden = !readout.hidden;
      if (Object.hasOwn(jumps, e.code)) {
        e.preventDefault();
        // 从 Works 按 2 预览 About，再按 1 会回到预览前的作品位置。
        if (e.code === 'Digit1' && position === 6 && workBookmark !== null) {
          seek(workBookmark);
          workBookmark = null;
          return;
        }
        workBookmark = e.code === 'Digit2' && position >= 4 && position <= 5 ? position : null;
        seek(jumps[e.code]);
      }
    });
  }

  function animate(time) {
    const dt = Math.min((time - previousTime) / 1000, 0.05);
    previousTime = time;
    if (!earthReady) return;
    position = advance(position, target, dt, neptuneReady, earth.coveredTail);
    const shot = sample(position);
    if (lastWhite !== shot.white) {
      lastWhite = shot.white;
      white.style.opacity = String(lastWhite);
    }
    const waiting = shot.neptune && !neptuneReady;
    ui.update({ position, shot, waiting, dt });
    if (waiting) {
      message(neptuneFailed ? '海王星加载失败，请检查 neptune.glb。可向上滚动返回。' : 'Loading Neptune…');
    } else {
      if (!status.hidden) message();
      const scene = shot.neptune ? neptune : earth;
      if (scene !== active || resized) {
        if (scene !== active) active?.hide();
        active = scene;
        const dpr = Math.min(devicePixelRatio, scene.maxDpr);
        if (bufferWidth !== innerWidth || bufferHeight !== innerHeight || bufferDpr !== dpr) {
          renderer.setDrawingBufferSize(innerWidth, innerHeight, dpr);
          bufferWidth = innerWidth;
          bufferHeight = innerHeight;
          bufferDpr = dpr;
        }
        scene.resize(innerWidth, innerHeight, dpr);
        resized = false;
      }
      scene.render(shot, dt);
    }
    if (readout && !readout.hidden) {
      const i = Math.min(Math.floor(position), stages.length - 1);
      readout.textContent = stages[i] + '   ' + ((position - i) * 100).toFixed(2) +
        '%     WHITE   ' + (shot.white * 100).toFixed(1) +
        '%\nA  B  C  W  0  ⇧1–5  1  End  2    ·    G 隐藏';
    }
  }
  renderer.setAnimationLoop(animate);
}

try {
  start();
} catch (error) {
  console.error(error);
  message('无法初始化场景，请检查 WebGL 和镜头配置。' + error.message);
}

// Native page scroll and the wheel share the same timeline. Use G to view the current chapter and progress.
 		    

