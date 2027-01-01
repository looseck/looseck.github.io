# 赛博垃圾桶（`VOID_GACHA.EXE`）

第 10 款小游戏，路由 `#game/void-gacha`，强调色废料荧光绿 `#9BE564`，封面 `assets/covers/void-gacha.svg`。
纯本地抽卡模拟器：无网络请求、无充值、无广告、无外链，抽卡结果只存在本机。
2027-01-01 完成 **16-bit 像素美术重做**：整站像素皮肤（深黑绿像素网格 + CRT 扫描线 + 直角 2px 边框 + 4px 硬阴影 + 四角铆钉）、16×16 像素垃圾桶与 28 件像素垃圾图标、五档分级开桶动画与 8-bit 音效；核心逻辑与 `mod-void-gacha-v1` 存档结构不变。

## 1. 文件结构

| 文件 | 职责 |
| --- | --- |
| `modules/games/void-gacha-core.js` | 纯逻辑：卡池、概率（整数权重）、十连 / 80 抽保底、图鉴与碎片结算、商店、称号、存档清洗、假客服门槛 |
| `modules/games/void-gacha-art.js` | 16×16 像素矩阵 → `<svg viewBox="0 0 16 16" shape-rendering="crispEdges">`：28 张卡的 12×12 像素图标（补边成 16×16）、UI 图标、16×16 垃圾桶（闭眼 / 睁眼两套、默认 / 黄金两套色板）与 `binSVG` / `BIN_MARKUP`，零外部素材 |
| `modules/games/void-gacha-render.js` | Canvas 2D 低分辨率像素舞台：虚拟像素网格 + 整数缩放 + `imageSmoothingEnabled=false`，离屏像素背景（废品站墙板 / 管道 / 阀门 / 垃圾堆 / 纸箱 / 棋盘地板 / 危险线 / 电缆）、像素垃圾桶呼吸 / 打盹 Zzz / 信号灯 / 偶发睁眼抖身 / `idle·charge·open·shock` 状态机、像素光柱 / 火花 / 卡片盒 / 纸屑粒子（上限 90） |
| `modules/games/void-gacha-audio.js` | Web Audio 程序化 8-bit 音效：方波 / 锯齿（N 哐当 `clank` / R 叮 `ding` / SR 上升琶音 `sr` / SSR 号和弦 `ssr` / UR 故障低频 `ur`，以及翻牌 / 开盖 / 硬币 / 提示 / 重置） |
| `modules/games/void-gacha.js` | 挂载（加 `html.vg-pixel-skin`）、状态机、模态管理层（顶层挂载 / 滚动锁 / inert / 焦点循环）、像素 HUD、单抽 / 十连分级开桶演出（`introMarkup` / 跳过 / 加速 / 缩短为 5×2）、图鉴页签、商店、概率、战绩、战绩卡 PNG 导出、重置存档二次确认、离场清理 |
| `modules/games/void-gacha.css` | 全站 16-bit 像素皮肤（含顶栏 LOOSECK / GAME_10 选择器 / 共享下拉 / 全部弹窗与遮罩 / 五档开桶动画关键帧 / 手机 320·360·375·390 与横屏 / 减弱动效降级） |
| `tests/void-gacha.test.mjs` | 71 项回归（纯逻辑 + 真实交互 + 模态基础规范 + 像素图标 / 皮肤校验 + 手机 / 横屏布局） |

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

卡面全部改为 16×16 像素块拼出的独立造型（SVG `viewBox="0 0 16 16" shape-rendering="crispEdges"`，横排同色像素合并为 `<rect>`），未解锁图鉴用像素问号剪影 + 虚线框；卡池、图鉴、商店、单抽、十连、详情统一复用同一套图标。

## 4. 抽卡演出（v2.0 像素分级）

1. 单抽 / 十连先在 `document.body` 顶层浮层里播全屏像素暗幕开桶演出（`.vg-intro`，固定铺满 z 8200），按本次最高稀有度分级：
   - N：桶盖弹开 + 灰像素烟 + 卡片滑出，0.8s；
   - R：青色扫描线 + 青色火花，1.2s；
   - SR：桶震动 + 紫色像素光柱 + 星形粒子 + 卡片翻转，2.2s；
   - SSR：金色光柱爆开 + 白闪 + 6px 震屏 + 金色纸屑雨 + SSR 像素印章，3.5s；
   - UR：0.3s 黑屏 → RGB 故障撕裂 / 反色 → 虚空漩涡吸桶 → 故障边框卡降临，4.5s。
2. 右下角像素「跳过 ▶▶」可随时结束演出；`prefers-reduced-motion` 直接出结果。
3. 十连只播一次最高稀有度总开桶，然后 10 张卡按稀有度从高到低依次快速翻出（间隔 N 95ms / R 115ms / SR 180ms / SSR 320ms / UR 440ms），底部 10 格结果条同步累积；期间按钮为「全部展开」，点一下跳过剩余翻牌直接铺 5×2 网格与 NEW / 碎片 / 最高稀有度统计。
4. 网格按 UR → SSR → SR → R → N 排序、同档保持抽序；点任意卡打开大卡详情（不重复发奖）。
5. 分级音效走 Web Audio 8-bit 合成，受顶栏「音乐」按钮静音控制；震动按稀有度触发并受设置开关控制。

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

