# LOOSECK 开发规范（AGENTS.md）

本文件是后续修改本站的 Agent / 协作者必须优先遵守的操作规范。**动手改任何文件之前，先完整阅读本文件（含第 0 节「当前交接快照」）、`README.md` / `docs/` 对应章节和所改文件顶部注释。** 若本文件与 README / 当前代码冲突，先停下来确认，不要默默选边；确认后在同一次改动里修正文档。

> **红线速查（开工前先扫一遍；这是摘要，完整规则见对应章节，不要只读摘要）**
> - 不引入打包器、框架、CDN 脚本、在线字体或新运行时依赖；不新增 `backdrop-filter`、常驻 `requestAnimationFrame`、大范围模糊/常驻呼吸阴影。
> - 密钥、Cookie、Token、抓取地址不进前端、仓库、文档、注释或提交信息；模型 API Key 只放服务端环境变量。
> - 不手改 `data.json` / `modules/gallery/gallery-data.js`；不移动 `data.json`，不拆散 `data.js` 的 `GAMES` / `TOOLS`。
> - 不往根目录新增功能脚本或样式；文件移动单独 `refactor:` 提交，不与功能改动混在一起。
> - 桌面端是基线：手机端改动不得改变桌面布局与交互；必须验证 320 / 390 / 844×390 / 1280 且无横向溢出。
> - 立绘馆保持既有交互：平移无边界（超出舞台裁切）、手机左右箭头只响应单指短按、双击在 100%↔200% 间切换、手机主要触控目标 ≥44px（桌面紧凑基线不强制放大）。
> - 新功能未验证不报完成；涉及新功能 / 结构变更 / 大范围 CSS 先给方案并等确认（用户已明确下令除外）；每次收工更新第 0 节快照。

## 0. 当前交接快照（每次动手前先读，完成后更新）

- 更新日期：2026-12-28
- 当前阶段：回归脚本入库、交接规范整理、弱网兜底、立绘馆轻量增强、共享自绘下拉组件、外观主题 2.0、字体与标题规范（含关于页主标题改造）、3D 标题入页回正、小游戏经典 / 异变双模式、霓虹贪吃蛇手机端一屏化操控面板（倒 T 形方向键 + 面板右侧暂停 / 重开）、手机端导航栏顶部去掉纯黑遮罩条、建造日志精简与默认折叠、游戏详情切换条滑动指示块 + 自适应下拉、2048 撤销滑动动画、游戏内经典 / 异变模式切换共享滑块、外观弹窗防横向滚动条 + 主题色 / 阅读字号共享滑块、立绘详情页分页长名字省略 + 角色名属性色渐变、小工具舱与文本净化器已完成；下一步按确认顺序推进新功能。
- 快照核对规则（快照是线索，不是唯一事实源）：
  - 开工先对照 `git status`、`git log -5` 与实际代码；快照与仓库或用户最新指令不一致时，以实际仓库和用户指令为准，并在当次改动中顺手修正快照。
  - 「下一步建议」始终是候选，即使写着“已确认方向”，开始实现前仍先说明方案并等确认（用户已明确下达执行指令的除外）。
  - 不按“7 天 / 最近 3 次提交”机械过期或删除线索；若更新日期距当前较久，或最近完成与 `git log` 对不上，先把对应条目标「待核对」并核对，再继续。
  - 每次收工更新更新日期、当前阶段、最近完成、下一步和已知注意点；历史流水账变长时归档到 `docs/handoff.md`，快照保持简短。
