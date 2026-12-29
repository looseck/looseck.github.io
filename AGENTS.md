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
- 当前阶段：核心功能、移动端适配与回归体系稳定；第 6 款游戏「霓虹数独（SUDOKU.EXE）」已完成本地实现与专项回归，连同此前「微光花园」「乱数游艺厅」「神经反应实验室」等改动待用户确认后提交推送。
- 快照核对：开工对照 `git status`、`git log -5` 与实际代码，不一致以仓库和用户最新指令为准并修正；不按日期机械过期，明显对不上标「待核对」；收工更新本快照，历史移入 [`docs/handoff.md`](docs/handoff.md)。
- 最近完成（最多保留 5 条，每条 ≤100 字，详细见对应 docs / handoff）：
  - 霓虹数独（12-30）：第六款游戏 `#game/sudoku`，经典 / 对角线数独双模式、四档难度、唯一解生成、笔记 / 撤销 / 3 次提示 / 暂停、每模式每难度最佳纪录、手机竖屏一屏与桌面双栏；`tests/sudoku.test.mjs` 38 项全过，详见 `docs/games.md`。
  - 详情自动定位（12-29）：`app.js` 手机紧凑视口进入任意工具 / 游戏（大厅卡片、游戏下拉切换、深链）后把模块根元素或 `data-detail-scroll-target`（乱数游艺厅舞台）对齐吸顶导航 +4px，桌面不滚；`tests/detail-auto-scroll.test.mjs` 22 项全过，详见 `docs/site-experience.md`。
  - 微光花园（12-29）：工具箱第 5 项 `#tool/garden`，Canvas 2D 轻量互动种花（点击种花、按住上下调高 / 左右弯曲、松手生长开放、双击三连种、长按超级绽放、清空），静态背景与每朵花离屏缓存、无第三方库，手机竖屏 / 横屏一屏适配与减弱动效；花茎弯曲上限 20°、种植区限下方土地、最大高度 62%、种花后舞台下方淡入「一束微光正悄悄醒来」、长按原地松手慢长盛开 / 长按拖动松手即盛开，`tests/garden.test.mjs` 46 项全过，详见 `docs/garden.md`。
  - 神经反应实验室（12-29）：第五款游戏 `#game/reflex-lab`，5 轮反应测试 + 5×5 舒尔特经典 / 异变，独立纪录、轻提示音 / 静音、暂停确认与手机端竖屏 / 横屏一屏适配；`tests/reflex-lab.test.mjs` 60 项全过，详见 `docs/games.md`。
  - 乱数游艺厅（12-29）：工具箱平级随机合集 `#tool/rng-arcade`，7 台纯本地机台（吃什么 / 转盘 / 运势 / 骰子 / 机选 / 抽签 / 黑暗料理），机台墙 + 舞台单开与分类筛选，Web Audio 实时合成音效 + 全局静音，`tests/random-arcade.test.mjs` 40 项全过（含入台自动下拉、转盘长标签、切换滑块与音效），详见 `docs/random-arcade.md`。
