# 核桃上料分料仿真项目开发说明

这是一份"查东西"的速查表：每个文件干什么、关键参数在哪里、想改什么该去哪个文件。

> 想了解"为什么这样设计""A/B 为什么不是一半一半""每个参数调了会怎样"，请看 `TECHNICAL_DOC.md`（通俗版项目说明）。两份文档和源码不一致时，以源码为准。

## 1. 项目概述

这是一个在浏览器里运行的三维核桃仁上料与分料仿真：

- 振动盘一颗一颗吐出核桃仁。
- 上料带把核桃仁送进人字形重力滑道。
- 分料机构把核桃仁分成 A、B 两条通道。有两种可选：**左右摆动的凸轮**（默认）或固定圆柱（立在滑道上的圆销）。凸轮的摆幅、轮廓、厚度、沿斜面位置都能调；圆柱的直径和沿斜面位置能调。
- 两条出料带自动统计数量、种类、速率、占比和粒间距。
- 如果长时间不出料、队列又堆起来，系统会判定为堵塞。

技术栈：

- React 18：页面和滑杆。
- TypeScript：类型检查。
- Vite：开发服务器和打包。
- Three.js + `@react-three/fiber` + `@react-three/drei`：三维画面。
- Cannon-es：物理碰撞。

单位约定：

- 长度：代码用**米**，界面显示**厘米**。
- 时间：秒。角度：度（写入物理引擎时转成弧度）。
- 带速、振动幅度：m/s。
- 凸轮摆动频率：Hz（每秒来回几次）。摆幅：度。厚度：米（界面显示厘米）。

## 2. 目录结构

```text
walnut-feeding-simulation/
├── index.html                 页面入口和浏览器标题
├── package.json               依赖和 npm 命令
├── package-lock.json          依赖版本锁定
├── tsconfig.json              TypeScript 配置
├── vite.config.ts             Vite 配置
├── .gitignore                 不上传的内容（node_modules、dist、打包中间产物、cad_models）
├── PROJECT_GUIDE.md           本文档（速查表）
├── TECHNICAL_DOC.md           项目说明（通俗版，讲原理和调参）
├── belt-friction-test.mjs     带面摩擦诊断脚本（根目录）
├── dist/                      构建产物，不要手改
├── headless/                  无头实验脚本和诊断图片，可整体删除
├── node_modules/              第三方依赖，不要手改
└── src/
    ├── main.tsx               React 挂载入口
    ├── App.tsx                直接渲染核桃页面
    ├── index.css              全部界面样式
    └── walnut/                核桃仿真专属代码
        ├── WalnutApp.tsx      页面、滑杆、统计
        ├── WalnutScene.tsx    三维画面和鼠标交互
        ├── WalnutSim.ts      物理运动和分料逻辑
        ├── devices.ts         设备形状、布局、碰撞体
        └── geometry.ts        核桃仁外形和碰撞体
```

核桃仿真的代码全部在 `src/walnut/` 里，其他三个是公共入口和样式。

## 3. 程序怎么跑

```text
index.html → src/main.tsx → src/App.tsx → src/walnut/WalnutApp.tsx
                                        ├── WalnutSim.ts       算物理、统计
                                        ├── WalnutScene.tsx    画画面、驱动仿真
                                        ├── devices.ts         机器的形状
                                        └── geometry.ts        核桃的形状
```

1. `WalnutApp.tsx` 创建**唯一一个** `WalnutSim` 对象，滑杆和三维画面共用它。
2. `WalnutScene.tsx` 每帧按 1/60 秒的固定步长调用 `sim.step()`，物理才往前走。
3. 页面每 200ms 调一次 `sim.snapshot()`，只刷新统计数字，**不推进物理**。
4. 用户拖滑杆，页面调用 `WalnutSim` 的方法改参数。
5. 改了机器形状（滑道尺寸、倾角、凸轮轮廓等），相关的碰撞体会自动重建。

## 4. 各文件说明

### `src/walnut/WalnutApp.tsx` —— 页面

