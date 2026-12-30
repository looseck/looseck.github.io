# 乱数游艺厅（`#tool/rng-arcade`）

工具箱第四张卡片「乱数游艺厅」是与「小工具舱」平级的**纯本地游艺机合集**：桌面是「霓虹机台墙 + 单开舞台」，手机是「单列机台列表 + 舞台」，13 台机台首次打开时才按需加载对应 JS / CSS，全部结果在浏览器本机生成，不联网、不上传；13 台机台的音效由共享引擎用 Web Audio 实时合成，零音频资源文件。

当前 13 台机台：今天吃什么（老虎机）、万能命运转盘、今日赛博运势、赛博骰子、机选一注、随机分组抽签、黑暗料理、电子刮刮乐（Canvas 涂层）、赛博名片（四模板导出 PNG）、赛博夸夸 / 吐槽机、打工人能量换算器（梗图导出）、今天你是什么电子垃圾（每日一次重抽 + 三卡面导出）、抽象词条生成器（16:9 假 PPT 封面）。分类均衡为吃喝 2 / 决策 3 / 运气 4 / 整活 4。

## 入口与路由

- 一级入口元数据在 `data.js` 的 `TOOLS`：`id: "rng-arcade"`、`title: "乱数游艺厅"`、`order: 4`、`accent: "#c58bff"`、封面 `assets/covers/rng-arcade.svg`，`summary` / `tags` 带「随机合集 / 今天吃什么 / 命运转盘 / 赛博骰子 / 每日运势」等关键词，命令面板和基地终端自动收录。
- 子机台元数据在 `data.js` 的 `RNG_TOOLS`（单一数据源，含 `id`、`title`、`code`、`category`、`desc`、`summary`、`paletteSubtitle`、`source`、`sourceBadge`、`sourceLabel`、`tags`、`aliases`，可选 `featured`）。分类 `category` 取 `food`（吃喝）/ `decision`（决策）/ `luck`（运气）/ `create`（整活），对应机台墙筛选。
- `app.js` 的 `TOOL_MODULES` 登记 `'rng-arcade'`、`MODULE_STYLES.tool` 登记 `modules/tools/rng-arcade.css`；`SUB_TOOL_COLLECTIONS` 加入 `'rng-arcade'`，路由在 `#tool/rng-arcade` 之外支持 `#tool/rng-arcade/<toolId>`，把 `subId` 传给 `mount(container, ctx)`；`setDocumentTitle` 用 `RNG_TOOLS` 生成 `${subTool.title} · 乱数游艺厅 · looseck`。不新增顶级视图或 `index.html` 样式链接。
- 页面本身不跳独立三级页：点击机台卡片收起机台墙、打开舞台并懒加载；打开 / 返回时用 `history.replaceState` 同步地址栏为 `#tool/rng-arcade/<id>` 或 `#tool/rng-arcade`，同时更新 `document.title`。直接访问 / 刷新 / 分享 `#tool/rng-arcade/<id>` 会直接打开对应机台；未知子路径回退 `#tool/rng-arcade` 机台墙并清除地址栏子路径。Esc 与「返回机台墙」按钮关闭当前机台并把焦点还给原机台卡。
- 全局命令面板索引 `RNG_TOOLS`：搜索机台标题 / 代号 / 标签 / 别名（如「骰子」→ 赛博骰子、「运势」→ 今日赛博运势、「吃什么」→ 今天吃什么）直达深链；命中子机台时抑制父级「乱数游艺厅」卡片，搜索「乱数 / 游艺厅 / 随机」时保留父级入口并同时列出子机台。

## 模块结构

