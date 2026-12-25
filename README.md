# MY GEEK BASE / 数字基地

原生 HTML + CSS + JavaScript 搭建的个人门户。游戏与工具使用 hash 路由、数据驱动卡片和独立模块文件，可直接部署到 GitHub Pages。

## 本地运行

项目使用 ES Modules 和动态 `import()`，不能直接双击 `index.html`（浏览器会拦截 `file://` 模块加载）。在项目根目录启动静态服务器：

```powershell
python -m http.server 8000
```

然后打开 `http://localhost:8000/`。

## 路由

| Hash | 视图 |
| --- | --- |
| 空 / `#portals` | 首页入口 |
| `#arcade` | 游戏大厅卡片列表 |
| `#game/{id}` | 游戏详情 |
| `#tools` | 工具箱卡片列表 |
| `#tool/{id}` | 工具详情 |
| `#gallery` | 立绘馆：角色立绘列表（筛选 / 搜索） |
| `#gallery/{heroId}` | 立绘馆：角色立绘详情（如 `#gallery/streamer_girl`） |
| `#about` | 关于我 |

非法 hash 会自动回退到 `#portals`。切换视图时会清理上一个模块，然后回到页首、更新标题并聚焦当前 `h2`。

页面切换时，旧视图先叠上一层约 220ms 的暗色遮罩，新视图从下方 16px 处淡入并上浮；整个进入动画约 440ms。顶部导航的当前项使用独立的高亮层做淡入/缩放过渡，不改变导航尺寸。系统开启“减少动态效果”时会跳过这些动画，直接切换。

## 小游戏

- `#game/snake` 霓虹贪吃蛇：Canvas 渲染，支持键盘方向键 / WASD、触屏滑动与虚拟方向键；桌面、手机竖屏和手机矮横屏都会在启动后自动适配可视区域，手机端控制面板合并为单一容器，矮横屏改为棋盘与方向键左右并排。
- `#game/number-merge` 霓虹 2048：4×4 数字网格，支持方向键 / WASD、鼠标 / 触屏滑动、新游戏、单步撤销、本地最高分（`mod-number-merge-best`）、合成 2048 后继续挑战以及无路可走时的结束与撤销。启动后同样会按桌面两栏或手机单列自适应棋盘尺寸，手机端分数栏压缩为四列，按钮保持大触控区；矮横屏下棋盘与紧凑操作按钮左右并排，保证一屏可玩。

## 立绘馆

`#gallery` 是《坎公骑冠剑》角色立绘展示模块：173 位角色、328 套 Spine 骨骼立绘（330 个「角色-套」组合，个别角色共用同一套素材），以「列表页 → 详情页」的形态接入，和游戏大厅共用同一套 hash 路由、视图切换动画与滚动逻辑。入口是顶级导航第 4 项「04 立绘馆」（「05 关于我」顺延为最后一项）和首页第 3 张入口卡（`portal-card--gallery`，mint 强调色）。

### 列表页（`#gallery`）

