# 文件结构、开发规范与样式

> 返回 [项目概览](../README.md) · 文档索引 [docs/README.md](README.md)

## 文件结构

```text
README.md                      项目概览与文档索引（GitHub 仓库首页）
AGENTS.md                      改动前必读：文件归属、改动边界、验证与发布规范
docs/                          功能与开发文档（site-experience / 各模块 / development / PWA 等）
index.html                     唯一入口和 7 个 data-view 视图
app.js                         hash 路由、排序、卡片渲染、模块 JS/CSS 按需加载
data.js                        GAMES / TOOLS 元数据与 SITE_FACTS（建站日期、立绘角色数）
style.css                      站点级样式、视图壳、共用卡片样式
modules/assistant/
  assistant.js                 大肥鱼本地助手：入口、两段式右侧细条、对话面板与本地 FAQ 规则
  assistant.css                大肥鱼助手入口、底部抽屉 / 桌面浮窗与气泡样式
assets/fatfish/fatfish.webp    静态透明大肥鱼立绘（460×994，约 83KB）
assets/fatfish/notify-*.png    192×192 透明表情头像（面板默认用 notify-done.png，其余为状态表情素材）
manifest.webmanifest           PWA 清单（安装到桌面）
404.html                       同风格 404 页面
robots.txt / sitemap.xml       搜索引擎与站点地图
assets/og-cover.png            1200×630 分享封面图
favicon.ico                    根目录多尺寸站点图标（16 / 32 / 48）
assets/icons/                  PWA / 浏览器图标（favicon-16/32 PNG、192 / 512、apple-touch-icon）
data.json                      自动采集的历史余额（由腾讯云函数定时抓取并提交更新）
vendor/spine-webgl.js          Spine 3.8 WebGL 运行时（进立绘馆详情时才注入 <script>）
vendor/mp4-muxer.mjs           mp4-muxer 5.2.2（MIT）单文件 ESM，Wallpaper 视频 MP4 封装
shared/
  dom.js                       HTML 转义等共享工具
  storage.js                   带异常保护的 localStorage 封装
  click-fx.js                  全站克制版点击反馈：控件涟漪、空白光晕与高光碎光
  select.js                    共享自绘下拉组件：原生 select 同步层、桌面锚定菜单 / 手机底部面板、键盘与路由清理
  nav-indicator.js             顶部导航滑动指示圈：aria-current 跟随、宽度贴合、无动画校准与减弱动效
  mode-indicator.js            共享分段控件滑块：420ms 滑动、instant 校准、支持 aria-pressed / aria-checked，测量抵消祖先缩放
  arcade-shell.css             霓虹街机机柜外壳原语（.arc-cabinet / .arc-plate / .arc-key / .arc-lamp）；进游戏时由 app.js 随模块 CSS 一起注入，见 docs/arcade-shell.md
  motion.js                    共享 JS 动效常量：与 style.css 的 --motion-* / --ease-* 对应（见 docs/motion.md）
  extruded-title.js            通用 3D 标题引擎：拖动、惯性、整圈旋转、入页回正、回正、可见性暂停与减弱动效
  hero-title-3d.js             首页 3D 标题适配器：LOOSECK 层叠挤出、深度配置与 viewentered 入场回正
  page-title-3d.js             页面 / 详情标题 3D 复用（只扫描 .view-title）：静态标题扫描、动态标题监听、viewentered 入场回正与长标题换行
  title-depth.js               3D 标题挤出层主题色 / 立绘属性色读取与颜色混合工具
  appearance.js                外观设置：五套主题（强调色 + 底色 / 环境光 / 流动背景）、阅读字号、静态渐变背景（只换背景，含系统减弱动效联动与手动覆盖）与持久化
  edge-rail.js                 手机左边缘细轨：外观设置与命令按钮首次点击弹出、自动缩回（761–960px 及非抽屉布局）
  mobile-nav.js                手机左侧抽屉导航：开关、遮罩 / ESC / 路由关闭、滚动锁、焦点循环与快捷操作
  site-flow.js                 流动背景：纯 WebGL 霓虹等高线流场（主题调色、60fps、游戏路由常驻）、指针波纹、降级与减弱动效
  base-terminal.js             关于页基地终端：时钟、问候、建站天数、模块统计、时间进度与本地每日一言
  load-progress.js / .css     通用模块加载进度条：真实阶段里程碑（样式 / 脚本 / 装配）+ 低频平滑爬升、慢网提示、切角终端 HUD、compact 变体与减弱动效降级（详情 / 立绘馆 / 小工具舱 / 游艺厅共用）
  command-palette.js           全局命令面板：导航 / 游戏 / 工具 / 小工具舱与乱数游艺厅子工具 / 立绘角色搜索、键盘操作与懒加载立绘索引
modules/
  games/
    snake.js / snake.css       贪吃蛇（经典 / 异变双模式、脉冲 / 风险核心、连击、独立最高分）
    tank-battle.js / tank-battle-core.js / tank-battle-audio.js / tank-battle.css  坦克大战（砖块游戏机第十三款：砖块机 9999 in 1 玩法，左 11×24 空战场 + 右 5 列状态面板，5 波后打 BOSS 无限循环，6 种道具，经典单色点阵 / 异变霓虹发光坦克、Web Audio 音效）
    galaxian.js / galaxian-core.js / galaxian-audio.js / galaxian.css  小蜜蜂（砖块游戏机第十四款，方案 A 整块 12×22 全宽点阵战场 + 顶部窄 HUD + 底部状态条：10 列 46 只蜂群原版编队、外侧脱队俯冲、旗舰护航 150/200/300/800 计分、狂暴蜂群与清波循环，经典单色点阵 / 异变霓虹发光蜂群、Web Audio 音效）
    number-merge.js / .css     2048 · 2014 简洁网页风（双模式、方向键 / WASD / 滑动、单步撤销、百搭块与连锁加成、独立最高分）
    freecell.js / .css         空当接龙（Windows 95 经典窗口风：灰立体窗口 + 海军蓝标题栏 + 绿毛毡 #008000，异变深绿黑毛毡 #00160d + 亮绿 #00ff00；8 列 + 4 空槽 + 4 回收位、点选移牌、撤销一步、换牌确认、安全自动收牌、每日同牌、手机今日牌局胶囊、异变超频搬运）
    sudoku.js / .css           数独 · 报纸谜题版面风（经典 / 对角线双模式、唯一解生成、四档难度、笔记 / 撤销 / 3 次提示、暂停与呼吸音效）
    reflex-lab.js / .css       神经反应实验室（反应测试 5 轮 + 舒尔特方格经典 / 异变、本地最佳纪录、轻提示音与静音、手机一屏适配）
    wuyiba.js / .css           吴一把（六猫读招拆招、完美拆招、走位冷却、炸毛能量大招、贴脸三连、异变事件、结算称号与本地记录）
  tools/
    electricity.js / .css      自动余额、今日用量、两日对比、可用天数、周月累计、充值与电价换算
    cooling.js / .css          基地冷却核心：实时天气、冷雾气流、温控旋钮、功耗电费估算与控制台指令
    mini-bay.js / .css         小工具舱工作台：筛选、摘要卡、浮窗 / 工具坞 / 手机抽屉、按需加载与清理
    mini-bay/                  小工具目录：weather.js / .css 天气观测站；text-cleaner.js / .css 文本净化器；whale-talk.js / .css 鲸语鲸言（隐式词表编解码、自定义单字符词表）
    rng-arcade.js / .css       乱数游艺厅外壳：霓虹机台墙、分类筛选、舞台单开 / 返回、深链与标题同步、顶栏音效开关、按需加载与清理
    garden.js / .css           微光花园 v2：Canvas 2D 纵深夜景 + 六种霓虹花卉、萤火虫与偶发蝴蝶 / 鲸鱼彩蛋；静态背景与每朵花离屏缓存、弹性拖动调高与弯曲、点花风铃、双击三连种、长按 600ms 超级绽放、清空二次确认与渐隐撤销、本地存档 `glow-garden:v2`、1200×800 明信片导出、单条底部 HUD 与减弱动效
    cyber-muyu.js / .css       电子木鱼 / 赛博功德舱 v2.1：霓虹插画风内联 SVG 圆润木鱼 / 对称圆胖鲸鱼 / 金青像素槌、接触点按 SVG 几何与槌头锚点校准、等宽模式切换与三枚状态胶囊、木槌弧线落点 + 挤压涟漪粒子、连击暴击 10×（10% + 10 次保底、可关震动）、大肥鱼连击水花与暴击金柱 / 彩虹（硬上限 clamp）、1.6s 连击窗 / 摸鱼暂停 / 10·20·50 里程碑 / 360ms 扫描求签、Web Audio 合成音效与 `mod-cyber-muyu-v1` 本地存储
    rain-window.js / .css      雨窗解压（RAIN_WINDOW.EXE）：Canvas 2D + Web Audio 全本地程序化起雾玻璃窗；霓虹夜雨 / 暖灯房间 / 山雨木窗三场景与三档雨量、80 列雾气网格 + 离屏背景 + 雨滴对象池、擦雾 / 轻点敲窗 / 550ms 长按哈气互斥手势、专注模式自动收起控制条、合成雨声 / 雨滴 / 敲窗 / 远雷、`mod-rain-window-v1` 仅存 scene / rain / sound、弱动效静态雨滴与离开清理
    rng-arcade/sfx.js          乱数游艺厅共享音效引擎：Web Audio 实时合成、静音持久化、停止与销毁
    rng-arcade/                13 台纯本地随机机台：util.js 共享随机 / 计时 / 复制工具；what-to-eat 老虎机、fate-wheel 命运转盘、daily-fortune 每日运势、neon-dice 骰子硬币、lucky-pick 机选一注、team-shuffle 分组抽签、dark-kitchen 黑暗料理、scratch-card 电子刮刮乐、card-forge 赛博名片、praise-roast 夸夸吐槽机、energy-convert 能量换算器、e-waste-id 电子垃圾身份、buzzword 抽象词条生成器（各自 .js / .css，独立前缀）
shared/weather.js              共享天气层：按访客 IP 自动定位（失败回退杭州）、Open-Meteo、按位置 15 分钟缓存与模拟兜底（冷却核心 + 天气观测站共用）
  gallery/
    gallery-data.js            173 角色 / 328 套立绘元数据与 CDN 基址（自动生成）
    gallery.js / gallery.css   立绘馆列表 + 详情、Spine 3.8 WebGL 舞台、双指/滚轮缩放、拖动平移、双击 100%↔200% 切换、角色收藏、随机漫游与 PNG / MP4 壁纸导出
    video-export.js            WebCodecs H.264 能力探测（按宏块数匹配 level）与回压式 MP4 编码控制器
assets/covers/snake.svg        贪吃蛇封面图（黄色砖块游戏机 + 灰绿点阵像素蛇 + 异变霓虹小屏）
assets/covers/tank-battle.svg  坦克大战封面图（左黄经典砖块机空战场 WARNING + 右青异变砖块机霓虹坦克围攻 BOSS，中间 LOOP 循环徽章）
assets/covers/galaxian.svg     小蜜蜂封面图（左黄经典砖块机点阵蜂群 + 右青异变霓虹发光蜂群与金旗舰弹幕，中间 SWARM 46 徽章）
assets/covers/number-merge.svg 2048 网页风封面图
assets/covers/freecell.svg     空当接龙封面图
assets/covers/sudoku.svg       数独报纸风封面图（米黄纸面 + 朱红刊头 + 9×9 墨线棋盘）
assets/covers/reflex-lab.svg   神经反应实验室封面图
assets/covers/wuyiba.png       吴一把封面图（assets/wuyiba/arenas 4 张场景图、fight-*.webp 六猫战斗立绘、audio 15 段真实猫叫 WAV（Freesound 预览裁剪））
assets/covers/electricity.svg  电费管家封面图
assets/covers/cooling.svg      基地冷却核心封面图
assets/covers/mini-bay.svg     小工具舱封面图
assets/covers/rng-arcade.svg   乱数游艺厅封面图（霓虹街机机台墙）
assets/covers/garden.svg        微光花园封面图（霓虹夜色花朵）
assets/covers/cyber-muyu.svg    电子木鱼封面图
assets/covers/rain-window.svg   雨窗解压封面图（640×360 雨夜霓虹窗景、擦痕与玻璃雨滴）
assets/gallery/covers/*.webp   立绘馆 173 张角色列表封面（300×400 透明 WebP，离线渲染）
preview/                       本地界面预览图（已在 .gitignore 中忽略，不入库）
tests/                         回归测试：helpers/browser.mjs、45 套 *.test.mjs（含纯 Node 静态校验）、run-all.mjs、README.md
```