| 文件 | 职责 |
| --- | --- |
| `data.js`（`RNG_TOOLS`） | 机台单一元数据源，驱动机台墙、命令面板、深链与页面标题 |
| `modules/tools/rng-arcade.js` | 外壳：`RNG_ARCADE_TOOLS`（元数据 + `RNG_TOOL_ASSETS` 合并校验）、机台墙、分类筛选、舞台单开、返回、Esc、路由与标题同步、按需注入子机台 CSS 与 `import()`、顶栏音效开关（`.mod-rng-sound`）与通用 UI / 开台 / 返回音效、把共享 `sfx` 传给子机台 |
| `modules/tools/rng-arcade.css` | 外壳样式与动效（`.mod-rng-*` 前缀、`--rng-*` 局部变量、`rng-cabinet-in` / `rng-stage-in` / `rng-wall-in`），宿主 `.mod-rng-host` 声明 `container-type: inline-size; container-name: rng-host;` |
| `modules/tools/rng-arcade/util.js` | 子机台共享纯工具：`randomInt`（`crypto.getRandomValues` + 拒绝采样）、`shuffle`、`pickOne`、`sample`、`createTimers`、`copyText`、`pulseStatus`、`bindSegmented`（给切换按钮组加共享滑动胶囊） |
| `modules/tools/rng-arcade/sfx.js` | 共享音效引擎：懒创建 AudioContext、主增益 + 压缩器、全部音效实时合成配方、延迟调度、静音持久化、`stopAll` / `destroy` 与后台挂起 |
| `modules/tools/rng-arcade/what-to-eat.js` / `.css` | 今天吃什么 `MEAL_SLOT.EXE`（`.mod-wte-*`） |
| `modules/tools/rng-arcade/fate-wheel.js` / `.css` | 万能命运转盘 `FATE_WHEEL.EXE`（`.mod-fw-*`） |
| `modules/tools/rng-arcade/daily-fortune.js` / `.css` | 今日赛博运势 `DAILY_FORTUNE.EXE`（`.mod-df-*`） |
| `modules/tools/rng-arcade/neon-dice.js` / `.css` | 赛博骰子 `NEON_DICE.EXE`（`.mod-nd-*`） |
| `modules/tools/rng-arcade/lucky-pick.js` / `.css` | 机选一注 `LUCKY_PICK.EXE`（`.mod-lp-*`） |
| `modules/tools/rng-arcade/team-shuffle.js` / `.css` | 随机分组抽签 `TEAM_SHUF.EXE`（`.mod-ts-*`） |
| `modules/tools/rng-arcade/dark-kitchen.js` / `.css` | 黑暗料理 `DARK_KITCHEN.EXE`（`.mod-dk-*`） |
| `modules/tools/rng-arcade/scratch-card.js` / `.css` | 电子刮刮乐 `SCRATCH_CARD.EXE`（`.mod-sc-*`、`.mod-sc` 根；Canvas 涂层、覆盖率掩码、自动揭晓与本地统计） |
| `modules/tools/rng-arcade/card-forge.js` / `.css` | 赛博名片 `CARD_FORGE.EXE`（`.mod-cf-*`、`.mod-cf` 根；900×1200 Canvas 四模板、实时编辑、随机整活、头像上传与 PNG 导出） |
| `modules/tools/rng-arcade/praise-roast.js` / `.css` | 赛博夸夸 / 吐槽机 `PEP_TALK.EXE`（`.mod-pr-*`、`.mod-pr` 根；夸夸 18 条 / 吐槽 20 条模板、称呼输入、近期 8 条去重、共享滑块切换、复制文案） |
| `modules/tools/rng-arcade/energy-convert.js` / `.css` | 打工人能量换算器 `ENERGY_CALC.EXE`（`.mod-ec-*`、`.mod-ec` 根；导出 `convertEnergy / formatEnergyText / drawEnergyMeme`，900×1200 梗图导出） |
| `modules/tools/rng-arcade/e-waste-id.js` / `.css` | 今天你是什么电子垃圾 `E_WASTE_ID.EXE`（`.mod-et-*`、`.mod-et` 根；导出 `IDENTITIES / TEMPLATES / identityIndexForDate / pickNextIdentityIndex`，900×1200 三卡面、每日一次重抽） |
| `modules/tools/rng-arcade/buzzword.js` / `.css` | 抽象词条生成器 `BUZZ_WORD.EXE`（`.mod-bz-*`、`.mod-bz` 根；导出 `generateBuzzword / buildBuzzwordText`，三组词库、16:9 CSS 假 PPT 封面、无 Canvas） |
| `assets/covers/rng-arcade.svg` | 800×400 霓虹街机机台墙封面 |
| `tests/random-arcade.test.mjs` | 55 项回归：元数据契约、入口卡、机台墙与筛选、舞台单开与返回、13 台深链逐一挂载、各机台核心玩法（含刮刮乐、赛博名片、四台整活机台）、新机台纯函数契约、非法子路径回退、命令面板直达、390 / 320 视口无溢出、减弱动效、卸载清理、入台自动下拉与返回滚回、转盘长标签不溢出、六处切换滑块与抽签方式滑行、默认音效开关 / 首次交互前零上下文、静音持久化与零节点、十三台音效触发、减弱动效只播结果音、离开关闭 AudioContext |

