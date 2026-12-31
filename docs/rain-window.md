# 雨窗解压（RAIN_WINDOW.EXE）

工具箱第 7 件独立解压工具，入口为 `#tool/rain-window`。整块起雾玻璃窗、窗外雨夜与三场景氛围，全部由 Canvas 2D + Web Audio + 本地程序化绘制与合成，不引入框架、CDN、外部图片、外部音频或第三方库。没有分数、任务与打卡，打开即可擦雾、敲窗、哈气、听雨。

## 入口与文件

- 元数据：`data.js` 的 `TOOLS` 第 7 项 `rain-window`（`order: 7`、`accent: "#8fd3ff"`、`cover: "assets/covers/rain-window.svg"`），工具箱列表第 7 张卡片 `TOOL_07`，命令面板搜索「雨窗」可直接命中并直达路由。
- 注册：`app.js` 的 `TOOL_MODULES['rain-window']` 动态 import、`MODULE_STYLES.tool['rain-window']` 按需加载样式；未进入详情不加载模块 JS / CSS。
- 模块：`modules/tools/rain-window.js`、`modules/tools/rain-window.css`，类名统一 `.mod-rw-*` 前缀，根节点 `.mod-rw-root`，无 `backdrop-filter`、无常驻 CSS 动画。
- 封面：`assets/covers/rain-window.svg`（640×360 本地 SVG：雨夜霓虹窗景、擦痕与玻璃雨滴）。
- 助手：`modules/assistant/assistant.js` 的 `ALIASES` / `DETAILS` /「最近更新」已登记雨窗解压、听雨、擦玻璃、敲窗等别名。
- 测试：`tests/rain-window.test.mjs`（41 项：静态契约、纯函数、音频混音配置、桌面 / 手机 / 横屏、手势互斥、雨滴合并、专注模式、存档、可见性、减弱动效、路由清理与截图）。

## 三场景与三档雨量

| 场景 | 默认 | 氛围 | 雾色 | 远雷间隔 | 闪电 / 车灯 |
| --- | --- | --- | --- | --- | --- |
| `neon` 霓虹夜雨 | 是 | 冷蓝紫霓虹、湿路反光、车灯扫过、远处闪电 | 冷蓝 `[122,168,210]` | 26–54s | 闪电 72%，车灯扫光开 |
| `warm` 暖灯房间 | 否 | 暖橙台灯、室内柔光、雨声更闷更近 | 暖棕 `[212,174,142]` | 46–86s | 闪电 12%，无车灯 |
| `mountain` 山雨木窗 | 否 | 青绿山影、木格窗框、更频繁的远雷与山雾 | 青灰 `[170,198,190]` | 22–48s | 闪电 90%，无车灯 |

| 雨量 | `drizzle` 细雨 | `medium` 中雨（默认） | `storm` 暴雨 |
| --- | --- | --- | --- |
| 雨滴上限 | 44 | 76 | 110 |
| 生成速率 / 下滑速度 | 1.7 / 0.78× | 4.0 / 1.0× | 7.2 / 1.3× |
| 合并速度 | 0.55× | 1.0× | 1.45× |
| 雾气倍率（相对场景基准） | 0.9× | 1.0× | 1.07× |
| 窗外雨丝密度 | 38 | 64 | 96 |
| 雨声层次 | 更安静轻柔、低频薄 | 均衡有层次 | 低频更厚但不拉高总音量 |

- 雾气基准 `fogBaseFor(scene, rain)` 恒在 0.55–0.94 之间（如霓虹夜雨细雨 0.666 / 中雨 0.74 / 暴雨 0.7918）。
- 场景与雨量切换复用全站共享滑块指示块（`shared/mode-indicator.js`，`--motion-indicator: 420ms`），宽度 / 位置跟随目标按钮。

## 手势状态机（互斥）

画布 `touch-action: none`、`tabindex="0"`，只响应第一根主指针并 `setPointerCapture`；阈值 `moveThreshold = 7px`、长按 `longPressMs = 550ms`。

1. **pending**：`pointerdown` 后按下不动，启动 550ms 长按计时。
2. **wipe 擦窗**：位移超过 7px 立即取消长按计时并进入 `wipe`；沿指针轨迹按 8–10px 步长清雾（桌面半径 31px、手机 25px），同时记录高光擦痕；后续移动持续擦雾，松手复位。进入 `wipe` 后不会触发长按或轻点。
3. **breath 哈气**：按住不动达 550ms 进入 `breath`，在触点周围（桌面 70px / 手机 58px）持续加厚雾气；允许 7px 内轻微抖动，仍保持 `breath`；期间不产生擦痕线段；松手复位且不补发敲窗。
4. **knock 敲窗**：只有停在 `pending` 且松手时位移 ≤7px、耗时 <550ms 才触发；雨滴被震落 / 跳一下、出现一圈扩散水波，并播放闷闷的敲窗声。
5. `pointercancel` / `lostpointercapture` 复位手势并清理计时器。

