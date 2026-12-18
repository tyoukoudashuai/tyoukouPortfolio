// 海王星作品 · 画面调色。镜头和白场时长仍在 camera/cameraConfig.js。
// 按 C 看白球，按 W 看切场。这里填白球经过 ACES 和曝光处理后的屏幕取色。
export const WHITE_COLOR = '#d5d5d5';

export const STARS = {
  // ACT03 专用。依次调星空密度、亮度、Works 转速和位移视差。
  neptuneFov: 43,          // 按地球截图的可见密度校准。调大更密，调小更疏。不会改变海王星的构图。
  neptuneBrightness: 0.78, // 地球曝光 0.7 / 海王星曝光 0.9。按 S 可以开关海王星星空。
  workRotation: 1,         // 1 = 跟作品同向转完 150°，0.5 = 转 75°，0 = 固定，负数反向。
  parallax: 1.00,          // 入场推拉传给远景的比例。0 只保留相机旋转，1 传入全部位移。

  // 两幕共用三层顶点、颜色和随机亮度。更改 count、radius 和 palette 会影响两幕。
  // 单独改海王星的点大小与透明度，用 neptuneSize 和 neptuneOpacity。
  // 使用和地球相同的 0.1 点大小。显卡通常会显示为最小的 1 个绘图像素。
  palette: ['#dce6f5', '#97b9ff', '#7a94df', '#8abfb9', '#c1dbcf'],
  far: {
    count: 50000, radius: 2500, size: 0.1, minBrightness: 0.25, maxBrightness: 0.85,
    opacity: 0.70, neptuneSize: 0.1, neptuneOpacity: 0.70
  },
  middle: {
    count: 50000, radius: 2000, size: 0.1, minBrightness: 0.35, maxBrightness: 1.0,
    opacity: 0.85, neptuneSize: 0.1, neptuneOpacity: 0.85
  },
  near: {
    count: 50000, radius: 1500, size: 0.1, minBrightness: 0.5, maxBrightness: 1.0,
    opacity: 1.00, neptuneSize: 0.1, neptuneOpacity: 1.00
  }
};		