## 机台墙与舞台

- 桌面机台墙 3 列网格，第 1 台「今天吃什么」（`featured`）跨 2 列；`≤900px` 2 列，`≤640px` 单列且 `featured` 不再跨列。筛选按钮：全部 / 吃喝 / 决策 / 运气 / 整活，`aria-pressed` 标示当前项，切换后重排 `--rng-card-index` 并强制重排以重播逐张 55ms 错峰的入场动画；结果数用 `aria-live` 播报。
- 机台卡为 `<button data-rng-open="<id>">`：灯牌图标 + 5 颗灯珠 + 本地徽标、标题、代号、摘要、分类标签与「投币开机」入口。入场 `rng-cabinet-in` 220ms `ease-standard` `backwards`，延迟 `calc(var(--rng-card-index) * 55ms)`；悬停上移 3px 仅在 `(hover: hover) and (pointer: fine)` 下生效；按压缩放 0.99，筛选按钮按压 0.96。
- 舞台 `.mod-rng-stage` 打开时加一次性 `.is-entering`（220ms 淡入上浮，`MOTION.standard + 60` 后移除），返回时给机台墙加 `.is-returning` 220ms 重播上浮；`prefers-reduced-motion: reduce` 下关闭上述动画、悬停位移与过渡。舞台在 `≤640px` 下返回按钮最小高度 44px、机台标题换到第二行占满。
- 子机台首次打开时注入 `<link data-rng-tool-style="<href>">`（同路径只注入一次）并 `import()`，`mount(host, { close, sfx })` 可返回 cleanup；返回 / 切换 / 离开页面都会调用 cleanup、停止全部音源并清空宿主。加载失败只在舞台内显示错误文案。
- 打开机台（点击机台卡或深链直达）后自动把舞台滚到吸顶导航下方：目标位置 = 舞台顶边 − `--header-offset`，等两帧避开路由自带的回顶后再滚动；机台模块挂载完成后再校准一次（加载占位较短时页面可能暂时滚不到目标）。点击进入用平滑滚动，深链直达与减弱动效下即时定位；返回机台墙时滚回打开前的滚动位置。舞台本身聚焦时不再画外圈焦点框，返回按钮保留键盘焦点样式。

## 十三台机台