- 最近完成：
  - 建造日志精简与默认折叠（2026-12-28）：`index.html` 关于页建造日志 30 条（含本次记录）正文全部压缩为 1–2 句短摘要，合计约 1758 字、单条最长 ≤70 字（原 29 条约 6150 字）；默认只展示最近 8 条，其余 22 条在 HTML 中直接带 `hidden`，`app.js` 新增 `initBuildLog()` 用 `#build-log-more` 按钮展开全部 / 收起早期日志并同步 `aria-expanded` 与数量文案，收起时保持按钮可见；`style.css` 新增 `.build-log__more-wrap` / `.build-log__more`（44px 触控高度、主题色描边、高对比深底白框、减弱动效关闭过渡），手机端与桌面端均不溢出；新增 `tests/build-log.test.mjs` 8 项全过（30 条摘要长度、默认 8 可见 / 22 折叠、展开与收起、高对比、390 手机 44px 与无溢出、减弱动效），`tests/mobile-regression.test.mjs` 67 项全过；同步 `docs/site-experience.md` / `docs/development.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案。
  - 小工具舱与文本净化器（2026-12-27）：工具箱新增第三项 `mini-bay`（`#tool/mini-bay`，`data.js` `TOOLS` order 3、accent `#74ffd0`、封面 `assets/covers/mini-bay.svg`），不设三级详情页，小工具直接内嵌卡片可用；`modules/tools/mini-bay.js|css` 是外壳（`MINI_TOOLS` 清单、桌面两列 / 移动端 ≤760px 单列、宽卡跨两列、`link[data-mini-tool-style]` 去重按需注入子工具 CSS、动态 `import()`、卡片 loading/ready/error、离开时中止未完成挂载与 cleanup、统一清理），`modules/tools/mini-bay/text-cleaner.js|css` 是首张宽卡「文本净化器（TEXT_PURIFIER.EXE）」。文本净化器按固定顺序执行去不可见字符（保留 ZWJ，CRLF→LF，NBSP→空格）→洗链接（保留原始编码与顺序，支持通用追踪参数及 B 站 / 公众号 / YouTube / X 专属参数，未知参数保留、不展开短链）→去乱换行（保留段落、标题 / 列表 / 引用 / 表格 / 代码围栏、行尾冒号不合并）→中英加空格（跳过链接 / 邮箱 / 行内与围栏代码）→隐私打码（密钥 / Bearer / 常见前缀 key、邮箱、18 位身份证、银行卡长数字、手机号、座机），状态行汇总类别计数；首次净化保存原文基线，已处理后切换规则始终从原文重算，手动编辑结果清除基线，「还原原文」恢复并清空基线；复制优先 Clipboard API、失败回退 `execCommand`，按钮切对勾并约 1.6 秒恢复；仅规则开关写入 `localStorage` `mod-text-cleaner-rules-v1`，粘贴文本不落盘、不发请求；空输入 / 无规则 / 无需清洗分别提示。桌面宽卡两列、390 / 320 单列，规则区去掉「净化规则」可见标签（仅留 `aria-label`），五条规则按钮与一键净化 / 还原原文共 7 个按钮长度、高度、圆角完全一致（高 44px、圆角 8px，桌面规则 5 列等宽、最大 760px、单钮约 147px，一键净化与还原原文同列宽；≤760px 2 列等宽、主次按钮同宽），文案为「去隐藏字符 / 洗净链接 / 去乱换行 / 中英加空格 / 隐私打码」；「一键净化」改为低亮度深绿半透明底 + 浅薄荷字（高对比仍为实心绿块）；≤520 主次按钮等宽，移动端图标按钮 / 规则按钮 / 操作按钮 ≥44px，高对比纯色绿块、减弱动效、赛博粉主题保留模块识别色。新增 `tests/mini-bay.test.mjs` 24 项全过（含规则区外观断言）；`tests/mobile-regression.test.mjs` routes 增加 `tool/mini-bay`，67 项全过；同步 `docs/mini-bay.md` / `docs/development.md` / `docs/site-experience.md` / `README.md` / `docs/README.md` / `tests/README.md` / `index.html` 首页入口卡、NOW、首条建造日志 / `modules/assistant/assistant.js` 别名、详情、更新文案 / `AGENTS.md`。功能、样式与回归验证已完成。
  - 立绘详情页分页长名字省略 + 角色名属性色渐变（2026-12-27）：桌面端（>980px）侧栏 300px 的「上一 / 随机 / 下一」分页里，旧结构把 `←` + 角色名直接放在 `display:inline-flex` 的 `.btn` 中，`text-overflow: ellipsis` 对匿名 flex 文本项不生效，长名字（如「双胞胎治愈能手帕比」「疯狂科学家吉蒙里」）被居中溢出并向两侧裁掉、连箭头一起消失；现 `gallery.js` 把箭头与名字分别包进 `.mod-gallery-pager__arrow` / `.mod-gallery-pager__name`，链接补 `title="上一位 / 下一位：角色名"`，禁用态「已是首位 / 已是末位」同样包裹；`gallery.css` 的 `.mod-gallery-pager .btn` 改为 `gap:6px; padding-inline:10px; overflow:hidden; min-width:0`，箭头 `flex:0 0 auto`，名字 `flex:0 1 auto; min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis`，不改变三列网格 / 随机按钮 / 侧栏宽度。详情页角色中文名加上 `data-element` 与 `data-title-tone="element"`，`gallery.css` 将 `.mod-gallery-head .detail-title` 纳入 `--el` / `--el-rgb` 六属性色作用域，3D 正面使用 `linear-gradient(145deg, #f4fbff 0%, var(--el) 44%, var(--el) 100%)` 裁切文字（随 `--title-light`），`shared/title-depth.js` 新增 `readElementDepth()`（按 `--el-rgb` 取近 `×0.62` / 远 `×0.22` 同色系深色），`shared/page-title-3d.js` 在 `rebuildLayers()` / `refreshDepthColors()` 中对 `data-title-tone="element"` 的 solid 段改用元素深度色；立绘馆详情切换角色重建标题时同步换色，跨外观主题保持属性色，高对比保留属性色。新增 `tests/gallery-detail-polish.test.mjs` 8 项全过（1280 / 1024 分页长名字省略且箭头完整、首位禁用态、分页切换后标题变暗属性、六属性渐变与挤出层、跨主题、高对比、390 手机）；桌面分页与 390 手机标题截图目检通过。同步 `docs/gallery.md` / `docs/typography.md` / `docs/site-experience.md` / `docs/development.md` / `tests/README.md` / 建造日志 / NOW / 助手更新文案。
  - 外观弹窗防横向滚动条 + 主题色 / 阅读字号滑动滑块（2026-12-27）：根因是 `shared/click-fx.js` 的 `.click-fx-ripple--dialog` 直接挂进 `dialog[open]`，而 `.appearance-dialog` 原本 `overflow: auto`，点击右侧列（关闭 ×、赛博粉、特大、高对比、恢复默认）时 420ms 膨胀水波纹撑大 `scrollWidth` 闪现横向滚动条；现改为 `.appearance-dialog > .appearance-scroll > .appearance-panel` 结构，外层 `overflow: hidden; overflow: clip`（不再产生滚动容器，水波纹被圆角裁切），内层 `.appearance-scroll` 负责 `overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain` 纵向滚动；`.game-confirm` 同步改为 `.game-confirm__scroll > .game-confirm__panel` 双层结构加固。主题色组 `.appearance-accent-grid` 与阅读字号组 `.appearance-segment` 各新增 `.appearance-accent-indicator` / `.appearance-reading-indicator`，复用 `shared/mode-indicator.js`，该模块新增 `activeAttribute` / `activeValue`（外观用 `aria-checked`）并把 `getBoundingClientRect` 测量除以容器缩放比，保证弹窗 200ms 入场 `scale(0.985)` 期间首开滑块仍精确对齐；`shared/appearance.js` 通过 `syncControls(animate)` 驱动，点击 / 存储事件滑动，`openDialog()` 用 `move(false)` 瞬时定位，首开不乱滑。两套滑块 420ms `cubic-bezier(0.22, 0.8, 0.2, 1)` 滑 transform / 宽 / 高，选中按钮透明只留文字色；高对比为纯色块、减弱动效直接落位；手机端 390 / 320、矮视口滚动与游戏确认弹窗均已验证。新增 `tests/appearance-panel.test.mjs` 12 项（真实鼠标点击右侧列逐帧监测 `.appearance-scroll` 无横向溢出、水波纹被 dialog 裁切且无法程序化横滚、两套滑块 58ms 中间帧与 520ms 对齐、首开 / 重开不误播、高对比、减弱动效、390 / 320、700×430 纵向可滚、游戏确认弹窗结构）全过；回归 `theme-surfaces.test.mjs` 15 项、`game-modes.test.mjs` 47 项、`game-switch.test.mjs` 30 项、`number-merge-undo.test.mjs` 6 项、`snake-controls.test.mjs` 14 项、`mobile-regression.test.mjs` 61 项全过；桌面 / 390 / 矮视口截图目检无溢出、滑块与选中项对齐。同步 `docs/site-experience.md` / `docs/development.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案。
  - 游戏内「经典 / 异变」模式切换共享滑块（2026-12-27）：新增 `shared/mode-indicator.js`，导出 `initModeIndicator({ container, indicator, buttons, signal })` 与 `move(animate)` / `refresh()`，供贪吃蛇与 2048 共用；`snake.js|css` 与 `number-merge.js|css` 各在 `.mod-*-mode-switch` 内加单个 `.mod-*-mode-indicator`，选中态高亮从按钮背景抽离到该滑块（`--mode-indicator-x/y/w/h` + `transform` / `width` / `height` 420ms `cubic-bezier(0.22, 0.8, 0.2, 1)`，描边 / 阴影 240ms），经典青色渐变、异变粉金渐变通过 `::before` 叠层 240ms opacity 交叉切换；按钮保留 `aria-pressed` 并改为透明底、`z-index:1` 只负责文字色，移动端按钮 / 滑块圆角 10–11px，高对比下为非选中按钮 `#0b111b` + 纯色滑块（经典 `#64e7ff` / 异变 `#ff72cd`），减弱动效直接落位；首屏 / 缩放 / 字体加载 / 观察器重排只校准不播放，`applyMode()` 不再重复调用 `updateModeUI()` 避免刚启动的滑动被瞬间取消。`tests/game-modes.test.mjs` 扩至 47 项（五套主题与高对比断言改为检查滑块、新增 1280 桌面与 390 手机模式下两游戏经典 ↔ 异变 55ms 中间帧与 520ms 落位对齐、无溢出）全过；回归 `game-switch.test.mjs` 30 项、`number-merge-undo.test.mjs` 6 项、`snake-controls.test.mjs` 14 项、`mobile-regression.test.mjs` 61 项全过；桌面 / 390 手机经典与异变截图目检无溢出。同步 `docs/games.md` / `docs/site-experience.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案。
  - 2048 单步撤销滑动动画（2026-12-27）：`modules/games/number-merge.js` 的 `captureState()` 增记每格 tile id，`move()` 在覆盖 `board` 前把每个旧方块的落点写入 `snapshot.destinations`；`undoMove()` 恢复快照时按「快照格 ↔ 落点」把新方块先放到移动后的落点，强制回流后再过渡回撤销前格子（复用 `.mod-number-merge-tile` 的 120ms `transform` 过渡），被合并的方块从结果格分回原位；上一步随机生成的方块保留为 `.mod-number-merge-tile--leaving` 幽灵层，120ms 内缩小淡出后移除。撤销动画使用独立 `undoTimer` / `undoAnimating` / `undoGhosts`，不占用正常移动的 `animating`：动画途中立刻再按方向键 / 滑动会 `finishUndoAnimation()` 清掉幽灵与计时器并直接开始新一步，不吞按键；新游戏 / 切模式 / 清理时同步清理。`number-merge.css` 新增 `mod-number-merge-leave` 淡出 keyframes。新增 `tests/number-merge-undo.test.mjs` 6 项全过，`tests/game-modes.test.mjs` 43 项全过；同步 `docs/games.md` / `docs/site-experience.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案。
  - 游戏详情切换条滑动指示块 + 自适应下拉（2026-12-27）：`app.js` 的 `renderGameSwitcher()` 改为标签 + 单个 `.detail-game-switch__indicator` 高亮框 + 共享自绘下拉三件套；`hydrateGameSwitcher()` 负责测量对齐、模式切换、指示块动画、列表横向滚动自动居中与清理。桌面 / 手机标签放得下时：点击标签先记录旧位置，路由重建后从旧项滑到新项（420ms `cubic-bezier(0.22, 0.8, 0.2, 1)`，宽度 / 高度同步过渡，描边 240ms 跟随目标游戏强调色），未选中标签保留不可见的「当前」占位避免宽度抖动；首屏 / 深链 / 前进后退 / 缩放 / 字体校准 / 确认框取消不播，确认框确认后与下拉切换后才播；对局中下拉选择会先把原生值 + 触发器退回当前项再弹确认。`≤640px` 时可用游戏 ≤4 且标签放得下才保留标签，>4 或标签横向溢出自动收成 44px 触发器 + 54px 底部面板的 `enhanceSelect` 下拉；宽屏 >6 也切下拉；宽屏 2–6 个时列表内部横向滚动、当前项自动居中、`has-overflow-left/right` 边缘渐隐、滚轮横滑，页面无横向溢出。`style.css` 第 22 节补指示块 / 等宽占位 / 溢出渐隐 / 下拉尺寸，高对比模式透明底白描边 + 深蓝纯色当前项，减弱动效关闭过渡。新增 `tests/game-switch.test.mjs` 30 项全过；另用临时站点副本模拟 6 个游戏验证 900 桌面横向滚动 / 末尾项自动居中与 360 / 320 下拉 6 项（8 项全过）；回归 `snake-controls.test.mjs` 14 项、`game-modes.test.mjs` 43 项、`mobile-regression.test.mjs` 61 项全过。同步 `docs/games.md` / `docs/site-experience.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案。
  - 手机端导航栏顶部去掉纯黑遮罩条（2026-12-27）：`style.css` 中 `@media (max-width: 960px)` 与 `@media (orientation: landscape) and (max-height: 520px)` 的 `.site-header::before` 不再铺 `#05070d` 纯黑（原规则从导航卡片下方再延伸 16px / 10px 纯色），统一改为与 `.site-header.is-scrolled::before` 相同的半透明渐变 `rgba(5,7,13,.56) → .24@58% → 0`，未滚动时也不再出现黑色横带，桌面端基线（`rgba(5,7,13,.34) → 0`、inset -18px）保持不变；`tests/mobile-regression.test.mjs` 增补 390 与 844×390 两条计算样式断言（未滚动与滚动后 `backgroundImage` 一致、无纯黑、背景色透明），该脚本 61 项通过；同步 `docs/site-experience.md` / `docs/development.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案。
  - 霓虹贪吃蛇手机端一屏化操控面板（2026-12-27，方案3：满宽卡片 + 居中自适应棋盘 + 竖排文字按钮）：`modules/games/snake.js|css` 手机竖屏（≤680px portrait）保留顶部 `NEON_SNAKE.EXE` 标题行与状态胶囊（隐藏 `ARCADE_001` 小字），顶部三行 chrome 略收紧（board padding 6/8、图标 28、分数栏 padding 7/10、行距 5），整张棋盘卡片始终满宽；`fitMobilePortraitBoard()` 只按可用高度计算方形棋盘尺寸并写入 `--mod-snake-stage-size`，让棋盘在卡片内居中缩放，不再带动标题 / 分数 / 模式栏一起变窄；`syncControlLayout()` 手机把暂停 / 重开放进下方 `#mod-snake-control-actions`，CSS 改为上下两排的图标+文字按钮（暂停/继续、重开；104×48，≤360 为 88×44），模式栏右侧「滑动棋盘也能转向」提示，倒 T 形方向键 48px（≤360 为 44px）与伪中心键隐藏保持不变；实测 380×682 小米17 浏览器真实可用视口卡片 358 满宽、棋盘 326 居中、底部 672 余 10px；390×722 卡片 362 / 棋盘 342 满宽；375×667 卡片 353 / 棋盘 311；360×640 卡片 338 / 棋盘 293；320×568 卡片 298 / 棋盘 223（tight）；矮横屏与桌面端布局不变；`tests/snake-controls.test.mjs` 扩为 14 项并通过（新增 380×682 视口与竖排文字按钮断言），`game-modes.test.mjs` 43 项通过；同步 `docs/games.md` / `docs/development.md` / `tests/README.md` / `index.html` / `modules/assistant/assistant.js`。
  - 小游戏经典 / 异变双模式（2026-12-27）：`modules/games/snake.js|css` 与 `number-merge.js|css` 计分栏下新增「经典 / 异变」模式条与状态文字；贪吃蛇异变每 3 个普通核心交替生成限时 6 秒的脉冲核心（+30 分、缓速 2s、tick ×1.38）与风险核心（+50 分、过载 5s、tick ×1.25），有效 tick 下限 55ms，5 秒连击窗口倍率 `min(2, 1+0.25×(连击-1))`；2048 异变每 7 步生成百搭块（★，最多 2 个，与任意数字合并取数字方 ×2，两百搭不合并），一步 ≥2 次合并按合并分 ×0.25×(连锁-1) 加成，撤销快照含百搭块与连锁重置；两游戏经典保持原规则，最高分分开记录（新增 `*-best-mutant`），模式记忆 `*-mode-v1`；对局中切换弹出独立确认框（贪吃蛇先自动暂停，取消恢复原状态；确认回到目标模式待机）；320 / 844×390 状态文字自动换行、高对比纯色模式按钮、减弱动效跳过弹窗 / 特殊核心动画。新增 `tests/game-modes.test.mjs` 43 项（确定性流程、分数隔离、模式记忆、确认切换、布局 / 44px、五套主题 / 高对比 / 减弱动效）；同步 `docs/games.md` / `docs/development.md` / `tests/README.md` / `README.md` / `docs/README.md` / 建造日志 / NOW.md / 助手更新文案。全量回归 8 套功能脚本 + 新增双模式脚本通过；`title-entry.test.mjs` 在当前无头环境有采样波动，HEAD 基线复现相同失败，与本次改动无关（该脚本 `t.finish()` 返回数字导致失败不改变退出码，待后续修）。
  - 3D 标题入页回正动画（2026-12-27）：`app.js` 的 `route()` 在更新 `body.dataset.view` 后派发 `viewentered`；`shared/extruded-title.js` 新增 `entryRX=6 / entryRY=-12 / entryDuration=560 / entryDelay=70` 与 `playEntry()`（easeOutBack 约 7% 峰值过冲，起始姿态回正，末段约 0.5–1°，`--title-light` 随 `ry` 自然扫过；指针按下 / 拖动或整圈旋转立即取消，减弱动效跳过）；`shared/page-title-3d.js` 为活动视图唯一 `.view-title` 接线（含详情 / 立绘馆动态标题创建时自动播放一次），`shared/hero-title-3d.js` 监听首页视图的 `viewentered`；新增 `tests/title-entry.test.mjs` 22 项（首次进入、路由切换、首页品牌字、游戏详情动态标题、立绘馆列表 / 详情、同页翻页不重播、交互接管、减弱动效、390 无溢出），全量 8 套 250 项通过；同步 `docs/typography.md` / `docs/site-experience.md` / `docs/development.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案。
  - 字体与标题规范（2026-12-27）：新增 `docs/typography.md`（字体栈、L0–L4 标题层级、3D 组成元素、3D 使用门槛、变更约定），同步 `README.md` / `docs/README.md` / `docs/development.md` / `docs/site-experience.md` / `tests/README.md` / 建造日志 / NOW.md / 助手更新文案；关于页 `#about-title` 改为 `.view-title` 并移出 README 卡片（`.about-header` 内，卡片外只保留主标题；`IDENTITY_FILE // README.md` 眉题与 2D 小标题「基地档案」留在卡片内正文之前，`.about-panel__title` 用“档案”主题渐变），移除 `.about-title` 独立样式与 `shared/page-title-3d.js` 的 `.about-title` 选择器；`.about-panel` 改为与 `.view-shell` 同宽左对齐、`.about-lede` 去掉额外上边距；L2 区块标题 `.section-title` / `.about-block__title` 统一为 sans 760 / `-0.045em` / `1.15`；新增 `tests/typography.test.mjs` 12 项（桌面四路由主标题一致、关于页结构 / 对齐、L2 区块与「基地档案」卡片小标题、L3 2D 规范、390 / 844×390 / 320 无溢出），全量 7 套 228 项通过（`node tests/run-all.mjs`；整套运行偶发外站 CDN 503 / 超时，单独复测通过后整套复跑 7/7 通过）。
  - 外观主题 2.0：五套主题 `html[data-accent]` 在原有交互强调色外新增主题基调变量 `--theme-bg*` / `--theme-ambient-*-rgb` / `--theme-nav-bg*` / `--theme-flow-*-rgb`，页面底色、环境光、网格光球、导航玻璃、主按钮 / 弹窗 / 共享下拉与立绘馆页面 chrome 跟随主题；`shared/site-flow.js` 着色器改为 `uColorA/B/C` uniform，`appearancechange` 与上下文恢复时同步重绘；立绘馆角色卡 / 六属性按钮与首页四张入口卡保留固有识别色，高对比 `html` 根元素统一 `#04070d`。`tests/gallery-select.test.mjs` 默认强调色断言改为青 `#64e7ff`；新增 `tests/theme-surfaces.test.mjs` 15 项（五套主题底色 / 环境光 / 导航 / 主按钮 / 3D 标题 / 流动背景 uniform、立绘馆 chrome 与元素色边界、390 手机、高对比、减弱动效）；全量 6 套 216 项通过，文档 / `AGENTS.md` / 建造日志 / 助手更新文案同步。
  - 共享自定义下拉组件（`shared/select.js` + `style.css` 第 26 节）：新增可复用 `enhanceSelect` / `enhanceAllSelects`，原生 select 保留作尺寸与取值同步层，桌面锚定菜单（36px 选项）、手机底部面板（54px 选项 / 44px 关闭按钮），支持键盘、互斥、滚动锁、焦点归还、路由销毁与 `destroy()` 还原；高对比与减弱动效覆盖。立绘馆 4 个下拉（职业 / 初始星级 / 排序 / 手机详情形态）已接入，默认强调色读取站点主题 `--cyan`，模块 CSS 通过 `--ui-select-*` 映射配色尺寸；新增 `tests/gallery-select.test.mjs` 32 项。
  - 回归脚本入库 `tests/`：共享 `helpers/browser.mjs`（随机端口、Chrome 自动定位、CLI 参数），立绘馆舞台箭头 23 项、分页 52 项、增强功能 35 项、共享下拉 32 项、主题表面 15 项、移动端 6 视口 × 9 路由 + 手势 59 项，共 216 项全部通过（`node tests/run-all.mjs`）；`tests/README.md` 记录命令与边界。
  - 维护规范小改：`AGENTS.md` 增加红线速查与快照核对规则（不按日期机械过期），补充准确的移动端手势/键盘验收；`docs/assistant.md` 增加未来 AI 代理硬规则；`docs/development.md` 增加资源预算与 `tests/` 用法，同步 README / docs 索引。
  - 立绘馆轻量增强：筛选面板新增只看未收藏（与只看收藏互斥）、按立绘套数升降序排序、收藏 JSON 导出 / 增量导入（512 KB 校验、过滤未知/重复 id、不覆盖本机收藏）；列表结果栏新增「随机壁纸」，加载就绪后自动打开现有导出面板，失败/超时/切页清理 pending；320/390 结果栏双按钮等宽并排，无横向溢出（`191e3ba`）。
  - 弱网样式兜底与一次自动重试：`index.html` 内联启动遮罩，`style.css` 失败/超时自动重试，仍失败显示可重载错误页（`74dacc5`）。
  - README 拆分到 `docs/`，根目录 `README.md` 保留概览与索引（`3b6f551`）。
  - `style.css` 纯结构整理：补断点地图、修正章节号 21–25、合并 720px 块（`9f221cf`）。
  - 大肥鱼助手迁入 `modules/assistant/`（`a67a113`）；立绘馆响应式块整理（`b510390`）。