## 开发与维护规范

**动手前先完整阅读根目录 `AGENTS.md`**；本文件各功能章节提供实现细节与验收口径，两者冲突时以实际代码和更严格的要求为准，并同步修正文档。原则是：**原生栈、无构建步骤、模块按需、移动端优先、性能克制、密钥不进仓库**。

### 路由与视图

- 全站是原生 HTML + CSS + ES Modules，无打包和构建步骤；必须通过 HTTP 静态服务器运行，不能直接双击 `index.html`（`file://` 会被浏览器拦截模块加载）。
- **桌面 / 手机导航联动**：桌面 `.site-nav` 与手机抽屉 `.mobile-nav-link` 都使用 `data-nav`，`app.js` 的 `updateNav()` 会同时更新两套 `aria-current="page"`；新增顶级导航时 `index.html` 的内联导航、抽屉导航、`app.js` 的 `VIEW_NAMES` / 路由分支、命令面板索引和助手介绍必须一起改。
- **助手 FAQ 同步**：外观 / 命令面板入口、立绘馆分页规则或“最近更新”发生较大变化时，同步更新 `modules/assistant/assistant.js` 对应回答；手机端入口以右侧 16px 细条的两段式入口为准（首次点开展开头像气泡，再点打开底部面板），不要写回旧的左侧贴边细条。助手专项回归脚本尚未迁入 `tests/`（旧工作区 `assistant_test.mjs` 含过时的高对比断言，清理前不作为门禁）。
- 当前固定有 7 个 `main > section[data-view]` 视图：`portals`、`arcade`、`game`、`tools`、`tool`、`gallery`、`about`。hash 路由解析、`document.title`、导航高亮都在 `app.js` 的 `route()` / `VIEW_NAMES` 中处理。
- 新增游戏或工具只沿用 `#game/{id}` / `#tool/{id}`，不需要新建顶级视图。新增顶级页面时必须同步改：`index.html` 的 `section[data-view]` 与导航、`app.js` 的 `VIEW_NAMES` / 路由分支、`404.html` 的返回入口、`shared/command-palette.js` 的主导航索引，以及 `modules/assistant/assistant.js` 的站点介绍；不要只加 DOM 不加路由。
- 使用 `history.pushState` 的站内导航必须派发 `new CustomEvent('app:routechange')`（立绘馆详情已这样做），否则全局助手和入口收起逻辑收不到路由变化。
- 路由切换由 `app.js` 统一调用上一模块的清理函数；任何模块都不能依赖“上一个页面留下的 DOM / 定时器 / window 监听器”。模块 `cleanup()` 只负责中止请求、定时器、动画帧、Observer 和事件监听等运行时资源，不要自行 `replaceChildren()` 或提前移除影响离场布局的外层 class；跨视图离场时由路由保留最后一帧，并在 200ms 过渡结束后统一清空动态根节点、移除外层 `mod-*` 布局类。同路由切换、减少动态效果或快速连续导航时，路由会立即回收旧 DOM。
- 立绘馆与游戏 / 工具详情模块按需加载期间，视图通过 `:has(> … > .module-load-state)` 保持至少一屏高度（`100vh / 100svh`），防止页面内容尚未挂载时页脚被顶到视口中部闪一下；模块挂载完成后规则自动失效。