| 机台 | 玩法与动效 | 本地存储 key |
| --- | --- | --- |
| 今天吃什么 `what-to-eat` | 38 道预设菜（米饭 / 面食 / 快餐 / 轻食 / 夜宵），三只滚轮（emoji / 菜名 / 分类）在约 520 / 680 / 840ms 依次落定；抽中避开最近 3 次不同菜名（池 ≤3 时不避开）；显示最近 5 条与「复制结果」；可展开「自定义菜单」添加（2–16 字、去重、最多 30 道）/ 删除 / 清空恢复默认，有自定义菜时出现「自定义」分类 | `mod-rng-what-to-eat-menu-v1`、`mod-rng-what-to-eat-recent-v1` |
| 万能命运转盘 `fate-wheel` | 选项 textarea 每行一个（2–12 个，去重、单条 ≤24 字），实时绘制 SVG 扇区转盘与顶部指针；选项文字沿半径从圆心向外排布（翻转到 ±90° 以内不倒置），按扇区数收小基础字号，再用 canvas 实测文字宽度自动缩字（最低 6.2）→ 仍放不下才截断加「…」，完整文案保留在 SVG `<title>` 与结果行；内置去哪玩 / 周末做什么 / 今晚喝什么模板；转动时 `transform` 过渡 1400ms `cubic-bezier(0.12, 0.72, 0.12, 1)` 缓出（4–5 圈 + 扇区内轻微抖动）落在随机扇区，显示「命运说：xxx」并可复制 | `mod-rng-fate-wheel-options-v1` |
| 今日赛博运势 `daily-fortune` | 16 条签文（大吉 / 中吉 / 小吉 / 平，含签题、签诗、幸运色、幸运数、宜、忌）；按本地日期 `YYYY-MM-DD` 一天一签，翻牌 520ms（`rotateY 180deg`）揭示，当天重进直接显示已抽结果（不重播翻牌），可复制签文；说明每日 0 点刷新 | `mod-rng-daily-fortune-v1`（`{ date, index }`） |
| 赛博骰子 `neon-dice` | 骰子 / 硬币双模式：骰子 1–6 颗（± 步进），摇动 420ms 抖动并快速换点后落定，显示点数、总和与最近 5 把；硬币翻转 520ms `rotateY` 出正面 / 反面；模式与颗数持久化 | `mod-rng-neon-dice-mode-v1`、`mod-rng-neon-dice-count-v1` |
| 机选一注 `lucky-pick` | 双色球（6 红 1–33 + 1 蓝 1–16）与大乐透（5 前区 1–35 + 2 后区 1–12）切换；机选一注时号码球逐颗 30ms 错峰落下（单颗 260ms），显示格式化号码、可复制；附「仅供娱乐，理性购彩」免责声明；不写任何本地存储 | 无 |
| 随机分组抽签 `team-shuffle` | 名单 textarea 每行一人（去重、≤20 字、最多取 80 人，附「填入示例 / 清空名单」）；三种模式：抽一个（可勾「抽过不重复」，记录已抽并提供「重置已抽」）、分队伍（2–10 队，人数不足时提示）、排顺序；滚动名字约 600ms 后出结果，队伍 / 成员 / 名次以 30ms 错峰入场；名单不持久化 | 无（仅页面内存） |
| 黑暗料理 `dark-kitchen` | 修饰词 + 做法 + 食材三格滚轮滚动约 700ms 对齐，合成「今日黑暗料理：xxx」；1–5 星危险指数与对应厨师评语；可展开「自定义词库」分别编辑三类词（每类 2–60 个、单个 ≤12 字）并保存或恢复默认 | `mod-rng-dark-kitchen-banks-v1` |
| 电子刮刮乐 `scratch-card` | 900×600 卡片上覆盖 Canvas 涂层（`destination-out` 擦除），Pointer Events 支持鼠标 / 触控（`touch-action: none` + 指针捕获）；60×38 覆盖率掩码，刮开 ≥55% 自动揭晓，揭晓粒子与音效；奖项权重 谢谢参与 45 / 再来一张 22 / 中奖啦 23 / 大肥鱼彩蛋 10；支持直接揭晓、保存卡片 PNG、复制分享文案、换一张 / 再来一张；本地累计统计「已刮 N 张 · 彩蛋 M 次」 | `mod-rng-scratch-stats-v1` |
| 赛博名片 `card-forge` | 900×1200 Canvas 实时预览，模板 `terminal` 终端 / `ticket` 票根 / `badge` 工牌 / `portrait` 立绘框；昵称、状态、标签（最多 4 个，支持中英文逗号 / 空格 / 顿号）、颜文字；随机整活随机昵称 / 状态 / 标签 / 颜文字 / 模板；默认大肥鱼矢量立绘，可选择本地头像（≤8MB，仅内存，移除即复原）；导出 PNG、复制签名 `buildSignature`；不保存输入 | 无（仅页面内存） |
| 赛博夸夸 / 吐槽机 `praise-roast` | 夸夸 18 条 / 吐槽 20 条本地模板，默认对象「大肥鱼」（最多 12 字），夸夸 / 吐槽共享滑块切换；同一模式近期 8 条不重复；换一句 / 复制文案；暖色「夸夸」与粉红「吐槽」舞台主题 + 印章「赛博嘴替」；输入不保存 | 无（仅页面内存） |
| 打工人能量换算器 `energy-convert` | 任意输入换算搬砖小时 / 奶茶杯数 / 摸鱼指数 / 离发疯秒数（虚构基准 24.5 元每小时、奶茶 18 元）；横向柱状图、警报灯与「已确诊为赛博牛马」盖章；6 个快捷示例；900×1200 PNG 梗图导出；输入不保存 | 无（仅页面内存） |
| 今天你是什么电子垃圾 `e-waste-id` | 10 个身份（电子咸鱼 / 过期缓存 / 上古接口等，含代号、故障等级、判词、症状、宜忌、适配工种、隐藏属性）；按本地日期 hash 固定身份，每天 1 次重抽；工牌 / 通缉令 / 机密档案三卡面共享滑块切换，900×1200 实时画布导出 PNG；仅存当天抽到的身份 | `mod-rng-ewaste-v1` |
| 抽象词条生成器 `buzzword` | 前缀 10 / 中段 12 / 结尾 12 三组词库拼接标题、副标题、3 条要点与总结；16:9 CSS 假 PPT 封面（页码、进度条、汇报人「大肥鱼 · 首席摸鱼官」、仅供群内装专家）；换一页 / 复制全文；纯文本 + CSS，不保存 | 无（仅页面内存） |