- 下一步建议（已与用户确认方向，动手前仍需先说明方案并等确认）：
  1. 霓虹扫雷新游戏模块。
  2. 基地彩蛋 / 成就系统（依赖前面模块的里程碑数据）。
  - 番茄钟暂缓，不做。
- 环境与脚本：
  - 云主机仓库：`/home/user/.doubao/agent_mode/workspace/site-review`；线上：`https://looseck.github.io/`。
  - Windows 本地仓库：`C:\Users\xgckx\Documents\deepseek\my-website`，同步后执行 `git pull --rebase origin main`。
  - 回归脚本已入库 `tests/`（共享 helper + 立绘馆舞台 / 分页 / 增强 / 详情页收尾 / 共享下拉 / 主题表面 / 外观弹窗 / 入页回正 / 字体标题 / 双模式 / 游戏切换条 / 2048 撤销动画 / 贪吃蛇操控面板 / 小工具舱 / 建造日志 / 移动端回归十六套，共 407 项），说明见 `tests/README.md`；运行 `node tests/run-all.mjs`（Node 22+ + Chromium，可加 `--site` / `--chrome`）。旧工作区 `/home/user/.doubao/agent_mode/workspace/*.mjs` 与 `/tmp/*.mjs` 副本不再是事实源；助手旧脚本待清理后再入库。