- 顶部标题、双通道出料统计（数量、种类、速率、占比）、A/B 队列曲线。
- 全部控件：分料机构切换、凸轮摆动频率 / 摆幅 / 厚度 / 沿斜面位移 / 型线编辑、圆柱直径 / 沿斜面位移、滑道尺寸、倾角、振动幅度、两条带速、三类核桃配比。
- 按钮：暂停、重置仿真、重置布局、保存配置、清除保存。
- 每 200ms 刷新统计；整体性操作（如重置布局）后调 `syncAll()` 把所有滑杆重新读一遍。

**想改页面文案、滑杆范围、统计展示、按钮行为，来这里。**

### `src/walnut/WalnutScene.tsx` —— 三维画面

- `DeviceMesh`：画振动盘、传送带、滑道、凸轮、固定圆柱。
- `SceneContent`：每帧驱动物理、画核桃、滚动传送带纹理。
- 凸轮网格会随 `camVersion` 重画；凸轮和底座环每帧跟随 `camShift`；固定圆柱和底座环每帧跟随 `baffleShift`；出料带护栏横向位置和带面宽度每帧跟随 `railInset` / `railOutset`（带面边缘始终贴着护栏内表面）。

**想改颜色材质、灯光、相机视角、鼠标交互、渲染性能，来这里。**

### `src/walnut/WalnutSim.ts` —— 物理和逻辑

- 改参数的方法（都有对应的读取方法）：`setMode`、`setAngle`、`setCamSpeed`、`setCamSwing`、`setCamThickness`、`setCamShift`、`setCamProfile` / `resetCamProfile`、`setBaffleDiameter`、`setBaffleShift`、`setRailInset`、`setRailOutset`、`setTightThreshold`、`setIncline`、`setSlideParams`、`setFeedSpeed`、`setOutSpeed`、`setVibAmp`（`setAngle` 是旧矩形挡片的遗留接口，界面已不再使用）。
- `step(dt)`：一步之内的全部动作——设置带速和凸轮摆动、到点吐核桃、推 4 个物理子步、把运动部件按回原位、带面拖曳、统计队列和堵塞、收集出口核桃、清掉掉落的。
- `snapshot()`：算吞吐、A/B 占比、粒间距。
- `analyze()` / `collectEnd()` / `removeFallen()`：队列与堵塞 / 出口收集 / 清理掉落。
- `spawn()` / `pickKind()`：吐核桃 / 按配比选种类。
- `rebuild()` / `teardown()` / `reflow()`：重建、销毁某个设备的碰撞体；滑道变了之后让出料带自动对齐。
- `reset()` 清核桃和计数；`resetLayout()` 恢复出厂布局。
- 配置存取（存在浏览器 `localStorage`）：`exportConfig`、`applyConfig`、`saveConfig`、`hasSavedConfig`、`clearSavedConfig`。越界数值会自动夹回可选范围；网址带调试参数时不还原存档。

**想改上料快慢、堵塞判定、统计口径、物理子步数，来这里。**

### `src/walnut/devices.ts` —— 机器的形状

- `defaultLayout()`：五台设备的默认位置和参数（振动盘 1、上料带 2、滑道 3、A 出料带 4、B 出料带 5）。
- `DIM_FIELDS`：滑道尺寸滑杆的范围，存档校验也用它，改范围只改这里。
- `slidePaths()` / `legCenter()` / `legEnds()`：滑道的轮廓、每条腿的中心线、腿的末端位置。
- `NOSE_RADIUS`（0.06 m）和 `filletArc()`：分叉脊顶部的圆角。
- `SCOOP_FILLET_RADIUS`（0.05 m）：左右外壁从主槽直墙转到分叉腿处的两个外圆角半径（直线斜边两端）。
- `slideSolidGeometry()`：整块滑道的形状，**画面和碰撞共用**。
- `camGeometry(thickness, profile)`：凸轮形状，同样画面和碰撞共用。
- `DEFAULT_CAM_PROFILE` 及 `CAM_THICKNESS_*`、`CAM_SHIFT_*`、`camMountS()`、四个型线预设函数：凸轮相关。
- `buildDevice()`：把形状变成物理引擎里的刚体。
- `toLocal()` / `slidePoint()` / `slideQuat()`：坐标换算。