- 下一步建议（候选，动手前先说明方案并等确认）：1. 霓虹数独已完成本地验证，待用户验收确认后提交推送；2. 神经反应实验室 / 吴一把体验打磨（手感、音效或更多模式，视用户反馈）；3. 番茄钟暂缓，扫雷此前被跳过，测速工具已搁置。
- 环境与脚本：云主机仓库 `/home/user/.doubao/agent_mode/workspace/site-review`，线上 `https://looseck.github.io/`；Windows 本地仓库 `C:\Users\xgckx\Documents\deepseek\my-website`，同步用 `git pull --rebase origin main`。回归 `node tests/run-all.mjs`（34 套，含 `code-forge` 36 项、`detail-auto-scroll` 22 项、`home-cards` 7 项、`sudoku` 38 项、`portal-view` 28 项等，Node 22+ + Chromium，可加 `--site` / `--chrome`），覆盖见 [`tests/README.md`](tests/README.md)；当前无头环境基线有环境相关失败（`gallery-stage-nav` 2 项触摸短按、`title-entry` 多项采样，均已在干净 HEAD 复现）；本轮已同步 6 款游戏口径（portal-view 28 项、home-cards 7 项、reflex-lab 60 项、game-switch 30 项、build-log 8 项 / 45 条并折叠 37 条、sudoku 38 项、freecell 46 项，相关专项均通过），全量 34 套 32 套通过（剩余为上述两项基线），全量待最终复跑。
- 已知注意点（细节见 docs）：吴一把为纯规则 + DOM 控制器（顶部导出 `createBattleState / resolveRound / castPlayerUlt / executeEnemyUlt / computeResult` 等），模块根按钮重置用 `:where(button)` 避免覆盖类按钮样式，战斗结果对象必须带 `hits: []`，对局阶段支持 `isInProgress / suspend / resume`（切游戏 / 模式确认暂停倒计时），记录与模式分别存 `mod-wuyiba-records-v1 / mode-v1 / cat-v1 / muted-v1`，详见 `games.md`；小工具舱新增工具只改 `data.js` 的 `MINI_BAY_TOOLS`（标题 / 别名 / 标签 / 简介等唯一元数据）与 `mini-bay.js` 的 `MINI_TOOL_ASSETS` + `mini-bay/<id>.js|css`（自动获得筛选 / 命令面板搜索 / `#tool/mini-bay/<id>` 深链 / 浮窗 / 抽屉 / 按需加载，不改命令面板与路由），当前顺序 weather / text-cleaner / whale-talk / code-forge（码图生成器纯编码核心 `mini-bay/code-forge-core.js`，QR Model 2 V1–40 + 5 种条形码 + Wi-Fi / vCard，中心大肥鱼为 Canvas / SVG 共用路径的方形反色矢量徽章（`mini-bay/code-forge-whale.js` 提供 `deepseek.svg` 单路径），方块取二维码前景色、鲸鱼反色取背景色，尺寸 12 / 16 / 20%，开启自动锁定 H 容错，`__codeForge.snapshot()` 只读钩子，输入不落 localStorage），乱数游艺厅新增机台同理只改 `data.js` 的 `RNG_TOOLS`（唯一元数据源）、`rng-arcade.js` 的 `RNG_TOOL_ASSETS` 与 `rng-arcade/<id>.js|css`（自动获得分类筛选 / 命令面板搜索 / `#tool/rng-arcade/<id>` 深链，见 `random-arcade.md`），音效统一走 `rng-arcade/sfx.js`（纯 Web Audio 实时合成、零音频资源、`mount(host, { close, sfx })` 传入、静音键 `mod-rng-sound-v1` 默认开启、减弱动效只播结果音、离开 `destroy()` 关闭 AudioContext），天气请求统一走 `shared/weather.js`（按访客 IP 自动定位、定位失败回退杭州、按位置缓存），鲸语鲸言解码只读密文首尾词表（`mini-bay.md`）；立绘长名内层省略、角色中文 3D 标题按属性色、弹窗内层滚动、共享滑块见 `gallery.md` / `typography.md` / `development.md`；贪吃蛇手机竖屏一屏要诀与小米17 视口见 `games.md`；吴一把手机竖屏为自然文档流（选猫页整页滚动、猫卡 144 / 180px，对局舞台 `clamp(460px, calc(100dvh - 118px), 718px)` 整页兜底；入口自动定位由通用详情机制负责，模块自身 `alignCabinet()` 仅矮横屏对局对齐），见 `games.md`；手机端详情自动定位统一在 `app.js` 的 `scheduleDetailAutoScroll / alignDetailTarget`（紧凑媒体 `(max-width: 900px), (max-height: 520px)`，双 rAF + 80ms 补校准，按 `offsetTop` 累加避开路由入场 transform，模块可用 `data-detail-scroll-target` 指定主交互区，rng 舞台已标记；桌面不自动滚动；`garden.js alignRoot` 同步改用 offsetTop）见 `site-experience.md`；空当接龙手机一屏要点（挂载自动对齐吸顶导航 +4、短竖屏四按钮一行、320 收窄牌高、矮横屏左右并排、模式栏今日牌局胶囊与激活态）与每日同牌未接求解器见 `games.md`；神经反应实验室（`REFLEX_LAB.EXE`，`mod-reflex-lab-records-v1` 保存项目 / 子模式 / 音效 / 最佳纪录；GO 纯视觉静音、抢跑重测、错点 +1s；`cleanup.isInProgress/suspend/resume` 接入切游戏确认；手机端 390×844 曾要求板宽 ≥44px；横屏 844×390 用 display:contents 两列一屏并隐藏侧栏记录卡）见 `games.md`；游戏详情切换条 ≤900px 隐藏装饰 eyebrow 与标签内 `GAME_XX` 编码以容纳 6 款游戏且无溢出（必要时仅切换条容器内部横向滚动）；霓虹数独（`SUDOKU.EXE`，`mod-sudoku-records-v1` 存最佳纪录与音效、`mod-sudoku-state-v1` 存未完成进度，`mount` 挂 `isInProgress / suspend / resume / getState`，模式 / 难度 / 新局有进度先确认，离开保存、重进恢复非通关存档，见 `games.md`）；推送后 `?x=时间戳` 校验并等缓存，提交前 `git pull --rebase origin main`（远端有 `data.json` 自动提交）；`style.css` 暂不拆，外站 CDN 偶发 503 / 帧采样波动先确认环境；微光花园（`GLOW_GARDEN.EXE`，`modules/tools/garden.js|css`，无 Three.js / 无第三方库，背景与每朵花离屏 Canvas 缓存、rAF 仅在活动时运行，`root.__garden.snapshot()` 为专项测试只读钩子，手势 350ms 双击三连种 / 600ms 长按蓄力（原地松手慢长至 90% 盛开、拖动松手保留高度直接盛开，松手前不提前绽放），种花后舞台下方提示 2400ms，减弱动效跳过风摆粒子直接落终态）见 `docs/garden.md`；另在 `C:\Users\xgckx\Documents\DouBao\2026-12-29_微光花园\threejs-preview\` 有独立 Three.js r149 对比原型（不入仓库，仅供验收参考）；静态渐变背景（只换背景，文字 / 卡片 / 毛玻璃 / 动画原样）、减弱动效默认与手动优先见 `site-experience.md`，`gallery-stage-nav` 触摸短按与 `title-entry` 采样在当前无头环境有基线已复现失败；全站交互动效统一按 `docs/motion.md` 与 `--motion-*` / `--ease-*` / `shared/motion.js` 执行。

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