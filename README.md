# LOOSECK / 数字基地

原生 HTML + CSS + JavaScript 搭建的个人门户。游戏与工具使用 hash 路由、数据驱动卡片和独立模块文件，可直接部署到 GitHub Pages。

在线地址：<https://looseck.github.io/>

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

非法 hash 会自动回退到 `#portals`。切换视图时会清理上一个模块，然后回到页首、更新标题并聚焦当前 `h2`；手机端进入任意工具 / 游戏详情时会在模块挂载后把交互区自动定位到吸顶导航下方（从大厅卡片、游戏下拉切换或深链进入均生效，桌面端仍从详情头部开始），只有从立绘馆详情返回立绘馆列表时例外，会恢复离开列表前的页码、滚动位置与点开的卡片。

路由切换动画、导航、命令面板、外观设置、动效与性能等全局体验细节见 [docs/site-experience.md](docs/site-experience.md)。

## 功能与文档

| 文档 | 内容 |
| --- | --- |
| [全站体验与全局壳](docs/site-experience.md) | 导航与手机抽屉、基地终端、关于页、命令面板、外观设置、全站过渡、3D 标题、流动背景、点击反馈、滚动性能 |
| [字体与标题规范](docs/typography.md) | 字体栈、L0–L4 标题层级、3D 标题的元素与入页回正动画、3D 使用门槛、关于页主标题改造约定 |
| [小游戏](docs/games.md) | 霓虹贪吃蛇、霓虹 2048、霓虹空当接龙、霓虹数独（经典 / 对角线数独）、神经反应实验室（反应测试 / 舒尔特方格）、吴一把、猫令如山（厨房守夜捉老鼠）与游戏切换保护 |
| [立绘馆](docs/gallery.md) | 列表筛选、详情舞台、素材外链、收藏、随机漫游、分页与壁纸导出 |
| [电费管家](docs/electricity.md) | 腾讯云函数采集、部署维护、性能容错、移动端分层布局与用量口径 |
| [基地冷却核心](docs/cooling.md) | 实时天气、冷雾气流、温控旋钮、功耗电费估算与控制台指令 |
| [小工具舱](docs/mini-bay.md) | 工具箱浮窗工作台（支持 `#tool/mini-bay/<id>` 深链与命令面板直达）：左搜索筛选 + 右摘要卡、桌面可拖动浮窗与工具坞、手机抽屉、联网天气观测站与共享缓存、文本净化器规则、鲸语鲸言隐式词表编解码、码图生成器（二维码 / 5 种条形码离线生成、中心反色方形大肥鱼矢量徽章、PNG / SVG / 复制）、本地隐私与回归说明 |
| [乱数游艺厅](docs/random-arcade.md) | 工具箱随机小工具合集（支持 `#tool/rng-arcade/<id>` 深链与命令面板直达）：机台墙 + 舞台单开、手机单列机台列表、7 台纯本地随机机台（今天吃什么、命运转盘、每日赛博运势、赛博骰子、机选一注、分组抽签、黑暗料理）、Web Audio 实时合成音效与全局静音开关、动效清单与回归说明 |
| [微光花园](docs/garden.md) | Canvas 2D 轻量互动种花工具（`#tool/garden`）：下方土地带点击 / 轻触种植、按住上下拖动调高、左右拖动弯曲（整根花茎 20° 内）、最大高度舞台 62%、松手继续长高逐圈开花、双击三连种、原地长按 600ms 松手慢长超级绽放、长按后拖动松手强制盛开、种花后舞台下方提示「一束微光正悄悄醒来」、清空花园、手机与横屏一屏适配、减弱动效与动效清单 |
| [大肥鱼本地助手](docs/assistant.md) | 桌面 / 手机两段式入口、底部面板与本地 FAQ |
| [开发与样式规范](docs/development.md) | 完整文件结构、路由与模块开发规范、数据 / 主题 / 移动端 / 测试 / 发布规范 |
| [分享卡片、PWA 与站点文件](docs/pwa-and-site-files.md) | 分享封面、PWA 清单、404、robots、sitemap 与缓存 |

完整文档索引见 [docs/README.md](docs/README.md)。

## 文件结构（简表）

```text
index.html / 404.html       入口与 GitHub Pages 兜底页
app.js                      hash 路由、模块注册与按需加载
style.css                   全站全局样式与共享设计系统
data.js / data.json         模块目录与站点事实 / 电费自动采集数据
shared/                     跨模块共享行为与工具
modules/                    assistant、gallery、games、tools
assets/                     封面、立绘封面、助手图、图标
vendor/                     按需加载的第三方运行时
tests/                      无头 Chromium 回归测试（node tests/run-all.mjs）
docs/                       功能与开发文档
AGENTS.md                   改动前必读的维护规范
```

详细文件职责见 [docs/development.md](docs/development.md)。

## 开发与维护

动手前先完整阅读根目录 [`AGENTS.md`](AGENTS.md) —— 其中第 0 节「当前交接快照」记录最近进度、下一步和已知注意点；功能实现细节与验收口径在 [docs/](docs/README.md) 对应章节。两者冲突时以实际代码和更严格的要求为准，并同步修正文档。原则是：**原生栈、无构建步骤、模块按需、移动端优先、性能克制、密钥不进仓库**。
