# LOOSECK 开发规范（AGENTS.md）

修改本站前必须完整阅读本文件（含第 0 节）、`README.md` / `docs/` 对应章节与所改文件顶部注释；如与代码冲突，先停下确认，并在同次改动里修正文档。

> **红线速查**
> - 原生栈，无打包器 / 框架 / CDN / 在线字体 / 新运行时依赖；不新增 `backdrop-filter`、常驻 rAF、大范围模糊或呼吸阴影。
> - 密钥、Cookie、Token、表号、抓取地址不进仓库 / 前端 / 文档 / 提交信息；模型 API Key 只放服务端。
> - 不手改 `data.json` / `gallery-data.js`，不移动 `data.json`，不拆散 `data.js`；不往根目录加功能脚本 / 样式；文件移动单独 `refactor:` 提交。
> - 桌面端是基线，手机改动不得改桌面；验 1280 / 390 / 320 / 844×390 且无横向溢出；立绘馆保持平移无边界、手机左右箭头单指短按、双击 100%↔200%、主要触控 ≥44px（桌面紧凑基线不强制）。
> - 新功能未验证不报完成；新功能 / 结构变更 / 大范围 CSS 先给方案并等确认（用户明确下令除外）；收工更新第 0 节快照。
> - 新功能 / 新元素先按 [`docs/motion.md`](docs/motion.md) 的《新功能动效清单》确定哪些元素要有动画、用哪档时长与曲线、怎么降级；交互过渡统一 `--motion-*` / `--ease-*`，JS 补间用 `shared/motion.js`，同类元素保持同一套动画。

## 0. 当前交接快照（开工前先读，完成后更新）

- 更新日期：2026-12-30
- 当前阶段：核心功能、移动端适配与回归体系稳定；在糖豆玩具枪 v6.2 与全站简介精简之后，新增独立工具「电子木鱼 / 功德舱（`#tool/cyber-muyu`）」，小工具舱保留 6 件并给哈希校验 / 文本对比补齐共享滑块动效，乱数游艺厅扩充到 13 台（新增赛博夸夸 / 吐槽机、打工人能量换算器、今天你是什么电子垃圾、抽象词条生成器）；专项回归与桌面 / 手机截图验收已完成，本地待用户验收并明确「推送」后再提交。
- 快照核对：开工对照 `git status`、`git log -5` 与实际代码，不一致以仓库和用户最新指令为准并修正；不按日期机械过期，明显对不上标「待核对」；收工更新本快照，历史移入 [`docs/handoff.md`](docs/handoff.md)。
- 最近完成（最多保留 5 条，每条 ≤100 字，详细见对应 docs / handoff）：
- 木鱼与游艺厅（12-30）：新增独立电子木鱼（`cyber-muyu`）与 4 台整活机台（夸夸吐槽 / 能量换算 / 电子垃圾身份 / 抽象词条），游艺厅 13 台、工具箱 6 件；哈希校验 / 文本对比 / 赛博名片补齐共享滑块；`fun-tools` 21 项、`mini-bay` 40 项、`random-arcade` 55 项全过，详见 `docs/cyber-muyu.md` / `docs/random-arcade.md`。
  - 糖豆玩具枪（12-30 v6.2）：横屏摇杆/按钮内缩安全区并禁触控手势、放大兼容模式 CSS 旋转兜底、全站游戏与工具简介精简；`tests/toybox-blaster.test.mjs` 118 项全过，详见 `docs/games.md`。
  - 猫令如山（12-30）：第七款游戏 `#game/cat-command`，软糖 Q 版厨房守夜，9 夜关卡、七种指令、猫鼠状态机、Web Audio 合成音效（含真实哈气）、Canvas 2D 动画、桌面双栏与手机一屏；已完成第二轮六点修复（层级、出洞提醒、鼠洞气泡、降速 / 时限 +10s / 前摇与扑击锁定、头顶紧张条）；`tests/cat-command.test.mjs` 32 项全过，详见 `docs/games.md`。
  - 霓虹数独（12-30）：第 4 位游戏 `#game/sudoku`，经典 / 对角线双模式、四档难度、唯一解生成、笔记 / 撤销 / 3 次提示 / 暂停、最佳纪录、手机竖屏一屏与桌面双栏；`tests/sudoku.test.mjs` 38 项全过，详见 `docs/games.md`。
  - 详情自动定位（12-29）：`app.js` 手机紧凑视口进入任意工具 / 游戏后把模块根元素或 `data-detail-scroll-target` 对齐吸顶导航 +4px，桌面不滚；`tests/detail-auto-scroll.test.mjs` 28 项全过（覆盖全部 8 款游戏与 6 件工具），详见 `docs/site-experience.md`。