- 左栏筛选面板（桌面端吸顶，可点击标题折叠）：搜索框（匹配中文名 / 英文名 / 角色 id）、职业（战士 / 射手 / 辅助 / 坦克）、初始星级（3 / 2 / 1 星）、属性 chips（全部 / 火 / 水 / 土 / 光 / 暗 / 虚）、实时计数 `x / 173 位角色` 与「重置」。
- 右侧自适应卡片网格（`auto-fill, minmax(152px, 1fr)`，桌面约 5 列、手机 2 列）：卡片封面为本地 `assets/gallery/covers/<heroId>.webp`（300×400 透明 WebP，共 173 张约 4 MB），由本地已下载的 Spine 立绘离线渲染首套形态的首帧得到，清晰不糊；原站 36px `portraits.webp` 精灵表只在封面加载失败时按需加载兜底。卡片带属性配色、`HERO_xxx` 编号与立绘套数角标。
- 卡片链接为 `#gallery/{heroId}`，可直接分享单角色链接；筛选条件在模块存活期间保留，从详情点「← 返回立绘馆」会恢复列表滚动位置。
- 角色收藏：每张卡片右侧的心形按钮（独立于跳转链接）和详情页头部的「收藏 / 已收藏」按钮都可以切换收藏，状态同步到筛选面板的「只看收藏」筛选按钮（带收藏数量，可与搜索、属性、职业、星级叠加；收藏为空时给出空状态引导），并监听 `storage` 事件做同标签页多窗口同步。收藏只保存在本机 `localStorage` 的 `mod-gallery-favorites-v1`（合法角色 id 的去重数组），换设备或清站点数据不会同步。
- 随机漫游：筛选面板下方独立的结果栏带「随机」按钮（手机端筛选折叠时也可见），从当前筛选结果中随机抽一位跳转；详情页分页器为「上一 / 随机 / 下一」三列，随机时会排除当前角色，命中后提示「随机到：{角色名}」并原地切换。筛选结果为空或只剩当前角色时不跳转，改用轻提示说明原因。
- 手机竖屏详情页把立绘形态收纳为舞台顶栏的原生下拉框，动画、暂停、复位与缩放滑块压缩为舞台下方的一排控制条，并按视口高度微调舞台宽度，滚动到舞台后立绘与全部控件可同屏显示。
- 过渡动效：筛选面板用 JS 接管 `<details>` 开合，做高度 + 透明度过渡（约 260ms）并旋转箭头，详情页窄屏展开/收起时匹配结果面板同步淡入淡出；搜索输入 130ms 防抖，筛选结果前 10 条错峰淡入；卡片封面加载完成淡入、按压缩放，属性按钮/形态/动画 chips 带按压反馈；原地切换角色约 100ms 淡出 + 220ms 淡入，切换形态时状态遮罩与画布同步淡入淡出；“复位”和双击放大都用 220–240ms 补间过渡（复位回到 100% / 原点，双击放大以落点为锚点）；以上均遵循 `prefers-reduced-motion`。
- 列表页底部有数据来源与非商业声明（原站 GTLibrary 链接、GitHub 源仓库链接）。

### 详情页（`#gallery/{heroId}`）

- 左侧（桌面端吸顶）保留与列表页共用的同一套筛选面板，以及「MATCHED // 筛选结果」角色列表：筛选条件实时生效，点击结果行或右侧「上一 / 下一角色」会原地切换角色（`history.pushState` 更新 hash，不丢筛选条件、不打断当前滚动位置，直接刷新或分享链接也能定位到该角色）。窄屏下筛选面板默认折叠，展开后显示筛选框与匹配列表，选中角色后自动收起并回到舞台。
- 详情页顶部角色简介为三枚标签（属性 / 职业 / 初始 ★★★）+ 大号中文名 + 英文名；14 位没有英文名数据的角色自动省略英文名行。六属性配色沿用原站色卡：火 `#e4a17d`、水 `#80b9df`、土 `#a7bc81`、光 `#dfc777`、暗 `#b69edb`、虚 `#adb5c4`，按下态属性筛选按钮为 `12%` 同色底 + 实色描边。
- 中间 3:4 舞台（`overflow: hidden`，宽度 `min(100%, 470px, 66vh)`）：背景图 + WebGL 画布 + 状态层；右侧控制栏依次是「立绘形态」按钮组、「动画」chips（待机 / 入场）、暂停 / 复位、缩放滑杆（50%–200%）、角色档案、上一 / 下一角色。
- 收藏与随机：头部 `.detail-meta` 右侧同一行放「收藏 / 已收藏」和「导出壁纸」两个按钮（手机端不增加行高）；收藏状态与列表页、侧栏筛选、跨窗口同步。
- 导出高清壁纸：详情页头部「导出壁纸」打开原生 `<dialog>`（桌面居中弹窗，手机底部面板），内置当前形态的实时预览；可选比例与清晰度——3:4 `1080×1440` / `2160×2880`、9:16 `1440×2560` / `2160×3840`、16:9 `2560×1440` / `3840×2160`，输出无损 PNG、默认纯净无字无强制水印；桌面默认 16:9、手机默认 9:16，文件名 `角色名_形态名_宽x高.png`。导出会按当前选中的形态、动画姿态和缩放/平移重新以目标分辨率渲染 Spine 画布（不是截图放大），背景图按舞台 `cover` 规则裁切并沿用平移缩放；背景通过 CORS 依次从原站 Pages 和各镜像拉取并短时缓存，全部失败时回退深色径向渐变并在弹窗内提示。桌面与安卓走 Blob 链接下载；iOS 优先 `navigator.share` 分享文件，不支持或失败时在弹窗内展示结果图并提示「长按图片保存到相册」。超过 WebGL 视口/显存上限时提示改用高清档。
- 同一角色多套立绘（原版 / 晋升 / 日服 / 开花 / 时装等；文件名带 `_kong` 的走 `resources/illust-jp/`，其余走 `gtasset/assets/illust/`）以按钮组切换，切换时释放旧 atlas 与贴图并重置缩放；`illust_china_hero_girl` 的 PNG 文件名与原图集不同，数据里用 `png` 字段做了别名。`illust_twins_android`（双胞胎机器人妮芙缇原版立绘）的 `.atlas` / `.bytes` 按原站 `resources.js` 的别名改走 `resources/spine-recovered/` 修复版（`gtasset` 里的原文件无法被 Spine 3.8 解析），贴图仍走 `gtasset`；其列表封面也已改用原版立绘渲染。
- 渲染管线沿用单角色查看器已验证的参数：贴图本身就是预乘 alpha，上传时 **`UNPACK_PREMULTIPLY_ALPHA_WEBGL = false`**（不能再压暗一次）、`renderer.premultipliedAlpha = true`、混合 `ONE / ONE_MINUS_SRC_ALPHA`、2× 超采样画布（上限 4096，放大时同步提高底片分辨率），因此人物身上不会出现接缝黑线。
- 取景与原站一致：在动画 t=0 帧按 `figureBounds` 只量身体部件（排除 fx / particle 等特效层与低透明度、非 Normal 混合的 slot），身体框宽占 92%、高占 90%；背景图 `object-fit: cover; object-position: 50% 100%`，和立绘共用同一套 `translate(pan) scale(zoom)`。
- 交互照搬原站 SpinePreview：滚轮以盒子中心为锚点缩放（50%–200%）、按住拖动平移（不设范围限制，超出舞台裁掉不显示）、方向键每次微调 20px、`+`/`-` 缩放、`Home` 或 `0` 复位；双击在 100% 与 200% 之间切换（放大以双击落点为锚点，两个方向都走 220–240ms 补间），滑杆与舞台读数同步。
- 旋转设备或调整窗口时由 `ResizeObserver` 重新计算画布尺寸；离开详情或切换路由时 `cleanup` 会取消 RAF、abort 未完成的请求、`dispose` atlas / renderer / shader 并 `loseContext`。

