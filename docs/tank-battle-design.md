# 坦克大战（13 · TANK · 砖块游戏机外壳）设计文档

状态：**已落地（含 2027-01-02 二次修订）**——初次落地验收见第 18 节；竖版战场 16×24、顶部横排 HUD、共享砖块机按键区改版（去 RESET、十字键放大上移、三功能键靠右、全按键音效）见第 19 节；`tests/tank-battle.test.mjs` 52 项全过。
适用站点：LOOSECK（`https://looseck.github.io/`），第 13 款小游戏
依赖共享件：`shared/brick-handheld.css`（与《贪吃蛇》《砖块方块》同一副砖块机外壳）

---

## 0. 一句话

把童年砖块游戏机里的《坦克大战》搬进我们自家黄色砖块机外壳：点阵 LCD 里 16×24 的竖版战场，十字键开坦克、`FIRE` 开炮，守基地、打砖墙、清敌军；经典模式是单色 LCD 守基地，异变模式是「超频战场」——击毁充能、满格 OVERDRIVE 穿甲双发，脉冲坦克掉补给。

---

## 1. 和参考图的关系

主人贴的图是别的站点的「Brick Game 9999 in 1 — 01 · 坦克对战」：

- 它是灰白 `SUPER` 壳、灰绿点阵 LCD，左边战场（坦克 + 砖墙），右边竖条 HUD（HIGH SCORE、小坦克命数、SCORE、SPEED / LEVEL），底部按键丝印 `UP / DOWN(MODE) / LEFT(LEVEL) / RIGHT(SPEED) / ON/OFF / START-PAUSE / SOUND / ROTATE DIRECTION`，机壳丝印 `BRICK GAME`。
- 我们**不照搬它的灰白机身**，而是复用站内已经统一好的橙色-黄砖块游戏机外壳（`shared/brick-handheld.css`）与贪吃蛇同一套接入方式，只是把屏幕里的玩法换成坦克大战；编号延续本站序列，铭牌为 **`13 · TANK`**。
- LCD 的**分栏布局向参考图看齐**（左侧正方形战场 + 右侧竖条状态列），因为这是砖块机坦克游戏最有辨识度的屏幕造型。
- 玩法（守基地、打砖墙、清敌）是这一品类的公共玩法，规则、地图、代码、像素画全部自写，不外链任何图片 / 字体 / 音频 / 版权素材。

---

## 2. 目标 / 非目标

**目标**

1. 在共享砖块机外壳里做出完整可玩的《坦克大战》：经典（单色点阵 LCD，守基地）与异变（青绿机身，超频战场）双模式。
2. 手感与《贪吃蛇》《砖块方块》一致：实体键是真 `<button>`、热区 ≥44、按压位移 4px、状态机与 LCD 内弹层同一套路。
3. 一屏不滚（390×844 / 375×667 / 360×640 / 320×568 / 844×390 横屏 / 1280 桌面）。
4. 纯原生 ES Modules + Canvas 2D + Web Audio，规则核心抽成纯函数模块，可被 Node 测试直接跑。

**非目标（明确不做）**

- 不做双人 / 联机 / 关卡编辑器 / 道具商店。
- 不做「原版 9999-in-1」那种 LEVEL / SPEED 开局设置旋钮（`LEFT(LEVEL) / RIGHT(SPEED)` 是那台机器的印刷，我们十字键专职开坦克）。
- 不引入外链图片、字体、音频、第三方库、CDN。
- 不常驻 rAF：只有「对局进行中且页面可见」才跑一帧循环，暂停 / 待机 / 结算 / 切走标签即停。
- 不改 `shared/brick-handheld.css` 既有默认值；如发现共享外壳的通用问题，只以向后兼容的方式补丁。

---

## 3. 经典模式：守基地（单色点阵 LCD）

### 3.1 战场与网格

- 逻辑网格 **16×24 格**（竖版，格子保持正方）；每格在 canvas 上细分为 4×4 个「精灵像素」（整屏点阵 64×96 点），保证硬边像素感。
- **玩家坦克 / 敌方坦克占 2×2 格（8×8 点）**；**子弹占 1 格**（格内居中画 2×2 点）。
- 地图元素（1 格 = 1 元素）：

| 代号 | 元素 | 规则 | 点阵画法（4×4 点） |
| --- | --- | --- | --- |
| `.` | 空地 | 可通行 | 只显示 LCD 底纹淡格点 |
| `B` | 砖墙 | 坦克不可穿；任意子弹 1 发击碎该格 | 错缝砖纹 `XXXX / X.XX / XXXX / XX.X` |
| `S` | 钢墙 | 坦克不可穿；子弹撞击只冒火花（经典不可毁） | 「回」字：外圈实心、中心 2×2 留底色 |
| `E` | 基地（老鹰） | 2×2 格，位于 `(7,14)–(8,15)` 居中贴底；被任意子弹打中 → 立刻 GAME OVER | 8×8 鹰徽位图；被毁后替换为 8×8 裂开的残骸位图，整屏闪一下 |

- 玩家出生点固定在 `(4,14)`（基地左侧空地，地图保证 `(4..5,14..15)` 为空）。
- 敌方出生点 3 个：坦克左上角坐标 `(1,0)`、`(7,0)`、`(13,0)`；地图保证顶部两行为空。

### 3.2 移动与开火

- 坦克**按格推进**：整格对齐、每次前进 1 格，按住方向键连续推进。移动方向即炮口方向。
- 坦克之间互相视为障碍（不能重叠）；撞边界 / 砖 / 钢 / 基地停下。
- 子弹从炮口格生成，沿方向每步前进 1 格；撞到障碍 / 边界 / 目标即结算。

