# NEPTUNE / ActIntegrated version

在 Windows 双击 `start.cmd` 启动开发预览。打包版首次运行需要 Node.js 和网络安装依赖，工作区的工程已带好依赖。请通过开发服务器访问，让浏览器正常读取 GLB 与 HDR。

也可用 Node.js 24 执行以下命令。

```sh
npm ci
npm run dev
```

## 第一次试镜

按 **C** 到太阳系末镜，缓慢下滚。画面从白色小球过渡到全白，再从白场显出海王星细亮边。再向上滚，检查同一路线的倒放。按 **G** 看本段进度与白色遮罩强度。要检查纯白画面，可再按 G 隐藏读数。

| 本地预览按键 | 功能 |
| --- | --- |
| A 或 Home、B、C | 地球首屏、地球末镜、太阳系末镜 |
| W、0 | 全白切换点、海王星入场首镜 |
| Shift + 1～5 | 定位五个入场节点，直接滚动可接着走 |
| M | 打开或关闭入场调试面板。前四镜可拖动，第五镜绑定 Works |
| 1、End、2 | Works 首件、末件、About。从 Works 按 2 再按 1 可回到刚才的作品 |
| L | 在 About 调整光位 |
| P、G | 控制台打印相机状态、画面进度读数 |

## 镜头参数只改 src/camera/cameraConfig.js

- **MOTION** 从上到下对应 AB、BC、白场、海王星入场、Works、About。AB 和 BC 的距离用屏高表示，总长 15 屏。后三段沿用本地版的 5000、7000、3000 像素。增大 scroll 会走得更慢，增大 damping 会更跟手，maxSpeed 限制快速滚动时的最高速度。
- **WHITE** 默认总长 1050 像素。0%～38% 渐白，38%～58% 全白，48% 换场，58%～100% 显出海王星。调短白场可以减小 MOTION.white.scroll。若只想缩短停留，可缩小 fullAt 和 clearFrom 之间的差。
- **firstViewConfig** 管理 Logo、背景和太阳系淡入。approachEase 默认让 BC 最后 18% 减速，设为 0 可恢复旧节奏。
- **cameraPoints / solarLayout** 设置 A、B、航行曲线与 C 的相对位置。C 和第二个曲线控制点按场景实时计算，改 arrivalDistance、arrivalSide、arrivalLift 即可改变末镜。
- **arrivalFrames** 的 at 为入场时间比例。比如把第二镜的 0.25 改为 0.32，第一段会变长，第二段相应缩短。首尾保持 0 和 1，中间严格递增。
- **ACT03_CONFIG** 管理第五镜、Works 轨道、绕暗面进入 About 的运镜与灯位。角度直接写度数。M、L 面板只改本次预览，满意后把数值写回配置。
- **UI** 管理作品文字、卫星和 About 的进退场。六件作品的名称、封面和链接在 `src/works.js`。沿用原工程，前两件有图片，后四件保留文字封面，空链接自动隐藏。

## 代码与资源

`src/main.js` 统一滚动、渲染和切场。`src/camera/timeline.js` 负责进度映射和节点插值。`src/scenes/` 分开保存地球与太阳系、海王星、作品面板。两个原工程不参与新工程运行。

执行 `npm test` 检查镜头、反向滚动和白场。执行 `npm run build` 生成 dist，用 `npm run preview` 在 `/tyoukouPortfolio/` 下验证。开发服务器仍使用根路径。

## GitHub Pages

在仓库 Settings → Pages 中将 Source 设为 GitHub Actions。推送到 `main` 后，工作流会构建并发布 `dist` 到 https://tyoukoudashuai.github.io/tyoukouPortfolio/ 。

新增模型、HDR 或作品封面时，将文件放入 `public`，JS 中使用 `import.meta.env.BASE_URL + 'workImage/example.png'` 这样的路径，文件名大小写需与仓库一致。
