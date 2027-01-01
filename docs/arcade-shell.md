# 街机机柜外壳（shared/arcade-shell.css）

01-01 起，霓虹系列老游戏改用一套共享的「街机机柜」骨架：整个游戏模块不是一张通用毛玻璃圆角卡片，而是一台由厚机壳板、内凹读数窗、霓虹 CRT 屏窗和立体键帽拼起来的街机。外壳本身不含任何玩法代码，只提供 CSS 原语，各游戏仍用自己的 `modules/games/<id>.css` 覆写尺寸与主题。

> 当前状态：**霓虹贪吃蛇（`#game/snake`）、霓虹 2048（`#game/number-merge`）、霓虹数独（`#game/sudoku`）已套壳**，三者共用 `shared/arcade-shell.css`，各自在模块 CSS 末尾追加机柜段；空当接龙暂不套整副机壳（后续只统一键帽 + 4px 按压）。

## 1. 文件与加载

| 文件 | 作用 |
| --- | --- |
| `shared/arcade-shell.css` | 外壳原语：tokens、机柜底、切角机壳板、内凹窗、键帽、方形状态灯 |
| `app.js` → `ARCADE_CABINET_STYLE` / `ARCADE_CABINET_GAMES` | 进入已接入外壳的游戏时，先注入 `shared/arcade-shell.css` 再注入模块 CSS（`Promise.all([loadStyleHref(shell), loadStyleHref(moduleStyle)])`），链接顺序保证共享层在下、模块覆写在上。首页不加载 |
| `modules/games/snake.css` 末尾「ARCADE CABINET SKIN (snake)」 | 贪吃蛇把原语装配成机柜：铭牌、HUD 窗、屏框、控制台、模式条 |
| `modules/games/snake.js` | 模板里只加 class（`arc-cabinet` / `arc-plate` / `arc-plate--window` / `arc-key` / `arc-key--primary`），不改 id、事件与任何玩法逻辑 |
| `modules/games/snake-audio.js` | 贪吃蛇按键 / 吃食 / 暂停音效：纯 Web Audio 合成（无音频文件），`createAudio()` 返回 `play / setMuted / unlock / dispose / muted`，与 `void-gacha-audio.js` 同构 |
| `modules/games/number-merge.css` 末尾「ARCADE CABINET SKIN (number-merge)」 | 霓虹 2048 把原语装配成数据核心机柜：芯片铭牌、四格 HUD、4×4 矩阵屏窗、键帽控制台 |

新游戏接入：把 id 加进 `ARCADE_CABINET_GAMES`，模板加 class，模块 CSS 末尾追加机柜段即可。

## 2. 原语与 tokens

全部挂在 `.arc-cabinet`（加在模块根元素上，并配 `data-arc="<id>"` 便于后续按游戏微调）：

- `--cab-void / --cab-wall-1 / --cab-wall-2`：机柜墙面深黑蓝（顶部 `#0a1a23` → 底部 `#060e15`，最底 `#03080c`）
- `--cab-plate-hi / --cab-plate-1…3 / --cab-rim`：机壳板拉丝面与受光边、暗底
- `--cab-recess`：内凹窗底色；`--cab-ink / --cab-soft / --cab-muted`：文字层级
- `--cab-gold`（BEST 金）、`--cab-danger`（错误红）
- `--cab-frame / --cab-frame-hi / --cab-frame-lo`：外机柜 4px 金属框的正面 / 上受光边 / 下暗边
- `--cab-accent / --cab-accent-rgb`：机柜强调色。共享层默认取站点主题 `--cyan` / `--cyan-rgb`；赛博青主题下各游戏覆盖成自己的签名色——贪吃蛇 `#00F5D4`（`0, 245, 212`）、2048 `#b08cff`（`176, 140, 255`）、数独 `#74ffd0`（`116, 255, 208`，同时接管 `--sudoku-cyan` 让原强调色整体转薄荷）；其余四套主题（紫 / 薄荷 / 琥珀 / 粉）仍跟随各自主题色，避免机柜与整站脱节
- `--cab-mono`：等宽 / 数码感字体栈（系统等宽 + 中文回退，不引在线字体）
- `--arc-cut`：切角尺寸（默认 9px）；`--arc-gap`：机柜分区间距（6px）

原语：