**想改滑道形状、分叉角、圆角、凸轮轮廓、设备尺寸，来这里。**

### `src/walnut/geometry.ts` —— 核桃的形状

- 三种核桃：半仁 `half`、四分之一仁 `quarter`、碎仁 `fragment`。
- `KIND_SCALE`：三类核桃的尺寸。
- `makeWalnutGeometry()`：核桃外形（褶皱、沟槽、颜色）。
- `makeWalnutBody()`：碰撞体，用几个球拼成，并设置质量。

**想改核桃大小、外形、颜色、质量，来这里。**

### `src/index.css` —— 样式

页面布局、统计面板、曲线、滑杆、编辑区、出料卡片、760px 以下窄屏适配。

## 5. 关键参数

| 参数 | 默认值 | 位置 | 含义 |
| --- | --- | --- | --- |
| `MAX_WALNUTS` | 260 | `WalnutSim.ts` | 最多同时在线的核桃数 |
| `JAM_QUEUE` / `JAM_WINDOW` | 5 / 3 秒 | `WalnutSim.ts` | 堵塞判定：排队几颗、几秒没出料 |
| `VIB_FREQ` | 10 Hz | `WalnutSim.ts` | 振动盘抖动频率 |
| `VIB_AMP_MIN` / `MAX` | 0.1 / 4.0 | `WalnutSim.ts` | 振动幅度可选范围 |
| `SPAWN_INTERVAL_FLOOR` | 0.3 | `WalnutSim.ts` | 上料间隔系数下限 |
| `CAM_SWING_DEG` | 60° | `WalnutSim.ts` | 默认摆幅（界面可调 30~180°） |
| `CONFIG_STORAGE_KEY` | `walnut-sim-config-v1` | `WalnutSim.ts` | 存档键名 |
| `NOSE_RADIUS` | 0.06 m | `devices.ts` | 分叉脊（尖嘴）圆角半径 |
| `SCOOP_FILLET_RADIUS` | 0.05 m | `devices.ts` | 外壁主槽→分叉腿过渡处的外圆角半径 |
| `BELT_TOP` | 0.2 m | `devices.ts` | 带面高度 |
| `CAM_S` | 0.35 m | `devices.ts` | 固定圆柱的默认安装位置（实际 = `CAM_S` + 位移） |
| `BAFFLE_DIAMETER_DEFAULT/MIN/MAX` | 0.04 / 0.02 / 0.2 m | `devices.ts` | 固定圆柱直径（默认 / 最小 / 最大） |
| `BAFFLE_HEIGHT` | 0.08 m | `devices.ts` | 固定圆柱高度（固定，不可调） |
| `BAFFLE_SHIFT_DEFAULT/MIN/MAX` | 0 / −0.2 / 0.2 | `devices.ts` | 固定圆柱沿斜面位移（正 = 下游） |
| `RAIL_INSET_DEFAULT/MIN/MAX` | 0 / −0.1 / 0.1 | `devices.ts` | 出料带内侧护栏横向偏移（正 = 向两条带之间） |
| `RAIL_OUTSET_DEFAULT/MIN/MAX` | 0 / −0.1 / 0.1 | `devices.ts` | 出料带外侧护栏横向偏移（正 = 向外） |
| `TIGHT_THRESHOLD_DEFAULT/MIN/MAX` | 0.2 / 0.05 / 0.5 s | `WalnutSim.ts` | 紧密出料判定阈值 |
| `CAM_THICKNESS_DEFAULT/MIN/MAX` | 0.05 / 0.01 / 0.15 | `devices.ts` | 凸轮厚度 |
| `CAM_SHIFT_DEFAULT/MIN/MAX` | 0 / −0.2 / 0.2 | `devices.ts` | 凸轮沿斜面位移（正 = 下游） |
| `LEG_BASE` | 0.857 | `devices.ts` | 腿长缩放基准 |
| `BIAS` | 0.02 | `devices.ts` | 劈尖补偿量（实验证明不是均衡性主因） |
| `trunk` / `width` | 0.40 / 0.50 m | `devices.ts` | 主槽长度 / 宽度 |
| `legLen` / `legWidth` / `legAngle` | 0.86 m / 0.25 m / 45° | `devices.ts` | 支腿长度 / 槽宽 / 分叉角 |
| `incline` | 25° | `devices.ts` | 滑道倾角 |
| `camSpeed` | 1.6 Hz | `devices.ts` | 凸轮摆动频率 |
| `vibAmp` | 0.60 m/s | `devices.ts` | 振动幅度 |
| 上料带速度 | 1.2 m/s | `devices.ts` | `feed=1` 的带子 |
| 出料带速度 | 0.4 m/s | `devices.ts` | `obs=1` 的带子，A/B 共用 |
| 半仁 / 四分之一仁 / 碎仁配比 | 100 / 0 / 0 | `WalnutSim.ts` | 三类核桃比例 |