- 已知注意点：
  - 小工具舱是唯一不走三级详情页的工具：新增小工具卡片只在 `modules/tools/mini-bay.js` 的 `MINI_TOOLS` 追加入口，并在 `modules/tools/mini-bay/` 添加 `<id>.js`（导出 `mount(container)`，可返回 cleanup）与 `<id>.css`，不用改 `data.js` / `app.js` / `index.html`；子工具 CSS 用 `link[data-mini-tool-style]` 按需注入并去重，样式只写 `.mod-{id}-*` 前缀；小工具纯本地、不发网络请求、不保存粘贴文本，只通过 `shared/storage.js` 保存规则 / 偏好布尔值；卡片多了以后再做折叠，现阶段全部直接展开可用。详见 `docs/mini-bay.md`。
  - 立绘详情页两个收尾规则：① 桌面分页长角色名必须经过 `.mod-gallery-pager__name` 内层省略（flex 容器自身的 `text-overflow` 无效），箭头 `.mod-gallery-pager__arrow` 固定 `flex:0 0 auto`；② 详情中文名 3D 标题按 `data-element` + `data-title-tone="element"` 走属性色渐变与元素深度色，是 `docs/typography.md`“3D 标题不用模块识别色”的唯一例外，新增其它 3D 标题不要照搬。
  - 带 `shared/click-fx.js` 水波纹的弹窗不要把可滚动职责放在 `dialog` 自身上：`dialog` 外层保持 `overflow: hidden; overflow: clip`（不成为滚动容器，水波纹被圆角裁切），滚动交给内层 `.xxx__scroll`（`overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain`）；新增弹窗沿用此双层结构，并用真实鼠标点击（`Input.dispatchMouseEvent`）回归，不要用 `.click()` 代替（水波纹会忽略非可信点击）。
  - 外观设置弹窗的主题色 / 阅读字号滑块与游戏模式滑块共用 `shared/mode-indicator.js`：`aria-checked` 控件传 `activeAttribute:'aria-checked'`；测量需按容器 `offsetWidth` / `offsetHeight` 抵消弹窗入场 `scale()` 缩放，首开 / 重开弹窗用 `move(false)` 瞬时定位，不要在入场缩放期间写入错误宽度。
  - 贪吃蛇手机竖屏必须一屏装下「标题行 + 分数 + 模式栏 + 棋盘 + 倒 T 形方向键 + 右侧上下竖排文字按钮」：勿改回单行双拇指方向键、把按钮放回模式栏或改回连卡片一起缩窄；卡片始终保持满宽，只有方形棋盘通过 `--mod-snake-stage-size` 居中缩放，底部按钮为图标+文字（暂停/继续、重开），≤360 为 88×44；回归里 **380×682 是小米17 浏览器真实可用视口（约 380×682，含顶部标题栏与底部工具栏）**，390×722 是常规上限参考，380×682 必须保持棋盘约 326px 且面板底部 ≤ 674。
  - GitHub Pages 约 10 分钟缓存，推送后等构建并用 `?x=时间戳` 验证。
  - 远端可能有 `data.json` 自动提交，提交前先 `git pull --rebase origin main`。
  - 全站样式在 `style.css` + 模块 CSS + `modules/assistant/assistant.css`；`style.css` 暂不拆文件。
  - `tests/` 无 npm 依赖，需 Node 22+ 与 Chromium/Chrome；默认截图写系统临时目录并清理，不提交。立绘馆舞台手势与随机壁纸自动弹窗会访问外站 CDN，离线时随机壁纸用明确失败/超时提示作为可接受降级。
  - 功能细节看 `docs/`；详细历史如需扩展，另建 `docs/handoff.md` 归档，不在本快照堆流水账。

