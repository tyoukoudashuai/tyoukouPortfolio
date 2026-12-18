// 复用独立版 M / L 调试面板。快捷跳转同时更新全局滚动条，拖动后可接着滚。
export function setupPreview({ arrivalFrames, ACT03_CONFIG, flight, seek, isAbout, refreshLight }) {
  let lightPanel = null;
  let arrivalPanel = null;
  enableArrivalPreview();
  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyL' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!isAbout()) return;
    if (!lightPanel) lightPanel = createLightPanel();
    lightPanel.hidden = !lightPanel.hidden;
  });
  // 仅在开发预览中启用。M 打开最近的入场节点，关闭时保留本次微调。
  function enableArrivalPreview() {
    let panel;
    let index = 0;
    let refresh;
    const last = arrivalFrames.length - 1;
    const originals = arrivalFrames.map(frame => ({ ...frame }));

    function jump(i) {
      index = i;
      seek(3 + arrivalFrames[i].at);
      refresh?.();
    }

    window.addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target?.isContentEditable || e.target?.matches?.('textarea, select, input:not([type="range"])')) return;
      if (e.shiftKey && /^Digit[1-9]$/.test(e.code) && Number(e.code.slice(-1)) <= arrivalFrames.length) {
        e.preventDefault();
        jump(Number(e.code.slice(-1)) - 1);
      } else if (e.code === 'KeyM') {
        if (!panel) arrivalPanel = panel = buildPanel();
        panel.hidden = !panel.hidden;
        if (!panel.hidden) {
          const delta = i => Math.abs(arrivalFrames[i].at - (flight.position + 1));
          jump(arrivalFrames.reduce((best, _, i) => delta(i) < delta(best) ? i : best, 0));
        }
      }
    });

    function buildPanel() {
      const box = document.createElement('aside');
      box.hidden = true;
      box.style.cssText = `
        position:fixed;top:16px;right:16px;z-index:10000;pointer-events:auto;
        width:min(272px,82vw);max-height:85vh;overflow:auto;overscroll-behavior:contain;
        padding:14px;color:#e7efff;background:#050d1af5;border:1px solid #385280;
        font:12px/1.6 system-ui;border-radius:10px;accent-color:#93baff;
      `;
      box.addEventListener('wheel', e => e.stopPropagation());
      const title = document.createElement('div');
      const fields = document.createElement('div');
      box.append(title);
      function button(text, action) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.style.cssText = 'margin:7px 4px 7px 0;padding:3px 8px;border:1px solid #385280;background:#11213b;color:#eef5ff;cursor:pointer';
        b.addEventListener('click', action);
        box.append(b);
        return b;
      }
      const tabs = arrivalFrames.map((_, i) => button(String(i + 1), () => jump(i)));
      button('关闭', () => { box.hidden = true; });
      box.append(fields);
      const rows = [
        ['roll', '倾斜', -70, 70, 0.5], ['pitch', '仰角', -35, 45, 0.1],
        ['arc', '绕行', -360, 360, 1], ['size', '大小', 0.2, 2, 0.005],
        ['x', '左移', -0.6, 0.6, 0.001], ['y', '上移', -0.6, 0.6, 0.001],
        ['fov', '视角', 3, 30, 0.1], ['yaw', '光位', -180, 180, 1],
        ['elevation', '光高', -90, 90, 1]
      ].map(([key, label, min, max, step]) => {
        const row = document.createElement('label');
        const value = document.createElement('span');
        const slider = document.createElement('input');
        Object.assign(slider, { type: 'range', min, max, step });
        slider.style.cssText = 'width:100%;display:block;margin:2px 0 6px;cursor:pointer';
        slider.addEventListener('input', () => {
          if (index === last) return;
          arrivalFrames[index][key] = Number(slider.value);
          jump(index);
        });
        row.append(value, slider);
        fields.append(row);
        return () => {
          const n = arrivalFrames[index][key];
          value.textContent = label + ' · ' + key + '  ' + Number(n.toFixed(3));
          slider.value = String(n);
          slider.disabled = index === last;
        };
      });
      const reset = button('还原此镜', () => {
        if (index === last) return;
        Object.assign(arrivalFrames[index], originals[index]);
        jump(index);
      });
      const note = document.createElement('div');
      box.append(note);
      refresh = () => {
        title.textContent = 'ARRIVAL  /  节点 ' + (index + 1) + '  ·  M 隐藏';
        tabs.forEach((b, i) => { b.style.background = i === index ? '#295498' : '#11213b'; });
        rows.forEach(update => update());
        reset.hidden = index === last;
        note.textContent = index === last ? '末镜跟随 Works 固定构图，仅供查看。'
          : '滚轮试走，拖动返回所选节点。刷新前把满意的值写回 arrivalFrames。';
      };
      document.body.append(box);
      return box;
    }
  }

  function createLightPanel() {
    const panel = document.createElement('aside');
    panel.hidden = true;
    panel.style.cssText = `
      position:fixed; bottom:18px; left:18px; z-index:9999; pointer-events:auto;
      width:min(295px,85vw); padding:14px 18px; border:1px solid #385280;
      background:#050d1af5; color:#e7efff; font:13px/1.6 system-ui; border-radius:10px;
    `;
    panel.addEventListener('wheel', e => e.stopPropagation());
    panel.textContent = 'ABOUT ME  ·  按 L 隐藏  ·  刷新还原';
    for (const [key, title, min, max] of [
      ['aboutLightTilt', '左下 ↔ 左上', -35, 35],
      ['aboutLightPhase', '亮面宽 ↔ 窄', 35, 130]
    ]) {
      const row = document.createElement('label');
      row.style.cssText = 'display:block; margin-top:9px;';
      const value = document.createElement('span');
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = min;
      slider.max = max;
      slider.value = ACT03_CONFIG[key];
      slider.style.cssText = 'display:block; width:100%; accent-color:#93baff; cursor:pointer;';
      const showValue = () => { value.textContent = title + '   ' + key + ' = ' + slider.value + '°'; };
      showValue();
      slider.addEventListener('input', () => {
        if (!isAbout()) return;
        ACT03_CONFIG[key] = Number(slider.value);
        showValue();
        refreshLight();
      });
      row.append(value, slider);
      panel.append(row);
    }
    document.body.append(panel);
    return panel;
  }
  return function closeOutsideShot(earth) {
    if ((earth || !isAbout()) && lightPanel) lightPanel.hidden = true;
    if (earth && arrivalPanel) arrivalPanel.hidden = true;
  };
}