| 类 | 画的是什么 |
| --- | --- |
| `.arc-cabinet` | 整机：墙面深蓝黑渐变 + 顶部主题色环境光 + 内联 SVG 细电路纹理（`::before`，176px 平铺，不请求文件），外面再套 4px 金属外框（`border: 4px`，上 `#26333f` 受光、下 `#04080d` 暗面）+ `inset 0 2px 0 rgba(255,255,255,.12)` + `inset 0 -4px 0 rgba(0,0,0,.7)` + `0 2px 0` 外暗边 + `0 8px 0 #030508` 落地硬阴影；`margin-inline: -4px` 抵消外框，**不占棋盘宽度**。`::after` 用同一条内联 SVG 螺钉在四角打四颗螺丝（`background-position` 四角，`pointer-events: none`） |
| `.arc-plate` | 切角厚机壳板：`::before` 用 `clip-path` 切角 + 拉丝纹理 + 顶部 3px 受光 + 左右 3px 明暗边 + 底部 5px 暗脚 + 1px 内环（真实内容在 `::before` 之上，不会被裁切） |
| `.arc-plate--window` | 在机壳板内再叠一层内凹读数窗（`::after`，`inset: 5px`，顶部 2px 内影 + 底部反光边） |
| `.arc-key` | 立体键帽：2px 深色描边 + 2px 顶部高光 + **5px 底厚** + `0 1px 0` / `0 5px 0` 双层硬阴影，`:active` 下沉 **4px**（`translateY(4px)`）同时脚影塌陷；`:disabled` 降饱和 |
| `.arc-key--primary` | 主操作键：主题色键面 + 深色字 |
| `.arc-lamp` / `.arc-lamp--pulse` | 方形状态灯（`steps(2)` 脉冲，减弱动效下静止） |

约束：纯 CSS（渐变 + `clip-path` + 一条内联 SVG），不引图片 / 字体 / 框架；不用 `backdrop-filter`、不常驻 rAF、不加大范围模糊；`prefers-reduced-motion` 下关闭灯脉冲与键帽过渡。

## 3. 贪吃蛇样板装配（机柜五区）

DOM 顺序不变，只靠 `order` 把模式条排到屏窗之下：

1. **铭牌** `.mod-snake-board-head.arc-plate--window.arc-marquee`：切角图标砖 + 大号 `NEON_SNAKE.EXE` + `ARCADE_001 // CANVAS_20x20` 副标；右侧独立方形状态盒（方形灯 + 待机 / 运行中）
2. **HUD** `.mod-snake-scores.arc-plate--window.arc-hud`：内凹窗里四等分 SCORE / BEST（金）/ LENGTH / SPEED，标签小号大写薄荷色、数值大号 800 等宽
3. **屏窗** `.mod-snake-stage.arc-screen`（不再吃 `.arc-plate`，屏框自带倒角渐变边）+ `#mod-snake-canvas-wrap`：2px 主题色霓虹描边、四角发光 L 卡扣（`::before` 八层渐变）、点阵 + 20×20 网格底、`::after` 扫描线 + 暗角
4. **控制台** `.mod-snake-panel--controls.arc-plate`：竖屏为倒 T 方向键 + 右侧暂停 / 重开键帽；D-pad 下方是一整块倒 T 形机壳底座（`::before` 用 `--k / --g / --pad` 计算 `clip-path`，横屏与桌面退回圆角托盘 + 中央圆毂）；暂停 / 重开键面偏亮、边框与方向键同色（`--snake-key-border`）
5. **模式条** `.mod-snake-modebar.arc-plate--window.arc-segbar`：内凹轨道 + 分段终端标签，选中片为主题色实底，异变为品红实底

画面本身也换成了街机方块蛇：`drawSnake()` 把每节画成渐变的霓虹方块（紫 → 蓝 → `#00F5D4`），**相邻节做明暗分段**（亮节 ×1.08 / 暗节 ×0.72）并给每节描一圈发光边，底部再加一条暗面做成有厚度的方块；`drawSnakeHead()` 画成带两侧方向眼的方块头。食物改成**像素能量核心**：12 个方块绕一圈像素环 + 内部细框 + 中心高热亮点，环整体缓慢自转并脉动。玩法、计分、速度、localStorage key、hash 路由与输入逻辑均未改。

`--tight`（画布 < 268）与 `--narrow`（< 216）下隐藏铭牌图标与副标、缩小铭牌 / HUD 数字、角卡扣收短。

## 4. 适配与测量（JS 自洽）

机壳给屏窗加了边框和留白，`snake.js` 的 `fitMobilePortraitBoard()` / `fitMobileBoardToViewport()` 原本硬编码「舞台 = 画布 + 2px」，现在改为实测：