> `defaultParams("belt")` 里的 `speed: 2.2` 只是通用缺省值，`defaultLayout()` 会覆盖成上面的数字。改默认带速请改 `defaultLayout()`。

### A/B 占比一句话总结

凸轮原来只朝一个方向转，会一直把核桃往 B 推（A 约 22%）；改成左右摆动后约 38%。剩下的偏差主要是凸轮轮廓左右不对称——换成「圆形」预设后约 54%。读数本身有 ±10 个百分点的抖动，要多跑几次取平均。

详细实验数据和调参建议见 `TECHNICAL_DOC.md` 第五节。

## 6. 想改什么，去哪里

| 想改什么 | 文件 | 关键位置 |
| --- | --- | --- |
| 页面标题或说明 | `WalnutApp.tsx`、`index.html` | JSX 文本和 `<title>` |
| 界面颜色、布局、字体 | `index.css` | 对应 CSS 类 |
| 滑杆范围和文案 | `WalnutApp.tsx` | 滑道尺寸范围在 `devices.ts` 的 `DIM_FIELDS` |
| 核桃大小和外形 | `geometry.ts` | `KIND_SCALE`、`makeWalnutGeometry()` |
| 核桃质量和碰撞体 | `geometry.ts` | `makeWalnutBody()` |
| 振动盘上料快慢 | `WalnutSim.ts` | `setVibAmp()`、`SPAWN_INTERVAL_FLOOR`、`step()` 里的 bowl 分支 |
| 上料带 / 出料带速度 | `WalnutSim.ts`、`WalnutApp.tsx` | `setFeedSpeed()` / `setOutSpeed()` 和对应滑杆 |
| 滑道长度、宽度、支腿 | `devices.ts`、`WalnutApp.tsx` | `defaultLayout()`、`DIM_FIELDS` |
| 滑道分叉角度 | `devices.ts` | `legCenter()`、`slidePaths()` |
| 分叉脊圆角半径 | `devices.ts` | `NOSE_RADIUS` |
| 凸轮轮廓 | `devices.ts`、`WalnutSim.ts`、`WalnutApp.tsx` | `DEFAULT_CAM_PROFILE`、`camGeometry()`、`setCamProfile()`、预设按钮 |
| 凸轮摆动频率 / 摆幅 | `WalnutSim.ts`、`WalnutApp.tsx` | `setCamSpeed()`、`setCamSwing()` |
| 凸轮厚度 | `devices.ts`、`WalnutSim.ts`、`WalnutScene.tsx` | `CAM_THICKNESS_*`、`setCamThickness()`、`camGeometry()` |
| 凸轮沿斜面位置 | `devices.ts`、`WalnutSim.ts`、`WalnutScene.tsx` | `camMountS()`、`CAM_SHIFT_*`、`setCamShift()` |
| 固定圆柱直径 / 位置 / 高度 | `devices.ts`、`WalnutSim.ts`、`WalnutScene.tsx` | `BAFFLE_*`、`baffleMountS()`、`setBaffleDiameter()`、`setBaffleShift()` |
| 堵塞判定严格程度 | `WalnutSim.ts` | `JAM_QUEUE`、`JAM_WINDOW`、`analyze()` |
| A/B 出料统计 | `WalnutSim.ts`、`WalnutApp.tsx` | `collectEnd()`、`snapshot()`、`DischargeStats` |
| 相机和灯光 | `WalnutScene.tsx` | `Canvas` 和灯光节点 |
| 新增统计指标 | `WalnutSim.ts`、`WalnutApp.tsx` | 先改 `WalnutStats`，再改 `snapshot()`，最后改页面 |
| 保存哪些配置 / 存储键名 | `WalnutSim.ts` | `exportConfig()`、`sanitizeConfig()`、`CONFIG_STORAGE_KEY` |