- 下一步建议（候选，动手前先说明方案并等确认）：1. 木鱼与游艺厅新工具本地验收，按反馈调优后等用户明确「推送」再提交；2. 可选后续：更多机台模板与卡片导出样式；3. 番茄钟暂缓，扫雷此前被跳过，测速工具已搁置。
- 环境与脚本：云主机仓库 `/home/user/.doubao/agent_mode/workspace/site-review`，线上 `https://looseck.github.io/`；Windows 本地仓库 `C:\Users\xgckx\Documents\deepseek\my-website`，同步用 `git pull --rebase origin main`。回归 `node tests/run-all.mjs`（37 套，含 `fun-tools` 21 项、`random-arcade` 55 项、`mini-bay` 40 项、`code-forge` 36 项、`toybox-blaster` 118 项、`mobile-regression` 67 项、`cat-command` 32 项、`detail-auto-scroll` 28 项、`home-cards` 7 项、`sudoku` 38 项、`portal-view` 28 项等，Node 22+ + Chromium，可加 `--site` / `--chrome`），覆盖见 [`tests/README.md`](tests/README.md)；当前无头环境基线有环境相关失败（`gallery-stage-nav` 2 项触摸短按、`title-entry` 多项采样，均已在干净 HEAD 复现）；本轮已跑 `fun-tools` / `mini-bay` / `random-arcade` 全过，全量 `run-all` 尚未重跑（既有无头基线失败仍在）。
- 已知注意点（细节见 docs）：吴一把为纯规则 + DOM 控制器（顶部导出 `createBattleState / resolveRound / castPlayerUlt / executeEnemyUlt / computeResult` 等），模块根按钮重置用 `:where(button)` 避免覆盖类按钮样式，战斗结果对象必须带 `hits: []`，对局阶段支持 `isInProgress / suspend / resume`（切游戏 / 模式确认暂停倒计时），记录与模式分别存 `mod-wuyiba-records-v1 / mode-v1 / cat-v1 / muted-v1`，详见 `games.md`；小工具舱新增工具只改 `data.js` 的 `MINI_BAY_TOOLS`（标题 / 别名 / 标签 / 简介等唯一元数据）与 `mini-bay.js` 的 `MINI_TOOL_ASSETS` + `mini-bay/<id>.js|css`（自动获得筛选 / 命令面板搜索 / `#tool/mini-bay/<id>` 深链 / 浮窗 / 抽屉 / 按需加载，不改命令面板与路由），当前顺序 weather / text-cleaner / whale-talk / code-forge / hash-check / text-diff（码图生成器纯编码核心 `mini-bay/code-forge-core.js`，QR Model 2 V1–40 + 5 种条形码 + Wi-Fi / vCard，中心大肥鱼为 Canvas / SVG 共用路径的方形反色矢量徽章（`mini-bay/code-forge-whale.js` 提供 `deepseek.svg` 单路径），方块取二维码前景色、鲸鱼反色取背景色，尺寸 12 / 16 / 20%，开启自动锁定 H 容错，`__codeForge.snapshot()` 只读钩子，输入不落 localStorage；哈希校验 `hash-check` 用 Web Crypto 计算文本 / 文件 SHA-256 并支持期望值比对，文本对比器 `text-diff` 用 LCS 输出逐行 / 逐词差异与忽略大小写 / 空白选项，二者均不保存正文、不联网），乱数游艺厅新增机台同理只改 `data.js` 的 `RNG_TOOLS`（唯一元数据源）、`rng-arcade.js` 的 `RNG_TOOL_ASSETS` 与 `rng-arcade/<id>.js|css`（自动获得分类筛选 / 命令面板搜索 / `#tool/rng-arcade/<id>` 深链，分类支持 `food` / `decision` / `luck` / `create`（整活），当前 13 台含 `scratch-card` 电子刮刮乐、`card-forge` 赛博名片、`praise-roast` 夸夸吐槽机、`energy-convert` 能量换算器（900×1200 梗图）、`e-waste-id` 电子垃圾身份（每日一次重抽、三卡面 900×1200）、`buzzword` 抽象词条生成器（16:9 CSS 假封面、无 Canvas），见 `random-arcade.md`；独立电子木鱼 `cyber-muyu`（`modules/tools/cyber-muyu.js|css`，`mod-cyber-muyu-v1` 按本地日期存功德 / 最高连击 / 皮肤 / 音效，每 10 下自动求签、摸鱼模式隐藏数字仍累计）见 `cyber-muyu.md`），音效统一走 `rng-arcade/sfx.js`（纯 Web Audio 实时合成、零音频资源、`mount(host, { close, sfx })` 传入、静音键 `mod-rng-sound-v1` 默认开启、减弱动效只播结果音、离开 `destroy()` 关闭 AudioContext），天气请求统一走 `shared/weather.js`（按访客 IP 自动定位、定位失败回退杭州、按位置缓存），鲸语鲸言解码只读密文首尾词表（`mini-bay.md`）；立绘长名内层省略、角色中文 3D 标题按属性色、弹窗内层滚动、共享滑块见 `gallery.md` / `typography.md` / `development.md`；贪吃蛇手机竖屏一屏要诀与小米17 视口见 `games.md`；吴一把手机竖屏为自然文档流（选猫页整页滚动、猫卡 144 / 180px，对局舞台 `clamp(460px, calc(100dvh - 118px), 718px)` 整页兜底；入口自动定位由通用详情机制负责，模块自身 `alignCabinet()` 仅矮横屏对局对齐），见 `games.md`；手机端详情自动定位统一在 `app.js` 的 `scheduleDetailAutoScroll / alignDetailTarget`（紧凑媒体 `(max-width: 900px), (max-height: 520px)`，双 rAF + 80ms 补校准，按 `offsetTop` 累加避开路由入场 transform，模块可用 `data-detail-scroll-target` 指定主交互区，rng 舞台已标记；桌面不自动滚动；`garden.js alignRoot` 同步改用 offsetTop）见 `site-experience.md`；空当接龙手机一屏要点（挂载自动对齐吸顶导航 +4、短竖屏四按钮一行、320 收窄牌高、矮横屏左右并排、模式栏今日牌局胶囊与激活态）与每日同牌未接求解器见 `games.md`；神经反应实验室（`REFLEX_LAB.EXE`，`mod-reflex-lab-records-v1` 保存项目 / 子模式 / 音效 / 最佳纪录；GO 纯视觉静音、抢跑重测、错点 +1s；`cleanup.isInProgress/suspend/resume` 接入切游戏确认；手机端 390×844 曾要求板宽 ≥44px；横屏 844×390 用 display:contents 两列一屏并隐藏侧栏记录卡）见 `games.md`；游戏详情切换条隐藏标签内编号与「当前」占位、仅保留游戏名，8 款在 1280 桌面与 844×390 横屏均完整放下不横滑（`GAME_SWITCH_WIDE_LIMIT = 8`），≤900px 同时隐藏装饰 eyebrow，≤640px 再自动收共享下拉；糖豆玩具枪（`TOYBOX_BLASTER.EXE`，`modules/games/toybox-blaster-core.js|sprites.js|audio.js|render.js|js|css`，纯 Canvas 2D 368×207 / 24 色板 / 零外部资源；v6 含手机端全屏弹窗修复：portal 挂在 rootEl 内随全屏元素一起显示、弹窗打开时 `.site-main` 提到页头页脚之上、横屏抽卡三卡一行紧凑/竖屏单列卡片区滚动且重抽常驻、全屏退出尝试释放方向锁；横屏摇杆左右/底部内缩（约 30px + safe-area）、按钮列内缩至 130px 并 54px 宽、根节点禁 touch-action/overscroll/选择，暂停设置新增「放大兼容模式」改 CSS 旋转铺满不请求系统全屏，避开安卓/MIUI 全屏亮度音量手势；8 枪、49 卡（25 基础含 7 张元素与配套卡 + 24 专属 24% 最多 1 张，每第 5 次保底、每局 1 次重抽）、元素内置 CD（毒 0.5s / 雷 0.35s / 冰 0.12s / 火 0.15s / 火锁 1.8s / 冻结结束免冻 1.5s Boss 2.0s / 反应 0.5s）与爆燃·脆化感电·融化反应、5 羁绊 + 枪械觉醒、7 张天使/恶魔卡（恶魔有属性代价）、4 大招（右键 / 手机按钮释放，能量 3/10/20，冷却不回能）、8 种 Boss 词缀（20 波起 0~2 个）、18 种普通怪 + 小布丁、普通弹不穿障碍仅薄荷激光穿、幽灵糖只让主角穿障碍免疫地形、泡泡蟹泡泡挡普通弹不挡激光、刺刺球反弹普通弹、清场传送门自动拾取并清残留子弹 / 伤害数字、固定怪不击退、图鉴 7 页签（56 卡条目 / 8 枪 / 4 大招 / 5 羁绊 / 7 元素 / 19 敌 / 14 Boss）存 `mod-toybox-blaster-codex-v1`、纪录设置存 `mod-toybox-blaster-records-v1`；泡泡糖直击 + 35% 范围爆炸并兼容穿透/反射；Boss 血条舞台内 absolute 浮层不改变页面高度；手机竖屏 100vw 满宽（380 无横溢）、横屏沉浸全屏舞台约 494×281 并隐藏站点顶栏、触屏「横屏放大」请求全屏/横屏锁定、震动 100/50/关、低血量红光、低帧率粒子减半；`tests/toybox-blaster.test.mjs` 118 项、QA 截图零异常）；猫令如山（`CAT_COMMAND.EXE`，`mod-cat-command-records-v1` 存音效 / 解锁 / 各夜最佳星数；9 夜关卡、七种指令、猫鼠状态机、人类/猫/鼠全动作音效走 `modules/games/cat-command-audio.js` 纯 Web Audio 实时合成含真实哈气，画面走 `cat-command-render.js` Canvas 2D；延迟音效用 `scheduleVoice` 且新动作先 `cancelVoiceTimers` 防串音；`mount` 挂 `isInProgress / suspend / resume / getState`，`root.__catCommand.snapshot()` 测试只读钩子；`stalk` 会扑呆住老鼠及非大鼠的 `startle` 前摇，起跳锁定必中，`ambush` 才扑近身；每只老鼠头顶常驻 `紧张 N%` 仪表条与状态标签，道具→猫→老鼠固定层级绘制，详见 `games.md`）；霓虹数独（`SUDOKU.EXE`，`mod-sudoku-records-v1` 存最佳纪录与音效、`mod-sudoku-state-v1` 存未完成进度，`mount` 挂 `isInProgress / suspend / resume / getState`，模式 / 难度 / 新局有进度先确认，离开保存、重进恢复非通关存档，见 `games.md`）；推送后 `?x=时间戳` 校验并等缓存，提交前 `git pull --rebase origin main`（远端有 `data.json` 自动提交）；`style.css` 暂不拆，外站 CDN 偶发 503 / 帧采样波动先确认环境；微光花园（`GLOW_GARDEN.EXE`，`modules/tools/garden.js|css`，无 Three.js / 无第三方库，背景与每朵花离屏 Canvas 缓存、rAF 仅在活动时运行，`root.__garden.snapshot()` 为专项测试只读钩子，手势 350ms 双击三连种 / 600ms 长按蓄力（原地松手慢长至 90% 盛开、拖动松手保留高度直接盛开，松手前不提前绽放），种花后舞台下方提示 2400ms，减弱动效跳过风摆粒子直接落终态）见 `docs/garden.md`；另在 `C:\Users\xgckx\Documents\DouBao\2026-12-29_微光花园\threejs-preview\` 有独立 Three.js r149 对比原型（不入仓库，仅供验收参考）；静态渐变背景（只换背景，文字 / 卡片 / 毛玻璃 / 动画原样）、减弱动效默认与手动优先见 `site-experience.md`，`gallery-stage-nav` 触摸短按与 `title-entry` 采样在当前无头环境有基线已复现失败；全站交互动效统一按 `docs/motion.md` 与 `--motion-*` / `--ease-*` / `shared/motion.js` 执行。

## 1. 项目底线

- 原生 HTML + CSS + ES Modules，部署 GitHub Pages，必须经 HTTP 静态服务器运行，不能直接双击 `index.html`；仅 `vendor/` 的 Spine 3.8、mp4-muxer 例外。
- 蓝黑赛博霓虹 + 仿玻璃卡片；五套主题各自带深色底调、环境光、导航玻璃与流动背景调色，不改变布局；模块固有语义色不套主题色。
- 用户说「只整理、不改效果」时，验收标准是**前后计算样式与布局零差异**，不是「看起来差不多」。

## 2. 改动前流程

1. 读第 0 节 + `README.md` / `docs/` 对应章节 + 相关文件顶部注释。
2. `git status`、`git log -5`；跨设备先 `git pull --rebase origin main`，不覆盖另一台设备已推送的提交。
3. 说明现状、方案、影响文件、风险与验证方式；涉及**新功能、结构变更、大范围 CSS** 先经用户确认（明确下令除外）；新功能在方案阶段同时列出[动效清单](docs/motion.md)（页面、卡片、按钮、输入、弹层、列表、状态与降级），确认后再写代码。
4. 明确本次不改什么（桌面端、其他模块、`data.json`、助手 FAQ 等）。
5. 完成后按第 8 节验证、更新第 0 节快照，再按第 9 节提交发布。

## 3. 目录与文件归属

完整文件树见 [`docs/development.md`](docs/development.md)；本节只列归属：

- 根目录只放站点入口、全局壳与入口文档；新功能放 `modules/<domain>/`。`shared/` 只放至少两个模块复用的工具 / 行为，全局初始化由 `app.js` 的 `init()` 调用。
- 新路由模块统一 `modules/{games|tools}/{id}.js|css`；复合模块（`gallery`）单独归类；小工具子工具放 `modules/tools/mini-bay/`。
- `data.js` 是卡片与统计唯一事实源（不拆散）；`data.json` 是电费云函数输出，留根目录；`gallery-data.js` 自动生成，不手改单条。
- 资源按类型归位 `assets/{covers,gallery/covers,fatfish,icons}/`、`vendor/`；`preview/` 不入库；完整树见 `docs/development.md`。
- 移文件要更新全部引用 / `index.html` / 动态 import / 文档 / 测试，并单独 `refactor:` 提交。

## 4. 新增游戏 / 工具模块清单

1. `data.js` 的 `GAMES` / `TOOLS` 增加对象（字段见 `docs/development.md`，`id` 为 kebab-case）。
2. `app.js` 的 `GAME_MODULES` / `TOOL_MODULES` 加动态 `import()`，`MODULE_STYLES` 登记 CSS；模块 JS/CSS 只在进详情时加载，不写进 `index.html`。
3. 新建 `modules/{games|tools}/{id}.js`：导出 `id` / `title` / `status` / `mount(container)`；`mount` 必须返回 cleanup，释放监听、Observer、定时器、动画帧与请求（`AbortController`），切页后不再改 DOM 或跑循环。
4. CSS 用 `.mod-{module}-*` 前缀，不写裸全局选择器、不覆盖全局变量，补减弱动效；静态渐变背景只作用于全局背景层与预览，模块不要响应 `data-contrast="high"` 改表面；持久化用 `shared/storage.js`，key 为 `mod-{id}-...` 带版本号；封面放 `assets/covers/{id}.webp|svg`（16:9，懒加载 + 明确尺寸）。
5. 同步助手 `ALIASES` / `DETAILS` /「最近更新」、README、建造日志、对应 docs 与测试。
6. 例外：小工具舱新增工具只改 `data.js` 的 `MINI_BAY_TOOLS` 与 `mini-bay.js` 的 `MINI_TOOL_ASSETS` + `mini-bay/<id>.js|css`（自动继承命令面板搜索与 `#tool/mini-bay/<id>` 深链）；不要绕开元数据直接加卡片或改命令面板 / 路由（`docs/mini-bay.md`），共享天气由 `shared/weather.js` 统一提供；立绘馆由 `GALLERY_MODULE` 单独注册。

