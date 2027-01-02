# LOOSECK 开发规范（AGENTS.md）

修改本站前必须完整阅读本文件（含第 0 节）、`README.md` / `docs/` 对应章节与所改文件顶部注释；如与代码冲突，先停下确认，并在同次改动里修正文档。

> **红线速查**
> - 原生栈，无打包器 / 框架 / CDN / 在线字体 / 新运行时依赖；不新增 `backdrop-filter`、常驻 rAF、大范围模糊或呼吸阴影。
> - 密钥、Cookie、Token、表号、抓取地址不进仓库 / 前端 / 文档 / 提交信息；模型 API Key 只放服务端。
> - 不手改 `data.json` / `gallery-data.js`，不移动 `data.json`，不拆散 `data.js`；不往根目录加功能脚本 / 样式；文件移动单独 `refactor:` 提交。
> - 桌面端是基线，手机改动不得改桌面；验 1280 / 390 / 320 / 844×390 且无横向溢出；立绘馆保持平移无边界、手机左右箭头单指短按、双击 100%↔200%、主要触控 ≥44px（桌面紧凑基线不强制）。
> - 新功能未验证不报完成；新功能 / 结构变更 / 大范围 CSS 先给方案并等确认（用户明确下令除外）；收工更新第 0 节快照。
> - 新功能 / 新元素先按 [`docs/motion.md`](docs/motion.md) 的《新功能动效清单》确定哪些元素要有动画、用哪档时长与曲线、怎么降级；交互过渡统一 `--motion-*` / `--ease-*`，JS 补间用 `shared/motion.js`，同类元素保持同一套动画。
> - 新增模块 / 大改版开工前先按 [`docs/visual-design.md`](docs/visual-design.md) 《开工美术风格确认单》定好美术风格（含按钮、素材、图标、色板），用户确认后再写代码，禁止默认大圆角系统样式。

## 0. 当前交接快照（开工前先读，完成后更新）