| 单位 | 生命 | 每前进 1 格 | 子弹每前进 1 格 | 同屏子弹 | 开火冷却 |
| --- | --- | --- | --- | --- | --- |
| 玩家坦克 | 1（护盾期间无敌） | 110ms | 35ms | 1（异变 OVERDRIVE 2） | 220ms，按住连发 |
| 普通敌坦克 A | 1 | 220ms | 70ms | 1 | 随机 0.9–1.8s |
| 快攻敌坦克 B | 1 | 150ms | 70ms | 1 | 随机 0.7–1.4s |
| 重甲敌坦克 C | 2（第一发冒烟 + 外壳缺口） | 260ms | 70ms | 1 | 随机 0.9–1.8s |

### 3.3 敌人 AI（经典砖块机味，不刁钻但会捣乱）

- 每辆敌坦克占 1 条直行通道：每走完 1 格做一次决策——**直行 45% / 转向 55%**（不走 180° 回头路，除非走到死胡同）。
- 转向方向加权：**朝基地或玩家方向占 60%**，随机 40%；B 型「快攻」冲基地权重更高（80%），C 型「重甲」优先朝基地围墙方向、开火更偏爱打墙。
- 开火：冷却到期时若该方向正对砖 / 钢 / 玩家 / 基地，间隔 ×0.6；否则照常随机开火。
- 出生：3 个出生点轮流；场上有空位且距上次出生满 2.2s 时出下一辆；出生前 **400ms** 在出生点画 2×2 格闪烁标记（星点框），随后坦克出现。
- 同屏敌方坦克上限 **3**。

### 3.4 玩家损毁与护盾

- 玩家中弹 → 爆炸 500ms（像素散点，减弱动效下只留静态高亮）→ 生命 −1。
- 还有命：在出生点重生，**护盾 2.0 秒**（车体四角描边闪烁，减弱动效下常亮不闪），护盾期间不吃伤害。
- 没命了 → GAME OVER（死因：坦克全部损毁）。

### 3.5 关卡与难度

- 6 张手绘 16×24 地图，第 7 关起回到地图 1 循环；循环后沿用最高配比并每关移速 ×1.05（上限 ×1.3）。
- 每关敌军总数 = `8 + 2 × (stage − 1)`，上限 16。

| 关卡 | 总数 | 普通 A | 快攻 B | 重甲 C |
| --- | --- | --- | --- | --- |
| 1 | 8 | 8 | 0 | 0 |
| 2 | 10 | 7 | 3 | 0 |
| 3 | 12 | 8 | 4 | 0 |
| 4 | 14 | 8 | 4 | 2 |
| 5 | 16 | 9 | 5 | 2 |
| 6 及以后 | 16 | 8 | 5 | 3 |

- 出场队列按「关卡号做种子的确定性洗牌」（可测试、可复现）。
- **过关**：本关敌军全部击毁 → `STAGE XX CLEAR` 插层 1.4s（显示本关得分 + 过关奖励 300）→ 自动进入下一关（点一下可跳过）。基地存活、命数带入下一关（命数不重置）。
- **失败**：命数耗尽（死因「坦克全部损毁」）或基地（老鹰）被毁（死因「基地被毁」）→ 结算。

### 3.6 计分

- 击毁：普通 A **100** / 快攻 B **200** / 重甲 C **400**；过关奖励 **300**。
- 经典、异变各自独立最高分：`mod-tank-best`、`mod-tank-best-mutant`；破纪录时结算层盖 `NEW BEST` 印章（样式沿用贪吃蛇的印章风格）。
- 其它存档键（全部走 `shared/storage.js` 的 `readJSON/writeJSON`）：
  - `mod-tank-mode-v1`：上次所选模式 `classic | mutant`
  - `mod-tank-sound-v1`：音效开关（`SOUND` 键 `aria-pressed` 同步）
- **不设**中途存档：刷新即回到待机层，与《砖块方块》《贪吃蛇》一致。

---

## 4. 异变模式：超频战场（OVERCLOCK）

同一副机壳、同一套规则核心，叠三条异变规则 + 一套青绿 CRT 皮肤：

1. **超频能量条（OVERCLOCK 槽，4 格）**
   - 每击毁 1 辆敌坦克 +1 格（初始 0，上限 4）。
   - 满 4 格立刻进入 **OVERDRIVE 8.0 秒**：同屏子弹 2 发（前后错开 1 格）、子弹**击穿钢墙**（命中即碎）、开火冷却 220→150ms、移速 110→90ms/格；HUD 能量格全亮并显示倒计时；结束时清零重新攒。
2. **脉冲坦克（PULSE）**
   - 每关队列第 2、5、8、11、14 辆出场的是脉冲坦克：车体中心 2×2 点按 2 帧闪烁、亮绿描边；1 发可毁、200 分、移速 140ms/格。
   - 击毁后在原地掉 1 枚**补给方块**（闪烁 3 秒后消失，玩家坦克压上去即拾取）；补给类型由关卡 rng 等概率三选一：
     - `SHIELD` 护盾：玩家无敌 **6 秒**；
     - `REPAIR` 修复：基地外圈被毁的围墙砖全部补回；
     - `FREEZE` 时停：全部敌坦克冻结 **4 秒**（不可移动、不可开火、炮口加暂停点标记）。
3. **异变视觉（青绿毒液 ABS + 深蓝黑 CRT）**
   - 机身变量沿用《贪吃蛇》异变那一套青绿 ABS（`--brick-body-main: #18D6B0` 等，集中写在本模块 CSS 的 `[data-brick-theme="tank-mutant"]` 内，不复制到共享 CSS）。
   - LCD：底色 `#050A14`、墨色 `#E6FFFB`、细扫描线；玩家坦克霓虹青 `#00F5D4`、敌方紫 `#B967FF`、重甲亮紫、脉冲坦克亮绿 `#7DFF9B`、护盾粉 `#FF3366`、OVERDRIVE 能量格亮青；全部在 `prefers-reduced-motion: reduce` 下关闭扫描线动画与闪烁。
