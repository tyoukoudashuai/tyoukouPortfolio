import { MOTION, WHITE, firstViewConfig, arrivalFrames } from './cameraConfig.js';

export const stages = ['AB', 'BC', 'white', 'arrival', 'work', 'about'];
export const cut = 2 + (WHITE.fullAt + WHITE.clearFrom) / 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const unit = n => clamp(n, 0, 1);
const smooth = t => t * t * (3 - 2 * t);

// 可调项。Works 前后各用多少滚动像素接力，沿用当前项目设定。
// 只调这里即可同时改变镜头、星环、球体、星空和阻尼的交接区。
const JOIN_PX = 1000; // 正数，越大交接区越长。
let path, pathHeight;
function motionPath() {
  const height = globalThis.innerHeight || 1;
  if (!path || height !== pathHeight) {
    path = createTimeline(height);
    pathHeight = height;
  }
  return path;
}

// 全局使用分段坐标。整数 0～6 分别为 A、B、C、入场首镜、Works、末件、About。
// 转场期间固定两侧的相机。在纯白的中间换渲染场景，撤回时使用同一函数。
export function sample(position) {
  const w = unit(position - 2);
  let flight = unit(position - 3) - 1 + unit(position - 5);
  let orbit = unit(position - 4);
  if ((position > 3 && position < 4) || (position > 5 && position < 6)) {
    const { stops } = motionPath();
    const entry = position < 4;
    const length = entry ? stops[4] - stops[3] : stops[6] - stops[5];
    const work = stops[5] - stops[4];
    const span = Math.min(Math.max(1, JOIN_PX), length / 2, work / 2);
    const dx = flight * length;
    // 入场末镜本身以零切线结束。About 的平移、灯光和绕行也从零切线起步。
    // 三次曲线在接点位移为 0、斜率为 1/work，远端位移及斜率都为 0。
    // orbit 短暂超出 [0,1] 约 1%，请勿 clamp，否则星空会停一拍。
    const weight = (1 - unit(Math.abs(dx) / span)) ** 2;
    orbit += dx / work * weight;
    if (!entry) flight *= 1 - weight;
  }
  return {
    ab: unit(position),
    bc: unit(position - 1),
    white: smooth(Math.min(1, w / WHITE.fullAt, (1 - w) / (1 - WHITE.clearFrom))),
    neptune: position >= cut,
    flight, orbit
  };
}

export function validateFrames(frames) {
  if (frames.length < 2 || frames[0].at !== 0 || frames.at(-1).at !== 1 ||
      frames.some((f, i) => i && !(f.at > frames[i - 1].at))) {
    throw new Error('arrivalFrames 的 at 必须从 0 递增到 1');
  }
  for (const frame of frames.slice(0, -1)) {
    if (!(frame.size > 0 && frame.fov > 0 && frame.fov < 180))
      throw new Error('检查入场镜头的 size 和 fov');
  }
}

// Works 的角度和滚动距离保持线性，避免首尾 24px 冲过 8°。旧的 edgePixels 停用。
export function createTimeline(height) {
  if (!(0 < WHITE.fullAt && WHITE.fullAt < WHITE.clearFrom && WHITE.clearFrom < 1))
    throw new Error('白场参数应满足 0 < fullAt < clearFrom < 1');
  if (!(firstViewConfig.revealHold >= 0 && firstViewConfig.revealHold < 1))
    throw new Error('revealHold 需在 [0, 1) 内');
  validateFrames(arrivalFrames);

  const stops = [0];
  const lengths = stages.map(key => {
    const m = MOTION[key];
    if (![m.scroll, m.damping, m.maxSpeed].every(v => Number.isFinite(v) && v > 0))
      throw new Error(key + ' 的 scroll、damping、maxSpeed 必须为正数');
    const length = Math.max(1, Math.round(m.scroll * (m.unit === 'screen' ? height : 1)));
    stops.push(stops.at(-1) + length);
    return length;
  });
  const total = stops.at(-1);
  function toPosition(px) {
    if (px >= total) return stages.length;
    const i = stops.findIndex(stop => stop > Math.max(0, px)) - 1;
    const t = unit((px - stops[i]) / lengths[i]);
    return i + t;
  }
  function toPixels(position) {
    const p = clamp(position, 0, stages.length);
    const i = Math.min(Math.floor(p), stages.length - 1);
    return stops[i] + lengths[i] * (p - i);
  }
  // 白球已完全遮住四角的部分只在倒滚时跳过，真实滚动增量继续传给可见镜头。
  function scrollTarget(from, delta, coveredTail = 0) {
    let x = toPixels(from);
    const end = stops[2] - coveredTail * lengths[1];
    if (delta < 0 && coveredTail > 0 && x > end && x + delta <= stops[2] + 1e-8) {
      // 刚好退到 C 的整格滚轮也要露出边缘，留出 BC 的 0.2% 作为可见余量。
      const travel = Math.max(0.002 * lengths[1], Math.min(x, stops[2]) - x - delta);
      return toPosition(end - travel);
    }
    return toPosition(x + delta);
  }
  return { total, stops, toPosition, toPixels, scrollTarget };
}