### 素材加载（外链，不占本仓库）

- 本仓库只放元数据 `modules/gallery/gallery-data.js`（66 KB）、运行时 `vendor/spine-webgl.js` 和 173 张列表封面 `assets/gallery/covers/*.webp`（约 4 MB），1.22 GB 的立绘源文件不入库。
- 原站 GitHub Pages 只托管小文件：`resources/previews/portraits.json|.webp` 和 `gtwiki/backgrounds/*.png` 优先走 `https://crystal203.github.io/gtlibrary/`；bulk 资源（`.atlas` / `.bytes` / 图集 `.png`）不在 Pages 上，按 `fastly.jsdelivr.net` → `gcore.jsdelivr.net` → `testingcf.jsdelivr.net` → `cdn.jsdelivr.net` → `raw.githubusercontent.com` 的顺序回退，单次 7 秒超时、整轮失败后再重试一轮，并记住上一次成功的镜像。
- 全部请求走 CORS fetch / blob，贴图经 blob URL 解码后交给 WebGL；切换形态或离开页面时 `AbortController` 会中断未完成的请求。
- 如果所有镜像都不可达，舞台会显示「资源节点不可达」和「重试」按钮，不影响站点其他模块。
- 版权说明：立绘与背景素材版权归《坎公骑冠剑》（Kong Studios / Kakao Games 等）所有，这里仅通过原站公开 CDN 外链做个人非商发展示。

## 全站过渡动效