4. **分数口径**：与经典同分（100 / 200 / 400、过关 +300），不额外乘系数——异变分数更高是靠超频与补给打出来的，两个榜可直接对比。

---

## 5. 操作与按键映射

外壳按键与《贪吃蛇》完全同构（8 枚可见真按钮：3 功能 + 4 方向 + FIRE；无 HOLD、无 RESET）：

| 机壳按键 | 待机层 | 对局中 | 暂停层 | 结算层 |
| --- | --- | --- | --- | --- |
| 功能键 `ON/OFF` | 开始游戏（同主按钮） | 弹确认层「结束本局？」 | 结束本局并回待机 | 返回待机 |
| 功能键 `S/P` | 禁用 | 暂停 | 继续游戏 | 禁用 |
| 功能键 `SOUND` | 切换音效（`aria-pressed`） | 切换音效 | 切换音效 | 切换音效 |
| ~~功能键 `RESET`~~ | — | 已移除（2027-01-02 按键区改版）；重开入口改为暂停层「重新开始」并弹确认层 | — | 再来一局（同主按钮） |
| 十字键 `↑ ← → ↓` | 禁用 | 朝该方向移动（按住连续） | 禁用 | 禁用 |
| 大圆键 `FIRE` | `开始游戏` | **开火**（按住连发） | `继续游戏` | `再来一局` |
| 小胶囊键 `HOLD` | 不渲染（隐藏） | — | — | — |

- 键帽印刷：功能键 `ON/OFF`、`S/P`、`SOUND`（靠右排）；方向键 `↑ ← → ↓` + 小字 `UP / LEFT / RIGHT / DOWN`；大圆键键帽文字 **`FIRE`**，`aria-label` 随状态切换（`ON/OFF 开始或结束本局` / `FIRE 开火` / `S/P 暂停` / `RESET 重开本局` / `FIRE 开始或继续游戏`）。
- 键盘：方向键 / WASD 移动（按住连续）；`Space`、`J`、`K` 开火（按住连发）；`P` 暂停 / 继续；`Esc` 关确认层或暂停；`Enter` 触发主按钮。所有按键在输入框聚焦时不拦截。
- 触屏画布手势（LCD 内画布 `touch-action: none`）：
  - 按住拖动 → 取主轴方向移动，拖动期间每 40ms 重判方向（可以拐弯）；
  - 轻点（位移 <10px 且 <220ms）→ 朝当前炮口方向开火。
  - 实体十字键 / `FIRE` 与手势完全等价；键盘、实体键、手势三套输入走同一个「方向保持 + 开火」状态。
- 触屏不弹系统长按菜单、不选中文本、不触发页面滚动。

---

## 6. LCD 屏幕布局与 HUD

屏幕内（`.mod-tank-lcd`）为「左战场 + 右状态列」，对应参考图的竖屏 LCD 分栏：

```
┌─────────────────────────────────────┐
│ ┌───────────────┐ │  SCORE         │
│ │               │ │   001200       │
│ │   16 × 16     │ │  HI            │
│ │   点阵战场     │ │   004800       │
│ │   (canvas)    │ │  STAGE 02      │
│ │               │ │  ENEMY 06      │
│ │  ▣ 基地       │ │  LIVES 2       │
│ └───────────────┘ │  OVERCLOCK     │
│ 经典 · 守卫基地    │   ▮▮▮▯         │
└─────────────────────────────────────┘
```

- 战场 canvas 为 2:3 竖版（16×24），铺满 LCD 中段；HUD 改为 LCD 顶部一条横排（SCORE / HI / STAGE / ENEMY / LIVES / OVERCLOCK），下方是底部状态条。@390 实测画布 230×345px。
- HUD 为 DOM 文本（等宽点阵字体 `var(--brick-mono)`、`font-variant-numeric: tabular-nums`）：
  - `SCORE`（当前分，6 位补零，如 `001200`）、`HI`（当前模式最高分）、`STAGE`（两位）、`ENEMY`（本关剩余未击毁数，两位）、`LIVES`（游戏内命数，小坦克图标 ×N 或 `×2`）、`OVERCLOCK`（仅异变：4 格能量块 `▮▮▯▯`，OVERDRIVE 时高亮 + `5.2s` 倒计时）。
  - 左下角小字状态行：经典显示 `经典 · 守卫基地`，异变显示 `异变 · 超频战场` 以及生效中的效果 `SHIELD 2.1s` / `FREEZE 1.8s` / `OVERDRIVE 5.2s`（多个效果并排，最多 2 个，超出用 `+1`）。
- 对局中状态变化（得分、残敌、命数、能量、效果）只做 1 帧数字替换，不做滚动动画；得分跳动用 160ms 反色高亮，`prefers-reduced-motion` 下取消。
- 屏幕内文字统一大写英文 + 中文双行（小字英文 / 正文中文），与《贪吃蛇》LCD 文案风格一致。

---

## 7. LCD 内弹层

全部弹层放在 `.mod-tank-lcd` 内部（与《贪吃蛇》同构：`.has-overlay` 时隐藏背后战场与 HUD，防重影），不再用外部 `<dialog>`。

### 7.1 待机层（idle）
- 小字：`TANK BATTLE / GRID 16×24`
- 标题：`坦克大战`
- 模式切换：分段按钮 `经典`（小字 `守卫基地`）/ `异变`（小字 `超频战场`），选中态高亮；切换同时切换机壳主题与 LCD 配色。
- 最高分：`经典最高 000 · 异变最高 000`（各自独立）。
- 主按钮：`开始游戏`（大圆键同义）。
- 底部提示：`↑↓←→ / WASD / 拖动 移动 · FIRE 开火`。