### 新增游戏 / 工具模块

1. **元数据**：在 `data.js` 的 `GAMES` 或 `TOOLS` 中追加对象，`id` 使用 kebab-case，并且必须与模块文件名、`app.js` 注册表 key 一致。常用字段：
   - `id` / `title` / `summary`：必填；`summary` 一句话说明玩法或用途；
   - `tags`：数组，卡片最多展示前 4 个；
   - `status`：`available`（可玩 / 可用）或 `wip`（开发中）；`hidden` 会被命令面板跳过；
   - `featured`：布尔值，优先排在列表前面；`order`：数字排序值；
   - `accent`：卡片强调色（hex 或 rgb）；`cover`：封面路径；`coverAlt`：有信息量时填写，纯装饰可留空。
2. **注册与按需加载**：在 `app.js` 的 `GAME_MODULES` / `TOOL_MODULES` 增加动态 `import()`，并在 `MODULE_STYLES` 的 `game` / `tool` 映射里登记 CSS 路径。模块 JS 和 CSS 只在进入详情页时加载，**不要把模块样式链接写进 `index.html`**；`index.html` 只保留全局的 `style.css` 和 `modules/assistant/assistant.css`。
3. **模块文件**：新建 `modules/{games|tools}/{id}.js`，导出 `id`、`title`、`status`、`mount(container)`；`mount` 可以返回清理函数，而且**必须返回函数**，否则 `app.js` 会报错。`id` / `title` / `status` 必须与 `data.js` 一致。手机紧凑视口（`(max-width: 900px), (max-height: 520px)`）下，模块挂载后 `app.js` 会自动把模块根元素（`[data-module-mount]` 首个子元素）对齐到吸顶导航底部 `+4px`；如果模块内有更合适的主交互区（例如乱数游艺厅只在子路由显示的舞台），给该元素加 `data-detail-scroll-target`，模块自身做贴顶定位时用 `offsetTop` 累加而不是 `getBoundingClientRect`，避免路由入场 `translateY` 动画导致落点偏移；桌面端不自动滚动。新模块无需再单独写挂载贴顶逻辑。
4. **清理函数**：释放所有 `window` / `document` 事件监听、`ResizeObserver` / `MutationObserver`、`setInterval` / `setTimeout`、`requestAnimationFrame`，并用 `AbortController` 取消未完成的 `fetch`。切页后不能继续改 DOM 或跑循环。
5. **样式隔离**：模块样式全部使用 `.mod-{module}-*` 前缀（例如 `.mod-snake-*`），不要写裸的 `button`、`canvas`、`img` 等全局选择器；避免覆盖 `style.css` 的全局变量。模块内持久化数据通过 `shared/storage.js` 的 `readJSON` / `writeJSON` 读写，key 使用 `mod-{id}-...` 前缀并带版本号。
6. **封面资源**：在 `assets/covers/{id}.webp|svg` 放置 16:9 封面（建议 400×225；已有吴一把 PNG，2048、空当接龙、神经反应实验室、电费、冷却核心、小工具舱、乱数游艺厅、微光花园、电子木鱼、雨窗解压、砖块方块、贪吃蛇、小蜜蜂 SVG），卡片封面使用 `loading="lazy"`。没有封面时会显示渐变占位，但正式模块应补齐。
7. **小工具舱的二级扩展**：`mini-bay` 仍是单页浮窗 / 抽屉工作台，不新增顶级视图或独立详情页，但子工具支持 `#tool/mini-bay/<id>` 深链。新增工具的统一流程：① 在 `data.js` 的 `MINI_BAY_TOOLS` 追加纯元数据（`id` / `title` / `code` / `desc` / `summary` / `paletteSubtitle` / `tags` / `aliases` / 来源等）；② 在 `modules/tools/mini-bay.js` 的 `MINI_TOOL_ASSETS` 按同一 `id` 登记 `icon` / `style` / `load`；③ 在 `modules/tools/mini-bay/` 添加 `<id>.js`（导出 `mount(container, ctx)`，可返回 cleanup）与 `<id>.css`。**不要改 `shared/command-palette.js` 或 `app.js` 路由**：命令面板索引、别名搜索、深链自动打开、地址栏 / 标题同步都由 `MINI_BAY_TOOLS` 自动继承；`tests/command-palette.test.mjs` 会逐项遍历元数据校验搜索与深链。子工具样式按需注入并带作用域前缀，离开路由由小工具舱统一清理；详见 [`mini-bay.md`](mini-bay.md)。
8. **乱数游艺厅的二级扩展**：`rng-arcade` 是与小工具舱平级的工具合集，桌面为机台墙 + 舞台单开、手机为单列列表 + 舞台，支持 `#tool/rng-arcade/<id>` 深链。新增机台：① 在 `data.js` 的 `RNG_TOOLS` 追加元数据（`id` / `title` / `code` / `category`（`food` / `decision` / `luck` / `create`）/ `desc` / `summary` / `paletteSubtitle` / `source: 'local'` / `sourceBadge` / `sourceLabel` / `tags` / `aliases`）；② 在 `modules/tools/rng-arcade.js` 的 `ICONS` 与 `RNG_TOOL_ASSETS` 按同一 `id` 登记 `icon` / `style` / `load`；③ 在 `modules/tools/rng-arcade/` 添加 `<id>.js`（导出 `mount(host, ctx)` 并返回 cleanup，从 `ctx.sfx` 取共享音效实例，建议复用 `util.js` 与 `sfx.js` 的 `play(cue)`）与 `<id>.css`（独立 `.mod-<short>-*` 前缀 + `@container rng-host` + 减弱动效兜底）。`app.js` 已把 `rng-arcade` 加入 `SUB_TOOL_COLLECTIONS`，命令面板索引、深链、标题与测试遍历自动覆盖，无需再改路由；详见 [`random-arcade.md`](random-arcade.md)。
9. **同步维护入口**：新模块会自动出现在游戏大厅 / 工具箱、命令面板和基地终端的模块统计中；还需要手动在 `modules/assistant/assistant.js` 的 `ALIASES`、`DETAILS` 和「最近更新」文案里补上该模块的别名、玩法说明与更新记录，否则大肥鱼只能列出它、不能回答玩法追问。
10. **立绘馆例外**：立绘馆不走 `GAMES` / `TOOLS`，由 `app.js` 的 `GALLERY_MODULE` / `GALLERY_STYLES` 单独注册，`mount(container, { heroId })` 同时承载列表与详情；`modules/gallery/gallery-data.js` 是自动生成的 173 角色 / 328 套立绘元数据，不要手改单条数据，更新来源数据后重新生成即可。