## 5. CSS 与响应式规范

- CSS 顺序：**基础布局 → 组件状态 → 响应式 → 触控 / 交互 → 无障碍**；响应式区写断点地图与级联说明，同断点合并但不随意重排级联，媒体查询与 JS `matchMedia` 成对同步。断点见 `style.css` 文件头与 `docs/development.md`（常用 960 / 760 / 720 / 680 / 640 / 600 与横屏高度 520），不重复造值。
- 手机输入框保持 `16px`；底部弹层 / 抽屉用 `env(safe-area-inset-*)`；常用触控目标 ≥44px（既有紧凑约定按模块现状）；不新增大块固定浮层遮挡棋盘或立绘舞台。
- 新组件必须补 `@media (prefers-reduced-motion: reduce)`；不要写 `html[data-contrast="high"]` 模块样式（该钩子只负责全局背景层：隐藏流动背景、换静态渐变壁纸，文字 / 卡片 / 毛玻璃 / 动画 / 字号行高一律不改）；无障碍覆盖放文件末尾。
- 交互过渡统一引用 `style.css` 的 `--motion-press / fast / standard / emphasis / indicator` 与 `--ease-fast / standard / emphasis` 令牌，JS 补间用 `shared/motion.js` 的 `MOTION` 常量；不要随手写散值，例外与新档位先更新 [`docs/motion.md`](docs/motion.md)。
- 禁止新增 `backdrop-filter`、常驻 rAF、大面积模糊、持续呼吸 `box-shadow`、无必要 `!important`（仅全局背景层隐藏流动背景的覆盖除外）；动画只用 `transform` / `opacity`，页面不可见 / 切路由 / 离屏时暂停或停止。
- 模块样式前缀隔离，不为单个模块改全局类或变量；纯整理必须做前后计算样式对比。