### 7.2 暂停层（paused）
- 小字 `PAUSED // BATTLE_PAUSED`；标题 `已暂停`，副标题显示当前模式与关卡。
- 数据：`SCORE / STAGE / LIVES / BEST`。
- 按钮：`继续游戏`（主）、`重新开始`、`返回待机`，另保留文字按钮 `切换模式` → 弹确认层「切换游戏模式？」。

### 7.3 确认层（confirm）
- `RESET`：`重新开始？` → `确认重开` / `继续本局`
- `ON/OFF`：`结束本局？` → `结束并待机` / `继续本局`
- `MODE_SWITCH`：`切换游戏模式？` → `结束并切换` / `继续本局`

### 7.4 过关插层（stage-clear）
- 居中横条：`STAGE 01 CLEAR` + `+300` + 小字 `点击继续 / 1.4 秒后进入 STAGE 02`；不锁按键，任意键或点击跳过，1.4s 后自动进下一关。
- 插层出现时战场仍可看见（半透明盖层，不隐藏 HUD）。

### 7.5 结算层（over）
- 小字 `BATTLE_ENDED`；标题 `GAME OVER`。
- 死因：`基地被毁` / `坦克全部损毁`。
- 数据：`SCORE`、`STAGE`、`DESTROYED`（本局击毁数）、`BEST`；破纪录时盖 `NEW BEST` 印章（经典 `PERSONAL_BEST` / 异变 `MUTANT_BEST` 标签沿用）。
- 按钮：`再来一局`（主）、`返回待机`。

---

## 8. Canvas 绘制规范与像素精灵

### 8.1 画布
- 逻辑 64×64 点阵（16×16 格 × 每格 4×4 点）；`dpr = min(2, devicePixelRatio)`；按 `ResizeObserver` 重新量取容器，canvas 始终正方形、无 CSS 拉伸。
- 背景：经典用 LCD 底色 `#B7C2A6` + 淡格点（每格 1 个 0.10 透明度的墨点在左上角，模拟砖块机 LCD 的底纹段码）；异变用 `#050A14` + 细扫描线（静态渐变，减弱动效下不闪）。
- 四边画 1 格内缩的封闭边界墙线（墨色 2 点宽）；先画底纹 → 静态地图（砖/钢/基地）→ 子弹 → 坦克 → 爆炸/特效 → 草/盖层。全部用整数点坐标，`imageSmoothingEnabled = false`。

### 8.2 精灵（全部代码内位图，不用外链图片）

- **坦克 8×8 点**：一张朝上的基准位图，左右 / 下向由 90° 整数旋转得到（最近邻、硬边，保持像素块不变形）。基准位图示意：

```
...XX...
...XX...
XXXXXXXX
XX.XX.XX
XXXXXXXX
X.X..X.X
XXXXXXXX
XX.XX.XX
```

- 兵种区分（单色 LCD 靠轮廓与花纹）：
  - 玩家：上述标准形，墨色实心 + LCD 色炮塔中心点；
  - 普通 A：标准形，炮塔中心 1 点空心；
  - 快攻 B：去掉两侧履带缺口（窄履带，单列实心），车头前端中间加 1 个尖点（更「尖」）；
  - 重甲 C：标准形外加 1 点粗描边外框（四角各补 1 块装甲点），第一发命中后四角装甲点剥落；
  - 脉冲（异变）：标准形 + 车体中心 2×2 亮块 2 帧闪 + 亮绿外描边。
- **子弹**：格内居中 2×2 点（玩家实心方块；敌方为 1×2 点，横竖随方向）。
- **基地**：8×8 鹰徽（对称：中间十字脊、两翼展开、底座横杠）；被毁为 8×8 残骸（裂口 + 倒伏斜杠）。
- **出生点标记**：2×2 格内四角 1 点 + 中心 1 点，2 帧闪 400ms。
- **爆炸**：3 帧像素扩散环（中心密 → 外圈稀疏散点，共 10–14 个 1 点粒子），每帧 120ms；`prefers-reduced-motion: reduce` 只显示中间 1 帧静态高亮。
- **补给方块（异变）**：2×2 格方框内一个 4×4 图标（护盾 = 盾形、修复 = 十字、时停 = 双竖杠），2 帧闪。

### 8.3 两套配色

| 元素 | 经典（单色 LCD） | 异变（霓虹 CRT） |
| --- | --- | --- |
| LCD 底 | `#B7C2A6`（`--brick-lcd-bg`） | `#050A14` |
| 主墨色 | `#1A241B`（`--brick-lcd-ink`） | `#E6FFFB` |
| 淡格点 / 砖纹 | 墨色 10% / 100% | `rgba(230,255,251,.12)` / `#E6FFFB`（砖缝留暗） |
| 钢墙 | 墨色「回」字 | `#8FA9C9`「回」字 |
| 玩家坦克 | 墨色实心 | `#00F5D4` 发光描边 |
| 敌坦克 A/B/C | 墨色（花纹区分） | `#B967FF` / `#FF3366` / `#FF9F1C` |
| 脉冲坦克 | — | `#7DFF9B` |
| 子弹 | 墨色 | 玩家 `#E6FFFB` / 敌方 `#FF3366` |
| 基地 | 墨色鹰徽 | `#FFCC33` 鹰徽 + `#FF3366` 破损 |
| 护盾 / 修复 / 时停 | — | `#FF3366` / `#00F5D4` / `#FFCC33` |

> 经典模式**不画**扫描线、发光、渐变；异变才有。

---

## 9. 关卡地图（16×24 文本，`. B S E`）

6 张手绘地图写在 `tank-battle-core.js` 的 `STAGES` 字符串数组里（代码即数据、可读可测）。第 1 关示例（`r0` 顶行，基地在 `r14–r15` 第 7–8 列，围墙在 `r13` 第 6–9 列与两侧第 6、9 列）：

