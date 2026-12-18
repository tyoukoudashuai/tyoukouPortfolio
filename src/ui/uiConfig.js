export const uiConfig = {
  // 起止用原镜头坐标，2~3 的白场不计入航程
  chapters: [
    ['EARTH', 0, 1],
    ['VOYAGE', 1, 2],
    ['NEPTUNE', 3, 5],
    ['IDENTITY', 5, 6],
  ],
  guide: { fade: [0.02, 0.12], moveY: 20 },
  hide: [1.80, 1.90],
  reveal: [3.01, 3.10],
  workDim: 0.45,
}