## 1. 项目底线

- 原生 HTML + CSS + ES Modules，部署在 GitHub Pages；**无打包、无构建步骤、无框架、无运行时依赖**。`vendor/` 里的 Spine 3.8 与 mp4-muxer 是唯一例外。
- 视觉方向：默认蓝黑赛博霓虹、仿玻璃卡片（渐变 + 细边框 + 轻阴影）；五套外观主题各自带深色底调、环境光、导航玻璃与流动背景调色，不改变布局；**不要新增 `backdrop-filter`**，不要引入外部 UI 库、CDN 脚本或在线字体。
- 桌面端是基线：手机端改动不得改变桌面端布局与交互；同时验证 320 / 390 / 844×390 横屏 / 1280 桌面。
- 用户说“只整理、不改效果”时，验收标准是**前后计算样式与布局零差异**，不是“看起来差不多”。
- 不手改自动生成数据：`data.json` 由腾讯云函数写入，`modules/gallery/gallery-data.js` 由来源数据生成。
- 不把密钥、Cookie、抓取地址、Token 写进仓库、README、注释或提交信息。

## 2. 改动前流程（必须执行）

1. 先读本文件第 0 节「当前交接快照」+ `README.md` / `docs/` 对应功能章节 + 相关文件。
2. 执行 `git status`、`git log -5` 确认工作区与最新提交；跨设备工作时先 `git pull --rebase origin main`，不要覆盖另一台设备已推送的提交。
3. 先说明：现状、方案、影响文件、风险与验证方式。涉及**新功能、结构变更、大范围 CSS** 时，先经用户确认再动手；用户已明确下达执行指令的除外。
4. 明确本次不改什么，尤其是桌面端、其他模块、`data.json`、助手 FAQ。
5. 改动完成后按第 8 节验证，更新本文件第 0 节「当前交接快照」，再按第 9 节提交。

