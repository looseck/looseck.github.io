# 赛博垃圾桶（`VOID_GACHA.EXE`）

第 10 款小游戏，路由 `#game/void-gacha`，强调色废料荧光绿 `#b8ff5c`，封面 `assets/covers/void-gacha.svg`。
纯本地抽卡模拟器：无网络请求、无充值、无广告、无外链，抽卡结果只存在本机。

## 1. 文件结构

| 文件 | 职责 |
| --- | --- |
| `modules/games/void-gacha-core.js` | 纯逻辑：卡池、概率（整数权重）、十连 / 80 抽保底、图鉴与碎片结算、商店、称号、存档清洗、假客服门槛 |
| `modules/games/void-gacha-art.js` | 28 张卡面的内联 SVG 线稿 + HUD 垃圾桶标记，零外部素材 |
| `modules/games/void-gacha-render.js` | Canvas 2D 舞台：离屏背景、垃圾桶开盖、喷盒、稀有度光柱与粒子 |
| `modules/games/void-gacha-audio.js` | Web Audio 程序化音效（翻牌 / 开盖 / SR / SSR / UR / 硬币 / 提示） |
| `modules/games/void-gacha.js` | 挂载、状态机、模态管理层（顶层挂载 / 滚动锁 / inert / 焦点循环）、浮层、面板、重置存档二次确认、事件、导出战绩卡、离场清理 |
| `modules/games/void-gacha.css` | `.vg-*` 前缀样式，含手机端与减弱动效降级 |
| `tests/void-gacha.test.mjs` | 69 项回归（纯逻辑 + 真实交互 + 模态基础规范 + 手机 / 横屏布局） |

## 2. 概率与保底

- 单抽与十连共用同一套基础概率：N 60% / R 30% / SR 8.9% / SSR 1% / UR 0.1%。
- 概率区间用整数权重判定（每 10 万份）：UR `[0,100)`、SSR `[100,1100)`、SR `[1100,10000)`、R `[10000,40000)`、其余 N，避免 `0.011 - 0.001` 的浮点边界误差。
- 十连第 10 抽若前 9 抽没有 SR 及以上，强制从 SR+ 里抽：条件概率 UR 1% / SSR 10% / SR 89%（等价于权重 8.9 : 1 : 0.1）。
- 连续 80 抽没有 SSR / UR 时，第 80 抽直接给 SSR，优先级高于十连保底；出 SSR / UR 后计数清零。
- 重复卡折算碎片：N 2 / R 5 / SR 15 / SSR 60 / UR 120。
- 「概率公示」面板读取的是同一份 `RARITIES` 与 `RARITY_UNITS` 常量，不另写一份文案数字。

## 3. 卡池（28 张）

| 稀有度 | 数量 | 卡片 |
| --- | --- | --- |
| N 废料 | 8 | 折断的数据线 / 空快递盒 / 一次性筷子 / 过期优惠券 / 皱巴巴工牌 / 单只袜子 / 干掉的马克笔 / 半包纸巾 |
| R 电子小垃圾 | 8 | 抽象词条 / 大肥鱼贴纸 / 半瓶风油精 / 赛博牙签 / 咖啡渍马克杯 / 祖传 U 盘 8G / 会发光的鼠标垫 / 客服笑脸胸针 |
| SR 有点东西 | 6 | 电子咸鱼 / 祖传机械键盘 / 前任的代码 / 克苏鲁保温杯 / 矿卡版 4090 / 周一请假条 |
| SSR 离谱大奖 | 4 | 老板画的饼 / 永不宕机符 / 大肥鱼本鱼 / 带薪摸鱼许可证 |
| UR 虚空隐藏 | 2 | 真正的下班 / 服务器永动机 |

卡面是 64×64 视口里的线稿，描边 `currentColor` 跟随卡框稀有度色，因此同一套图形在卡池、图鉴、商店、详情里自动换色。

## 4. 十连演出（v1.1 定稿）

1. 点「十连」后先结算 10 抽（存档立即写入），舞台开盖喷盒。
2. 浮层出现 10 张卡背，**按抽取顺序逐张翻开**：普通 220ms / SR 300ms / SSR 620ms / UR 780ms 的翻牌间隔；每翻出一张，底部 10 格结果条同时点亮。
3. 期间底部按钮为「全部展开」，点一下立即跳过剩余翻牌、直接铺开 5×2 网格并显示统计条（NEW / 碎片 / 最高稀有度）。
4. 整格网格按 UR → SSR → SR → R → N 排序，同稀有度保持抽序；点任意卡打开大卡详情（不重复发奖）。
5. 单抽先让舞台演出 420ms（SSR / UR 660ms，含光柱与震屏），再弹大卡；`prefers-reduced-motion` 下两处都直接出结果。

## 5. 循环闭环

抽卡 → 图鉴（28 格、按稀有度分组、未解锁显示 `?`）→ 重复卡自动转碎片 → 回收商店
（自选 SR 40 / 自选 SSR 240 / 黄金回收桶 120 / 称号「赛博拾荒者」60）→ 战绩页与 900×1260 战绩卡 PNG 导出。
欧非称号按 SSR+UR 出货率与期望 1.1% 的比值分四档：欧皇 / 正常人 / 非酋 / 垃圾站站长。

