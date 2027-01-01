# 街机机柜外壳（shared/arcade-shell.css）

01-01 起，霓虹系列老游戏改用一套共享的「街机机柜」骨架：整个游戏模块不是一张通用毛玻璃圆角卡片，而是一台由厚机壳板、内凹读数窗、霓虹 CRT 屏窗和立体键帽拼起来的街机。外壳本身不含任何玩法代码，只提供 CSS 原语，各游戏仍用自己的 `modules/games/<id>.css` 覆写尺寸与主题。

> 当前状态：**仅在霓虹贪吃蛇（`#game/snake`）落地验证**。2048 / 数独 / 空当接龙暂未套壳，确认贪吃蛇外观后再铺开。

## 1. 文件与加载

| 文件 | 作用 |
| --- | --- |
| `shared/arcade-shell.css` | 外壳原语：tokens、机柜底、切角机壳板、内凹窗、键帽、方形状态灯 |
| `app.js` → `ARCADE_CABINET_STYLE` / `ARCADE_CABINET_GAMES` | 进入已接入外壳的游戏时，先注入 `shared/arcade-shell.css` 再注入模块 CSS（`Promise.all([loadStyleHref(shell), loadStyleHref(moduleStyle)])`），链接顺序保证共享层在下、模块覆写在上。首页不加载 |
| `modules/games/snake.css` 末尾「ARCADE CABINET SKIN (snake)」 | 贪吃蛇把原语装配成机柜：铭牌、HUD 窗、屏框、控制台、模式条 |
| `modules/games/snake.js` | 模板里只加 class（`arc-cabinet` / `arc-plate` / `arc-plate--window` / `arc-key` / `arc-key--primary`），不改 id、事件与任何玩法逻辑 |

新游戏接入：把 id 加进 `ARCADE_CABINET_GAMES`，模板加 class，模块 CSS 末尾追加机柜段即可。

## 2. 原语与 tokens

全部挂在 `.arc-cabinet`（加在模块根元素上，并配 `data-arc="<id>"` 便于后续按游戏微调）：

- `--cab-void / --cab-wall-1 / --cab-wall-2`：机柜墙面深黑蓝（顶部 `#0a1a23` → 底部 `#060e15`，最底 `#03080c`）
- `--cab-plate-hi / --cab-plate-1…3 / --cab-rim`：机壳板拉丝面与受光边、暗底
- `--cab-recess`：内凹窗底色；`--cab-ink / --cab-soft / --cab-muted`：文字层级
- `--cab-gold`（BEST 金）、`--cab-danger`（错误红）
- `--cab-frame / --cab-frame-hi / --cab-frame-lo`：外机柜 4px 金属框的正面 / 上受光边 / 下暗边
- `--cab-accent / --cab-accent-rgb`：机柜强调色。共享层默认取站点主题 `--cyan` / `--cyan-rgb`；贪吃蛇在赛博青主题下把这两个变量覆盖成 `#00F5D4`（`0, 245, 212`），其余四套主题（紫 / 薄荷 / 琥珀 / 粉）仍跟随各自主题色，避免机柜与整站脱节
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

## 6. 后续铺开（待用户确认贪吃蛇外观后）

1. **2048**：`MERGE_2048.EXE` 铭牌（芯片图标）+ HUD 四格（SCORE / BEST / MOVES / TIME）+ 4×4 数据核心矩阵屏窗；瓦片按数值分层配色（2 青 / 4 蓝 / 8 紫 / 16 品红 / 32 橙 / 64 金 / 128+ 全息白）。需要把 `fit` 里同样的 `stageChrome` 思路搬过去。
2. **数独**：`SUDOKU.EXE` 铭牌（锁图标）+ 四格状态栏 + 9×9 解密终端棋盘（宫线加强、选中青框、同行列宫淡高亮、同数高亮、错误红闪）+ 1–9 键帽托盘（右上剩余角标）+ 五个方形动作键 + 模式 / 难度底条。
3. **空当接龙**：保留牌桌、金色点缀与牌列布局，只把按钮 / 标签换成 `.arc-key` 风格硬边框 + 4px 按压位移，不套整副机壳。
4. 每铺一款都要：把 id 加进 `ARCADE_CABINET_GAMES`、更新 `docs/games.md`、更新对应测试的画布 / 宽度断言，并在 390 / 380 / 375 / 360 / 320 / 844×390 / 1280 七个视口复测一屏。