```
r0   ................
r1   ................
r2   ..BB..BBBB..BB..
r3   ..BB..BBBB..BB..
r4   .....B....B.....
r5   ..BB.B....B.BB..
r6   ..BB.B....B.BB..
r7   ................
r8   ..BBBB.BBBB.BBBB
r9   ..S...........S.
r10  ..B..BB..BB..B..
r11  ..B...B..B...B..
r12  .....BBBBBB.....
r13  ......BBBB......
r14  ......BEEB......
r15  ......BEEB......
```

- 其余 5 关分别主打：左右双通道、中央十字钢墙、四角堡垒 + 中央砖阵、上下镜像的「回」字迷道、钢砖混编的「咽喉口」。
- 每关都必须满足的硬约束（写进测试）：① 第 0、1 行全空（出生点可用）；② 第 13–15 行第 6–9 列为基地与围墙结构；③ 玩家出生点 `(4..5,14..15)` 为空；④ 基地与玩家出生点到 3 个敌方出生点之间存在至少一条「坦克可通行」路径，且路径不被钢墙完全封死；⑤ 每关至少 20 格砖、至少 2 格钢（第 1 关 ≥1）。

---

## 10. 机壳规格（复用 `shared/brick-handheld.css`）

- 结构：`.brick-shell`（`data-brick-mode="classic|overclock"`，经典不写 `data-brick-theme` = 共享默认黄；异变写 `data-brick-theme="tank-mutant"`）。
- 顶部铭牌：`.brick-shell__brand` → `no=13` `name=TANK`（即 `13 · TANK`）。
- 两侧纹饰：沿用共享默认砖块菱形纹（异变由主题变量 `--brick-deco-*` 切成贪吃蛇同款六边能量纹，保证系列统一）。
- 底部丝印：`BRICK GAME` / `9999 in 1` / `LOOSECK E-0013`。
- 按键 id / data 属性：`mod-tank-power`、`mod-tank-pause-button`、`mod-tank-sound`、`mod-tank-reset`、`data-tank-dir="up|left|right|down"`、`mod-tank-fire`。
- 根节点 class：`.mod-tank-root` / `.mod-tank-lcd`；模块 id `tank-battle`。
- `app.js`：`GAME_MODULES`、`MODULE_STYLES.game` 加 `tank-battle`；`BRICK_HANDHELD_GAMES` 加入 `'tank-battle'`（进场即预加载共享外壳 CSS）。

---

## 11. 动效与声音

- 动效只服务「反馈」：坦克逐格步进、子弹逐格飞行、击毁 3 帧爆炸、出生点 2 帧闪、脉冲/补给 2 帧闪、NEW BEST 盖章。不做平滑缓动、不做常驻扫描线动画（扫描线是静态纹理）。
- `prefers-reduced-motion: reduce`：取消闪烁（改常亮/常显）、取消爆炸逐帧（只留单帧高亮）、取消得分反色跳动与盖章动画。
- 音效 `modules/games/tank-battle-audio.js`（Web Audio 实时合成，方波 + 噪声，8-bit 砖块机音色）：
  - 开火：方波 720→420Hz 40ms；命中砖：低通噪声 30ms；击毁敌坦克：下行方波 + 噪声 120ms；玩家被击毁：下行长音 400ms；拾取补给：上行三连音；基地被毁：低沉长音 600ms；过关：四音琶音。
  - 首次用户手势后才创建/恢复 `AudioContext`；`SOUND` 键静音并与 `mod-tank-sound-v1` 同步，静音时所有音效直接 return。
  - 离场 `cleanup` 时关闭/挂起音频节点、移除监听与 rAF。

---

## 12. 响应式与一屏预算

沿用《贪吃蛇》的经验（`calc(100svh - 80px)` 根高 + `overflow: clip` + 真机 `svh` 校验），目标如下：

| 视口 | 关键尺寸 | 验收点 |
| --- | --- | --- |
| 390×844 | 根容器高 `calc(100svh - 80px)`；战场 canvas 约 220–240 见方；状态列 72px | 一屏无滚动，HUD 数字清晰，9 键 ≥44 |
| 375×667 / 360×640 | 隐藏底部丝印（共享 `max-height: 690px` 规则），收紧屏边距 | 一屏内，`DOWN` 等标签不裁切 |
| 320×568 | 状态列压到 56px，仅数字；圆键 40px、行高 46px；战场 ≥168 见方 | 外壳与键标不出屏，战场仍能分辨 1 格砖块 |
| 844×390 横屏 | 共享横向宽机身（`max-width: 560px`），屏幕左 / 按键右 | 不纵向溢出，战场正方形可辨，按键 ≥44 |
| 1280×900 | 根容器居中 `max-width: 420px` | 手持机比例稳定，无横向溢出 |

- canvas 尺寸由 `ResizeObserver` 在进入、切模式、切屏、暂停恢复、横竖屏切换时重算；JS 不按整页高度硬塞画布。
- 窄屏媒体查询保留 `min-height: 0`，避免旧固定布局规则残留。

---

## 13. 封面图（`assets/covers/tank-battle.svg`，400×225，纯内联 SVG）

- 构图与《贪吃蛇》《砖块方块》封面同一套「真实封面」语言：暗背景上的一台黄色砖块游戏机机身，LCD 点阵屏里是 16×16 坦克大战战场——底部基地鹰徽 + 一圈砖墙、一辆朝上的玩家坦克正开炮、上方三辆敌坦克与错缝砖墙；一侧可放一枚小号异变深色 CRT 屏（青绿机身）作为对照。
- 全部用 `<rect>` 像素块 + 硬边、`shape-rendering="crispEdges"`；不引外链图片 / 字体；`aria-label` 写清画面。
- 封面不用假 3D、不放大圆角、不加模糊光晕（经典屏部分）。

