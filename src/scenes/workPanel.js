import { MathUtils } from 'three';
import { gsap } from 'gsap';
import { UI } from '../camera/cameraConfig.js';
import { workItems } from '../works.js';

export function createPanels() {
  const { smoothstep } = MathUtils;
  const { card } = UI;
  const workUI = {
    panel: document.getElementById('work-panel'),
    number: document.getElementById('work-number'),
    title: document.getElementById('work-title'),
    category: document.getElementById('work-category'),
    description: document.getElementById('work-description'),
    image: document.getElementById('work-image'),
    link: document.getElementById('work-link')
  };
    // 是否允许作品界面出现
  let workPanelEnabled = true;
  // 当前 HTML 正在展示的作品
  let displayedWorkIndex = -1;
  // Work 封面。缺图或加载失败时保留排版，快速滚动不会串图。
  const previewBox = document.querySelector('.work-preview');
  const cover = document.createElement('div');
  cover.setAttribute('aria-hidden', 'true');
  if (getComputedStyle(previewBox).position === 'static') previewBox.style.position = 'relative';
  cover.style.cssText = `
    position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none;
    display:grid;align-content:center;padding:0 8%;gap:0.6em;container-type:inline-size;
    color:#e1edff;background:radial-gradient(ellipse at 95% 120%,#18366a,#080f21 48%,#02050b 86%);
  `;
  const coverIndex = document.createElement('span');
  coverIndex.style.cssText = 'font:400 clamp(9px,3cqw,14px) monospace;letter-spacing:.16em;color:#95b4df';
  const coverName = document.createElement('span');
  coverName.style.cssText = 'font:300 10cqw/1.05 Arial,sans-serif;letter-spacing:-.055em';
  cover.append(coverIndex, coverName);
  previewBox.append(cover);
  let previewRequest = 0;

  function showWorkCover(item, index) {
    const request = ++previewRequest;
    coverIndex.textContent = 'NEPTUNE  /  ' + String(index + 1).padStart(2, '0');
    coverName.textContent = item.title;
    cover.style.display = 'grid';
    const img = workUI.image;
    img.onload = img.onerror = null;
    img.hidden = true;
    img.removeAttribute('src');
    img.alt = item.title;
    if (!item.image) return;
    img.onload = () => {
      if (request !== previewRequest || !img.naturalWidth) return;
      img.hidden = false;
      cover.style.display = 'none';
    };
    img.onerror = () => {
      if (request === previewRequest) img.hidden = true;
    };
    img.src = item.image;
  }
  // 创建作品切换函数

  function renderWork(index) {
    // 没有卫星被激活时，保留上一件作品
    if (index < 0 || index >= workItems.length) return;
    // 防止重复更新同一个作品
    if (displayedWorkIndex === index) return;
    displayedWorkIndex = index;
    // 读取对应的作品数据
    const item = workItems[index];
    // 更新作品编号
    workUI.number.textContent =
      `${String(index + 1).padStart(2, '0')} / ` +
      `${String(workItems.length).padStart(2, '0')}`;
    // 更新文字
    workUI.title.textContent = item.title;
    workUI.category.textContent = item.category ?? '';
    workUI.description.textContent = item.description ?? '';
    // 更新预览图片
    showWorkCover(item, index);
    if (item.url) {
      workUI.link.href = item.url;
      workUI.link.hidden = false;
    } else {
      workUI.link.hidden = true;
      workUI.link.removeAttribute('href');
    }
    // 判断是否允许显示
    workUI.panel.hidden = !workPanelEnabled;
  }

  // ACT03 · ABOUT ME DISPLAY
  const aboutUI = {
    panel: document.getElementById('about-panel'),
    targets: document.querySelectorAll(
      '#about-panel > *'
    )
  };

  // ACT03 · GSAP WORK TRANSITION
  // 参与动画的 HTML 元素
  const workAnimationTargets = [
    workUI.number,
    workUI.title,
    document.querySelector('.work-preview'),
    workUI.category,
    workUI.description,
    workUI.link
  ];
  // 当前作品切换动画
  let workTimeline = null;
  // 当前请求展示的作品
  let requestedWorkIndex = -1;

  function changeWork(index) {
    if (index < 0 || index >= workItems.length) return;
    // 避免重复触发动画
    if (requestedWorkIndex === index) return;
    requestedWorkIndex = index;
    // 停止尚未完成的切换动画
    if (workTimeline) {
      workTimeline.kill();
    }
    // 第一次初始化，或者面板隐藏时，直接更新
    if (displayedWorkIndex < 0 || !workPanelEnabled) {
      renderWork(index);
      gsap.set(workAnimationTargets, {
        opacity: 1,
        y: 0
      });
      return;
    }
    // 快速反向滚动，重新选中当前作品
    if (displayedWorkIndex === index) {
      workTimeline = gsap.timeline().to(
        workAnimationTargets,
        {
          opacity: 1,
          y: 0,
          duration: card.recover,
          ease: card.enterEase
        }
      );
      return;
    }
    // 判断作品切换方向
    const direction =
      index > displayedWorkIndex ? 1 : -1;
    workTimeline = gsap.timeline();
    // 01. 旧作品退场
    workTimeline.to(workAnimationTargets, {
      opacity: 0,
      y: -card.shift * direction,
      duration: card.exit,
      stagger: card.exitStagger,
      ease: card.exitEase
    });
    // 02. 替换作品内容
    workTimeline.call(() => {
      renderWork(index);
    });
    // 03. 设置新作品的初始位置
    workTimeline.set(workAnimationTargets, {
      opacity: 0,
      y: card.shift * direction
    });
    // 04. 新作品入场
    workTimeline.to(workAnimationTargets, {
      opacity: 1,
      y: 0,
      duration: card.enter,
      stagger: card.enterStagger,
      ease: card.enterEase
    });
  }

  function setWorkPanelVisible(visible) {
    workPanelEnabled = visible;
    if (!visible) {
      if (workTimeline) {
        workTimeline.kill();
      }
      if (requestedWorkIndex >= 0) {
        renderWork(requestedWorkIndex);
      }
      gsap.set(workAnimationTargets, {
        opacity: 1,
        y: 0
      });
    }
    workUI.panel.hidden =
      !visible || displayedWorkIndex < 0;
  }
  // GLB 加载完成前隐藏信息层，避免第一件作品在背光镜头前闪现。
  setWorkPanelVisible(false);
  changeWork(0);
  if (aboutUI.panel) aboutUI.panel.hidden = true;

  function update(position) {
    const distanceToWork = Math.abs(position);
    const workOpacity = 1 - smoothstep(distanceToWork, 0, UI.workFade);
    if (workPanelEnabled !== (workOpacity > 0)) setWorkPanelVisible(workOpacity > 0);
    workUI.panel.style.opacity = String(workOpacity);
    workUI.panel.inert = workOpacity < 0.6;
    if (aboutUI.panel) {
      aboutUI.panel.hidden = position <= UI.aboutStart;
      aboutUI.panel.inert = position < 0.96;
      if (position > UI.aboutStart) {
        aboutUI.targets.forEach((element, index) => {
          const lag = UI.aboutStagger * index / Math.max(1, aboutUI.targets.length - 1);
          const opacity = smoothstep(position, UI.aboutStart + lag, 1 - UI.aboutStagger + lag);
          element.style.opacity = String(opacity);
          element.style.translate = '0 ' + (UI.aboutLift * (1 - opacity)) + 'px';
        });
      }
    }
  }
  return { changeWork, update };
}