- 切换按钮组统一带滑动胶囊：机台墙分类筛选、今天吃什么菜品分类、机选一注彩种、赛博骰子骰子 / 硬币、随机分组抽签抽签方式、赛博名片四模板、夸夸 / 吐槽模式、电子垃圾三卡面，均通过 `util.js` 的 `bindSegmented(container, buttons, { signal })` 复用 `shared/mode-indicator.js`；选中按钮自身背景透明、由胶囊承载渐变，切换时胶囊以 `--motion-indicator`（420ms）滑到新按钮并同步宽高，首屏 / 容器变化只校准，减弱动效直接落位。
- 所有机台都提供「复制」按钮（`navigator.clipboard` + `textarea.execCommand` 回退，按钮 1600ms 反馈后复位）；结果文本区使用 `role="status" aria-live="polite"`。
- 所有机台在 `prefers-reduced-motion: reduce` 下跳过滚动 / 抖动 / 翻牌 / 错峰延迟，点击后直接给出最终结果；CSS 侧同时关闭子机台动画与过渡。
- 窄屏适配通过 `@container rng-host (max-width: 460px)` 完成（转盘侧栏在 `≤640px` 提前叠到转盘上方），按钮高度提升到 44px、输入类字号 16px 防止 iOS 聚焦缩放。

## 音效（Web Audio 实时合成）

- **零音频资源**：所有声音都在 `sfx.js` 用振荡器（triangle / sine / square / sawtooth）、白噪声 Buffer、BiquadFilter 与包络实时合成；只生成短促事件音，不做循环 BGM，不引外部 CDN 或采样文件。
- **自动播放与生命周期**：AudioContext 在模块挂载和深链直达时不创建，首次在游艺厅内 `pointerdown` / 键盘 `Enter` / `Space` 或首次点击玩法时懒创建并 `resume()`；静音状态不创建上下文。切换 / 返回机台墙时 `stopAll()` 停掉尚未播完的延迟音源；离开游艺厅时 `destroy()` 停止全部音源并 `close()` AudioContext；页面切后台自动停止并挂起。不支持 Web Audio 或创建失败时所有 `play()` 静默返回，不影响玩法。
- **全局静音**：机台墙 / 舞台共用的顶部标题区右侧有独立扬声器按钮 `.mod-rng-sound`（`aria-pressed` 表示是否开启，`aria-label` 为「关闭游艺厅音效 / 开启游艺厅音效」，文字「音效 开 / 音效 关」，手机最小高度 44px）。状态存 `localStorage` 的 `mod-rng-sound-v1`（布尔值，`true` 表示静音），默认开启；重启重新开启时播一声确认提示音。外壳通过 `mount(host, { close, sfx })` 把同一个 `sfx` 实例传给机台，静音统一生效。
- **混音与节制**：主增益 0.55，经 DynamicsCompressor 软限幅（threshold -16dB、ratio 5）防止多颗球 / 连点叠音炸耳；所有音源短包络自动收尾，外壳通用 UI 音（筛选 / 切换 / 步进 / 复制按钮）统一走 `ui` 低音量点击音，`open` / `back` / `copyOk` / `toggleOn` 单独区分；主玩法按钮自带启动音，不叠加通用 `ui` 音。