---

## 14. 文件改动范围与注册清单

**新增**

| 文件 | 内容 |
| --- | --- |
| `modules/games/tank-battle-core.js` | 纯规则核心：网格常量（`COLS=16, ROWS=16, SUBCELL=4, TANK=2`）、`STAGES` 6 张地图、地图校验、敌军队列生成（带种子洗牌）、步进 `step(state, dt)`、碰撞、AI 决策、道具/超频状态、计分；不碰 DOM，Node 可直接单测 |
| `modules/games/tank-battle-audio.js` | Web Audio 音效合成与静音 |
| `modules/games/tank-battle.js` | 模块导出 `id='tank-battle' / title='坦克大战' / status / mount(container)`；砖块机外壳模板、状态机（idle/playing/paused/confirm/clear/over）、实体键与手势输入、Canvas 绘制、`__tankBattleDebug` 调试钩子、返回 cleanup |
| `modules/games/tank-battle.css` | `.mod-tank-*` 样式：LCD 分栏、HUD、弹层、响应式、异变主题变量、减弱动效 |
| `assets/covers/tank-battle.svg` | 400×225 封面 |
| `tests/tank-battle.test.mjs` | 核心规则纯函数测试 + 浏览器端外壳/按键/弹层/多视口/减弱动效/离场清理回归 |
| `docs/tank-battle-design.md` | 本设计文档 |

**修改**

| 文件 | 改动 |
| --- | --- |
| `app.js` | `GAME_MODULES` 加 `'tank-battle'` 动态 import；`MODULE_STYLES.game` 加映射；`BRICK_HANDHELD_GAMES` 加 `'tank-battle'` |
| `data.js` | `GAMES` 追加第 13 条：`id: "tank-battle"`、`title: "坦克大战"`、`order: 13`、`accent: "#f5d21f"`、`cover: "assets/covers/tank-battle.svg"`、`featured: true`、`summary` / `tags` / `coverAlt` |
| `index.html` | 关于页入口卡「十二款」→「十三款」并加「坦克大战」；建造日志顶部加「第十三款小游戏『坦克大战』上线」条目（隐藏多余旧条目按现有截断规则处理） |
| `modules/assistant/assistant.js` | ALIASES 加「坦克大战 / tank / 坦克」；DETAILS 加介绍；最近更新补一条 |
| `tests/portal-view.test.mjs` | 入口链接列表断言补 `#game/tank-battle` |
| `tests/game-switch.test.mjs` | sheet.texts 断言补 `GAME_13 · 坦克大战` |
| `tests/detail-auto-scroll.test.mjs` | `GAME_TARGETS` 补 `tank-battle` |
| `docs/games.md` / `docs/README.md` / `docs/development.md` / `docs/site-experience.md` / `tests/README.md` / `README.md` / `AGENTS.md` | 第 0 节快照、游戏清单、测试表、文档索引同步 |

- `shared/brick-handheld.css`：**不改**（除非发现向后兼容的通用缺陷）。
- 不删除任何现有文件。

---

## 15. 测试与验收清单

### 15.1 核心纯函数（`node tests/tank-battle.test.mjs`，不启浏览器那部分）
- 网格常量 `COLS=16 / ROWS=16 / TANK=2 / SUBCELL=4`；6 张地图全部通过 §9 的 5 条硬约束。
- 敌军队列：各关总数与兵种配比符合 §3.5 表；同种子可复现、不同种子不同序；异变下第 2/5/8/11/14 位为脉冲坦克。
- 玩家按格移动（110ms/格）与撞墙/撞边界/撞坦克停住；子弹 35ms/格，撞砖碎该格、撞钢消失、撞子弹对消；基地被子弹命中 → 状态 `over` 且死因「基地被毁」。
- 重甲 C 需 2 发（第一发 `hp: 2→1` 并带 `damaged` 标记）；快攻 B 220→150ms 差异。
- 生命扣减与重生护盾 2.0s 内免疫；命数耗尽 → `over` 死因「坦克全部损毁」。
- 计分 100 / 200 / 400、过关 +300、过关后命数带入下一关、第 7 关地图回到索引 0。
- 异变：击毁 +1 能量，满 4 触发 OVERDRIVE 8s（子弹上限 2、可毁钢墙、冷却 150ms、移速 90ms，结束后清零）；脉冲坦克被毁掉补给，三种补给各自效果时长（SHIELD 6s / REPAIR 修满基地围墙 / FREEZE 4s）；补给 3s 自动消失。
- `prefers-reduced-motion` 判定函数、随机数确定性。

### 15.2 浏览器端（`launchTestSite`）
- 根节点 `.mod-tank-root`、共享 CSS 已加载、`shared/arcade-shell.css` 未加载；铭牌文本 `13 · TANK`；丝印 `LOOSECK E-0013`。
- 8 枚可见真按钮（3 功能 + 4 方向 + FIRE），HOLD 不渲染、RESET 已移除；热区 ≥44；按压位移 4px；禁用态保留立体键帽。
- 实体键控制：`FIRE` 开火、十字键移动、`S/P` 暂停/继续、`ON/OFF` 确认结束回待机；重开在暂停层「重新开始」；每次按键有统一按键音反馈、`SOUND` 切换 `aria-pressed` 且写入存档、HOLD 不存在。
- 待机层模式切换：经典 → 异变时 `data-brick-mode="overclock"`、`data-brick-theme="tank-mutant"`、LCD 底色 `rgb(5, 10, 20)`，经典为共享黄机身 + LCD `rgb(183, 194, 166)`。
- 暂停冻结（步进计数不增）、继续不丢状态、确认层三个入口文案、过关插层、结算层死因与 `NEW BEST` 印章、两种最高分独立存档。
- 键盘与手势：方向键 + `Space` 开火；canvas 轻点 = 开火；拖动 = 移动。
- 四个视口真实截图人工过目：390 待机经典 / 390 经典对局 / 390 异变含 OVERCLOCK 与补给 / 390 暂停 / 390 结算 / 375 / 360 / 320 / 844×390 横屏 / 1280 桌面 / 封面渲染。
- `prefers-reduced-motion`：无闪烁、爆炸单帧、扫描线动画关闭。
- 离场清理：切走路由后 `window.__tankBattleDebug` 不存在、无 rAF、监听解绑、`AudioContext` 关闭。