## 6. 假客服

只有 `pitySsr >= 50` 且距上次弹出已抽 ≥25 次才排队弹一次，每次会话最多 1 次；文案只提供情绪价值，明确写「无内部通道、无隐藏概率、无付费按钮」。

## 7. 存档

`mod-void-gacha-v1`：`pitySsr` / `pitySr` / `totalDraws` / `fragments` / `owned` / `stats` / `settings`（音效、震动）/ `lastSupportAt` / `cosmetics`。
`sanitizeState` 丢弃未知卡 id、夹取所有计数、只保留合法皮肤与称号；损坏 JSON 回落默认状态。

## 8. 弹层规范（模态管理层，01-01 修复）

所有弹层（单抽 / 十连浮层、图鉴 / 商店 / 概率 / 战绩面板、卡片详情、重置确认、toast）统一挂在模块创建的 `div.vg-layer` 里，**`vg-layer` 追加到 `document.body` 顶层**，不再挂在模块根节点内——`site-main` 自身是 `z-index: 1` 的层叠上下文，挂进去永远压不过顶栏（z 100）、右侧助手入口（z 140）和页脚。离场时逐层收起 → 解锁 → `layer.remove()`。

- **层级**：抽卡浮层 z 8000、面板 z 8010、卡片详情 z 8020、重置确认 z 8030、toast z 8300（fixed）；每个模态都是 `fixed; inset: 0`，内部自带独立 `.vg-scrim`（`rgba(2, 6, 5, 0.86)`）铺满视口。
- **点遮罩只关不穿透**：`handleClick` 先判断 `[data-scrim]`（或浮层外圈 `.vg-overlay-body` 空白），只关闭该模态栈最上面一层（确认 → 详情 → 面板 / 浮层）；点卡片自身空白、面板 padding 不关闭。弹层开着时所有落在 `.vg-layer` 之外的点击（含程序化 click）一律拦截。
- **滚动锁**：打开第一个模态时 `lockPage()` —— 记录 `scrollX / scrollY` 与 body 内联样式，body 设 `position: fixed; top: -scrollY; left/right: 0; width: 100%; overflow: hidden`，html 加 `.vg-modal-open`；`unlockPage()` 精确还原内联样式并 `scrollTo` 回原位。面板内容区 `.vg-panel-body` 与 `.vg-overlay-body` 自身 `overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y`，只滚卡片内部不传染页面。
- **背景隔离**：`lockPage()` 把 body 顶层其余节点全部设 `inert` + `aria-hidden="true"` + `pointer-events: none`，解锁时逐项还原；十连 / 单抽演出期间 HUD 的图鉴 / 商店 / 概率 / 战绩与抽卡按钮同样点不到。
- **无障碍与焦点**：卡片 `role="dialog" aria-modal="true" tabindex="-1"`；打开时焦点移入弹层，Tab / Shift+Tab 在弹层内循环，Esc 关最上层，关闭后焦点归还触发按钮；嵌套模态（详情 / 确认）解锁只在最后一个弹层关闭时发生。
- **假客服**：`pointerdown` 捕获阶段监听，点卡片之外关闭。
- **重置存档**：图鉴底部「重置存档」→ 二次确认弹层（再想想 / 确认重置 / × / Esc / 点遮罩只关确认层）→ `localStorage.removeItem('mod-void-gacha-v1')` + 默认状态写回、关闭全部弹层、HUD 归零、播 `reset` 下行扫频音效。

## 9. 性能与可访问性

- 背景离屏缓存（DPR 封顶 2），只在 resize 时重建；粒子与盒子有固定上限（盒子 26 / 粒子 160）。
- 页面隐藏、离开路由、减弱动效时停止 rAF；离场清理画布、ResizeObserver、监听器与 AudioContext。
- 按钮均有 `aria-label` / `aria-pressed`；Esc 关闭模态栈最上层，Tab 在弹层内循环。
- 动画只用 transform / opacity，不使用 `backdrop-filter`；`prefers-reduced-motion` 覆盖 `.vg-root` 与 `.vg-layer` 下全部节点，关闭翻牌、光柱、震屏与逐张翻。

## 10. 回归

`TEST_SHOTS_DIR=/tmp/void-gacha-shots node tests/void-gacha.test.mjs`（69 项）

覆盖：概率区间与累加、十连与硬保底、不可变性、重复转碎片、排序、存档清洗、图鉴进度、商店兑换与拒绝、称号装配、假客服门槛、单抽 / 十连 / 全部展开、面板四件套、战绩卡导出、音效开关、刷新恢复、UR 强制演出、390 / 375 / 360 / 320 竖屏与 844×390 横屏、减弱动效、离场清理、控制台零异常；以及模态基础规范 16 项：顶层挂载 z-index / 遮罩命中顶栏页脚侧边入口、滚动锁与 `top` 偏移、inert + aria-hidden、焦点移入、面板上滑动不穿透、面板内部滚动 `overscroll-behavior: contain`、点卡片空白不关、点遮罩关闭并还原滚动 / 焦点、卡片详情嵌套只关上层、Esc、Tab 循环、十连演出期间入口不可点、点遮罩收起并无残留、重置存档二次确认三态。