## 3. 目录与文件归属

```text
README.md                  项目概览与文档入口（GitHub 仓库首页展示）
AGENTS.md                  改动前必读的 Agent / 协作者维护规范（保留根目录）
docs/                      功能与开发文档；docs/README.md 为文档索引
index.html                 唯一入口：7 个 data-view 视图、全局壳、meta/PWA
404.html                   GitHub Pages 兜底页
app.js                     hash 路由、模块注册与按需加载、共享卡片/详情壳、全局初始化
style.css                  全站全局样式：tokens、导航、首页、关于、命令面板、外观、移动导航、响应式
data.js                    GAMES / TOOLS 元数据与 SITE_FACTS（站点级唯一事实源）
data.json                  电费余额历史（腾讯云函数自动写入，保持根目录）
manifest.webmanifest / favicon.ico / robots.txt / sitemap.xml
shared/                    跨模块复用的工具与全局行为（无业务路由）
modules/
  assistant/assistant.js|css  全局常驻的大肥鱼本地助手（非路由模块，由 index.html 直接入口）
  games/<id>.js|css        路由模块：贪吃蛇、霓虹 2048
  tools/<id>.js|css        路由模块：电费管家、基地冷却核心、小工具舱外壳
  tools/mini-bay/           小工具舱内嵌卡片：text-cleaner.js|css（文本净化器），后续小工具以卡片追加
  gallery/                 立绘馆：gallery.js/.css、gallery-data.js（生成）、video-export.js
assets/
  covers/                  游戏 / 工具列表封面
  gallery/covers/          立绘馆列表封面
  fatfish/                 大肥鱼立绘与表情头像
  icons/                   PWA / 浏览器图标
  og-cover.png             分享封面
vendor/                    spine-webgl.js、mp4-muxer.mjs（仅按需加载）
tests/                     无头浏览器回归测试、共享 helper 与测试说明（tests/README.md）
```

归属规则：

- **根目录只放站点入口、全局壳与入口级文档**；不要继续往根目录新增功能脚本或功能样式。新的独立功能放进 `modules/<domain>/`。
- 文档分工：根目录 `README.md` 只保留项目概览、路由与文档索引（GitHub 首页会渲染它）；功能细节放 `docs/`；`AGENTS.md` 必须留在根目录供 Agent 自动发现，不搬进 `docs/`。
- `shared/` 只放**至少两个模块复用**的工具、行为或全局基础设施；只被一个模块使用的逻辑留在模块目录。
- 新路由模块统一 `modules/{games|tools}/{id}.js|css`；立绘馆这类复合模块放 `modules/gallery/`。
- 站点级目录 / 统计继续放 `data.js`（`GAMES` / `TOOLS` / `SITE_FACTS`）；**不要现在把 `GAMES` / `TOOLS` 拆散到各模块**——列表卡、详情切换、命令面板、基地终端和大肥鱼助手都依赖这份单一事实源，且本项目没有构建步骤做聚合。
- 模块私有数据放模块目录；立绘馆的 `gallery-data.js` 已在模块内，不要移动或手改单条。
- `data.js` 与 `data.json` **不是重复文件**：前者是静态模块目录与站点事实，后者是电费云函数的输出。`data.json` 保持在根目录；若要移动，必须同时修改腾讯云函数、前端请求路径和 README，单独立项。
- 资源按类型归位：列表封面 `assets/covers/`、立绘封面 `assets/gallery/covers/`、助手图 `assets/fatfish/`、图标 `assets/icons/`、第三方运行时 `vendor/`。不要把图片散落在根目录。
- `preview/` 是本地截图目录，已被 `.gitignore` 忽略，不入库。
- 任何文件移动都必须：更新全部引用 / `index.html` / 动态 import 路径 / README / 测试脚本，并**作为单独一次 `refactor:` 提交**，不要和功能改动混在一起。

## 4. 新增游戏 / 工具模块清单