- **首页入口卡片**：4 张入口卡以 600ms 淡入上浮入场，延迟依次为 40 / 100 / 160 / 220ms；鼠标或手指按下时缩放到 0.985 并同步边框与图标反馈，松手回弹。
- **游戏大厅 / 工具箱卡片**：每次进入列表时按已有的 `--i` 序号以 55ms 错峰上浮淡入（最多累计 8 档），封面图加载完成后淡入并从 1.015 缓动到原尺寸；可用卡片按压时同样有 0.985 缩放、边框和阴影反馈，WIP 禁用卡不参与动效。
- **吸顶导航**：页面滚动超过 12px 后给 `.site-header` 切换 `.is-scrolled`，导航背景、边框和阴影在 320ms 内渐变加深；滚动监听只有 1 个 passive 监听器，并用 `requestAnimationFrame` 合并更新，路由切回顶部时立即复位状态。
- **电费管家**：首次加载或同步后金额变化时，今日、昨日同期、当前余额、本周、本月、日均数字用 560ms cubic-out 缓动滚动到新值并伴随短暂数字光晕；实际同步成功时卡片轻微高亮；同步按钮进入加载态后禁用、旋转刷新图标并显示“同步中”，电价输入聚焦时有高亮边框；首次渲染的充值记录按 45ms 错峰淡入，后续实时同步新增的充值行会高亮淡入。
- 以上动效都只改变 `opacity` / `transform` / 颜色与阴影，并遵循 `prefers-reduced-motion`：开启减弱动效后直接显示终态，不执行错峰、补间、旋转或按压位移。

## Live2D 看板娘

页面右下角有一个全局 Live2D 看板娘，它不属于任何 hash 视图。桌面端和移动端首次打开都默认隐藏，只保留右下角「看板娘」入口，点击后才加载模型与运行时；加载过之后，本次标签页会话内刷新会按用户选择自动恢复。桌面端首页、列表页和工具页会保留角色；进入 `#game/{id}` 游戏详情或 `#gallery` 立绘馆时自动收起，避免遮挡棋盘、触控区域和立绘舞台，离开后自动恢复。移动端入口改为右下角 48px 图标按钮（带安全区偏移），并在 `#tools` 工具列表、`#tool/{id}` 工具页与 `#about` 关于我页同样收起，避免遮挡表单和卡片。

| 操作 | 效果 |
| --- | --- |
| 左键点击角色 | 按模型内点击区域触发不同动作：头部、左手、右手、下半身/尾巴各有独立动作池；点击与拖拽会区分 |
| 右键点击角色 | 在指针附近打开动作菜单；10 个动作全部可选，支持键盘方向键、Home/End 和 Escape |
| 鼠标拖拽 | 移动角色；松手后按速度继续滑动，碰到视口边缘会反弹 |
| 右上角菜单按钮 | 打开同一动作菜单；可用“隐藏角色”收起，再用右下角“看板娘”按钮恢复 |
| 移动端首次打开 | 默认不显示、不加载模型；点击右下角图标按钮后再加载并显示 |
| 加载失败 | 组件收起，右下角按钮变为“重试加载”，再次点击会重新初始化模型 |
| 移动鼠标 | 角色眼睛和头部平滑跟随指针；离开/失焦后回到正视 |

实现要点：