- 更新日期：2027-01-02
- 当前新增（01-02）：第十三款小游戏「坦克大战（`#game/tank-battle`，`13 · TANK`）」已按砖块游戏机 9999 in 1《01 · 坦克对战》整做重制——复用共享砖块游戏机外壳与 9 枚实体键，左 11×24 空战场 + 右 5 列状态面板（SCORE / HI / WAVE / ROUND / ENEMY 待刷图标 / BOSS 血格 / LIFE / 道具徽章），随机刷怪 8/10/12/14/16 辆、5 波后打 BOSS、击杀进下一轮无限循环，地图随机刷 6 种道具；经典=单色点阵 LCD，异变=高压场（敌速弹速 ×1.25、玩家 3 发弹、掉率 60%、wave3/5 保底 2 个、BOSS 36 格血半血狂暴 5 向扇形弹 + 追踪快弹）且坦克升级为霓虹高精矢量发光风，详见 `docs/tank-battle-design.md`；`tank-battle` 90 项全过；随后（01-02）按用户反馈放缓敌方基础节奏（敌坦 195ms / 敌弹 70ms / 开火 1950ms / 首刷 800ms / 间隔 1350ms、BOSS 160·130ms / 1750·1600ms，波次倍率降为 1·1.07·1.14·1.21·1.28），`tank-battle` 91 项全过；同日第十二款小游戏「砖块方块（`#game/brick-blocks`，`BRICK_BLOCKS.EXE`）」——童年黄色砖块游戏机外壳（新共享 `shared/brick-handheld.css`）+ 经典 / 异变双模式俄罗斯方块，详见 `docs/brick-blocks.md`；同日贪吃蛇迁入同一副共享砖块外壳（`01 · SNAKE`、经典黄 / 异变青绿 ABS、9 键无 HOLD + GO、LCD 弹层、Canvas 像素 / 霓虹双画面），详见 `docs/snake-brick-shell-design.md`；`brick-blocks` 59 项、`snake-controls` 24 项全过。随后（01-02）第十四款小游戏「小蜜蜂（`#game/galaxian`，`14 · GALAXIAN`）」按主人确认的方案 A 落地：复用共享砖块机外壳（9 枚实体键、无 RESET，↑↓ 常禁），整块 12×22 全宽点阵 LCD 主战场 + 顶部窄 HUD + 底部状态条；1979 街机原版规则（46 只 10 列编队、外侧脱队俯冲、旗舰护航 150·200·300·800 计分、击毁飞行旗舰停火 1.2s、逃跑旗舰计入下一波上限 4、狂暴蜂群、7000 分奖命上限 5），经典单色点阵 / 异变「霓虹蜂群」霓虹高精发光；画布按整格等比居中，≤690px 竖屏隐藏状态条并压成单行 HUD；`galaxian.test.mjs` 99 项、`build-log` 8 项、`module-registry` 188 项全过，`docs/galaxian-design.md` v1.1 已补验收记录，封面 / 大厅卡片 / 助手 / 建造日志（59 条）/ 文档同步，真实渲染 15 张验收截图目检通过。
- 当前阶段：核心功能、移动端适配与回归体系稳定；01-02 第十四款「小蜜蜂（`#game/galaxian`，`14 · GALAXIAN`）」按方案 A 落地（整块 12×22 点阵战场 + 顶部窄 HUD + 底部状态条，10 列 46 只原版编队、旗舰护航、狂暴蜂群与清波循环，经典点阵 / 异变霓虹发光，整格画布居中与矮屏压缩，`galaxian.test.mjs` 99 项全过，`docs/galaxian-design.md` v1.1 已验收）；01-02 第十三款「坦克大战」按砖块机 9999 in 1《01 · 坦克对战》玩法重制（左空战场 + 右 5 列面板、5 波 + BOSS 无限循环、6 种道具、异变霓虹发光坦克，`tank-battle` 91 项全过，`docs/tank-battle-design.md` v3.0/v3.1 已落地，封面同步重绘）；01-01 新增第十一款小游戏「鲸吞万物（`#game/whale-eater`，`WHALE_EATER.EXE`）」——赛博深海吞噬终端：单指拖动像素大肥鱼吞垃圾 / 报错框 / 旧图标 / 小行星与数据泡泡，质量阈值 `[0,24,72,144]` 四阶段（像素大肥鱼 / 霓虹幼鲸 / 机械利维坦 / 赛博鲲），满 72 / 144 触发 OVERLOAD 叠层（刷屏行 + RGB 撕裂 + 白闪 + 阶段印章，只震舞台内层），第四阶段四边 32 块像素崩坏遮罩自动吞噬后破防最终 BOSS；0 圆角平色像素硬键（启动 44px、小像素键 34px + 5px 热区）、待机吐泡泡屏、四段进化条、粒子手机 80 / 桌面 120 封顶、音效与震动可关并持久化、`mod-whale-eater-v1` 存档、390 / 320 竖屏与 844×390 横屏一屏内；`GAME_SWITCH_WIDE_LIMIT` 10→11，`whale-eater` 59 项全过，已同步封面 / 助手 / README / 建造日志 / docs 与测试索引；01-01 下半场为鲸吞万物补上主角朝向表现（左右掉头 6px 阈值 + 85ms 迟滞 + 120ms 压扁回弹、上下 ±8° 俯仰按 1.5° 量化 + 离屏像素缓冲最近邻旋转保硬边、减弱动效直接切朝向、过载冻结、数值不变），`whale-eater` 59 项全过并已同步 docs / 测试索引；01-01 新增第十款小游戏「赛博垃圾桶（`#game/void-gacha`，`VOID_GACHA.EXE`）」——纯本地抽卡模拟器（28 张卡、整数权重概率 N60/R30/SR8.9/SSR1/UR0.1、十连第 10 抽强制 SR+、80 抽硬保底、十连逐张翻 + 快捷「全部展开」5×2 网格、图鉴 / 碎片商店 / 黄金桶皮肤 / 称号 / 900×1260 战绩卡导出、`mod-void-gacha-v1` 存档），`GAME_SWITCH_WIDE_LIMIT` 9→10，`void-gacha` 77 项全过（01-01 完成 16-bit 像素美术重做：整站像素皮肤 + 16×16 像素垃圾桶 / 28 件像素图标 + 五档分级开桶动画与 8-bit 音效，全部弹窗与遮罩未漏改）；12-31 新增第九款小游戏「霓虹钓手（`#game/cyber-fishing`）」——赛博像素钓鱼（v2：舞台中心 + 底部三键 + 滑块拔河收线 GREAT/GOOD/OK/失误，六种 sliderPattern，蓝满自动上鱼、红满自动脱钩，3 钓点 24 鱼 + 12 件电子垃圾、4 档鱼竿手持联动），`GAME_SWITCH_WIDE_LIMIT` 8→9；在糖豆玩具枪 v6.2 与全站简介精简之后，新增独立工具「电子木鱼 / 功德舱（`#tool/cyber-muyu`）」，小工具舱保留 6 件并给哈希校验 / 文本对比补齐共享滑块动效，乱数游艺厅扩充到 13 台（新增赛博夸夸 / 吐槽机、打工人能量换算器、今天你是什么电子垃圾、抽象词条生成器）；专项回归与桌面 / 手机截图验收已完成并已推送上线；12-31 霓虹钓手界面统一 v4（两行终端 HUD / 钓点选择弹框 / 舞台提示自动收起 / 声呐轨道双菱形滑块 / 底部切角三键 / 图鉴分段 tab）完成并推送上线（12-31 完成维护治理：注册一致性静态校验 + 长注意点迁出 docs）；糖豆玩具枪 v9 界面/定位重构完成（142 项全过）；霓虹钓手鱼获弹窗与收工结算 v5 收尾完成：像素金币图标替换旧 ◎、电子垃圾标签去重、收工结算改独立 fixed 居中终端模态（2×2 数据槽 + 全宽薄荷继续按钮，375/667、390/844、320/844 一屏无滚动，防误触/滚动锁/底栏隐藏保留），新增 `cyber-fishing-result-ui` 23 项全过。新增全站通用加载进度条 `shared/load-progress.js|css`（详情 / 立绘馆 / 小工具舱 / 游艺厅共用，真实阶段里程碑 + 平滑爬升、慢网提示、切角终端 HUD、减弱动效降级），`load-progress` 42 项全过；电子木鱼完成 v2.1 霓虹插画造型重绘（圆润木鱼 / 金青像素槌 / 对称圆胖鲸鱼、木槌接触点按 SVG 几何校准、背景降对比），保留 v2 HUD / 暴击 / 水花 / 连击窗 / 里程碑 / 震动开关，16 项专项回归全过。微光花园完成 v2 视觉 / 交互 / 移动端升级（纵深夜景 + 六种霓虹花卉、点花风铃、清空二次确认与撤销、本地存档、明信片 PNG 导出、单条底部 HUD 与悬浮鲸鱼避让），`garden` 61 项专项回归全过并已生成桌面 / 手机 / 横屏验收截图。12-31 完成工具箱第 7 件独立工具「雨窗解压（`#tool/rain-window`，`RAIN_WINDOW.EXE`）」：Canvas 2D + Web Audio 全本地程序化起雾雨窗，霓虹夜雨 / 暖灯房间 / 山雨木窗三场景与三档雨量、擦雾 / 轻点敲窗 / 550ms 长按哈气互斥手势、雨滴合并滑落、专注模式、`mod-rain-window-v1` 仅存 scene / rain / sound、减弱动效静态雨滴与完整离开清理；专项 `rain-window` 41 项全过，完成柔和环境雨声分层重做（无缝粉红 / 棕噪 + 低通 + 压缩，主增益 0.2 平滑淡入淡出，稀疏中景雨滴 / 玻璃珠 / 低频远雷 / 闷敲窗 / 哈气，音效开关与切后台平滑过渡），`docs/rain-window.md`、封面、助手别名 / 详情 / 更新文案与首页文案已同步；随后优化顶部 HUD：无边框无阴影渐变托底、单行 `RAIN_WINDOW.EXE // 雨窗解压` 标题不裁切、「场景」「雨量」小标签 + 轻分段选择（420ms 共享滑块 + 底部短横线）、44×44 统一扬声器 / 眼睛图标按钮 + 状态点，手机两行（390 / 375 免横滑、320 字段行内横滑）、横屏单行压缩；仅改样式与 HUD 模板，交互 / Canvas / 音频 / 存档不变，`rain-window` 41 项全过。随后（01-01）为贪吃蛇补上可关闭的按键音效（`modules/games/snake-audio.js`，纯 Web Audio 合成），并把霓虹 2048、霓虹数独套上同一副街机机柜外壳（见 `docs/arcade-shell.md` 第 3.1–3.3 节），空当接龙仅保留待办。2027-01-01 晚间鲸吞万物按用户确认扩展为 BOSS 战版本：四只守门 BOSS（报错鮟鱇 `ERROR_ANGLER` / 垃圾鲨 `BUG_SHARK` / 防火墙乌贼 `FIREWALL_KRAKEN` / 终端母体 `CORE_OVERLORD`）按阶段解锁后才可吞，各带入场预警与不同特殊动作（灯诱冲锋 / 垃圾旋涡 / 护盾三连慢弹 / 故障瞬移脉冲），锁定态撞到扣 2 质量并计入受击，吞掉当前 BOSS 后 0.35s 排队下一只，最终 BOSS 需吞完四边 32 块边缘后破防、吞掉才结算；阶段阈值拉陡为 24 / 72 / 144（BOSS 奖励 +8 / +12 / +16），新增待机与暂停可进的小垃圾 14 条 + BOSS 4 只图鉴（已收录次数 / 最快吞噬用时、锁定剪影与滚动锁 / 焦点归还）、结算 S / A / B 评级与垃圾 / BOSS / 受击 / 边缘 / 图鉴扩展数据，全部存 `mod-whale-eater-v1` 的 `codex`；`whale-eater` 59 项回归全过（覆盖四只 BOSS 动作完整流转与最终破防结算），390 / 320 / 844×390 / 1280 截图验收完成。01-01 再按用户反馈修正：图鉴单条详情改为图鉴面板之上的居中悬浮弹层（fixed 遮罩、面板 inert、列表不位移不增高滚动条、点遮罩 / Esc 先关详情并归还焦点，同时修正小垃圾中文名显示），阶段阈值再拉陡到 30 / 96 / 192 且进化不保留溢出，进化到幼鲸 / 利维坦后进化进度条锁定至吞掉当前守门 BOSS（报错鮟鱇 / 垃圾鲨）才恢复吃垃圾涨进度，锁定时浮字与终端提示 LOCKED、HUD 当前段显示 LOCK，`whale-eater` 61 项全过。01-01 再修赛博垃圾桶：单抽 / 十连开桶动画（`.vg-intro` 存在）期间点遮罩空白或按 Esc，不再 `closeOverlay()` 吞掉结果回待机，改为走 `skipIntroIfPlaying()` 与「跳过」一致只结束动画进入出货界面（单抽翻牌 / 十连全部展开），出货界面展示后点空白或 Esc 才关闭；`void-gacha` 81 项全过。01-01 再修霓虹钓手体验：待机 `ready` 时竿尖到水面画出松弛鱼线并挂小空钩（此前浮漂为空整条线跳过），蓄力 `charging` 浮漂收回竿尖旁悬空、水面不出现浮漂与入水线且钓手随蓄力后仰收竿、竿尖亮起，松手 `casting` 加入身体前倾 + 手臂前挥 + 鱼竿前甩的甩竿姿态（`renderModel` 新增 `castT`），浮漂沿原抛物线飞行不入水、飞行中不再画水面涟漪，落水后才接入水面；减弱动效跳过大幅姿态但保留线态；`renderer.state` 新增 `lineMode / lineVisible / bobberInWater / bobberY / pose`；`cyber-fishing` 149 项全过（新增 5 项姿态鱼线断言），390 / 1280 截图已归档到 `C:\Users\xgckx\Documents\DouBao\2027-01-01_霓虹钓手待机鱼线与抛竿动作`。01-01 再修糖豆玩具枪怪物卡进障碍物：核心 `resolveObstacleCollision` 改 4 轮交替边界 + 障碍（中心在障碍内选边界内最近且未被其他障碍阻挡的出口，仍重叠则环形兜底找空位）；`damageEnemy` 强制击退（鲸鱼大招）照常对普通怪 / Boss 生效但必定走障碍修正，固定 / `obstacleBound` 炮台只受伤不位移；`updateEnemies` 分离推挤后对全部存活非静态 / 非 Boss 怪统一碰撞收尾（含冻结 / 无敌帧跳过移动的怪）；`spawnEnemy` 对非 `obstacleBound` 显式落点（分裂 / 召唤 / 扭蛋机 / 木乃伊等）用 `freeSpawnPointNear` 合法化，炮台生成改 `o.y - radius` 不再嵌进障碍；`toybox-blaster` 147 项全过（新增 5 项：核心碰撞、手机顶部空气墙移除、强制击退 / Boss 空旷仍可推、冻结怪分离出障碍、贴障碍扭蛋机召唤与显式塞入生成；鲸鱼固定炮台用例改为只受伤不位移），module-registry 170 / motion 4 / build-log 8 全过；同时将手机边界 `MOBILE_ARENA.top` 60→4（先收到 24 后用户实测仍差一格，再收到 4 贴画布顶沿；主角贴图 drawImage y-9，最小中心 y=9 时贴图顶=0 不裁切），顶部走不到区彻底开放，窄视口刷怪边界同步更新，并截图验证 390 竖屏主角贴顶完整。 2027-01-02 再按反馈修霓虹钓手：抛竿飞行 / 等口 / 咬钩 / 收线期间点「钓鱼竿」仍可正常打开面板查看，但点击钓竿（含已拥有切换与未拥有购买）不再生效、不扣金币，面板内和 HUD 同步提示「先收线别急着换钓竿。」，关闭重开面板清除提示；ready / charging / result 照常可换竿；`cyber-fishing` 150 项（新增抛竿中禁换竿回归）、hud-ui 44、dex-cards 27、result-ui 23、module-registry 170、motion 4、build-log 8 全过。2027-01-02 再修赛博垃圾桶出货界面防连点：新增 `REVEAL_FLIP_MS=320` 与 `resetRevealGuard / armRevealReady / revealFullyShown / handleRevealDismiss`，单抽翻牌与十连「全部展开」/ 逐张翻完后等 CSS 0.28s 翻面过渡走完才解锁空白点击 / Esc 关闭，十连逐张翻开未完成时点空白同样被吞掉；开桶中仍只跳动画，结果完整显示后空白 / Esc 才关闭，减弱动效无过渡等待直接可关；`void-gacha` 86 项（新增单抽 / 十连全部展开 / 十连翻面未结束狂点空白与 Esc 回归）、module-registry 170、motion 4、build-log 8 全过。2027-01-02 再调鲸吞万物最终阶段顺序：移除进化到赛博鲲与过载结束时的自动 `startEdgePhase()`，新增 `edgeDelay`（吞掉当前 BOSS 防火墙乌贼后 0.35s 才弹出四周 32 块边缘遮罩并让终端母体锁定入场），防止先清边缘导致终端母体出生即破防；`whale-eater` 62 项（新增赛博鲲阶段边缘不提前弹出、吞掉防火墙乌贼后延迟触发 32 块边缘回归）、module-registry 170、motion 4、build-log 8 全过。2027-01-02 再把 2048 从街机机柜外壳迁到「2014 简洁网页风」：暖米白纸卡 / 灰棕棋盘 / 原版方块色阶 / 扁平棕按钮，`ARCADE_CABINET_GAMES` 只剩 `sudoku`、2048 不再加载 `shared/arcade-shell.css`；异变模式只覆盖一层 CSS 变量换「第二套墨色」（琥珀橙按钮 + 赤橙方块阶 + 纯 CSS `MUTANT` 标题徽章 + 分数暖橙闪），布局 / 玩法 / 存档零改动；卡片名改「2048」、`data.js` 文案与 `accent` 同步、封面重画为平色网页风 SVG，详见 `docs/number-merge-web-design.md`；实跑 game-modes 42、number-merge-restart 10、module-registry 176、motion 4、build-log 8、mobile-regression 67 全过，number-merge-undo 4/6、theme-surfaces 14/15、home-cards 6/7 为干净 HEAD 同样存在的既有基线。
- 快照核对：开工对照 `git status`、`git log -5` 与实际代码，不一致以仓库和用户最新指令为准并修正；不按日期机械过期，明显对不上标「待核对」；收工更新本快照，历史移入 [`docs/handoff.md`](docs/handoff.md)。
- 最近完成（最多保留 5 条，每条 ≤100 字，详细见对应 docs / handoff）：
- 坦克大战（01-02）：第十三款小游戏，已重制为砖块机 9999 in 1 玩法：左 11×24 空战场 + 右 5 列状态面板，随机刷怪 5 波后打 BOSS 无限循环，6 种道具，经典单色点阵 / 异变霓虹发光坦克与狂暴 BOSS；共享砖块机按键区改版（去 RESET、更大十字键、按键音）；v3.1 放缓敌方基础节奏（195ms 移动 / 70ms 敌弹 / 1950ms 开火 / 800ms 首刷 / 1350ms 间隔，BOSS 160·130ms）；`tank-battle` 91 项全过，详见 `docs/tank-battle-design.md`。
- 小蜜蜂（01-02）：第十四款小游戏，`14 · GALAXIAN`，复用共享砖块机外壳（9 键，无 RESET），方案 A 整块 12×22 LCD 主战场 + 顶部窄 HUD + 底部状态条，46 只 10 列原版编队、外侧脱队俯冲、旗舰护航 150/200/300/800 计分、击毁飞行旗舰停火 1.2s、逃跑旗舰计入下波（封顶 4）、狂暴蜂群、7000 分奖命（上限 5、一局一次），经典单色点阵 / 异变「霓虹蜂群」霓虹高精发光（2 发弹、俯冲更密、得分 ×1.5）；画布按整格等比居中（390→192×352、375→180×330、360×640→156×286、320→132×242、844×390→120×220、1280→192×352），竖屏 ≤690px 隐藏状态条并压成单行 HUD；`galaxian.test.mjs` 99 项全过，详见 `docs/galaxian-design.md`。
- 空当接龙 Win95（01-02）：空当接龙迁出霓虹卡片，改 Windows 95 经典窗口风（灰窗 + 海军蓝标题栏 + 绿毛毡 `#008000`，异变深绿黑 + 亮绿），改名「空当接龙」、封面重画；46 项全过，详见 `docs/freecell-win95-design.md`。
- 数独报纸风（01-02）：数独迁出街机机柜，改为 1979 报纸谜题版面（新闻纸 `#F1EBDC`、黑墨网格、衬线数字、异变朱红套色），卡片改名「数独」、封面重画，机柜外壳转为历史留档，详见 `docs/sudoku-print-design.md`。
- 贪吃蛇砖块外壳（01-02）：贪吃蛇迁入共享 `brick-handheld.css`（经典黄 / 异变青绿 ABS、`01 · SNAKE`、9 键无 HOLD + GO、LCD 内弹层、Canvas 双模式），封面换黄色砖块机 SVG；`snake-controls` 24、`game-modes` 42 全过，详见 `docs/snake-brick-shell-design.md`。
- 砖块方块（01-02）：第十二款小游戏，童年黄色砖块机外壳 + 经典 / 异变俄罗斯方块、OVERCLOCK 超频与故障行；`brick-blocks` 59 项全过，详见 `docs/brick-blocks.md`。
- 更早完成条目已归档 [`docs/handoff.md`](docs/handoff.md)。
- 下一步建议（候选，动手前先说明方案并等确认）：1. 木鱼与游艺厅新工具已上线，按反馈继续调优；2. 可选后续：更多机台模板与卡片导出样式；3. 番茄钟暂缓，扫雷此前被跳过，测速工具已搁置。
- 环境与脚本：云主机仓库 `/home/user/.doubao/agent_mode/workspace/site-review`，线上 `https://looseck.github.io/`；Windows 本地仓库 `C:\Users\xgckx\Documents\deepseek\my-website`，同步用 `git pull --rebase origin main`。回归 `node tests/run-all.mjs`（48 套，含 `galaxian` 99 项、`whale-eater` 33 项、 `select-mask` 27 项、`cyber-fishing-dex-cards` 27 项、`cyber-fishing-hud-ui` 44 项、`module-registry` 158 项、`cyber-fishing` 144 项、`fun-tools` 21 项、`cyber-muyu` 16 项、`garden` 61 项、`rain-window` 41 项、`void-gacha` 77 项、`random-arcade` 55 项、`mini-bay` 40 项、`code-forge` 36 项、`load-progress` 42 项、`toybox-blaster` 142 项、`mobile-regression` 67 项、`cat-command` 32 项、`detail-auto-scroll` 28 项、`home-cards` 7 项、`sudoku` 38 项、`portal-view` 28 项等，Node 22+ + Chromium，可加 `--site` / `--chrome`），覆盖见 [`tests/README.md`](tests/README.md)；当前无头环境基线有环境相关失败（`gallery-stage-nav` 2 项触摸短按、`title-entry` 多项采样、`game-switch` 若干项因本机 rAF 约 1fps 的动画时序假失败，均已在干净 HEAD 复现）；本轮（01-01）贪吃蛇按用户确认的「共享街机机柜外壳」方案重做 UI（新增 `shared/arcade-shell.css`，`app.js` 的 `ARCADE_CABINET_STYLE / ARCADE_CABINET_GAMES` 进入游戏时才注入，`snake.js` 模板加 `arc-*` class + 画布改方块蛇 + `getStageChrome()` 实测屏框厚度，`snake.css` 末尾追加机柜段，详见 [`docs/arcade-shell.md`](docs/arcade-shell.md)），上一轮被否决的追加皮肤方案仍在 `stash@{0}`（作废待办）；本轮已跑 `snake-controls` 14 项全过（3 处断言按设计图放宽：ARCADE 副标保留、380×682 棋盘 288–306、横屏与 2048 卡片宽差 ≤20）、`mobile-regression` 67 项、`module-registry` 164 项、`load-progress` 42 项、`motion` 4 项、`build-log` 8 项全过；`game-modes` 45/47（2 项模式滑块 55ms 中间帧在干净 HEAD 同样失败，属无头时序基线）、`detail-auto-scroll` 28/30、`game-switch` 29/30 均为既有环境基线失败；本轮（01-01）已跑 `void-gacha` 77 项全过（含 390/375/360/320 竖屏与 844×390 横屏、减弱动效、像素皮肤 / 16×16 图标校验、离场清理，及 16 项弹层基础规范回归：顶层挂载 / 遮罩命中 / 滚动锁 / 滑动不穿透 / 点遮罩关闭 / inert / 焦点归还 / Tab 循环 / 嵌套模态 / 十连期间入口拦截 / 重置存档二次确认）；01-01 修复开桶动画中空白点击 / Esc 误关闭浮层后已复跑 `void-gacha` 81 项全过（新增单抽 / 十连动画中空白或 Esc 只跳动画、出货后空白才关闭共 4 项）。；上一轮已跑 `rain-window` 41 项全过（柔和分层 Web Audio 重做 + 顶部 HUD 轻量渐变托底 / 分段选择 / 44×44 图标按钮与响应式适配，Canvas / 手势 / 存档不变）、`build-log` 8 项、`home-cards` 7 项、`portal-view` 28 项、`fun-tools` 21 项、`module-registry` 158 项、`motion` 4 项全过；`detail-auto-scroll` 28/30（新增 rain-window 通过，2 项 toybox-blaster 自动定位为既有布局基线）；其余套件与全量 `run-all` 尚未重跑（既有无头基线失败仍在）。本轮（01-01 下半场）已跑 `snake-controls` 14、`sudoku` 38（380×682 断言改为 A 档：棋盘 + 键盘 + 动作键同屏、模式条可下滚）、`number-merge-undo` 5/6（1 项为干净 HEAD 同挂的时序抖动）、`module-registry` 164、`build-log` 8、`motion` 4、`theme-surfaces` 15、`freecell` 46 全过；三款游戏七视口截图复测（390 / 380 / 375 / 360 / 320 / 844×390 / 1280）无横向溢出。2027-01-01 鲸吞万物已跑 `whale-eater` 29 项、`module-registry` 170 项、`mobile-regression` 67 项全过；真实截图验收覆盖 390 / 320 / 844×390 / 1280 的待机、运行、四阶段、OVERLOAD、边缘崩坏与结算；本轮为鲸吞万物加入主角掉头 / 俯仰后已跑 `whale-eater` 59 项全过，并补拍 390 竖屏待机 / 朝左抬头 / 朝右低头 / 幼鲸·利维坦·赛博鲲朝左截图。01-01 图鉴悬浮详情 + 进度 BOSS 锁 / 门槛 30·96·192 调整后已跑 `whale-eater` 61 项全过（本地 Windows Chrome：`CHROME_BIN` 指向本机 Chrome），390 / 320 / 844×390 / 1280 图鉴详情浮层与 390 进度锁定截图已归档到 `C:\Users\xgckx\Documents\DouBao\2027-01-01_鲸吞万物图鉴弹层与进度锁`。
- 已知注意点：已按模块归档到 [`docs/known-notes.md`](docs/known-notes.md)（19 条，开工前扫对应小节）。三条常青约定：① 新增小工具 / 机台只改 `data.js` 对应元数据数组 + 合集文件里的 `*_TOOL_ASSETS` + 子目录 `<id>.js|css`，不手改命令面板与路由；② 新增或调整游戏 / 工具后跑 `node tests/module-registry.test.mjs` 校验 `data.js`、`app.js` 注册表、`MODULE_STYLES`、模块导出与封面一致（漏注册直接失败）；③ `style.css` 冻结增长（只修 bug，新样式进模块 CSS）；推送后 `?x=时间戳` 校验，提交前 `git pull --rebase origin main`。