1. `data.js` 的 `GAMES` 或 `TOOLS` 增加对象：`id`（kebab-case）、`title`、`summary`、`tags`、`status`、`featured`、`order`、`accent`、`cover`、按需 `coverAlt`。
2. `app.js`：`GAME_MODULES` / `TOOL_MODULES` 增加动态 `import()`，`MODULE_STYLES` 登记 CSS 路径；不要往 `index.html` 加模块样式链接。
3. 新建 `modules/{games|tools}/{id}.js`：导出 `id`、`title`、`status`、`mount(container)`，`mount` 必须返回 cleanup 函数，且导出值必须与 `data.js` 一致。
4. cleanup：释放 `window` / `document` 监听、Observer、定时器、动画帧，用 `AbortController` 取消请求；切页后不再改 DOM。
5. CSS：所有选择器使用 `.mod-{module}-*` 前缀；不写裸 `button` / `canvas` / `img` 全局选择器；不覆盖全局 CSS 变量；补高对比与减弱动效兜底。
6. 持久化统一用 `shared/storage.js`，key 使用 `mod-{id}-...` 且带版本号。
7. 封面放 `assets/covers/{id}.webp|svg`，列表图加 `loading="lazy"` 与明确尺寸；正式模块不能缺封面。
8. 同步 `modules/assistant/assistant.js` 的 `ALIASES`、`DETAILS` 与「最近更新」文案；同步 README、`index.html` 建造日志；在 `tests/` 补充或运行对应回归测试（`node tests/run-all.mjs`）。

## 5. CSS 与响应式规范

- 每个 CSS 文件的顺序：**基础布局 → 组件状态 → 响应式 → 触控/交互 → 无障碍覆盖**。响应式区顶部写断点地图与级联说明。
- 同一组件尽量合并同断点规则，但**不得为了好看随意重排级联顺序**；`max-width: 560` 与 `max-width: 720` 谁覆盖谁必须有明确理由并写注释。
- 当前全站断点（按组件内容宽度确定，不要擅自统一成 768）：

| 断点 | 负责内容 |
|---|---|
| ≤1100 / ≤980 | 平板 / 窄桌面：侧栏收纳、单列布局 |
| ≤960（或横屏高度≤520） | 悬浮入口、边缘细轨、大肥鱼助手、窄屏触控 |
| ≤760（或横屏高度≤520） | 左侧抽屉导航 |
| ≤720 | 立绘馆手机布局、冷却核心手机布局 |
| ≤680（或横屏高度≤520） | 贪吃蛇 / 2048 手机布局与触控控件 |
| ≤640 | 命令面板、外观底部抽屉、游戏切换与确认弹窗 |
| ≤600 | 电费管家手机分层版、立绘馆紧凑头部 |
| ≤560 / ≤520 / ≤380 / ≤350 / ≤340 | 各模块与小工具舱小屏收紧 |

- CSS 媒体查询和 JS `matchMedia` 是一对，改断点必须两边同步；新增断点先查上表，避免重复造新值。
- 手机输入框保持 `16px` 字号；底部抽屉 / 弹窗使用 `env(safe-area-inset-*)`；常用触控目标不小于 44px（已有紧凑约定按模块现状）。
- 模块样式必须前缀隔离；不随意改 `style.css` 的全局类或变量来“顺手修复”单个模块。
- 新组件必须在自身 CSS 补：
  - `@media (prefers-reduced-motion: reduce)`：关闭/缩短动画和过渡；
  - `html[data-contrast="high"]`：纯色深底、无背景图、无阴影、无模糊，文字白色或主题强调色；
  - 无障碍覆盖放在文件末尾。
- 禁止新增：`backdrop-filter`、常驻 `requestAnimationFrame`、大面积模糊、持续呼吸 `box-shadow`、无必要的 `!important`（既有高对比覆盖模式除外）。
- 动画只用 `transform` / `opacity`；页面不可见、路由离开、元素离屏时暂停或停止。
- 手机端不新增大块固定浮层遮挡棋盘 / 立绘舞台；右侧大肥鱼 16px 细条与左边缘工具细轨的现有布局不要互相侵占。
- CSS 纯整理必须做前后计算样式对比（见第 8 节）；不要在一个 `refactor:` 提交里顺手改视觉。

## 6. JavaScript 规范

- 原生 ES Modules + 相对路径 import；不要引入打包器、路径别名或 npm 依赖。
- 路由模块通过 `mount(container[, context])` 挂载并返回 cleanup；全局初始化放 `shared/`，由 `app.js` 的 `init()` 统一调用。
- `history.pushState` 后必须派发 `window.dispatchEvent(new CustomEvent('app:routechange'))`，否则助手和导航收不到路由变化。
- 不信任任何外部 / 用户文本：用 `textContent` 或 `shared/dom.js` 的 `escapeHTML`；助手站内跳转只允许白名单 hash。
- 存储走 `shared/storage.js`；不直接散写 `localStorage`（需要统一异常保护与 key 规范）。
- `app.js` 只保留路由、模块注册表、共享卡片/详情壳、全局初始化和少量壳级交互；**新业务不要继续塞进 `app.js`**。
- 大资源按需加载：立绘数据 / Spine / 视频导出 / 命令面板立绘索引 / 模块 CSS 与 JS 不进首屏；不要新增同步阻塞脚本。
- 不新增前端 API Key；大肥鱼保持本地 FAQ，接入模型必须走服务端代理、限流与预算封顶。
- 页面不可见、切页或组件卸载时清理定时器、rAF、监听与请求；避免残留后台循环。

## 7. 数据与外部契约

- `data.js`：`GAMES` / `TOOLS` 是卡片列表的唯一事实源；改完检查 `app.js`、`shared/command-palette.js`、`shared/base-terminal.js`、`modules/assistant/assistant.js`、README 与关于页统计是否一致。
- `data.json`：公开静态文件，只保存 `[{time, balance}]`；由腾讯云函数定时追加并提交，**不要手动编辑**。本地提交前先 `git pull --rebase origin main`，避免与自动提交冲突。
- `modules/gallery/gallery-data.js`：自动生成的 173 角色数据，不手改单条；来源更新后用生成流程覆盖。
- 密钥、账号、表号、Cookie、抓取 URL、Token 只存在腾讯云函数环境变量或私有配置中；公开文档举例一律用 `https://example.com/...`。
- GitHub Token 最小权限；腾讯云函数不开无鉴权公网 HTTP；日志脱敏。

## 8. 验证与验收（每次改动都要做）

- 启动本地静态服务器（如 `python3 -m http.server`），检查：
  - 1280 桌面、390 手机、320 小屏、844×390 横屏；
  - 无横向溢出、无控制台异常、无失败资源（外链立绘 CDN 失败需确认是网络环境还是代码问题）；
  - 触摸 / 键盘路径、返回/前进、快速切换路由；
  - 改动外观：5 套主题 + 三档字号 + 高对比；
  - 改动动画：`prefers-reduced-motion` 开与关。