### 数据、主题与视觉规范

- **视觉方向**：蓝黑赛博霓虹风，保持现有玻璃胶囊、细边框、终端等宽小字和轻量发光；不要引入外部 UI 框架或 CDN 脚本。
- **主题变量**：共享界面和控件优先使用交互强调变量 `--cyan` / `--cyan-rgb` / `--blue` / `--blue-rgb`、`--accent-btn-gradient`、`--text`，以及主题基调变量 `--theme-bg` / `--theme-bg-mid` / `--theme-bg-deep`、`--theme-ambient-1/2/3-rgb`、`--theme-nav-bg` / `--theme-nav-bg-scrolled`、`--theme-flow-a/b/c-rgb`，自动跟随五套外观主题（赛博青 / 霓虹紫 / 薄荷绿 / 琥珀橙 / 赛博粉）。页面壳、导航、标题、按钮、弹窗和共享控件跟主题；模块固有语义色（立绘馆六元素色与角色卡、首页入口卡识别色、电费金黄、冷却核心模式色、游戏画布配色）不要套用主题色。`shared/title-depth.js` 与 `shared/site-flow.js` 都监听 `appearancechange` 实时换色。
- **字号**：根字号固定 `16px`；正文读字号通过 `--reading-scale` 局部缩放，不放大固定控件和棋盘。面向用户的最小字号按「样式」章节执行，不要在模块里写死比全局更小的正文。
- **静态渐变背景**：只是外观设置里的背景层开关，`html[data-contrast="high"]` 仅负责全局：隐藏 `.site-flow` / `.site-grid` / `.site-orb` / `body::after` 并暂停 WebGL rAF，把 `.site-backdrop` 换成当前主题低饱和五色柔雾静态壁纸（5 层径向渐变 + 底部主题三层线性渐变，每套主题的 `--wallpaper-1-rgb` … `--wallpaper-5-rgb`）。新增面板、气泡、弹窗、输入框、入口与模块**不要**写 `html[data-contrast="high"]` 覆盖，也不要改文字、卡片、毛玻璃、按钮、字号行高、装饰动画或模块语义色；只需按普通主题做好样式和 `prefers-reduced-motion` 降级。缺失手动标记时，系统 `prefers-reduced-motion: reduce` 会默认开启静态渐变背景。
- **点击反馈**：按钮、链接、卡片可以复用 `shared/click-fx.js` 的涟漪；新增不需要涟漪的区域（如游戏棋盘、立绘舞台、助手面板）要加入 `SKIP_INTERACTIVE_SELECTOR` 或 `IGNORE_PULSE_SELECTOR`，避免在画布或浮层上闪特效。带涟漪的 `<dialog>` 不要把滚动放在 `dialog` 自身：外层保持 `overflow: hidden; overflow: clip`（不成为滚动容器，让直接挂在 `dialog` 的 `.click-fx-ripple--dialog` 被圆角裁切），滚动交给内层 `.xxx__scroll`（`overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain`）；否则水波纹膨胀会撑出 `scrollWidth` 并在底部闪现横向滚动条。
- **共享滑块**：分段切换（游戏模式、外观弹窗主题色 / 阅读字号等）优先复用 `shared/mode-indicator.js` 的 `initModeIndicator`；用 `aria-pressed` 时保持默认参数，用 `aria-checked` 时传 `activeAttribute: 'aria-checked'`。选中按钮改为透明底只留文字色，高亮全部由绝对定位指示块绘制；首开 / 重开弹窗用 `move(false)` 瞬时定位，点击与存储事件用 `move(true)`，减弱动效直接落位；静态渐变背景不改滑块样式。测量会按容器 `offsetWidth / offsetHeight` 抵消祖先 `scale()`，弹窗入场动画期间不需要延迟测量。
- **共享下拉**：需要自绘下拉时不要手写一套弹层，直接复用 `shared/select.js`：对原生 `<select>` 调用 `enhanceSelect(select, { label, eyebrow, sheetTitle })`，或用 `enhanceAllSelects(root, options)` 批量增强。原生 select 留在 DOM 作为布局尺寸和取值同步层；返回的控制器可通过 `refresh()` 在原生值变化后同步触发器文本，模块 cleanup 时调用 `destroy()` 还原并销毁体层浮层。默认强调色跟随站点主题 `--cyan` / `--cyan-rgb`；立绘馆是首个接入模块（职业 / 初始星级 / 排序 / 手机详情形态），通过 CSS 映射 `--ui-select-accent*` 到 `--mod-gallery-accent*` 并按 `--ui-select-*` 变量映射底色、圆角、字号、内边距。静态渐变背景与减弱动效由共享样式兜底。手机底部面板遵循统一的遮罩与防穿透规范：全屏可点击深色遮罩（`z-index` 10004，面板 10005）+ opacity/visibility 过渡同步（不靠 `hidden` 硬切）；点空白只关闭不穿透（遮罩拦截 pointer/touch/wheel，关闭后 380ms 尾随点击守卫吞掉连点，点其他下拉触发器可立即放行）；打开时其它 body 顶层节点 inert + aria-hidden、触发器所在祖先仅禁用 pointer-events 以保留焦点，`body` 切 `position:fixed` 锁滚动并在关闭后精确还原滚动位置；面板本身拦截手势冒泡、列表 `overscroll-behavior:contain` + `touch-action:pan-y`、拖动超过 8px 不触发选项点击；`role=dialog` / `aria-modal=true` / ESC / 焦点归还 / 关闭按钮 ≥44px。新增自建弹层也须遵守同一套规范。