- 首次访问只渲染右下角轻量入口（移动端为图标按钮），不请求 PixiJS、Cubism 运行时、模型和纹理；点击入口后立即加载 `vendor/live2d/` 与模型，加载期间显示加载态，不阻塞首页首屏。如果直接打开游戏详情或立绘馆，角色和运行时都不会加载，离开后只显示入口按钮。
- 纹理分三档按设备选择：移动端或开启“省流量”/ 2G 网络时用 `model-1k.json`（约 0.7 MB）；普通桌面默认用 `model-2k.json`（约 1.6 MB），失败回退 `model-1k.json`；只有 `devicePixelRatio >= 1.5` 的高分屏才用 `model-hd.json`（约 3.9 MB），失败回退 `model-2k.json`。
- 显示/隐藏状态写入 `sessionStorage`（`live2d-companion-visibility`）：只记当前标签页会话，新开标签页或新会话重新从“看板娘”按钮开始，不会自动下载 15 MB 的模型；会话内点过“显示”后刷新会恢复显示，点过“隐藏角色”后刷新保持收起。
- 模型清单不再引用不存在的 `Exp3/` 表情文件；待机动作 `Animation/IDLE.motion3.json` 由 7 条参数曲线合成（8 秒循环，角度、身体微摆与呼吸），确保 `Idle` 循环真正生效。
- 修正后的 4K 源图备份在 `assets/live2d/backup/texture_00.current.png`；`texture_00.png` 右上角的黑色鼻影已擦除，HD/2K/1K WebP 均由修正后的原图重新导出。
- `texture_00` 的鼻影修复只清除透明贴图区中的黑色长条，保留眼部、脸部轮廓和灰色鼻影；备份目录保留当前 4K 版本，便于后续重新导出。
- `assets/live2d/Actions/` 是 10 个动作的一次性副本（7 个手部动作 + 3 个特殊动作，`Meta.Loop = false`）；原始 `Animation/` 文件没有改动。`Idle` 仍循环播放。
- 10 个动作始终可选，不再按手部状态禁用；连续点击会先合并，松开后再按点击区域播放。
- 特殊动作包括害羞、爱心眼、生气，位于菜单的 `特殊 / SPECIAL` 组；它们通过一次性 motion3 驱动头部角度和表情开关参数。
- 点击区域按模型实际渲染边界归一化：头部随机害羞/爱心眼/生气，左手随机举手/放下手，右手随机竖指/收指/狗尾草，下半身或尾巴触发挣脱，身体其他区域只显示吐槽气泡。
- 鼠标移动通过 `model.focus()` 驱动 Cubism 的焦点控制器，眼睛和头部平滑跟随；气泡为独立的固定定位元素，带 Q 弹缩放，不会撑开页面。
- 角色底部有柔和的悬浮阴影，画布使用 CSS 上下微浮动呼吸动画；均只改变合成层，不触发布局。
- 拖拽只改变 `transform`，不触发页面布局；惯性使用 `requestAnimationFrame`，速度低于阈值自动停止。桌面 60fps，移动端和减少动态效果模式降到 30fps。
- 页面隐藏、切换标签页或收起角色时暂停渲染；恢复时继续。未使用 `backdrop-filter`、大面积模糊或持续重绘的阴影动画。
- 没有 WebGL 或模型加载失败时只隐藏小组件，不抛页面级异常；动画失败不会影响其他页面功能。
- 控件支持键盘：聚焦角色后 `Enter` / `Space` 播放随机动作，`Shift+F10` 或菜单键打开菜单。

- 视觉上作为“全息投影”融入站点：画布加冷色轮廓光（两层短距 drop-shadow），角色脚下有投影底座与呼吸光束；扫描线和冷色泛光用径向蒙版收在角色范围内，不铺满整个舞台矩形，也不使用 `backdrop-filter`。
- 动作菜单改造成命令行面板：每项展示 `> /act raise-hand`、`> /sys hide` 这类指令，顶部有终端标题栏，底部保留 `ESC 关闭 · ↑↓ 选择 · Enter 执行` 提示；原有 `role="menu"`、方向键、Home/End、Escape 和点击行为不变。
- 说话气泡改为系统日志样式（`SYS.LOG // LIVE2D` + `> 台词`），并使用短促滑入代替 Q 弹动画。`positionBubble()` 读取模型实际边界：优先贴在头部左侧、尾巴指向角色；左侧放不下时依次回退到角色上方和右侧，并随可用空间自动调整尾巴位置。

模型清单只保留 `Motions` 引用，角色参数和物理未改写；仅擦除了 `texture_00` 中导致黑鼻的透明贴图区域。`Exp3/` 下 23 个表情源文件没有随仓库提交，清单中对应引用已移除；日后把表情文件补回来，可以再在菜单里接入独立表情入口。点击区域、气泡文案和动作池定义在 `live2d.js` 顶部的 `REGIONS` / `ACTION_LINES` 中，调整区域阈值时同步更新这里即可。

## 电费自动采集

`#tool/electricity` 只保留自动采集数据，顶部展示当前余额、今日已用、昨日同期和两日累计用量曲线；下方补充余额可用天数、本周/本月累计及环比、近 7 天日均、电价换算（默认 0.538 元/度，可在页面修改并保存在本机）和自动识别的充值记录。采集与展示是分开的：

1. `.github/workflows/scrape.yml` 每 2 小时的第 5 分钟运行一次，也可以手动触发。
2. `scrape.py` 从计量表页面读取“剩余金额”，把 `{time, balance}` 追加到根目录的 `data.json`，然后由 Action 自动提交、推送。
3. 静态页面只在用户打开电费工具时，向同源地址请求一次 `data.json`。浏览器不会直接访问外部缴费页面，因此没有 CORS 或第三方页面卡顿问题。