- 擦除后 `applyFogRegen` 每帧按 `1 - exp(-fogRegen * dt)` 向当前场景基准雾气缓慢回凝，因此擦痕会慢慢重新起雾，可无限次再擦。
- 轻点 / 拖动只影响对应雾格与波纹，不进入其他手势分支；计数 `wipeCount / knockCount / breathCount` 互斥。

## 专注模式与计时

- 顶栏「专注」开启后 4s 无操作自动收起 HUD、侧栏、提示与计时（`data-controls="hidden"`，HUD 设 `inert` + `aria-hidden="true"`、`pointer-events: none`）。
- 自动隐藏后的第一次触摸 / 点击 / 空格只唤回控制条：`pointerdown` 记录 `swallowPointerId` 吞掉整个指针序列，keydown 捕获阶段拦截 Space / Enter 并阻止冒泡，不会误敲窗、误擦雾或误长按。
- 任意画布 / 按钮 / 键盘交互都会重置 4s 自动隐藏计时；手势进行中不会自动隐藏，松手后重新计时。
- 计时显示「本次听雨 MM:SS」：每秒累加，页面隐藏时暂停，不保存；仅作轻量陪伴展示，不影响玩法。

## 声音（Web Audio 全合成，柔和自然雨声）

- 首次可信交互（画布按下 / 抬起、按钮点击、键盘）且 `sound` 为真时才创建 `AudioContext`；打开页面本身不创建音频，也不请求任何音频文件。
- 音效关闭状态下点击音效按钮只记录偏好，不创建 `AudioContext`；由关闭切到开启时在点击内创建并恢复运行。
- 主链路：分层源 → `DynamicsCompressor`（阈值 -14dB、比值 8:1、attack 12ms / release 350ms 防爆音）→ `master`（目标 0.2，线性 ramp 淡入淡出）→ 输出。整体音量克制耐听，不直出高增益白噪声，无 `highpass` 嘶声层。
- 噪声缓冲：4.5s 无缝粉红噪声（Paul Kellet 滤波）+ 5.2s 无缝棕噪声（去直流低通倾斜），首尾 0.35s 交叉淡化循环；不再使用连续白噪声。
- 远景雨幕：粉红噪声 → `lowpass`（霓虹 900Hz / 暖灯 520Hz / 山雨 1150Hz）→ `farGain`，由 0.046–0.07Hz 正弦 LFO 做 ±16–20% 缓慢呼吸起伏。
- 中景雨幕：另一路粉红噪声 → `lowpass`（820–1720Hz）→ 低增益 `midGain`，只做柔和雨幕底，不起嘶声。
- 低频氛围：棕噪声 → `lowpass`（90–132Hz）→ `rumbleGain`，暴雨只适度增加低频厚度（约 1.4×），不线性放大总音量。
- 中景雨滴：单个 160ms 调度循环，按雨量概率稀疏触发带通短包络粉噪水滴（细雨 1.05/s、中雨 2.6/s、暴雨 4.6/s），音高随机、左右轻微分散，并发受 `6 / 12 / 20` 上限与低性能质量系数约束。
- 玻璃近景雨滴：预合成 0.42s 柔和水珠缓冲（正弦下滑 + 快衰减），稀疏调度（细雨 ~10s 一颗、中雨 ~4.5s、暴雨 ~3s，最小间隔 1.05–1.8s，并发 ≤3），左右 `StereoPanner` 轻微分散；雨滴合并事件复用同一水珠缓冲，至少间隔 1.5s 才允许再次发声，避免机关枪式密集响声。
- 远雷：棕噪声 → `lowpass`（95–125Hz）→ 0.9–1.7s 慢起、0.2–0.45s 停留、2.8–3.9s 慢落包络，峰值内层 0.16–0.23；场景间隔 22–86s（按雨量 ×0.65–1.45 并夹在 16–92s），音色低沉稀疏不吓人。
- 敲窗：84→46Hz 正弦 thump（18ms 软起音、0.44s 衰减）+ 190Hz 以下棕噪短包络，去掉尖锐 click；长按哈气附 0.75s 柔和带通气流噪声（峰值 0.045）。
- 场景差异：`neon` 柔和城市雨幕 + 极轻 110Hz 低频氛围；`warm` 更闷更近（farCut 520Hz、中景 820Hz）；`mountain` 更开阔（farCut 1150Hz）并偶发木质 / 落叶轻响（带通 650–1250Hz 短包络，细雨 ~28s / 中雨 ~17s / 暴雨 ~9s 一次）。
- 雨量差异：`drizzle` 远景 0.62× / 低频 0.42× / 雨滴稀疏；`medium` 0.92× / 0.85×；`storm` 1.06× / 1.4× 且雨滴更密，三档主增益恒为 0.2 附近，不靠总音量拉差距。
- 生命周期：场景 / 雨量切换对滤波与增益做 `setTargetAtTime` 平滑过渡（约 0.55s）；音效开关 0.4s 淡出 / 0.95s 淡入，并清理调度器与远雷定时器；页面隐藏先 0.15s 淡出再 180ms 后 `suspend()`，回前台 `resume()` 并 0.9s 淡入；离开模块停止全部源与 LFO、断开全部节点、关闭 `AudioContext`。
- 纯函数 `audioProfileFor(scene, rain, sound)` 集中输出每场景 / 雨量的主增益、滤波截止、各层增益、雨滴 / 玻璃珠概率、并发上限与雷声峰值，供运行与测试共用。