## 6. JavaScript 规范

- 原生 ES Modules + 相对路径，不引入打包器、路径别名或 npm 依赖；`app.js` 只保留路由、模块注册表、共享卡片 / 详情壳与全局初始化，新业务不放进去。
- 路由模块 `mount(container[, context])` 必须返回 cleanup；`history.pushState` 后派发 `app:routechange`。
- 不可信文本用 `textContent` 或 `shared/dom.js` 的 `escapeHTML`；助手只跳白名单 hash；存储走 `shared/storage.js`。
- 大资源按需加载（立绘数据 / Spine / 视频导出 / 命令面板索引 / 模块 CSS 与 JS 不进首屏），不新增同步阻塞脚本。
- 不新增前端 API Key；大肥鱼保持本地 FAQ，接模型须走服务端代理、限流与预算封顶；不可见 / 切页 / 卸载时清理定时器、rAF、监听与请求。

## 7. 数据与外部契约

- `data.js`：`GAMES` / `TOOLS` 是卡片唯一事实源；改完核对 `app.js`、命令面板、基地终端、助手、README 与关于页统计。
- `data.json`：公开静态文件，仅保存 `[{time, balance}]`，由腾讯云函数定时追加并提交，**不要手动编辑**；提交前先 `git pull --rebase origin main`。
- `gallery-data.js` 不手改，来源更新后走生成流程。
- 密钥、账号、表号、Cookie、抓取 URL、Token 只存在腾讯云函数环境变量或私有配置；公开文档举例用 `https://example.com/...`。
- GitHub Token 最小权限；云函数只开定时触发器、不开无鉴权公网 HTTP；日志脱敏。敏感信息若进过提交，仅改当前文件不够，要评估 Git 历史。