| 机台 | 音效事件与对齐 |
| --- | --- |
| 今天吃什么 | 启动 `lever` 拉杆咔嗒 → 滚轮每次 tick 轻棘轮 `tick`（音高微抖动）→ 520 / 680 / 840ms 三滚轮依次落定 `reelStop`（音高逐个降低）→ 最后落定 `dishWin` 四音上行小连击 |
| 万能命运转盘 | 启动 `lever` → `wheelTicks` 按缓出节奏在 1400ms 内调度 14–26 次由密到疏的指针「嗒」声 → `wheelStop` 低频落盘 + 双音上行叮咚 |
| 今日赛博运势 | 抽签 `fortuneDraw` 上扬 whoosh / 滑音 → 翻牌中点（点击后 90ms + 延迟 240ms）`fortuneReveal`：大吉四音上行、中吉三音、小吉两音、平平缓单音，并叠落章低音；当天重进加载已有结果不发声 |
| 赛博骰子 | 骰子 `diceShake` 在 420ms 内 6 下由密到疏的摇骰噪声 + 低弹跳 → 落定 `diceLand`；硬币 `coinFlip` 翻转 whoosh + 金属高频闪音 → 落定 `coinLand`（正面更亮更高、反面更低更闷） |
| 机选一注 | `ballDropBatch` 按 30ms 错峰为每颗球调度上行五声音阶落球音 + 高频轻响，最后一颗落定 260ms 后补双音收尾和弦（双色球 / 大乐透随颗数自动变化） |
| 随机分组抽签 | 启动 `shuffleStart` 轻 whoosh → 600ms 滚动期间每 80ms `tick` → 抽一个 `pickReveal` 聚光三音；分队伍 `teamReveal` 按队伍数 40ms 错峰变调；排顺序 `orderReveal` 按名次 30ms 错峰上行 |
| 黑暗料理 | 开火 `kitchenStart` 锅气噪声 + 拉杆 → 700ms 滚动每 75ms 低沉 `tick` → 落定 `kitchenDish`：3 星以内滑稽 boing / 冒泡，3 星滑音，4 星低频锯齿嗡鸣，5 星「噔噔噔」不谐和下行 + 低音余震 |
| 电子刮刮乐 | 换一张 / 直接揭晓 `lever` 拉杆 → 刮开过程 `tick` 轻擦声 → 揭晓按奖项区分：大肥鱼 / 中奖 `dishWin`、再来一张 `pickReveal`、谢谢参与 `coinLand` 低音；保存卡片成功 `copyOk` |
| 赛博名片 | 随机整活 `toggleOn` 轻提示；复制签名成功 `copyOk`；其余编辑 / 切换模板走通用 `ui` 低音量点击音 |
| 赛博夸夸 / 吐槽机 | 换一句 `tick` 轻响，切换夸夸 / 吐槽 `toggleOn`，复制 `copyOk` |
| 打工人能量换算器 | 开始换算 `alarm` 三组警报 + 落章 `stamp`；梗图导出 / 复制 `copyOk` |
| 今天你是什么电子垃圾 | 切换卡面 / 重抽 `tick` 与 `toggleOn`，导出 / 复制 `copyOk` |
| 抽象词条生成器 | 换一页 `tick`，复制 `copyOk` |

- **减弱动效联动**：`prefers-reduced-motion: reduce` 下跳过拉杆、滚动 tick、转盘连续嗒声与 whoosh 等过程音，只在结果出现时播放对应结果音（如老虎机只播 `dishWin`、机选一注只播 `ballDone`、骰子只播落定音）。音效不被减弱动效强制静音，仍由全局静音开关控制。

## 新增一台机台