## 存档

- key：`mod-rain-window-v1`，结构固定 `{ version: 1, scene, rain, sound }`，只在切换场景 / 雨量 / 音效时写入。
- 擦痕、雨滴、波纹、计时、专注模式均不落盘。
- 读取容错：`localStorage` 不可用或 JSON 损坏时静默回退默认（`neon / medium / sound: true`）且不改写坏存档；局部字段非法时逐项回退默认并保留合法字段。
- 默认值：`DEFAULT_RAIN_SETTINGS = { version: 1, scene: 'neon', rain: 'medium', sound: true }`。

## 渲染分层与性能

- 离屏静态背景（`bgCanvas`，按场景预渲染窗外霓虹 / 暖灯 / 山雨与窗框底色）只在 resize 或切场景时重建。
- 每帧主画布只做 `drawImage` 与矢量绘制：背景 → 窗外雨丝 / 车灯扫光 / 闪电 → 低分辨率雾气网格（80 列 × 约 28–112 行 `Float32Array`，`fogCtx.putImageData` 后放大绘制，**不对主画布做全屏 `getImageData` / `putImageData`**）→ 雨滴对象池（静态 / 动态）→ 水波 / 擦痕高光 / 哈气柔光 → 窗框暗角。
- 雨滴对象池：上限 `maxDrops + 4`，合并时用 `sqrt(r1² + r2²)`（封顶 15px）并释放被合并对象；每 75ms 检查一次相触配对 `findMergePair`；静止雨滴 `stick` 计时后下滑并拖尾。
- DPR 封顶 2；低帧率按 `state.quality`（最低 0.55）降低动态雨滴上限；总雨滴始终 ≤ 当前档位上限。
- `document.hidden`、离屏（IntersectionObserver）或离开路由时暂停 rAF；清理时 `AbortController.abort()` 移除全部监听、`cancelAnimationFrame`、清定时器、断开 `ResizeObserver` / `IntersectionObserver`、关闭音频、移除 `__rainWindow` 钩子并写入 `__rwCleanupReport`。
- 模块顶层不访问 `window` / `document`，纯函数（`sanitizeSettings`、`fogBaseFor`、`mergeRadius`、`findMergePair`、`formatClock`、`seededRandom` 等）可在 Node 中直接导入测试。

## 响应式与降级

- 桌面 ≥1060px：双栏布局，左侧宽窗景 + 右侧轻控制栏（场景 / 雨量说明、操作提示、提示文案与存档说明）；HUD 为无边框无阴影的轻半透明渐变托底，三列网格 `auto minmax(0,1fr) auto`：左侧单行品牌 `RAIN_WINDOW.EXE // 雨窗解压`，中间「场景」「雨量」两枚小标签 + 轻底细边分段选择（选中项为半透明青底 + 细亮内边 + 底部短横线，由 420ms 共享滑块驱动），右侧独立工具组为 44×44 统一线性图标按钮（音效扬声器 / 专注眼睛，右上角状态小点表达开关，普通标签文本保留但 `display:none`）。
- ≤1060px：隐藏侧栏；≤680px：手机竖屏 HUD 两行（`"brand actions" / "controls controls"`）：首行左侧品牌 + 右侧 44×44 音效 / 专注按钮，第二行两个字段纵排（小标签在上、分段在下）并放入横向可滚容器（隐藏滚动条、`touch-action: pan-x`、`overscroll-behavior-x: contain`、`scroll-snap-type: x proximity`）；390 / 375 下两组完整可见无需横滑，320 级窄屏可在字段行内横滑看到「暴雨」（页面本身不横向溢出）；舞台 `height: clamp(430px, calc(100svh - 150px), 730px)` 收进一屏，并避开右侧 16px 全局助手边缘条（HUD 右缩进 22px）。
- 矮屏横屏（`max-height: 520px`）：舞台 `calc(100svh - 82px)`，HUD 单行三列紧凑排布（压缩间距与字号）、图标按钮隐藏文字、侧栏隐藏，按钮仍 ≥44px、计时 / 提示不被遮挡；专注唤回后保持原按钮状态不闪烁。
- 手机提示文案与计时上下错开，提示位于计时上方，不与计时 / 助手浮条重叠。
- `prefers-reduced-motion: reduce`：不启动 rAF、不生成动态雨滴（保留 ≥22 个静态雨滴），关闭连续雨丝滚动、闪电、车灯扫光；擦雾 / 敲窗 / 哈气仍可手动触发，并用 140–160ms 低频按需重绘完成雾气回凝与水波 / 擦痕衰减；CSS 过渡关闭；运行时切换 `matchMedia` 立即恢复 / 停止。

