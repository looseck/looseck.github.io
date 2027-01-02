# LOOSECK 文档索引

> 返回 [项目概览](../README.md)

详细功能与开发文档都在本目录；`README.md` 保持简短，作为 GitHub 仓库首页入口。改动代码前请先读根目录 [`AGENTS.md`](../AGENTS.md)，其中第 0 节「当前交接快照」记录当前进度、下一步和已知注意点。

| 文档 | 内容 |
| --- | --- |
| [site-experience.md](site-experience.md) | 路由切换过渡、顶部导航与手机抽屉、基地终端、关于页、命令面板、外观设置、全站动效、3D 标题与流动背景、点击反馈、桌面滚动性能 |
| [motion.md](motion.md) | 全站动效规范：时长 / 曲线令牌、元素动效矩阵、降级规则、例外与新人功能动效清单 |
| [typography.md](typography.md) | 字体栈与 L0–L4 标题层级、3D 标题组成元素、入页回正入场动画与使用门槛、关于页主标题落点与变更约定 |
| [arcade-shell.md](arcade-shell.md) | 街机机柜外壳（`shared/arcade-shell.css`）：机柜底 / 切角机壳板 / 内凹读数窗 / 立体键帽 / 方形状态灯原语；当前已无游戏使用（2048 已改 2014 简洁网页风、数独已改报纸谜题版面风、贪吃蛇已迁至共享砖块外壳），含 2048 / 数独装配、确认与启动规则、空当接龙后续铺开清单 |
| [games.md](games.md) | 小游戏：贪吃蛇、2048、空当接龙、数独（报纸谜题版面风，经典 / 对角线数独）、神经反应实验室（反应测试 / 舒尔特方格）、吴一把、猫令如山（九夜厨房守夜）、糖豆玩具枪（像素糖果双摇杆无限肉鸽射击，8 枪随机开局 / 4 大招 / 49 张补给卡（含 7 张元素与配套卡）与 5 条羁绊 / 爆燃·脆化感电·融化元素反应与内置冷却 / 泡泡糖枪直击+范围爆炸 / 7 页签图鉴含 7 元素、19 敌 + 改造 Boss 词缀 / 天使恶魔卡上限与跳过 / 30 波后混沌暴走波 + 挑战契约 / 8bit 动态强度 BGM 与独立音量 / 手机满宽舞台、横屏安全区与放大兼容模式、震动档位与低血量红光）与坦克大战（砖块游戏机外壳第十三款：砖块机 9999 in 1 玩法，左空战场 + 右 5 列状态栏、5 波后打 BOSS 循环、6 种道具，经典单色点阵 / 异变霓虹发光坦克）与小蜜蜂（砖块游戏机外壳第十四款：方案 A 整块 12×22 全宽点阵战场 + 顶部窄 HUD，46 只蜂群 10 列原版编队 / 旗舰护航 / 150·200·300·800 计分 / 狂暴蜂群 / 清波循环，经典单色点阵 / 异变霓虹发光）与游戏切换保护 |
| [number-merge-web-design.md](number-merge-web-design.md) | 2048 迁入 2014 简洁网页风外壳（含异变第二套墨色）的确认设计文档 |
| [sudoku-print-design.md](sudoku-print-design.md) | 数独报纸谜题版面风改造（新闻纸版面、墨线棋盘、衬线数字、异变朱红套色）的确认设计文档 |
| [snake-brick-shell-design.md](snake-brick-shell-design.md) | 贪吃蛇迁入童年砖块游戏机外壳（`shared/brick-handheld.css`）的确认设计文档：`01 · SNAKE` 机壳、经典黄 / 异变青绿 ABS、9 枚实体键（无 HOLD + GO）、LCD 内弹层、Canvas 像素 / 霓虹双画面、响应式预算与验收清单 |
| [brick-blocks.md](brick-blocks.md) | 砖块方块（`#game/brick-blocks`）：童年黄色砖块游戏机外壳（共享 `shared/brick-handheld.css`）、经典 / 异变双模式俄罗斯方块、OVERCLOCK 超频与故障行、按键与键盘、存档与回归说明 |
| [tank-battle-design.md](tank-battle-design.md) | 坦克大战（`#game/tank-battle`，`13 · TANK`）：砖块游戏机外壳第十三款 v3.0 重制（左 11×24 空战场 + 右 5 列状态面板、随机刷怪 5 波后打 BOSS 无限循环、6 种道具、经典单色点阵 / 异变高压场 + 霓虹发光坦克）、按键与键盘、存档与落地验收 |
| [galaxian-design.md](galaxian-design.md) | 小蜜蜂（`#game/galaxian`，`14 · GALAXIAN`）：砖块游戏机外壳第十四款方案 A（整块 12×22 全宽点阵 LCD 主战场 + 顶部窄 HUD + 底部状态条，10 列原版 46 只蜂群编队、外侧脱队俯冲、旗舰护航 150/200/300/800 计分、狂暴蜂群与清波循环，经典单色点阵 / 异变霓虹蜂群）、按键与键盘、存档与验收记录 |
| [whale-eater.md](whale-eater.md) | 鲸吞万物（`#game/whale-eater`）：赛博深海吞噬终端，四阶段像素主角与四段进化条（门槛 30 / 96 / 192，进化后进度锁至吞掉当前 BOSS）、四只守门 BOSS（阶段解锁吞噬 / 预警入场 / 专属动作）、小垃圾 + BOSS 图鉴（悬浮详情浮层）、OVERLOAD 叠层、第四阶段吞四边像素崩坏遮罩后破防最终 BOSS、S/A/B 评级结算、单指拖动与粒子 / 震动开关、手机竖屏一屏适配、回归说明 |
| [gallery.md](gallery.md) | 立绘馆：列表、详情、素材加载、收藏、随机漫游、分页与壁纸导出 |
| [electricity.md](electricity.md) | 电费管家：腾讯云函数采集、部署维护、性能容错、移动端分层与用量口径 |
| [cooling.md](cooling.md) | 基地冷却核心：气流、温控、功耗、天气、控制台指令与清理适配 |
| [mini-bay.md](mini-bay.md) | 小工具舱（含 `#tool/mini-bay/<id>` 深链与子工具统一元数据流程）：浮窗工作台与工具坞、手机抽屉、天气观测站与共享天气层、文本净化器五条规则、鲸语鲸言隐式词表编解码、码图生成器（二维码 / 5 种条形码离线生成、中心大肥鱼矢量徽章、PNG / SVG / 复制）、哈希校验（SHA-256 文本 / 文件与期望比对）、文本对比器（逐行 / 逐词 Diff）、本地隐私、扩展方式与回归说明 |
| [random-arcade.md](random-arcade.md) | 乱数游艺厅（含 `#tool/rng-arcade/<id>` 深链与 `RNG_TOOLS` 单一元数据）：机台墙 + 舞台单开、13 台纯本地游艺机（电子刮刮乐、赛博名片、夸夸 / 吐槽机、能量换算器、电子垃圾身份、抽象词条生成器，分类 2/3/4/4）、Web Audio 实时合成音效与全局静音、动效清单、扩展方式与回归说明 |
| [cyber-muyu.md](cyber-muyu.md) | 电子木鱼 / 功德舱（`#tool/cyber-muyu`）：木鱼 / 大肥鱼切换、功德连击与每 10 下自动求签、摸鱼模式、Web Audio 合成音效、本地日期存储与手机适配 |
| [garden.md](garden.md) | 微光花园（`#tool/garden`）：Canvas 2D 轻量互动种花，点击种植、按住拖动调高与弯曲、双击三连种、长按超级绽放、清空与减弱动效、手机一屏适配、动效清单与回归说明 |
| [rain-window.md](rain-window.md) | 雨窗解压（`#tool/rain-window`）：Canvas 2D + Web Audio 全本地起雾雨窗，三场景 / 三档雨量、擦雾 / 敲窗 / 长按哈气互斥手势、雨滴合并滑落、合成雨声与远雷、专注模式、本地设置存档、手机一屏与减弱动效 |
| [assistant.md](assistant.md) | 大肥鱼本地助手：入口、面板、本地 FAQ 与回归说明 |
| [development.md](development.md) | 完整文件结构、路由与模块规范、数据/主题/移动端/资源预算/测试/发布规范、样式约定（回归测试入口见 [tests/README.md](../tests/README.md)） |
| [pwa-and-site-files.md](pwa-and-site-files.md) | 分享卡片、PWA、404、robots、sitemap 与缓存 |
| [known-notes.md](known-notes.md) | 已知注意点（按模块归档的踩坑细节与实现约定，原 AGENTS 第 0 节长注意点迁出；改动对应模块前先扫一眼） |
| [handoff.md](handoff.md) | 历史交接归档：旧「最近完成」与结构改进已完成记录（平时不必读） |

`AGENTS.md` 保留在仓库根目录：它是 Agent / 协作者打开仓库时应先发现的维护规范，不随功能文档移入 `docs/`。历史交接细节归档在 [`handoff.md`](handoff.md)，当前交接信息始终以 `AGENTS.md` 第 0 节为准。