- **移动端手势与键盘（新增或修改相关交互时）**：
  - 立绘馆当前约定：双指缩放 / 单指拖动不触发翻页；手机左右箭头只响应单指短按（位移 ≤10px、时长 ≤600ms），拖动、多指或双指缩放取消，首尾禁用；双击在 100%↔200% 间切换（以落点为锚点）；放大后单指平移**不设边界**、超出舞台裁切，不要擅自写成“有边界”或“左右滑切换”。
  - 手机端主要交互控件触控目标 ≥44×44px；桌面紧凑基线不强制放大。手机输入框保持 16px 字号；弹层 / 抽屉打开时锁背景滚动、关闭后恢复并归还焦点；键盘弹出时新增 / 改动的输入框不应被遮挡。
- **纯结构整理 / 文件移动（不改行为）**：
  - 保留整理前副本，对所有目标元素计算样式 + 位置做前后逐项 diff，要求 0 差异（或明确证明差异仅来自新需求）；
  - 跑对应回归脚本（`node tests/run-all.mjs` 或单个脚本）。若测试脚本本身已过时/基线失败，先确认失败来自旧断言而非本次改动，并在汇报里说明。
- **功能改动**：覆盖正常路径、边界、手势与键盘、弹窗焦点归还、滚动锁定、存储失败降级；新模块测试进入/离开后无残留监听器和定时器。
- 提交前执行 `git diff --check`，确认变更文件都在预期范围内；不得顺手混入无关格式化或文档重写。

## 9. 文档、提交与发布

- 用户可见改动同步更新：`README.md` / `docs/` 对应章节与文件结构、`index.html` 关于页「建造日志」、`modules/assistant/assistant.js` 的相关 FAQ / 「最近更新」（若影响回答）。
- **建造日志必须保持短摘要**：`index.html` 每条 `.build-log__item` 正文 1–2 句、≤70 字，只写「改了什么 + 体验变化」，不写测试数量、CSS 选择器、文件路径和实现细节（详细记录放 `docs/` 与 `AGENTS.md`）；默认仅展示最近 8 条，更早条目带 `hidden` 由 `#build-log-more` 展开 / 收起，新增日志时同步更新按钮初始文案的条数。
- 提交信息使用 `feat:` / `fix:` / `refactor:` / `style:` / `docs:` / `chore:` 前缀；一次提交只做一件事；结构整理单独提交，不与功能混合。
- 发布顺序：`git status` → `git diff --check` → `git add` → `git commit` → `git pull --rebase origin main` → `git push origin main` → 等 GitHub Pages 构建后用 `?x=时间戳` 的 `curl` 检查关键文件。
- GitHub Pages 资源默认 `cache-control: max-age=600`，手机普通刷新可能读到旧 CSS/JS；需要时提醒用户清站点缓存 / 无痕窗口或等约 2 分钟，不要误判为没提交。
- 每次推送后提醒 Windows 本地仓库执行 `git pull --rebase origin main`。
- 本文件随架构调整同步更新；`README.md` 只留概览与文档索引，功能细节在 `docs/*.md`，不要与这里重复且互相矛盾。
- 每次完成工作都要更新第 0 节「当前交接快照」：保留当前阶段、最近完成、下一步、已知坑；历史条目变多时归档到 `docs/handoff.md`，保持快照简短，不写隐私或密钥。

## 10. 后续结构改进路线（经用户确认后逐项执行）

已完成：

- 2026-12-27：`modules/gallery/gallery.css` 响应式块合并归位（4 段 720 合并为 1 段、2 段 380 合并、竖屏箭头规则归位），49 组视口/状态计算样式快照前后 0 差异。
- 2026-12-27：建立本文件 `AGENTS.md`；README 增加入口并修正助手移动端入口描述。
- 2026-12-27：`assistant.js` / `assistant.css` 迁入 `modules/assistant/`，更新 `index.html` 两处引用与 `../../data.js` 导入路径；不增加 `index.js` 包装。
- 2026-12-27：`style.css` 纯结构整理——补全文件头章节索引与断点地图；修正重复/顺延章节编号（21–25）；将唯一可安全合并的两处 `max-width:720px`（`.nav-shell` 模糊 + 页脚安全留白）合并归位到 Section 14 响应式尾部。其余跨 section 重复断点为有意的级联分层（Section 14 基础可读性规则夹在两轮响应式之间），保留原位并加注释。71 组页面/视口/状态计算样式快照前后 0 差异。
- 2026-12-27：README 拆分——根目录 `README.md` 精简为项目概览、路由、功能索引与简表；详细内容迁入 `docs/`（site-experience、games、gallery、electricity、cooling、assistant、development、pwa-and-site-files 与 docs/README.md 索引）。`AGENTS.md` 保留根目录。仅文档移动与链接调整，未改任何运行时代码。
- 2026-12-27：弱网样式兜底——`index.html` 内联首屏启动遮罩，`style.css` 加载失败或 5 秒超时自动重试一次，仍失败则显示可重载的错误页；`assistant.css` 静默重试一次。正常网络下 320 / 390 / 1280 计算样式与改前 0 差异；弱网模拟 17 项检查通过。未引入 Service Worker。
- 2026-12-27：新增第 0 节「当前交接快照」，并在改动前流程中规定每次开工先读、收工更新，作为跨对话/跨设备的仓库内交接记忆。
- 2026-12-27：关键回归脚本入库 `tests/`——共享 `tests/helpers/browser.mjs`（随机空闲端口、Chrome 自动定位、`--site` / `--chrome` / `--shots` 参数），整理立绘馆舞台箭头、分页、增强功能、共享下拉与移动端回归五套脚本，`node tests/run-all.mjs` 统一执行；截图默认写系统临时目录并清理。

候选（按收益/风险排序，不一次性全做）：

1. **暂缓 / 高成本**：`style.css` 按 Section 拆分文件——会改变级联加载顺序与 HTTP 请求数，须先有全站视觉回归与构建/合并方案；当前明确不拆。
2. **低风险**：清理工作区过时旧脚本（如 `assistant_test.mjs` 旧高对比断言），以后新增模块时同步向 `tests/` 补回归脚本，不再把关键回归留在个人工作区。

明确不做：

- 大爆炸式目录重写、把 `data.json` 移出根目录、把 `GAMES` / `TOOLS` 拆散到各模块；
- 引入打包器、框架、CSS 预处理器或全局 `mobile.css` 补丁层；
- 为了文件整齐而改路由 / 资源路径却不更新全部引用和文档；
- 在同一提交里混入“整理 + 新功能 + 视觉改版”。