## 1. 项目底线

- 原生 HTML + CSS + ES Modules，部署 GitHub Pages，必须经 HTTP 静态服务器运行，不能直接双击 `index.html`；仅 `vendor/` 的 Spine 3.8、mp4-muxer 例外。
- 蓝黑赛博霓虹 + 仿玻璃卡片；五套主题各自带深色底调、环境光、导航玻璃与流动背景调色，不改变布局；模块固有语义色不套主题色。
- 用户说「只整理、不改效果」时，验收标准是**前后计算样式与布局零差异**，不是「看起来差不多」。

## 2. 改动前流程

1. 读第 0 节 + `README.md` / `docs/` 对应章节 + 相关文件顶部注释。
2. `git status`、`git log -5`；跨设备先 `git pull --rebase origin main`，不覆盖另一台设备已推送的提交。
3. 说明现状、方案、影响文件、风险与验证方式；涉及**新功能、结构变更、大范围 CSS** 先经用户确认（明确下令除外）；**新增游戏 / 工具或大改版，方案阶段必须先按 [`docs/visual-design.md`](docs/visual-design.md) 的开工美术风格确认单确定美术风格（风格母题、造型语言、按钮规格、图标素材、色板、组件形制、字体），禁止默认做成系统大圆角样式**，同时列出[动效清单](docs/motion.md)（页面、卡片、按钮、输入、弹层、列表、状态与降级），确认后再写代码。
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
5. 同步助手 `ALIASES` / `DETAILS` /「最近更新」、README、建造日志、对应 docs 与测试；并跑 `node tests/module-registry.test.mjs` 确认注册表 / 样式 / 模块导出 / 封面一致。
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