### 移动端、性能与资源规范

- **移动端判定**：常规布局断点统一使用 `(max-width: 960px), (orientation: landscape) and (max-height: 520px)`，手机左侧抽屉导航使用 `(max-width: 760px), (orientation: landscape) and (max-height: 520px)`；两侧布局需在 320px、390px、844×390 横屏和 1280px 桌面下都不横向溢出。手机输入框保持 `16px` 字号，防止 iOS 自动放大；底部弹窗和抽屉考虑 `env(safe-area-inset-*)`。
- **悬浮入口与抽屉导航**：桌面端固定入口放右下角；761–960px 平板窄屏保留左侧 16px 细轨（外观 + 命令）；抽屉布局下隐藏左侧细轨，把搜索 / 外观放到顶部图标和抽屉底部快捷入口，右侧大肥鱼 16px 细条保持不变。进入 `#game/{id}`、`#gallery`、`#gallery/{id}` 时桌面端助手入口自动隐藏；不要新增会遮挡棋盘 / 立绘舞台的大块固定浮层。抽屉属于弹窗语义：必须保留遮罩 / ESC / 关闭按钮 / 路由切换关闭、背景滚动锁、焦点循环和关闭后焦点归还，并补减弱动效样式。
- **性能红线**：不要新增 `backdrop-filter`（卡片玻璃用渐变 + 边框 + 阴影模拟「仿玻璃」）；不要新增常驻 `requestAnimationFrame`、持续呼吸 `box-shadow` 动画或大面积模糊；动画优先只改 `transform` / `opacity`。页面不可见、路由切走或元素离开视口时，计时器和渲染循环要暂停或停止。
- **动效规范**：交互过渡统一使用 `style.css` 的 `--motion-press / fast / standard / emphasis / indicator` 与 `--ease-fast / standard / emphasis` 令牌，JS 补间使用 `shared/motion.js` 的 `MOTION` 常量；具体元素矩阵、例外和新增功能必填动效清单见 [motion.md](motion.md)。
- **减弱动效**：所有新增动画和过渡必须写 `@media (prefers-reduced-motion: reduce)` 关闭或缩短；JS 动画要读取 `matchMedia('(prefers-reduced-motion: reduce)')` 并支持运行时切换；未手动选择外观背景模式时，减弱动效会自动开启静态渐变背景并暂停流动背景，手动开关结果仍优先。
- **按需加载**：大资源（Spine 运行时、立绘素材、模块样式、命令面板的立绘索引）只在需要时加载；图片加 `loading="lazy"` 与明确宽高；大体积 WebGL / 模型 / 视频导出代码不进首屏。
- **资源预算**：首屏不新增同步阻塞 JS/CSS；新路由模块的 JS 与 CSS 继续动态 `import()` / 按需加载，不把模块样式链接塞进 `index.html`。新增数据文件不要写进首屏同步脚本，预计超过约 100 KB 且只在单个模块使用时改按需 `import()` 或 `fetch`；`gallery-data.js`（约 65 KB）已随立绘馆模块按需加载，不需要改成流式 JSON。新增或替换图片先看实际显示尺寸与体积，优先 WebP、`loading="lazy"` 与明确宽高；静态封面和助手图保持百 KB 级以内，不按固定像素边长硬砍（现有 `fatfish.webp` 为 460×994 / 约 82 KB，要兼顾高分屏清晰度）。
- **资源约束**：优先原生 SVG、CSS 和轻量 WebP；不引入新的第三方 CDN 依赖；静态封面和助手图控制在百 KB 级以内。暂不注册 Service Worker（GitHub Pages 已有约 10 分钟缓存，避免旧版本难刷新）。
- **无障碍**：弹窗使用原生 `<dialog>` 或等价焦点管理，支持 `Esc`、点击遮罩、关闭按钮和关闭后归还焦点；动态消息使用 `aria-live`；图标按钮必须有 `aria-label`，装饰图 `alt=""`；键盘操作（`Enter` / `Space` / 方向键）不能破坏默认滚动。