// 同一帧可以直接越过 Works 两端，速度上限和阻尼都在像素空间连续过渡。
function advanceNeptune(current, goal, dt) {
  const { stops, toPixels, toPosition } = motionPath();
  const x = toPixels(current);
  const gap = toPixels(goal) - x;
  const join = x < (stops[4] + stops[5]) / 2 ? 4 : 5;
  const left = stops[join] - stops[join - 1];
  const right = stops[join + 1] - stops[join];
  const span = Math.min(Math.max(1, JOIN_PX), left / 2, right / 2);
  const blend = smooth(unit(0.5 + (x - stops[join]) / (2 * span)));
  const a = MOTION[stages[join - 1]];
  const b = MOTION[stages[join]];
  const damping = (1 - blend) * a.damping + blend * b.damping;
  const speed = (1 - blend) * a.maxSpeed * left + blend * b.maxSpeed * right;
  const limit = speed * Math.min(dt, 0.05);
  if (Math.abs(gap) <= Math.min(limit, 0.05)) return Math.max(3, goal);
  const step = clamp(gap * (1 - Math.exp(-damping * dt)), -limit, limit);
  // 目标已经越过入场起点时，按真实目标减速，不在 3 前额外刹停。
  // 保留入场首帧，再交给原白场逻辑。极小触控输入也能穿过接点。
  if (goal < 3) return Math.max(3, toPosition(x + Math.min(step, -limit * 0.1)));
  return toPosition(x + step);
}

// 白场仍保留必经帧，加载未完成时停在纯白。
export function advance(current, target, dt, neptuneReady = true, coveredTail = 0) {
  const goal = neptuneReady ? target : Math.min(target, cut);
  if (current === goal || dt <= 0) return current;
  if (current > 3 || (current === 3 && goal > 3)) {
    return advanceNeptune(current, goal, dt);
  }
  if (current === 2 && goal < 2 && coveredTail > 0) {
    current = Math.max(goal, 2 - coveredTail);
    if (current === goal) return goal;
  }
  const forward = goal > current;
  const i = forward ? Math.floor(current) : Math.ceil(current) - 1;
  const m = MOTION[stages[i]];
  const limit = m.maxSpeed * Math.min(dt, 0.05);
  const gap = goal - current;
  const step = clamp(gap * (1 - Math.exp(-m.damping * dt)), -limit, limit);
  let next = Math.abs(gap) < Math.min(limit, 0.0001) ? goal : current + step;
  next = clamp(next, i, i + 1);
  if ((current - cut) * (next - cut) < 0) return cut;
  return next;
}

// 非等时节点的 Hermite 插值。等距时与独立版完全相同，极值和两端切线归零。
export function frameSampler(frames, progress) {
  const p = unit(progress);
  const i = Math.max(0, frames.findIndex(f => f.at >= p) - 1);
  const a = frames[i], b = frames[i + 1];
  const width = b.at - a.at;
  const t = (p - a.at) / width;
  function tangent(j, key) {
    if (j === 0 || j === frames.length - 1) return 0;
    const prev = frames[j - 1], mid = frames[j], next = frames[j + 1];
    const left = (mid[key] - prev[key]) / (mid.at - prev.at);
    const right = (next[key] - mid[key]) / (next.at - mid.at);
    return left * right > 0 ? 2 * left * right / (left + right) : 0;
  }
  return key => a[key] + (b[key] - a[key]) * smooth(t)
    + width * t * (1 - t) * ((1 - t) * tangent(i, key) - t * tangent(i + 1, key));
}

// JOIN_PX is defined above for both joins.
	 	            
