# LOOSECK 文档索引

> 返回 [项目概览](../README.md)

详细功能与开发文档都在本目录；`README.md` 保持简短，作为 GitHub 仓库首页入口。改动代码前请先读根目录 [`AGENTS.md`](../AGENTS.md)，其中第 0 节「当前交接快照」记录当前进度、下一步和已知注意点。

| 文档 | 内容 |
| --- | --- |
| [site-experience.md](site-experience.md) | 路由切换过渡、顶部导航与手机抽屉、基地终端、关于页、命令面板、外观设置、全站动效、3D 标题与流动背景、点击反馈、桌面滚动性能 |
| [motion.md](motion.md) | 全站动效规范：时长 / 曲线令牌、元素动效矩阵、降级规则、例外与新人功能动效清单 |
| [typography.md](typography.md) | 字体栈与 L0–L4 标题层级、3D 标题组成元素、入页回正入场动画与使用门槛、关于页主标题落点与变更约定 |
| [games.md](games.md) | 小游戏：贪吃蛇、霓虹 2048、霓虹空当接龙、霓虹数独（经典 / 对角线数独）、神经反应实验室（反应测试 / 舒尔特方格）、吴一把、猫令如山（九夜厨房守夜）与游戏切换保护 |
| [gallery.md](gallery.md) | 立绘馆：列表、详情、素材加载、收藏、随机漫游、分页与壁纸导出 |
| [electricity.md](electricity.md) | 电费管家：腾讯云函数采集、部署维护、性能容错、移动端分层与用量口径 |
| [cooling.md](cooling.md) | 基地冷却核心：气流、温控、功耗、天气、控制台指令与清理适配 |
| [mini-bay.md](mini-bay.md) | 小工具舱（含 `#tool/mini-bay/<id>` 深链与子工具统一元数据流程）：浮窗工作台与工具坞、手机抽屉、天气观测站与共享天气层、文本净化器五条规则、鲸语鲸言隐式词表编解码、码图生成器（二维码 / 5 种条形码离线生成、中心大肥鱼矢量徽章、PNG / SVG / 复制）、本地隐私、扩展方式与回归说明 |
| [random-arcade.md](random-arcade.md) | 乱数游艺厅（含 `#tool/rng-arcade/<id>` 深链与 `RNG_TOOLS` 单一元数据）：机台墙 + 舞台单开、7 台纯本地随机机台、Web Audio 实时合成音效与全局静音、动效清单、扩展方式与回归说明 |
| [garden.md](garden.md) | 微光花园（`#tool/garden`）：Canvas 2D 轻量互动种花，点击种植、按住拖动调高与弯曲、双击三连种、长按超级绽放、清空与减弱动效、手机一屏适配、动效清单与回归说明 |
| [assistant.md](assistant.md) | 大肥鱼本地助手：入口、面板、本地 FAQ 与回归说明 |
| [development.md](development.md) | 完整文件结构、路由与模块规范、数据/主题/移动端/资源预算/测试/发布规范、样式约定（回归测试入口见 [tests/README.md](../tests/README.md)） |
| [pwa-and-site-files.md](pwa-and-site-files.md) | 分享卡片、PWA、404、robots、sitemap 与缓存 |
| [handoff.md](handoff.md) | 历史交接归档：旧「最近完成」与结构改进已完成记录（平时不必读） |

`AGENTS.md` 保留在仓库根目录：它是 Agent / 协作者打开仓库时应先发现的维护规范，不随功能文档移入 `docs/`。历史交接细节归档在 [`handoff.md`](handoff.md)，当前交接信息始终以 `AGENTS.md` 第 0 节为准。