### 首次部署

1. 把项目推到 GitHub，确认包含 `.github/workflows/scrape.yml`、`scrape.py` 和 `data.json`。
2. 仓库 **Settings → Actions → General → Workflow permissions** 选择 **Read and write permissions**，否则 Action 无法推送 `data.json`。
3. 确认 GitHub Pages 的发布源是同一分支的根目录（通常是 `main`）。如果 Pages 使用其他分支，请同时调整工作流里的 checkout/push 目标。
4. 打开仓库 **Actions → Scrape electricity balance → Run workflow**，先手动跑一次。之后会自动按计划执行。
5. 如果分支保护规则禁止 `github-actions[bot]` 直接推送，需要给该机器人放行，或改用受保护分支的 Pull Request 流程。

工作流的 cron 按 **UTC** 调度；`scrape.py` 写入 `data.json` 时会转换为 **UTC+8（北京时间）**，所以页面显示的“最后更新”和记录时间都是本地时间。

本地测试抓取：

```powershell
python -m pip install requests curl_cffi
python scrape.py
```

### GitHub Actions 返回 405 时

如果本地直接打开计量表页面正常，但 Action 在 `Fetch balance` 步骤报：

```text
405 Client Error: Not Allowed for url: https://www.wap.cnyiot.com/nat/pay.aspx...
```

这通常不是脚本正则或页面结构问题，而是上游 **Alibaba Cloud WAF 对 GitHub 云出口 IP 的拦截或临时限流**。同一个请求从当前国内网络访问仍会返回 `200`。检测到这种情况时：

1. **不要连续手动重跑。** 短时间内重复触发可能延长临时封禁。先等待 30–60 分钟，让下一次定时任务尝试。
2. **配置固定出口代理（推荐）**：在 GitHub 仓库 **Settings → Secrets and variables → Actions** 新建 `SCRAPE_PROXY_URL`，填入一个可访问该站点的 HTTP(S) 代理地址（例如中国境内的稳定出口）。工作流已经把这个 Secret 传入脚本，`requests` 和 `curl_cffi` 都会走该代理。
3. **换到非 GitHub 云出口**：使用家里/办公室的常开设备运行 GitHub Actions self-hosted runner，或在本地定时运行 `python scrape.py` 后提交 `data.json`。这是最稳定的长期方案。
4. 如果服务商提供正式 API，优先使用正式 API，而不是抓取 HTML 页面。

脚本现在在 GitHub Actions 环境中使用 `curl_cffi` 的浏览器 TLS 指纹发起**一次**请求；如果 `curl_cffi` 安装失败则退回 `requests`。不会再降级到 HTTP，也不会从同一 runner IP 连续打两次，避免延长 WAF 限流。请求失败时只退出、不写 `data.json`，日志会打印上游响应片段，便于确认是不是 WAF 页面。本地运行仍保持 `requests` 优先、`curl_cffi` 备用。

### 性能与容错

- **按需加载**：`data.json` 只在进入电费工具时请求，首页、游戏页和工具箱列表都不会请求。
- **缓存优先**：最近一次成功数据写入带 `mod-electricity-` 前缀的 `localStorage`，再次进入时立即渲染；5 分钟内不重复请求。
- **单次后台刷新**：缓存过期后只发一次同源请求，不轮询、不阻塞工具渲染。
- **离开即中断**：路由切走时会通过 `AbortController` 取消未完成的请求。
- **离线回退**：请求失败时保留最后一次缓存，并显示“同步失败”；没有缓存时显示“数据生成中，请稍候...”。
- **轻量图表**：使用原生 SVG 绘制今天和昨天两条累计用量曲线，不加载 Chart.js/CDN，也不使用图表动画。
- **余额提醒**：最新余额低于 `20` 元时，余额数字和文字警告变红；按近 7 个完整日的日均花费估算可用天数与见底日期，剩余不足 7 天标黄、不足 3 天标红。
- **充值记录**：相邻两次采集之间余额净增达到 `1` 元即识别为一次充值，展示充值时间、净增金额和充值后余额，并统计“自上次充值已用”；长时间断采或采集误差可能让金额略有偏差。
- **本周/本月环比**：本周从周一算起，本周、本月和对应的上周同期、上月同期都截到今日最新采集时刻，避免用半天的数据对比全天；历史覆盖不足时显示“数据不足”。
- **度数换算**：今日已用、当前余额和日均都按设置的电价换算成度数，电价只保存在当前浏览器的 `localStorage`（键 `mod-electricity-price-v1`）。
- **数据窗口**：页面会保留 `data.json` 最近 `2000` 条记录，足以覆盖整月与上月同期。
- **集成式展示**：没有另建文档中的独立 `power.html`，而是直接接入 `#tool/electricity`，避免多一个页面跳转；用原生 SVG 替代 Chart.js，省掉 CDN 依赖和额外的脚本加载。