- **层级**：抽卡浮层 z 8000、面板 z 8010、卡片详情 z 8020、重置确认 z 8030、开桶演出 `.vg-intro` z 8200、toast z 8300（fixed）；每个模态都是 `fixed; inset: 0`，内部自带独立像素 dither `.vg-scrim` 铺满视口；面板 / 详情 / 确认卡片宽 `min(…, calc(100% - 32px))`，保证 390 / 320 窄屏两侧留出 ≥16px 可点遮罩（避开 Chrome 触摸目标吸附）。
- **点遮罩只关不穿透**：`handleClick` 先判断 `[data-scrim]`（或浮层外圈 `.vg-overlay-body` 空白），只关闭该模态栈最上面一层（确认 → 详情 → 面板 / 浮层）；点卡片自身空白、面板 padding 不关闭。弹层开着时所有落在 `.vg-layer` 之外的点击（含程序化 click）一律拦截。
- **滚动锁**：打开第一个模态时 `lockPage()` —— 记录 `scrollX / scrollY` 与 body 内联样式，body 设 `position: fixed; top: -scrollY; left/right: 0; width: 100%; overflow: hidden`，html 加 `.vg-modal-open`；`unlockPage()` 精确还原内联样式并 `scrollTo` 回原位。面板内容区 `.vg-panel-body` 与 `.vg-overlay-body` 自身 `overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y`，只滚卡片内部不传染页面。
- **背景隔离**：`lockPage()` 把 body 顶层其余节点全部设 `inert` + `aria-hidden="true"` + `pointer-events: none`，解锁时逐项还原；十连 / 单抽演出期间 HUD 的图鉴 / 商店 / 概率 / 战绩与抽卡按钮同样点不到。
- **无障碍与焦点**：卡片 `role="dialog" aria-modal="true" tabindex="-1"`；打开时焦点移入弹层，Tab / Shift+Tab 在弹层内循环，Esc 关最上层，关闭后焦点归还触发按钮；嵌套模态（详情 / 确认）解锁只在最后一个弹层关闭时发生。
- **假客服**：`pointerdown` 捕获阶段监听，点卡片之外关闭。
- **重置存档**：图鉴底部「重置存档」→ 二次确认弹层（再想想 / 确认重置 / × / Esc / 点遮罩只关确认层）→ `localStorage.removeItem('mod-void-gacha-v1')` + 默认状态写回、关闭全部弹层、HUD 归零、播 `reset` 下行扫频音效。

## 9. 性能与可访问性

- 像素舞台用低分辨率离屏背景（虚拟网格 16:9 左右、整数缩放、关闭平滑），只在 resize 时重建；粒子上限：火花 90、盒子 40、光柱少量、纸屑与火花共享上限。
- 16-bit 像素皮肤只在挂载时给 `<html>` 加 `vg-pixel-skin` 类，离场移除；顶栏 / GAME_10 / 共享下拉通过该类下的 CSS 覆写像素化，不改站点壳结构。
- 页面隐藏、离开路由、减弱动效时停止 rAF；离场清理画布、ResizeObserver、监听器与 AudioContext。
- 按钮均有 `aria-label` / `aria-pressed`；Esc 关闭模态栈最上层，Tab 在弹层内循环。
- 动画只用 transform / opacity，不使用 `backdrop-filter`；`prefers-reduced-motion` 覆盖 `.vg-root` 与 `.vg-layer` 下全部节点，关闭翻牌、光柱、震屏与逐张翻。

## 10. 回归

`TEST_SHOTS_DIR=/tmp/void-gacha-shots node tests/void-gacha.test.mjs`（71 项）

覆盖：概率区间与累加、十连与硬保底、不可变性、重复转碎片、排序、存档清洗、图鉴进度、商店兑换与拒绝、称号装配、假客服门槛、单抽分级演出（含跳过键）与翻牌、十连总开桶 → 逐张翻开 → 全部展开、面板四件套、战绩卡导出、音效开关、刷新恢复、UR 强制演出、390 / 375 / 360 / 320 竖屏与 844×390 横屏、减弱动效、离场清理（含 `vg-pixel-skin` 类移除）、控制台零异常；新增像素皮肤 / 28 个 16×16 `crispEdges` 图标 / 六页签 / 分段进度条断言；以及模态基础规范 16 项：顶层挂载 z-index / 遮罩命中顶栏页脚侧边入口、滚动锁与 `top` 偏移、inert + aria-hidden、焦点移入、面板上滑动不穿透、面板内部滚动 `overscroll-behavior: contain`、点卡片空白不关、点遮罩关闭并还原滚动 / 焦点、卡片详情嵌套只关上层、Esc、Tab 循环、十连演出期间入口不可点、点遮罩收起并无残留、重置存档二次确认三态。