## 7. 改代码的规矩

1. **画面和碰撞共用一份形状。** 滑道和凸轮的形状函数既负责画、也负责碰撞，不要单独改一份。
2. **核桃上限不能超过渲染容量。** `MAX_WALNUTS` 对应 `WalnutScene.tsx` 里每类核桃的 `InstancedMesh` 容量。
3. **物理由 `useFrame` 推进。** 200ms 定时器只刷新统计。仿真不动时先查 `WalnutScene.tsx`。
4. **改设备尺寸要走 `setSlideParams()` 或 `setIncline()`。** 它们会自动重建碰撞体并对齐出料带。
5. **`feed=1` 是上料带，`obs=1` 是参与统计的出料带。** 要设对。
6. **A/B 由 z 坐标决定。** A 是 `z < 0`，B 是 `z > 0`。
7. **界面是厘米，代码是米。** 别把厘米直接写进物理参数。
8. **不要直接增删核桃或设备刚体数组。** 一律调 `WalnutSim` 的方法。
9. **不要改 `dist/` 和 `node_modules/`。**

## 8. 运行和调试

```bash
npm install        # 安装依赖
npm run dev        # 启动，http://127.0.0.1:5173
npm run build      # 类型检查 + 打包
npm run preview    # 预览打包结果
```

打包时会提示 JS 文件约 1.1 MB 超过 500 KB 警告，是三维库本身大，不影响功能。

网址参数（调试和复现实验用）：

```text
?mode=paddle      固定圆柱模式
?bdia=0.12        固定圆柱直径 0.12 m
?bshift=0.1       固定圆柱沿斜面位移 0.1 m（正 = 下游，负 = 上游）
?cam=1.2          凸轮摆动频率 1.2 Hz
?swing=120        凸轮单边摆幅 120°
?thick=0.1        凸轮厚度 0.1 m
?shift=0.1        凸轮沿斜面位移 0.1 m（正 = 下游，负 = 上游）
?incline=30       滑道倾角 30°
?rinset=0.01      出料带内侧护栏横向偏移 0.01 m（正 = 向两条带之间）
?routset=0.01     出料带外侧护栏横向偏移 0.01 m（正 = 向外）
?tight=0.2        紧密出料阈值 0.2 s
```

注意：网址带了上面任一参数，就**不会还原**保存的配置。

页面把唯一的仿真实例挂在 `window.__walnut` 上，浏览器控制台可以直接调用它的方法；不开浏览器做实验的方法见 `TECHNICAL_DOC.md` 附录 A7。

## 9. 推荐阅读顺序

1. `src/App.tsx`：入口。
2. `src/walnut/WalnutApp.tsx`：页面和滑杆。
3. `src/walnut/WalnutSim.ts`：物理、上料、分料逻辑。
4. `src/walnut/devices.ts`：机器的形状和布局。
5. `src/walnut/geometry.ts`：核桃的形状。
6. `src/walnut/WalnutScene.tsx`：三维画面。
7. `src/index.css`：样式。