页面停留在电费工具时不会轮询。自动采集每 2 小时更新一次，重新进入工具或点击“同步”即可看到最新版本；这样既能保持余额新鲜度，也不会让静态页面持续产生请求。

### 今日用量和两日对比口径

- 每次采集保存的是余额，因此“今日已用”用当天相邻两次采集的**余额下降量之和**估算；充值等余额上升不计入。
- “昨日同期”指标使用最新一条采集的时间切点，例如今天截至 `18:44`，昨天也只累计到 `18:44` 左右的采集点，避免拿今天的半天和昨天的全天直接比较；图表仍保留昨天全天曲线作为走势背景。
- 两次采集间隔超过 6 小时的空档不计入用量，避免把长时间断采后的余额变化误算成一次消耗。
- 当前版本需要至少 2 条采集记录才能计算用量；昨日对比还需要前一天的数据。新接入的站点不会凭空生成历史数据，曲线会随着每 2 小时的采集自动积累。
- 手工记录功能和对应的本地存储读写已经移除，页面只展示自动采集结果。

`data.json` 的格式固定为：

```json
[
  { "time": "2026-11-13 18:20", "balance": 84.61 }
]
```

自动采集的历史记录保存在 `data.json`，属于站点公开静态文件；今日/昨日用量在浏览器端根据这些记录实时计算，不会额外上传任何本地数据。

## 桌面滚动性能

此前排查桌面端滚动掉帧时，主要成本来自大面积合成层，而不是滚动监听：

- 粘性导航、首页卡片、Hero HUD 等位置使用了多处 `backdrop-filter` 毛玻璃；滚动时浏览器需要不断重新采样背景并模糊，桌面大视口同时覆盖多个大面积模糊区域，是最主要的开销。
- 环境光斑使用了 `filter: blur(90px)` 加无限位移动画，形成超大且持续变化的滤镜层。
- 首页大标题的渐变动画和卡片悬停时的 `box-shadow` 呼吸动画会持续触发大区域重绘。

对应修复：

- 移除全站所有 `backdrop-filter`，改用更高不透明度的分层渐变保留玻璃质感。
- 光斑改为静态、预软化的 `radial-gradient`，去掉 90px 滤镜、`will-change` 和漂移动画。
- 大标题渐变改为静态；移除卡片悬停呼吸动画。
- 保留低频、小面积的装饰动画（光标闪烁、跑马灯等），不再让滚动路径承担大面积模糊和重绘。
- 第二批动效中，导航滚动态只增加 1 个 passive `scroll` 监听并通过 `requestAnimationFrame` 合并为每帧最多一次类名切换，不读取布局属性、不做滚动联动缩放，避免给滚动路径增加额外重排。

如果更换浏览器或显卡后仍偶发掉帧，可以直接用开发者工具 Performance 面板录制滚动并观察 `Paint` / `Composite Layers` 耗时；当前版本已经移除了最典型的滚动成本来源。

GitHub Pages 对 CSS 有约 10 分钟的缓存。部署后如果看到的仍是旧视觉效果，请强制刷新一次页面，或等缓存过期后再测滚动。

## 文件结构