## 动效清单

| 场景 | 动效 | 减弱动效 |
| --- | --- | --- |
| 页面进入 / 离开 | 沿用路由默认淡入上浮与离场；模块挂载后自动定位由详情壳处理 | 保留路由降级规则 |
| 场景 / 雨量切换 | 共享滑块 420ms 滑动并贴合按钮宽高；窗景 / 雾气 / 侧栏文案即时切换（实时 Canvas 不套 UI 时长） | 滑块直接落位，无过渡 |
| 音效 / 专注按钮 | 颜色 / 边框 / 背景 `--motion-fast`，按压 `scale(0.9)` `--motion-press`，状态点 `::after` 同步过渡 | 关闭过渡（含 `::after`） |
| 专注模式收起 / 唤回 | HUD / 侧栏 / 提示 / 计时光用 `--motion-emphasis` 淡出上移，`visibility` 延迟切换 | 直接显示 / 隐藏 |
| 提示文案淡出 | 约 3.2s 后 `--motion-standard` 淡出下移，不拦操作 | 直接隐藏 |
| 擦雾 / 敲窗 / 哈气 | 实时跟手；擦痕高光渐隐、敲窗水波扩散、雨滴震落、哈气柔光与雾格加厚 | 手动交互即时生效，低频按需重绘慢回凝，无连续雨丝 / 闪电 / 车灯 |
| 远景氛围 | 窗外雨丝斜落、偶发车灯扫过、远处闪电、远雷声 | 全部关闭 |

## 测试与验收

- 专项：`TEST_SHOTS_DIR=<shots> node tests/rain-window.test.mjs`（41 项）。
- 覆盖：静态契约（第 7 件工具、封面、文件、无外链 / 音频文件 / `backdrop-filter` / 全屏 `getImageData`）；纯函数（设置清洗、`fogBaseFor`、`mergeRadius`、`findMergePair`、`formatClock`、`audioProfileFor` 主增益 0.15–0.25 / 三场景滤波区分 / 三雨量只适度加厚 / 雨滴并发上限 / 关闭降至 0.0001）；工具箱第 7 卡与命令面板直达；桌面初始与默认状态；三场景 / 三雨量切换与 420ms 共享滑块中途在途；提示 3.2s 淡出；音效开关（初始不创建、关不创建、开启运行并记忆）；拖擦 / 慢回凝 / 再擦；轻点敲窗不误擦；长按 550ms 含 7px 抖动容错；>7px 后取消长按且不补发敲窗；空格键盘兜底；雨滴合并 / 面积半径封顶 / 对象池上限；专注模式自动收起 / inert / 首触吞掉整个指针序列 / 交互重置计时 / 手势中不收起；存档四字段、恢复、损坏与局部非法字段回退；计时与 `visibilitychange` 暂停 / 恢复 + 音频 `suspend / resume`；`prefers-reduced-motion` 与运行时切换；390×844 / 375×667 / 320×568 / 844×390 布局（含 HUD 无边框 / 无阴影、品牌单行不裁切、字段标签「场景」「雨量」、工具按钮严格 44×44、390 / 375 分组不横滑、320 字段行内可横滑且页面不溢出）、≥44px、无溢出、不滚穿页面、提示不压计时、助手不遮控制条、触控三手势互斥；SPA 离开清理报告（rAF / 定时器 / 观察器 / 监听 / 音频 close）与重新挂载。
- 验收截图（`C:\Users\xgckx\Documents\DouBao\2026-12-31_雨窗解压\shots`）：`desktop-neon.png`、`desktop-warm.png`、`desktop-mountain.png`、`desktop-wiped.png`、`desktop-focus-hidden.png`、`desktop-reduced.png`、`mobile-390-neon.png`、`mobile-390-wiped.png`、`mobile-390-focus.png`、`mobile-375-neon.png`、`mobile-320-neon.png`、`mobile-844-landscape.png`。