### 15.3 回归
- `tests/module-registry.test.mjs`（新游戏必须全注册、封面齐、CSS 映射齐）、`tests/game-switch.test.mjs`、`tests/portal-view.test.mjs`、`tests/detail-auto-scroll.test.mjs`、`tests/motion.test.mjs`、`tests/build-log.test.mjs`、`tests/brick-blocks.test.mjs`、`tests/snake-controls.test.mjs` 全部按既有基线核对（既有基线失败不算新引入）。

---

## 16. 实施顺序

1. `tank-battle-core.js`：常量、6 张地图、地图校验、队列、步进与 AI、异变规则；先写纯函数测试跑绿。
2. `tank-battle.js` 外壳模板（共享 `brick-shell` + `13 · TANK` + 9 键）+ 状态机 + 实体键/键盘/手势输入，先把经典模式跑通。
3. Canvas 绘制（底纹、地图、坦克、子弹、爆炸、基地、出生标记）+ 两套配色。
4. `tank-battle.css`：LCD 分栏、HUD、弹层、响应式、异变主题变量、减弱动效；390×844 一屏先过。
5. 异变：OVERCLOCK 条、脉冲坦克、补给、扫描线；`tank-battle-audio.js` 音效。
6. 封面 SVG + 注册清单（app.js / data.js / index.html / assistant.js / 测试清单）+ 同步 docs / AGENTS.md。
7. 无头 Chromium 真机截图给主人过目（先截图确认、再按规则提交推送）。

---

## 17. 请主人拍板的 4 件事

1. **异变模式方向**：「超频战场」——击毁充能满 4 格自动 OVERDRIVE（双发 + 穿钢墙 + 加速 8 秒）+ 脉冲坦克掉三种补给（护盾 / 修基地围墙 / 时停 4 秒）。OK 就按这个做。
2. **大圆键叫 `FIRE`**：对局中开火，待机 / 暂停 / 结算时和贪吃蛇的 `GO` 一样兼作开始 / 继续 / 再来一局。
3. **经典模式规则**：16×24 竖版战场、守基地 + 清敌军（每关 8→16 辆、6 张地图循环）、3 条命（不设中途存档）。如果你想要「每关回满 3 条命」或「敌人更多、更凶」，说一声就改。
4. **编号与铭牌**：`13 · TANK / 坦克大战`，卡片 accent 沿用砖块机黄 `#f5d21f`。想叫「坦克对战」或加别的后缀也可以说。

主人回「确认」，本猫猫头就按这份文档开工；有要改的地方直接点。

---

## 18. 落地验收（2027-01-02）

**落地文件**：`modules/games/tank-battle-core.js`（规则核心）、`tank-battle-audio.js`（Web Audio 音效）、`tank-battle.js`（UI 与状态机）、`tank-battle.css`、`assets/covers/tank-battle.svg`（400×225 封面，按真实第 1 关地图生成）、`tests/tank-battle.test.mjs`；注册：`app.js`（`GAME_MODULES` / `MODULE_STYLES.game` / `BRICK_HANDHELD_GAMES`，`GAME_SWITCH_WIDE_LIMIT` 12→13）、`data.js` 第 13 条、`index.html`（关于页十三款 / `13 GAMES` + 建造日志新条）、`modules/assistant/assistant.js`（别名 / DETAILS / 最近更新）。

**真实渲染目检（Chromium 无头，390×844 为主）**：待机经典 / 待机异变、异变对局（OVERCLOCK 能量格与 OVERDRIVE 状态）、暂停层、过关插层、结算（基地被毁）、320 / 375 / 360 竖屏、844×390 横屏、1280 桌面均正常，无横向溢出、无运行时错误。

**渲染阶段发现并修掉的问题**：

1. **挂载崩溃**：`draw()` 内 `pxUnit` 在 `let` 声明前被 `resizeCanvas()` 调用（`ReferenceError: Cannot access 'pxUnit' before initialization`），把 `let pxUnit = 0` 提前到 `let viewSize = 0` 之后。
2. **调试钩子失灵**：`clickMode` 只在弹层里找模式按钮，改为在 `elements.root` 内查找（运行中切模式实际走 暂停 → 切换模式 → 确认层）。
3. **文案与底纹**：RESET 确认按钮改「确认重开」；待机副标题随模式切 `BRICK GAME · 守卫基地 / 超频战场`；经典 LCD 补 `.mt-lcd[data-mt-mode="classic"]::before` 点阵底纹（仿贪吃蛇）。
4. **封面重画两轮**：第一版机身溢出、HUD 与屏幕重叠；终版读取真实第 1 关地图生成点阵战场，左黄机（`13 · TANK` + 16×16 地图 + 状态列 + 9 键 + `BRICK GAME / 9999 in 1`）、右青绿异变小屏（战场 + OVERCLOCK 能量格 + `OVERDRIVE · 双发穿甲`）。
5. **切换条上限**：13 款时桌面切换条超出 12 触发锚定菜单，`GAME_SWITCH_WIDE_LIMIT` 12→13，13 个标签在 1280 下完整放下。