```text
index.html                     唯一入口和 7 个 data-view 视图
app.js                         hash 路由、排序、卡片渲染、模块 JS/CSS 按需加载
data.js                        GAMES / TOOLS 元数据（唯一数据源）
style.css                      站点级样式、视图壳、共用卡片样式
live2d.js                      看板娘加载、动作菜单、拖拽惯性/边缘反弹
live2d.css                     看板娘、动作菜单、恢复按钮样式
manifest.webmanifest           PWA 清单（安装到桌面）
404.html                       同风格 404 页面
robots.txt / sitemap.xml       搜索引擎与站点地图
assets/og-cover.png            1200×630 分享封面图
assets/icons/                  PWA 图标（192 / 512 / apple-touch-icon）
scrape.py                      服务器端余额抓取、JSON 校验与原子写入
data.json                      自动采集的历史余额（由 Action 更新）
.github/workflows/scrape.yml   每 2 小时运行一次的 GitHub Actions
vendor/live2d/                 懒加载的 PixiJS / Cubism Core / 显示插件
vendor/spine-webgl.js          Spine 3.8 WebGL 运行时（进立绘馆详情时才注入 <script>）
assets/live2d/                 模型、物理、动作、表情、HD/2K/1K WebP 纹理
assets/live2d/Animation/       IDLE.motion3.json（8 秒循环待机动作）
assets/live2d/FILES.md         运行时必需文件与可选源文件清单
shared/
  dom.js                       HTML 转义等共享工具
  storage.js                   带异常保护的 localStorage 封装
modules/
  games/
    snake.js / snake.css       霓虹贪吃蛇
    number-merge.js / .css     霓虹 2048（方向键 / WASD / 滑动、单步撤销、最高分持久化）
  tools/
    electricity.js / .css      自动余额、今日用量、两日对比、可用天数、周月累计、充值与电价换算
  gallery/
    gallery-data.js            173 角色 / 328 套立绘元数据与 CDN 基址（自动生成）
    gallery.js / gallery.css   立绘馆列表 + 详情、Spine 3.8 WebGL 舞台、双指/滚轮缩放、拖动平移与双击放大/复位、角色收藏、随机漫游与高清壁纸导出
assets/covers/snake.webp       贪吃蛇封面图
assets/covers/number-merge.svg 2048 封面图
assets/gallery/covers/*.webp   立绘馆 173 张角色列表封面（300×400 透明 WebP，离线渲染）
preview/                       界面预览图（含 gallery-*.png）
```

## 增加模块

1. 在 `data.js` 的 `GAMES` 或 `TOOLS` 中增加元数据，`id` 必须与模块文件名一致。
2. 在 `app.js` 的 `GAME_MODULES` 或 `TOOL_MODULES` 中注册动态 `import()`。
3. 新建 `modules/{games|tools}/{id}.js`，导出 `id`、`title`、`status`、`mount(container)`；`mount` 返回清理函数。
4. 模块样式必须使用 `.mod-{module}-*` 前缀，并在 `app.js` 的 `MODULE_STYLES` 里登记样式路径——进入模块详情时才会注入 `<link>`，不再写进 `index.html`。`style.css` 和 `live2d.css` 是首屏全局样式，仍留在 `index.html`。
5. 清理函数需要释放事件监听、定时器、RAF 和请求。
6. 立绘馆是唯一不走 `data.js` 的模块：`app.js` 用 `GALLERY_MODULE` / `GALLERY_STYLES` 单独注册，`mount(container, { heroId })` 同时渲染列表页和详情页，样式同样按需注入 `modules/gallery/gallery.css`。

## 分享卡片、PWA 与站点文件

- `index.html` 头部包含 canonical、Open Graph 与 Twitter Card 元信息；分享封面为 `assets/og-cover.png`（1200×630）。
- `manifest.webmanifest` 与 `assets/icons/` 下的 PNG 图标支持“添加到主屏幕”；`apple-touch-icon.png` 为 180×180。
- `404.html` 是 GitHub Pages 的兜底页，未知路径会落到这里，提供返回基地、游戏大厅、工具箱的入口。
- `robots.txt` 与 `sitemap.xml` 只收录首页；hash 路由的 `#arcade`、`#tools` 等由前端切换，不占用独立 URL。
- 暂未注册 Service Worker：GitHub Pages 自带约 10 分钟缓存，叠加离线缓存容易看到旧版本。

## 样式

- 根字号固定 `16px`，正文 `1rem / 1.7`。
- 面向用户的字号使用 `rem`；导航和状态至少 `0.9rem`，卡片标题至少 `1.15rem`，简介至少 `0.9rem`，标签至少 `0.8rem`。
- 等宽字体栈包含 `Microsoft YaHei`、`PingFang SC`、`Noto Sans SC`，中文不会落到不可读的等宽字体。