### 大肥鱼助手维护

- 当前助手是**纯本地 FAQ 模式**：不请求 API、不联网、不写 `localStorage`，所有输入和回复都用 `textContent` 渲染，不解析 HTML；站内跳转仅允许 `#` 开头的 hash 链接。
- 新增或调整站点内容时，除了更新 `data.js` / 页面文案，还要同步检查 `modules/assistant/assistant.js` 的：`QUICK_QUESTIONS` 快捷问题、`ALIASES` 模块别名、`DETAILS` 玩法说明、`FAQ` 规则和「最近更新」文本；游戏 / 工具列表和立绘数量会自动读取 `GAMES` / `TOOLS` / `SITE_FACTS`，不需要重复写死。
- 暂时不要把大模型 API Key 放进前端。后续接入 AI 时按 [`assistant.md`](assistant.md) 的「未来接入 AI 的硬规则」实现（服务端代理、环境变量保存 Key、Origin 白名单、按 IP/全局限流与预算封顶、输入输出限制与文本转义、本地 FAQ 兜底）。

### 电费数据与密钥安全

- `data.json` 是公开静态文件，只保存 `{time, balance}`，不要写入账号、表号、Cookie、抓取地址或 Token。它由腾讯云函数定时抓取并提交更新，**不要手动编辑 `data.json`**，避免与云函数的自动提交冲突；本地提交前先 `git pull --rebase origin main`。
- 抓取目标地址、登录凭据、GitHub 写入 Token 只放在腾讯云函数的环境变量或私有配置中，不写进 README、前端代码、注释、提交信息或任何公开文档；如果文档需要举例，使用 `https://example.com/...` 占位。
- GitHub Token 使用最小权限（仅当前仓库 contents 写）；腾讯云函数只开定时触发器，不开无鉴权公网 HTTP；日志打印脱敏后的错误，不输出完整请求 URL 或响应页面。如果未来发现敏感信息进入提交，仅改当前文件不够，要评估是否改写 Git 历史。