1. 在 `data.js` 的 `RNG_TOOLS` 追加元数据（`id` 为 kebab-case，必填字段与 `paletteSubtitle`、`source: 'local'`、`sourceBadge`、`sourceLabel`、`tags`、`aliases`、`category`）。
2. 在 `modules/tools/rng-arcade.js` 的 `ICONS` 与 `RNG_TOOL_ASSETS` 按同一 `id` 登记 `icon`、`style: './rng-arcade/<id>.css'`、`load: () => import('./rng-arcade/<id>.js')`；缺任一边初始化即抛错。
3. 新建 `modules/tools/rng-arcade/<id>.js`（导出 `mount(host, ctx)`，从 `ctx.sfx` 取共享音效实例并返回 cleanup，建议复用 `util.js` 的随机、计时器与复制工具；在启动 / tick / 落定 / 结果节点调用 `sfx.play(cue)`，减弱动效分支只播结果音，新音色配方加到 `sfx.js`）与 `<id>.css`（独立前缀 `.mod-<short>-*`，补 `@container rng-host` 与 `prefers-reduced-motion` 兜底）。
4. 命令面板、机台墙、筛选、深链、标题与 `tests/command-palette.test.mjs` 的 `RNG_TOOLS` 遍历会自动覆盖；在 `tests/random-arcade.test.mjs` 的 `TOOL_ROOTS` 补根选择器并追加玩法断言。

## 动效清单（对应 `docs/motion.md`）

| 场景 | 时长 / 参数 | 减弱动效 |
| --- | --- | --- |
| 机台卡入场 | 220ms `standard` / `ease-standard`，`backwards`，`--rng-card-index * 55ms` 错峰 | 关闭 |
| 机台卡悬停 / 按压 | 上移 3px（仅 hover:hover + pointer:fine）；按压缩放 0.99 | 关闭 |
| 筛选按钮 / 切换胶囊 | 按钮边框 / 文字 160ms、按压 0.96；选中胶囊滑动与宽高对齐 `--motion-indicator` 420ms | 关闭过渡 / 直接落位 |
| 舞台进入 / 机台墙返回 | 220ms 上浮 8–10px 淡入 `standard` | 关闭 |
| 老虎机滚轮 | 约 520 / 680 / 840ms 依次定格 + 220ms 落定轻弹 | 直接落定 |
| 转盘旋转 | 1400ms `cubic-bezier(0.12, 0.72, 0.12, 1)` 缓出 | 直接落定 |
| 运势翻牌 | 520ms `cubic-bezier(0.22, 0.8, 0.2, 1)` 3D 翻转 | 直接显示背面 |
| 骰子 / 硬币 | 抖动 420ms、翻转 520ms | 直接出结果 |
| 号码球 / 分组结果 | 单颗 260ms、整体 30ms 错峰入场 | 关闭 |
| 黑暗料理三词滚轮 | 700ms 滚动后三格落定 | 直接定格 |
| 电子刮刮乐 | 揭晓粒子与进度条 160ms 过渡；刮开阈值 55% 自动淡出涂层 | 直接揭晓，跳过粒子 |
| 赛博名片 | 模板切换、输入重绘与提示状态 160ms 轻过渡；四模板切换条共享滑块 420ms | 关闭过渡 |
| 夸夸 / 吐槽机 | 模式切换共享滑块 420ms、文案换句轻闪 160ms | 关闭过渡 |
| 能量换算器 | 结果柱状图 420ms 伸展、警报灯一次性闪、盖章弹入一次；不常驻 | 直接落终态 |
| 电子垃圾身份 | 三卡面共享滑块 420ms、画布切换 160ms 淡入；不常驻 | 直接落终态 |
| 抽象词条生成器 | 假 PPT 封面换页 160ms 淡入、进度条 220ms 过渡 | 直接落终态 |
| 状态文字轻闪 | 160ms 透明度 0.55→1、位移 -2px→0 | 跳过 |
| 玩法音效 | 与上述玩法时长同步；静音按钮颜色 / 边框 160ms、按压 0.96 | 跳过过程音只播结果音；按钮关闭过渡 |