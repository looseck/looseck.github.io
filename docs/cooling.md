# 基地冷却核心（`#tool/cooling`）

> 返回 [项目概览](../README.md) · 文档索引 [docs/README.md](README.md)

工具箱第二个工具，一个把「壁挂空调 + 实时天气 + 能耗电费 + 命令行终端」合在一起的赛博风温控面板（`modules/tools/cooling.js` / `cooling.css`），模块样式全部限定在 `.mod-cooling-*`，不使用 `backdrop-filter`；静态渐变背景只换页面背景、不改冷却核心面板样式。

- **机组与气流**：深色壁挂机组带 LED 温度数显、状态灯与可开合导风板；出风口下方用 Canvas 2D 绘制冷雾粒子（热风为橙色、除湿为青绿、送风为灰蓝），粒子数量与下落速度跟随风速、摆风、ECO 与「绝对零度」状态变化。Canvas 内部分辨率上限 2× DPR，尺寸跟随舞台 `ResizeObserver` 更新；关机、切后台、离开路由、开启减弱动效或舞台不可见时停止 `requestAnimationFrame`，关机后等残留粒子自然消散再停表；`prefers-reduced-motion` 下完全不启动粒子循环。
- **温控交互**：电源键带约 1 秒自检启动遮罩；16–30°C 圆形旋钮支持上下左右拖拽、方向键 / Home / End 与两侧加减按钮；提供制冷 / 制热 / 除湿 / 送风、四档风速（静音 / 低速 / 中速 / 高速）、摆风、ECO 节能、「26° 节能」与「按室外调温」快捷方案。温度 ≤18°C 且制冷、或开启绝对零度协议时叠加 CSS 结霜覆层；切换模式会改变模块强调色（青 / 橙 / 薄荷 / 灰蓝）。
- **室内温度与功耗**：室内温度每秒模拟一次，开机后向目标温度逼近（风速、ECO、绝对零度影响速率），关机后缓慢向室外推得的室内环境温度漂移。功率按模式额定功率、目标温差、风速倍率、ECO 上限 68% 与绝对零度 ×1.35 实时估算（上限 100%），累计本次 kWh / 电费与连续 8 小时费用；电价读取「电费管家」同一个 `localStorage` 键 `mod-electricity-price-v1`（默认 0.538 元/度），在电费页改价后这里自动同步。
- **实时天气**：通过 `shared/weather.js` 共享天气层按访客网络 IP 自动定位（双源、30 分钟定位缓存，失败回退杭州）后读取 Open-Meteo 免 Key 接口，与「小工具舱」的天气观测站共用定位与同一城市 15 分钟天气缓存（杭州 `mod-weather-hangzhou-v2`，其他城市 `mod-weather-<lat>-<lon>-v2`）、并发请求合并、8 秒超时与确定性模拟兜底；冷却核心把共享结构的当前天气映射为原有扁平字段，天气卡城市名随定位动态显示。失败时有旧缓存沿用并标注 `CACHE`，没有则切换模拟并标注 `SIM`；天气卡显示 `LIVE` / `CACHE` / `SIM` 与更新时间，右上角按钮和 `weather refresh` 可手动刷新（复用定位缓存），离开时调用 `cancelWeatherFetch()`。
- **控制台指令**：内嵌终端支持历史记录上下键、快捷指令 chips 与 `role="log"` 输出。支持 `help`、`ac on [16-30]`、`ac off`、`ac <16-30>`、`ac set <温度>`、`ac mode cool|heat|dry|fan`（兼容中文别名）、`ac fan 1-4`（或静音 / 低速 / 中速 / 高速）、`ac swing on|off`、`ac eco on|off`、`ac absolute [on|off]`（绝对零度彩蛋：强制制冷 16°C / 高速 / 关闭节能 / 功率超频）、`weather [refresh]`、`status`、`temp`、`clear`；直接输入 `on 26`、`mode cool`、`fan 4`、`eco on` 等省略 `ac` 也可识别，未知指令输出 `[ERR]` 提示。
- **音效与持久化**：音效默认开启，首次用户操作后才创建 Web Audio 上下文，用振荡器与白噪声实时合成点击音和低频机组底噪，不加载音频文件；顶部可随时关闭。`temp / mode / fan / swing / eco / sound` 保存在 `mod-cooling-state-v1`，`power`、绝对零度、本次耗电与运行时长不持久化；季节决定首次进入的默认模式（冬季制热、夏季制冷、其余送风）。
- **清理与适配**：`cleanup()` 取消定时器、超时、`requestAnimationFrame`、`ResizeObserver` / `IntersectionObserver`、中止天气请求、关闭 AudioContext 并通过 `AbortController` 移除全部监听，不清空挂载节点。桌面为左侧机组舞台 + 右侧温控 / 天气双卡 + 底部能耗 / 终端双列；≤980px 单列并让温控与天气并排；≤720px 全单列、终端输入框 16px 防 iOS 缩放；390×844 与 844×390 实测无横向溢出。