### 测试、发布与文档

- 提交前本地启动 `python -m http.server`，至少手测：桌面 1280px、手机 390px、320px 小屏、844×390 横屏，检查无横向溢出、无控制台报错、触摸点击可用；涉及外观时切换 5 套主题（检查底色 / 导航 / 按钮 / 共享控件与流动背景同步，立绘馆元素色不变）+ 三档字号 + 静态渐变背景（只换背景、壁纸预览条随主题一致、减弱动效默认 / 手动优先），涉及动画时测试 `prefers-reduced-motion`。
- 关键交互回归已迁入仓库 `tests/`（Node 22+ + Chromium，无 npm 依赖）：`node tests/run-all.mjs` 运行全部，或单独运行 `node tests/gallery-enhance.test.mjs`；支持 `--site` / `--chrome` / `--shots` 参数和 `SITE_ROOT` / `CHROME_BIN` / `TEST_SHOTS_DIR` 环境变量。当前套数、总项数与逐套覆盖统一以 [`tests/README.md`](../tests/README.md) 为准；站点与 CDP 都使用随机空闲端口，截图默认写系统临时目录，不入库。新增模块时至少验证进入/离开路由后没有残留监听器和定时器，并把稳定回归补进 `tests/`；新增或调整游戏 / 工具后先跑 `node tests/module-registry.test.mjs`（纯 Node，校验 `data.js`、`app.js` 注册表、`MODULE_STYLES`、模块导出与封面是否一致，漏注册直接失败）。
- 发布流程：`git add` → `git commit`（沿用 `feat:` / `fix:` / `docs:` / `refactor:` 前缀）→ `git pull --rebase origin main` → `git push origin main` → 等 GitHub Pages 构建约 30–60 秒，用带时间戳参数的 `curl` 检查关键文件；CSS 可能有约 10 分钟缓存，必要时强制刷新。
- 用户可见的改动要同步更新：`README.md` / `docs/` 对应章节 / 文件结构、`index.html` 关于页「建造日志」与 `NOW.md` 状态；如果改了游戏 / 工具数量，检查 `shared/base-terminal.js`、命令面板和大肥鱼助手的显示是否一致。旧版多余的动态助手脚本、运行时与模型资源已全部移除，不再保留回滚副本；新功能不要重新引入大型运行时。
- **建造日志写法**：`index.html` 的 `.build-log__item` 每条正文保持 1–2 句短摘要、不超过 70 字，只写「改了什么 + 用户能感知到的变化」；不写测试项数、CSS 选择器、文件路径和实现细节（这些留在 `docs/` 与 `AGENTS.md`）。默认只展示最近 8 条，更早条目由 `app.js` 的 `initBuildLog()` 折叠，按钮数量自动按实际条数计算；新增条目后确保 HTML 中第 9 条起带 `hidden`、按钮初始文案与条数一致。

## 样式

- 根字号固定 `16px`，正文 `1rem / 1.7`；外观设置中的「阅读字号」通过 `--reading-scale` 局部放大正文类文本（标准 1.0× / 大 1.15× / 特大 1.3×），不改变根字号与固定控件布局。
- 面向用户的字号使用 `rem`；导航和状态至少 `0.9rem`，卡片标题至少 `1.15rem`，简介至少 `0.9rem`，标签至少 `0.8rem`。
- 等宽字体栈包含 `Microsoft YaHei`、`PingFang SC`、`Noto Sans SC`，中文不会落到不可读的等宽字体。
- 标题层级、字体栈与 3D 标题使用门槛统一记录在 [typography.md](typography.md)：L0 首页品牌字、L1 页面主标题（`.view-title`，含关于页）、L2 2D 区块标题（`.section-title` / `.about-block__title`）与卡片小标题（`.about-panel__title`）、L3 卡片 / 条目标题、L3b 弹窗标题、L4 微标签；3D 只给首页 `h1` 与每路由唯一的 `.view-title`。
