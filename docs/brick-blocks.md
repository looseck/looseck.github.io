# 砖块方块（`BRICK_BLOCKS.EXE`）

第十二款小游戏，`#game/brick-blocks`。原生 HTML / CSS / ES Modules + Canvas 2D + Web Audio，玩法是俄罗斯方块，外壳复刻童年黄色砖块游戏机（`SUPER / BRICK GAME / 9999 in 1 / E-9999`）。零外部图片 / 音频 / 框架 / CDN。

## 文件

| 文件 | 作用 |
| --- | --- |
| `modules/games/brick-blocks-core.js` | 纯逻辑核心，无 DOM：10×20 棋盘、7-bag、SRS 旋转与墙踢、经典 ±1 墙踢、重力与锁定延迟、HOLD、计分、OVERCLOCK 能量、故障行预警与顶入、事件队列 |
| `modules/games/brick-blocks.js` | 模块入口：待机 / 对局 / 暂停 / 重开 / 结束确认 / 结算全部放在 LCD 屏内；按键与键盘输入、Web Audio 方波短音、本地存档、`window.__brickBlocksDebug` |
| `modules/games/brick-blocks.css` | LCD 屏内布局、经典点阵与异变扫描线、超频 / 故障预警、弹层、响应式与减弱动效 |
| `shared/brick-handheld.css` | 共享黄色砖块游戏机外壳（纯 CSS + 内联 SVG 像素砖块平铺）：机身、屏框、折叠缝、功能键 / 方向键 / 旋转硬降键、丝印。模块只需加 `.brick-shell` 等 class，后续经典游戏可直接复用 |
| `assets/covers/brick-blocks.svg` | 400×225 手写 SVG 封面（黄色砖块游戏机 + LCD 像素块 + BRICK BLOCKS.EXE） |
| `tests/brick-blocks.test.mjs` | 59 项回归：核心规则、双模式、按键与键盘、确认弹层、存档、共享外壳加载、多视口布局与离场清理 |

## 美术与外壳

- 顶部铭牌为“序号 + 英文大写名”：`12 · BRICK BLOCKS`，不再写死 `SUPER`；共享外壳只提供 `.brick-shell__brand` 插槽，后续游戏自行填 `01 · SNAKE`、`02 · 2048` 等。
- 皮肤全部走 CSS 变量：机身 `--brick-body-hi/main/mid/low/edge/lip`、`--brick-hinge/ink/screen-slot`；纹饰用 `--brick-deco-pattern`（mask 图案）、`--brick-deco-color / opacity / size`，换色不换图；键帽默认 `--brick-key-hi/main/low/deep/edge/lip/ink/highlight/shade/shadow`，并支持按类型覆盖 `--brick-key-fn-* / round-* / big-* / hold-*`。默认黄色高光 `#FFF27A`、主黄 `#F5D21F`、暗部 `#C9A60A`、折叠缝 `#B38E00`、丝印 `#29220A`；经典 LCD `#B7C2A6` 灰绿点阵，异变深蓝黑 `#050A14` + 扫描线，模块只需覆盖变量即可换肤。
- 真 `<button>` 圆键，热区 ≥44px，按下位移 4px；功能键 `ON/OFF / S/P / SOUND`（靠右排；无 RESET，重开走暂停层「重新开始」并二次确认，每次按键有按键音反馈），十字键为 `↑ UP / ← LEFT / → RIGHT / ↓ DOWN`，其中 `UP` 保留硬降到底动作，右侧大圆键 `ROTATE` 顺时针旋转；`HOLD` 只在异变模式显示，经典模式不渲染（隐藏），异变中当前块已 HOLD 时保留完整 3D 键帽轮廓，仅用低饱和明暗区分不可用态。
- 按键标签与键帽之间预留 6px 净空、阴影扩散收窄，防止 `LEFT / RIGHT / DOWN / UP` 被键帽底部厚边阴影遮住；320×568 极窄屏额外压缩方向键行高与底部净空，保证 `DOWN` 不被机身底边裁切。
- 竖屏一屏内完整显示；矮横屏 `844×390` 改为横向宽机身（`max-width: 560px`，屏幕在左、按键区在右）以保证棋盘可玩尺寸；`prefers-reduced-motion` 下关闭动画。
- 棋盘可玩区明确封边：10×20 Canvas 保持 1:2 居中，左右因比例产生的余量用斜纹暗底标为不可玩死区；Canvas 内侧绘制四面墙面线（经典墨色、异变青色 + 淡紫内线），方块绘制在墙面线之上避免贴墙被切，不会再让人误以为两侧还能多走一列。
- 共享外壳与霓虹游戏用的 `shared/arcade-shell.css` 互不影响；只有打开 `brick-blocks` 时 `app.js` 才预加载 `shared/brick-handheld.css`。

## 玩法

- 棋盘 10×20，7 种方块；7-bag 随机候补始终保留 7 个。
- **经典模式**：7-bag、±1 墙踢、400ms 锁定延迟、只显示 1 个 NEXT，无 Hold / 幽灵落点；消 1 / 2 / 3 / 4 行得 `100 / 300 / 500 / 800 × 等级`。
- **异变模式**：标准 SRS 旋转与墙踢、500ms 锁定延迟（最多重置 15 次）、HOLD、幽灵落点、3 个 NEXT、七色方块；消行增加 OVERCLOCK 能量 `+8 / 20 / 36 / 60`，满 100 进入 8 秒 OVERDRIVE，得分 ×2；每累计消 8 行先预警 1.2 秒，再从底部顶入 1 行 9 格故障行 `G`（带 1 个缺口），清掉故障行额外 `+50 × 等级`。
- 键盘：方向键 / WASD 移动与旋转，空格硬降，`Esc` / `P` 暂停，`C` 切换模式 / HOLD；触屏对应屏幕下方按键，支持左右 / 下长按连续。
- 存档 `mod-brick-blocks-v1`：经典最高分、异变最高分、音效开关、上次模式；音效为纯 Web Audio 方波短音。

## 调试钩子

`window.__brickBlocksDebug`：`snapshot / start / pause / resume / restart / toIdle / setMode / freeze / unfreeze / advance / move / rotate / drop / hold / forceQueue / setActive / setBoard / simulateClear / getOverlayText / triggerAction / isInProgress`；导出 `__test__ = { sanitizeStore, STORAGE_KEY }`。