```js
function getStageChrome() {
  const { stage, canvasWrap } = elements;
  const chrome = stage.offsetWidth - canvasWrap.offsetWidth; // padding + 两层边框
  return chrome > 0 ? chrome : 2;
}
```

- 竖屏：`maxCanvas = layoutWidth - boardHorizontalChrome - stageChrome`，`--mod-snake-stage-size = canvas + stageChrome`
- 非竖屏移动端：`horizontalChrome` 额外加上 `getStageChrome()`，使 `--mod-snake-board-width` 仍等于「画布 + 机壳」

实测（画布 / `.mod-snake-canvas-wrap`，操作区底边均在一屏内）：

| 视口 | 画布 | 面板底边 | 备注 |
| --- | --- | --- | --- |
| 390×844 | 326 | 701 | 卡片 362 满宽、模式条 44px 按钮 |
| 375×667 | 281 | 655 | 满宽，纵横比 1:1 居中 |
| 360×640 | 267 | 628 | 进入 tight（画布 < 268） |
| 320×568 | 201 | 556 | tight + narrow，44px 方向键 |
| 844×390 | 181 | 侧栏 244 | 铭牌隐藏，棋盘与方向键左右并排 |
| 1280×900 | 510 | 侧栏 868 | 桌面双栏，底部提示行与暂停 / 重开留在工具栏 |