## 8. 验证与验收（每次改动都要做）

- 起静态服务器检查 1280 / 390 / 320 / 844×390：无横向溢出、控制台异常与失败资源（外链 CDN 失败先确认环境）；触摸 / 键盘、返回前进、快速路由切换正常；改外观测 5 套主题 + 三档字号 + 静态渐变背景（只换背景、壁纸预览条随主题一致、减弱动效默认），改动画测 `prefers-reduced-motion` 与 `node tests/motion.test.mjs`（动效令牌 / 关键声明引用）。
- **手势与弹层**：立绘馆双指 / 拖动不翻页，手机左右箭头仅单指短按（≤10px、≤600ms），首尾禁用；双击 100%↔200%，放大后单指平移无边界、超出舞台裁切；弹层锁背景滚动、关闭归还焦点；输入框不被键盘遮挡。详见 `docs/development.md`。
- **纯整理 / 移文件**：保留整理前副本，对目标元素计算样式 + 位置前后 diff 要求 0 差异（或证明只来自新需求）并跑回归；脚本过时 / 基线失败先确认是旧断言，在汇报里说明。
- **功能改动**：覆盖正常 / 边界 / 手势 / 键盘 / 焦点 / 滚动锁 / 存储降级；新模块进入离开后无残留监听与定时器；运行 `node tests/run-all.mjs` 或单个脚本（`tests/README.md`）；提交前 `git diff --check`，不混入无关格式化或文档重写。