**回归实跑（仓库 `site-review`，直接执行）**：

- `tests/tank-battle.test.mjs` **52/52 通过**（核心纯逻辑 20 项 + 浏览器交互 / 确认层 / 运行中模式切换 / 过关插层 / 结算与 NEW BEST / 存档 / 减弱动效 / 清理 + 1280 / 390 / 320 / 844×390 布局）。
- `tests/module-registry.test.mjs` 182/182、`tests/build-log.test.mjs` 8/8。
- 既有基线项（与本改动无关，改动前即存在）：`tests/portal-view.test.mjs` 2 项滑块在途计时、`tests/game-switch.test.mjs` 1 项中间帧采样、`tests/mobile-regression.test.mjs` 1 项、`tests/detail-auto-scroll.test.mjs` 本机整组失败。

---

## 19. 二次修订（2027-01-02）：竖版战场与砖块机按键区改版

主人反馈两件事：① 16×16 方战场在竖长 LCD 里只占 156×156px（约整屏 1/4），太小；② 按键区照参考砖块机（左大十字键、右上三枚功能键靠右、右下大圆键），去掉 RESET，每个按键带音效。三款砖块机游戏（贪吃蛇 / 砖块方块 / 坦克大战）共享外壳，统一一起改。

### 19.1 坦克大战：16×24 竖版战场 + 顶部横排 HUD

- `tank-battle-core.js`：`COLS=16`、`ROWS=24`；`PLAYER_SPAWN=(4,22)`、`BASE_POS=(7,22)`；基地 2×2 + 围墙（上一行 6..9 与左右两列）与玩家出生点校验改为按 `BASE_POS` / `PLAYER_SPAWN` 计算；`wallCells` 改为 `ROWS-4..ROWS`；6 张地图全部重排为 16×24 竖版（顶部 2 行空出敌军出生通道，底部留基地围墙，BFS 校验出生点 → 玩家出生点连通）。
- `tank-battle.js`：把 `.mt-hud` 从右侧栏挪到 LCD 顶部，DOM 顺序改为 HUD → 战场 → 状态条；`resizeCanvas()` 按 2:3 比例算 `width = min(fieldW, fieldH*COLS/ROWS)`、`height = width*ROWS/COLS`，`viewW / viewHeight` 分离，绘制底色 `fillRect(0,0,viewW,viewHeight)`；格子仍保持正方不变形；待机 kicker 改 `GRID 16×24`。
- `tank-battle.css`：`.mt-lcd` 改为单列 `grid-template-rows: auto minmax(0,1fr) auto`；`.mt-hud` 改为顶部横排（SCORE / HI / STAGE / ENEMY / LIVES / OVERCLOCK，6 项一行，≤350px 再压字号）；`.mt-energy` 能量格缩到 6×10 内联。
- 实测（390×844）：LCD 238×439，战场画布从 **156×156 → 230×345px**（面积约 3.3 倍），铺满 LCD 宽度；320×568 / 360×780 / 375×812 / 844×390 / 1280×900 全部一屏无溢出。
- 封面 `assets/covers/tank-battle.svg` 按新竖版地图重画：左黄机身窄屏里 16×24 点阵（顶栏 HUD + 状态条 + 大十字键 + 三功能键靠右 + 无 RESET + FIRE 大圆键 + `BRICK GAME / 9999 in 1`），右青绿异变小屏（顶栏 OVERCLOCK 四格 + 竖版战场 + `异变 · 超频战场 / OVERDRIVE · 双发穿甲`）。

### 19.2 共享砖块机按键区改版（`shared/brick-handheld.css` + 三款游戏）

- 布局：`.brick-shell__deck` 改 CSS Grid（`dpad funcs / dpad actions / print print`，`.brick-shell__controls { display: contents }`）；十字键放大到 48px 圆键（网格 52×58，`gap 4px`）并 `margin-top: -4px` 上移；三枚功能键去掉 RESET 后靠右排列（`justify-content: flex-end`）；右下大圆键（FIRE / GO / ROTATE）保持右下并与功能键同列；丝印独立第三行不再与 DOWN 标签重叠；横屏保持原横向布局（功能键在上、方向键左、大圆键右的小号尺寸）。
- 三款游戏模板与脚本删除 RESET 按钮及相关引用（`snake.js` / `brick-blocks.js` / `tank-battle.js`），重开入口统一为暂停层「重新开始」（弹二次确认；取消后回到暂停层）；ON/OFF、S/P、SOUND 与十字键、大圆键保留原功能。
- 按键音反馈：三款游戏每次实体按键按下都有 Web Audio 短促按键音——贪吃蛇 `audio.play('key')`（SOUND 关闭前先响一声再静音）、坦克 `audio.play('key')`（FIRE pointerdown / 键盘触发、SOUND 开关前后）、砖块方块新增 `key: [880, 0.026]` 音色并绑到十字键 / HOLD / ROTATE 按下与 ON/OFF / S/P / SOUND。
- 二次微调（同日）：DOWN 标签由下键下方移到下键上方（`.brick-shell__dpad > :nth-child(5) { flex-direction: column-reverse }`，三款共用），十字键整体下移 8px（`top: 8px`；`max-height: 690px` 改 4px、`max-width: 350px` 改 3px，避免 320×568 / 矮屏底边过紧），右下大圆键 FIRE / GO / ROTATE 相对左移与上移各 10px（`.brick-shell__actions > .brick-key--big { top: -10px; left: -10px }`，横屏归零；异变模式 HOLD 胶囊与三功能键保持原位不挤压）。
- 回归：`tests/snake-controls.test.mjs` 24/24、`tests/brick-blocks.test.mjs` 59/59、`tests/tank-battle.test.mjs` 52/52；`tests/game-modes.test.mjs` 42/42。