相比只有墙面底的第一版，4px 外框 + 加厚屏框 / 键帽让竖屏画布让出约 10–12px（390 从 338 → 326、320 从 211 → 201），仍在 [A 档](#4-适配与测量js-自洽) 一屏范围内。

一屏定义沿用用户确认的 **A 档**：主舞台 + 操作按钮同屏，允许下方 MISSION_BRIEF 折叠，允许 320 让棋盘变小，超矮屏走滚动兜底。

## 5. 测试

`tests/snake-controls.test.mjs`（14 项）已按新规更新 4 处断言：

- 390 铭牌断言：`ARCADE_001` 副标由「必须隐藏」改为「必须显示」（对应设计图）
- 380×682 小米 17：画布区间 324–328 → 300–312 → 288–306（外框 + 加厚屏框又让出约 10px）
- 844×390 横屏：与 2048 卡片宽度差 ≤1 → ≤16 → ≤20（棋盘边长由可用高度决定，加了外框后略大于 2048 卡片）

其余断言（一屏、倒 T 44/48px 触控、面板 ≤120 高、五套主题控件同色同边框、静态渐变背景、减弱动效、旋转恢复、桌面基线）全部原样通过。

## 3.1 贪吃蛇按键音效（`snake-audio.js`）

- 首次交互（`ensure()`）才创建 `AudioContext`，链路 `osc → gain → master(0.5) → DynamicsCompressor(-14, 8) → destination`，全部音效即时合成、无外部文件。
- 音效位：`key`（按钮点击）、`dir`（方向键，参数 0–3 换音高）、`start / pause / resume / reset / mode / eat / over`；`cleanup` 时 `dispose()` 关上下文，退出路由不残留。
- 开关状态存 `localStorage['mod-snake-sound-v1']`（默认开），按钮 `.mod-snake-sound` 在模式条最右，为与 1P / 2P 同款的小灯罩自锁键（48×46，顶部 `SOUND` 微标；开 = 主题灯色点亮灯罩 + 喇叭图标，静音 = 暗玻璃 + 带叉喇叭），`aria-pressed` 驱动 `.is-muted`。不改任何既有存档 key 与玩法。

## 3.2 霓虹 2048 装配（`MERGE_2048.EXE`）

1. **铭牌** `.mod-number-merge-board-head.arc-plate--window.arc-marquee`：切角芯片徽章 + `MERGE_2048.EXE` + `CORE_002 // 4x4_GRID`；右侧方形状态盒。
2. **HUD** `.mod-number-merge-scores…arc-hud`：四格双线分隔（SCORE / BEST 金 / MOVES / TIME）。
3. **屏窗** `.mod-number-merge-stage.arc-screen`：4px 厚边框 + 5px padding + 内凹阴影；棋盘网格叠 L 形霓虹角标（`::before`）、扫描线暗角（`::after`）与槽位电路网格。
4. **瓦片**：切角 9px（移动端 6px）+ 内角括线；数值分层配色 2 青 → 4 蓝 → 8 紫 → 16 品红 → 32 橙 → 64 金 → 128+ 全息白（分辨率递增）→ super 粉紫 → wild 彩虹；合成动画 `nm-tile-merge` + 六点像素火花 `nm-merge-burst`，`settleMove` 有合并时给 stage 加 260ms `is-merge-pulse` 轻微震屏（不改规则）。
5. **控制台 / 说明** `.mod-number-merge-panel--controls.arc-plate.arc-deck`、规则卡同款；按钮全部 `.arc-key`，新游戏主键 `.arc-key--primary`，撤销次键暗底描边，禁用态沉没降饱和。
6. **模式条** `.mod-number-merge-modebar`：金属托板 + 两颗 1P / 2P 灯罩键（见 3.4），右侧保留模式规则说明文字。

实测一屏（主舞台 + 控制键同屏，A 档）：390×844 controls 底 661 / 375×667 底 650 / 360×640 底 629 / 320×568 tight controls 底 556 / 844×390 与 1280×900 均完整展示。

## 3.3 霓虹数独装配（`SUDOKU_TRAINER.EXE`）

1. **铭牌** `.mod-sudoku-control-head.arc-plate--window.arc-marquee`：锁图标切角徽章（`.mod-sudoku-ident-icon`）+ `SUDOKU_TRAINER.EXE`（`.mod-sudoku-name`）+ 原 kicker；三格脉冲状态灯 `.mod-sudoku-lamp`（`board.is-paused` 时熄灭，≤360 隐藏）；音效 / 新局工具键保留原 `data-action` 与 `aria-pressed`。
2. **HUD** `.mod-sudoku-status.arc-plate--window.arc-hud`：桌面显示四格 `stats-grid`（用时 / 错误 / 提示 / 最佳，双线分隔、等宽数码字体），手机只显示 mono 状态栏 `status-line`（时间主题色）。
3. **屏窗** `.mod-sudoku-board-card.arc-screen`：4px 厚边框 + 5px padding + 内凹阴影；`::after` 四角 L 形括号；棋盘 2px 主题色描边 + 3×3 宫线加粗到 2px 并带发光；给定冷白、玩家薄荷绿、提示冷蓝、冲突红闪（`sd-error-blink`）、选中 2px 内描边、笔记等宽灰字。
4. **键盘 / 动作** `.mod-sudoku-input.arc-plate.arc-deck`：数字键 `.arc-key`（右上剩余角标保留，用完 `.is-dim` 沉没降饱和）；擦除键主题色键帽；动作键方形终端键帽（激活 / 继续 / 禁用态各自分明）。
5. **模式 / 难度** `.mod-sudoku-seg` 为金属托板 + 两颗 1P / 2P 灯罩键（文案只留「经典 / 异变」，见 3.4）；`.mod-sudoku-diffs` 保持难度实底拨片。
6. **移动端顺序**：`.mod-sudoku-control { display: contents }` 让铭牌 / HUD / 屏窗 / 键盘 / 模式 / 难度按 `order` 重排；桌面右栏仍保留 `.mod-sudoku-control` 实体（不能 `display: contents`，测试要读它的 rect）。

实测（主舞台 + 键盘 + 动作键同屏，A 档）：390×844 整机一屏（root 72→766，模式 / 难度也在屏内）；380×682 动作底 644；320×568 动作底 557（超矮屏紧凑块）；桌面 1280×900 仍为 560px 棋盘 + 右栏三卡。

## 6. 后续铺开

1. **空当接龙**：保留牌桌、金色点缀与牌列布局，只把按钮 / 标签换成 `.arc-key` 风格硬边框 + 4px 按压位移，不套整副机壳，待用户确认。
2. 每铺一款都要：把 id 加进 `ARCADE_CABINET_GAMES`、更新 `docs/games.md`、更新对应测试的画布 / 宽度断言，并在 390 / 380 / 375 / 360 / 320 / 844×390 / 1280 七个视口复测一屏。

## 3.4 模式切换灯罩键（1P / 2P）与音效灯键

三款（贪吃蛇 / 2048 / 数独）的模式切换统一为街机 1P / 2P 灯罩键，取代此前的内凹分段拨片：

1. **金属托板**：横向金属渐变（`#243c4e → #142631 → #081119`）+ 亮顶边 / 暗底边 + 厚底硬影；贪吃蛇整条模式条即托板，2048 托板只包住开关、规则说明留在右侧。
2. **灯罩键**：62×46（手机 ≥44px 高），圆角 9px 暗态玻璃键（顶缘径向高光 + 深底 + 底部内阴影），顶部 `::before` 微标 `1P` / `2P`（`data-mode="classic|mutant"`），下方是「经典 / 异变」文字。
3. **点亮态**：贪吃蛇 / 2048 仍复用共享 `shared/mode-indicator.js` 滑块作为点亮灯罩——白色亮边 + 主题色径向灯面 + 外圈辉光，异变由 `::before` 切粉色灯面；`game-modes` 的滑块对齐与中间帧断言不变。数独无共享滑块，由 `[aria-pressed="true"]` 直接点亮灯罩。
4. **数独文案**：按钮只留「经典 / 异变」（`MODE_META` 的 mobile / desktop 标签同步），灯键内不再放模式小图标，避免 42px 高度里挤成三行；结算文案仍用「经典模式 / 异变 · 对角线」。
5. **贪吃蛇音效键与提示**：`.mod-snake-sound` 改为同款小灯罩自锁键（见 3.1）；「滑动棋盘也能转向」从模式条移入待机启动浮层（`.mod-snake-portrait-hint.mod-snake-overlay-hint`，竖屏显示、桌面隐藏），开局后随浮层消失，模式条只留模式与音效。

## 3.5 铭牌状态灯与 2048 启动屏规则

1. **状态灯去文字**：贪吃蛇与 2048 铭牌右上的状态盒只保留方形 LED（38×38，窄屏 36×36），`.mod-snake-status-label` / `.mod-number-merge-status-label` 用 CSS `display:none` 视觉隐藏但保留节点与 `textContent`（测试与读屏仍可读），状态盒 `aria-label` 随状态更新为「状态：待机 / 运行中 / 已暂停 / 已结束 / 已达成」。数独只有三颗脉冲灯，无需处理。
2. **2048 模式说明搬进启动浮层**：待机时模式条不再显示 `#mod-number-merge-mode-status`（`[data-state="idle"]` 时 `display:none`，托板拉满整条）；启动浮层 `#mod-number-merge-ready` 去掉原通用说明段，改为 `模式说明徽标（#mod-number-merge-ready-mode，随模式切换）+ 精简规则清单（经典 2 条 / 异变 4 条，复用的 data-mode-only 显隐）+ 启动按钮`。完整规则仍保留在下方 MISSION_BRIEF 卡。
3. **开局后的实时信息保留**：`#mod-number-merge-mode-status` 在 `active` 等非待机状态继续显示「连锁 ×N · 百搭 ×N / 距百搭 N 步」，与模式条灯键并排；`dataset.state` 同步写到根节点供 CSS 使用。
4. **矮屏兜底**：规则清单 `flex: 0 1 auto; min-height: 0; overflow-y: auto`，启动键固定不缩；≤680 竖屏与横屏矮视口隐藏 `SYSTEM_READY` 小标、压紧标题 / 字号。390 经典与异变均完整显示无需滚动，320 与 844×390 小棋盘在清单内滚动、按钮始终可见。

## 3.6 2048 新游戏确认与贪吃蛇模式条上移

1. **2048 防误触确认**：`#mod-number-merge-new` 抽出 `requestNewGame()`，仅在 `state === 'active' && moves > 0` 时弹出独立 `<dialog id="mod-number-merge-restart-dialog">`（复用 `.mod-number-merge-dialog` 样式：`RESTART // CONFIRM` / 「开始新游戏？」/「当前得分和步数会被清空，最高分不受影响。」/「继续本局」+「开始新游戏」）。取消、ESC、点遮罩只关弹窗，不改棋盘 / 分数 / 步数 / 最高分；确认后 `startNewGame({ reveal: true })`。待机、进行中 0 步、won / over 结算浮层按钮（`#mod-number-merge-win-new`、`#mod-number-merge-retry`）仍直接开新局；待机「新游戏」键保持原样可点。弹窗打开时方向键 / 滑动 / `move()` 全部拦截，卸载时一并关闭。
2. **贪吃蛇模式条上移**：`snake.css` 机柜 `order` 改为 `board-head 1 / scores 2 / modebar 3 / stage 4 / toolbar 5`——HUD 下方紧接模式条（1P / 2P + SOUND），再下面是棋盘，与 2048 一致；总高度、棋盘尺寸、一屏适配与共享滑块逻辑不变，桌面与横屏由同一组 order 生效。
3. **测试**：新增 `tests/number-merge-restart.test.mjs`（10 项）：待机 / 0 步直开、进行中有步数弹确认、弹窗打开方向键无效、取消 / 遮罩不改对局、确认清空得分步数且最高分保留、结算浮层两按钮不弹确认、贪吃蛇模式条位于 HUD 与棋盘之间且满宽。