## 9. 文档、提交与发布

- 用户可见改动同步更新 `README.md` / `docs/` 与文件结构、`index.html` 建造日志、助手 FAQ / 更新文案；改游戏 / 工具数量时检查命令面板、基地终端与助手统计。
- **建造日志短摘要**：每条 1–2 句、≤70 字，只写「改了什么 + 体验变化」，不写测试数 / 选择器 / 路径；默认只展示最近 8 条，更早条目带 `hidden` 由 `#build-log-more` 展开 / 收起，新增时同步按钮初始条数。
- 提交前缀 `feat:` / `fix:` / `refactor:` / `style:` / `docs:` / `chore:`；一次只做一件事，结构整理不混功能。发布流程：`git status` → `git diff --check` → `git add` → `git commit` → `git pull --rebase origin main` → `git push origin main` → 等 Pages 构建约 30–60 秒后用 `?x=时间戳` 的 `curl` 校验关键文件。
- Pages 缓存约 10 分钟，手机可能读到旧 CSS/JS；提醒清缓存 / 无痕或等约 2 分钟，不要误判没提交；推送后提醒 Windows 本地仓库 `git pull --rebase origin main`。
- `README.md` 只留概览与索引，功能细节在 `docs/*.md`；快照更新规则见第 0 节。

## 10. 后续结构改进路线

- 暂缓：`style.css` 按 Section 拆文件（会改变级联顺序与请求数，需先有全站视觉回归与合并方案）；当前明确不拆。
- 低风险：清理工作区过时旧脚本；新增模块同步向 `tests/` 补回归，不把关键回归留在个人工作区。
- 明确不做：大爆炸式目录重写、移动 `data.json`、拆散 `GAMES` / `TOOLS`；引入打包器 / 框架 / CSS 预处理器 / 全局补丁 CSS；改路径不更新引用与文档；同一提交混入整理 + 功能 + 改版。历史归档见 [`docs/handoff.md`](docs/handoff.md)。
