# 鲸吞万物（`WHALE_EATER.EXE`）

第十一款小游戏，`#game/whale-eater`。原生 HTML / CSS / ES Modules + Canvas 2D + Web Audio，零外部图片 / 音频 / 框架 / CDN。

## 文件

| 文件 | 作用 |
| --- | --- |
| `modules/games/whale-eater.js` | 玩法、HUD、待机、OVERLOAD 叠层、边缘吞噬、输入、音效、弹窗与调试钩子 `window.__whaleEaterDebug` |
| `modules/games/whale-eater-art.js` | 纯 Canvas 2D 程序化像素美术：四阶段主角（64×64 离屏像素缓冲 + 最近邻旋转，保持像素硬边）、14 类可吞噬物 / 障碍、HUD 16×16 内联 SVG 图标、色板与阶段表 |
| `modules/games/whale-eater.css` | 赛博深海终端样式：0 圆角像素硬键、轻 HUD、舞台扫描线角标、待机与过载叠层、弹窗与响应式 |
| `assets/covers/whale-eater.svg` | 400×225 手写像素鲸封面 |
| `tests/whale-eater.test.mjs` | 33 项回归（注册路由、桌面 / 390 / 320 / 844×390 布局、拖动、掉头俯仰、粒子封顶、四阶段、结算、暂停重开、开关持久化、减弱动效） |

## 美术与界面

- 色板：深渊黑蓝 `#050A14`、终端青 `#00F5D4`、荧光紫 `#A855F7`、故障红 `#FF3366`、垃圾黄 `#FFCC33`；主题强调色、按钮全为直角平色硬键，不用渐变胶囊、圆角、毛玻璃或厚重街机机柜。
- 主角四阶段：像素大肥鱼（16-bit 呆萌胖鱼，大眼短鳍扇尾）→ 霓虹幼鲸（拉长圆鲸、叉尾、霓虹内走线与垃圾拖尾）→ 机械利维坦（方块钢甲、红色机械眼、排气管 / 齿轮 / 推进喷口、嵌入 ERROR 框与文件夹、故障扫描线）→ 赛博鲲（星空巨鲸剪影、分叉尾鳍、背鳍与胸鳍电路星云、星点连线、边缘像素崩坏缺口、尾后数据碎屑）。
- 可吞噬物：数据泡泡、旧键帽、旧键盘、工牌、保温杯、咸鱼、迷你 ERROR 弹窗、404 牌、软盘、文件夹、齿轮、电源键、像素小行星；巨型残骸为脉冲红障碍物（撞到 −2 质量、0.6s 无敌并弹开，不低于当前阶段阈值）。
- 背景：深渊径向渐变 + 五层数据涡环 + 像素点阵 + 十条竖向下坠数据流 + 低透明度幽灵桌面残骸（ERROR 窗 / 404 牌 / 文件夹 / 键盘 / 软盘 / 齿轮 / 电源键）+ 极淡 CRT 扫描线。
- HUD：标题行 `WHALE_EATER.EXE / DEEP_SWALLOW // ARCADE_011` + 暂停 / 音效 / 震动三个 34px 小像素键（`::after` 扩到 44px 热区）；数值行 MASS / EVO 形态名 / BEST + 四段进化条（当前段描边亮青，完成段实色，未解锁虚线）。
- 待机：Canvas 像素大肥鱼吐泡泡 + `SYSTEM_READY // DEEP_SWALLOW` + 历史最高 + 「启动吞噬」44px 实底硬键。
- 过载：阶段 3 印章 `EVOLVED // MECH_LEVIATHAN`，阶段 4 `ASCENDED // CYBER_KUN`；`.mod-we-overload` 叠层内 `OVERLOAD` 多行狂刷、RGB 撕裂条、白闪、印章砸落；震屏只作用舞台内层；约 1.2s 后收起（减弱动效隐藏撕裂与白闪、刷屏行静态）。
- 最终阶段：四边各 8 块（共 32 块）像素崩坏遮罩，主角靠近即自动吞掉并 +3 质量，吞完弹结算 `EDGE_CONSUMED // 100%`（最大质量 / 最终形态 / 用时）。
- 响应式：390×844 / 320×568 竖屏一屏内；844×390 矮横屏改 `height: calc(100svh - 68px)`、最大宽 760；≥961px 桌面高 `min(calc(100svh - 132px), 840px)`、宽 560。画布 `touch-action:none`，缩放基准 `clamp(min(w,h)/360, 0.72, 1.6)`。

## 玩法与系统

- 质量阈值 `[0, 20, 60, 120]`；满 20 短进化 420ms；满 60 / 120 触发 1200ms OVERLOAD。
- 输入：任意位置 `pointerdown` 即接管，目标点位于手指上方（最高抬升 56px，顶部渐减），指数缓动 τ=0.09s、最大速度 7r/s，松手按指针速度给少量惯性；边界按主角半径夹取；首次拖动淡出底部「单指拖动 · 吞噬一切」提示。
- 主角朝向与俯仰：四阶段主角都支持方向表现——目标水平差超过 `6px × scale` 才翻转朝向，连续约 `85ms` 迟滞防抖，翻转瞬间 `120ms` 像素压扁回弹（0.82 → 1）；按实际上下速度比例给最多 ±8° 俯仰（低头为正、抬头为负，按朝向换算），俯仰角在渲染时按 1.5° 一档量化并交给离屏像素缓冲最近邻旋转，像素硬边不发糊；减弱动效下直接切朝向、不做倾斜与压扁；OVERLOAD 等演出期间暂停更新、朝向与俯仰冻结；碰撞、速度、质量阈值与吞边缘逻辑不变。
- 粒子：手机 80 / 桌面 120（`viewH < 420` 或 `viewW ≤ 520` 按手机上限），浮字 ≤12，终端反馈行手机 1 条 / 桌面 3 条。
- 存档：`mod-whale-eater-v1` 保存 `bestMass / bestStage / sound / vibrate / evolutions`；音效（Web Audio 合成吃食 / 泡泡 / 报错 / 进化 / 过载 / 受击 / 结算）与震动开关可关并持久化。
- 弹窗：暂停（继续吞噬 / 重新开始）、重开二次确认（继续本局 / 重新开始）、结算（再吞一局 / 返回待机）；均为模块内 `<dialog>`。
- 清理：模块导出 `cleanup()` 会取消 rAF / 定时器、移除监听、关闭 AudioContext、移除调试钩子并清空画布；`cleanup.isInProgress()` 在 active / paused 返回 true，供切游戏确认使用。

## 调试钩子

`window.__whaleEaterDebug`：`snapshot()（含 facing / pitchDeg / turnAnim / squash 朝向字段）/ advance(seconds)（≤5s，1/60s 步进确定性推帧并渲染）/ grantMass(n) / spawn(type,x,y) / clearItems() / teleport(x,y) / burst(n) / consumeAllEdges()`，清理时删除。

## 回归

`node tests/whale-eater.test.mjs`（33 项全过：含掉头迟滞 / 压扁回弹、上下俯仰 ±8° 与纯垂直不误翻、松手回正、减弱动效直接切朝向）；截图脚本用 `TEST_SHOTS_DIR=/tmp/prev/shots/WE`，覆盖待机 / 运行 / 四阶段 / 过载 / 边缘崩坏 / 结算在 390、320、844×390、1280 的渲染。
