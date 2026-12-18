// 海王星作品 · 全片调参入口。开发时按 G 查看各段，Shift + 1～5 定位入场镜头。
// 所有角度填「度」。仅 planetIdleSpeed 使用弧度/秒。
// ── 01 先调滚动手感 ────────────────────────────────────────────
// scroll 越大需要滚得越远，AB、BC 单位为屏高。
// 其余段为滚动像素。damping 越大跟手越紧，maxSpeed 为每秒最多走几段。
// 正放、倒放共用同一行。每段独立，可以只改一段。
const inspirationScreens = 0.60; // B 点星芒停留的额外屏数，0 表示直接出发
const voyageScreens = 9.75;      // 太阳系原有航行长度，独立于停留段
const hold = inspirationScreens / (inspirationScreens + voyageScreens);

export const MOTION = {
  AB:      { scroll: 15, unit: 'screen', damping: 3, maxSpeed: 1.05 },
  BC:      { scroll: voyageScreens + inspirationScreens, unit: 'screen', damping: 5, maxSpeed: 1.05 },
  white:   { scroll: 10, damping: 12, maxSpeed: 2 },
  arrival: { scroll: 5000, damping: 4, maxSpeed: 1.05 },
  work:    { scroll: 7000, damping: 5, maxSpeed: 1.05 },
  about:   { scroll: 3000, damping: 4, maxSpeed: 1.05 }
};

// ── 02 C 点 → 全白 → 海王星第 1 镜 ──────────────────────────────
// 到 C 后才开始变白。下面两个值是白场段内的进度，保持 0 < fullAt < clearFrom < 1。
// 纯白区间的正中换场。前后两段各自定格，入场五镜的进度不会被白场吃掉。
export const WHITE = { fullAt: 0.001, clearFrom: 0.002 };

// ── 03 地球 → 太阳系 ───────────────────────────────────────────
export const firstViewConfig = {
  fov: 45, backgroundIntensity: 0.4, logoOpacity: 1,
  backgroundFadeEnd: 0.30, logoFadeEnd: 0.30, // AB 的前 30%、40%
  solarFadeStart: hold, solarFadeEnd: hold + (1 - hold) * 0.16, // 保留起飞后 16% 的淡入
  revealHold: hold, // B 点停留和太阳系显现共用上方的 inspirationScreens
  approachEase: 0.18 // BC 末端减速的比例。设成 0 即恢复原始等进度航行
};

export const cameraPoints = {
  A: {
    position: { x: 101.99, y: 31.91, z: 67.63 },
    lookAt:   { x: 3.76, y: 143.15, z: 2.43 }
  },
  B: {
    position: { x: 30, y: 100, z: 21 },
    lookAt:   { x: 3.76, y: 143.15, z: 2.43 }
  }
};
// C 始终瞄准白色海王星。终点和第二个控制点自动由下列参数换算。
export const solarLayout = {
  anchor: { x: 32.8412, y: 96.4105, z: 23.0107 },
  scale: 10, innerOrbitScale: 2.5, orbitRoll: -15,
  control1: { x: 26.27624, y: 114.03929, z: 18.58801 },
  control2Forward: 0.01, control2Side: -0.4, control2Lift: 0.05,
  arrivalDistance: 0, arrivalSide: -0.6, arrivalLift: 0,
  sunRadius: 0.50,
  planetRadii: {
    mercury: 0.035, venus: 0.045, earth: 0.05, mars: 0.04,
    jupiter: 0.12, saturn: 0.10, uranus: 0.075, neptune: 0.05
  }
};

// ── 04 海王星入场 · M 打开现场调试，前四镜可单独修改 ─────────────
// arc 相对 Works 的绕行角，pitch 仰角，roll 倾斜，size 相对 Works 的投影大小。
// x 正数朝左，y 正数朝上，0.1 为屏幕的 10%。yaw / elevation 控制光位。
// at 是该镜落在入场段的时间比例，严格递增，首尾始终为 0 和 1。
export const arrivalFrames = [
  { at: 0,    arc: 232, pitch: 18.3, roll: -13, size: 0.345, x: 0,     y: 0,     fov: 9,    yaw: -171, elevation:   5 },
  { at: 0.25, arc: 197, pitch: 18.4, roll: -13, size: 0.620, x: 0,     y: 0,     fov: 9,    yaw: -132, elevation:   0 },
  { at: 0.50, arc: 143, pitch: 18.4, roll: -13, size: 0.900, x: 0.134, y: 0.036, fov: 29.7, yaw:  -53, elevation: -26 },
  { at: 0.75, arc:  56, pitch: 18.4, roll: -10, size: 1.125, x: 0.480, y: 0.068, fov: 25.8, yaw:   56, elevation: -28 },
  { at: 1 } // 第 5 镜直接使用下方 Works 的构图和光位，避免拼接跳变。
];

// ── 05 Works 构图、卫星与 About 运镜 ────────────────────────────
export const ACT03_CONFIG = {
  cameraOrbitRadius: 322000, cameraHeight: 107000,
  cameraAngle: 335, cameraRoll: 10, cameraFov: 9,
  cameraOffsetX: 0.41, cameraOffsetY: 0.1,
  worksSun: [10, -5, -7],
  satelliteOrbitRadius: 54500, satelliteHeight: 0, focusAngleOffset: 90,
  activeRange: 8, fadeRange: 13,
  satelliteBaseScale: 0.6, satelliteActiveScale: 1.5, satelliteDamping: 8,
  planetRotationRatio: 0.18, planetIdleSpeed: 0.015,
  orbitRotationRange: 150, orbitRotationDirection: 1,
  edgePixels: 24, // 缩短首尾作品已激活时的空行程

  // Works → About。中间先绕到暗面，然后从左侧亮起。到 About 后按 L 试灯。
  sectionCameraArc: -120, sectionDolly: 0.18, sectionLowering: 0.32,
  sectionFovLift: 2, sectionRollLift: 12, sectionLightElevation: 16,
  aboutCameraOffsetX: -0.30, aboutCameraOffsetY: 0, aboutCameraFov: 12,
  aboutLightTilt: 12, aboutLightPhase: 68
};

// ── 06 文字与作品切换 ───────────────────────────────────────────
export const UI = {
  workFade: 0.16, satelliteFade: 0.20, // 离开 Works 前后各占的比例
  aboutStart: 0.8, aboutStagger: 0.065, aboutLift: 24,
  card: {
    shift: 18, exit: 0.22, enter: 0.45, recover: 0.30,
    exitStagger: 0.025, enterStagger: 0.05, exitEase: 'power2.in', enterEase: 'power3.out'
  }
};

