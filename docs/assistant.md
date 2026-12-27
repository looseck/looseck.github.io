# 大肥鱼本地助手

> 返回 [项目概览](../README.md) · 文档索引 [docs/README.md](README.md)

页面右下角（手机端为右侧贴边细条）是静态大肥鱼 + 本地 FAQ 对话面板。当前**不接入任何外部 AI API**：不请求模型、不联网、不把输入或对话写入 localStorage，只使用 `assets/fatfish/fatfish.webp`（约 83KB 透明 WebP，桌面右下角全身入口立绘）、`assets/fatfish/notify-done.png`（192×192 透明头像，对话面板标题、欢迎卡、机器人消息头像以及手机端 52×52 鱼头像按钮，桌面与手机共用）和 `modules/assistant/assistant.js` / `assistant.css`。

- **桌面端入口**：右下角固定显示全高的大肥鱼立绘 +「大肥鱼 · 本地问答」标签，点击打开右下角浮窗（宽约 392px，高约 620px）；进入 `#game/{id}`、`#gallery`、`#gallery/{id}` 时自动隐藏入口，避免遮挡棋盘与立绘舞台，离开后恢复。
- **手机端入口**（≤960px 或横屏矮视口）：沿用右侧 16px 宽 `assistant-edge` 竖向细条，第一次点击弹出 52×52 鱼头像按钮 `assistant-peek`（使用 `notify-done.png` 透明头像），第二次点击打开对话面板；5 秒无操作、点击外部、滚动或切页自动收回细条。路由切换会自动关闭面板。
- **面板布局**：桌面端右下角浮窗；手机端为底部抽屉（宽 100%，高度 `min(620px, 74dvh)`，输入框 16px 防 iOS 自动放大）；横屏矮视口改为右侧卡片。支持点击遮罩、关闭按钮或 Esc 关闭，焦点回到入口。
- **本地 FAQ 能力**：问候 / 感谢 / 告别 / 身份介绍、游戏与工具列表、按名称或别名匹配具体游戏/工具（贪吃蛇、2048、电费管家、基地冷却核心 / 空调）、追问玩法并复用上一轮主题（`lastTopic`）、立绘馆、外观设置、全局命令面板、最近更新、站点介绍、API/联网状态说明；未识别问题会提示可问范围并提示「清空对话」。所有回复用 `textContent` 渲染，站内链接只允许 `#game/snake`、`#game/number-merge`、`#tool/electricity`、`#tool/cooling`、`#gallery`、`#about` 等白名单 hash，点击后自动关闭面板并跳转。
- **数据联动**：游戏数量、名称、简介与立绘角色数（173）直接来自 `data.js` 的 `GAMES` / `TOOLS` / `SITE_FACTS`；后续若把接口接到服务端代理，只需替换 `modules/assistant/assistant.js` 的 `answerQuestion`，前端答案渲染、限长输入与面板交互无需重写。
- **样式与性能**：沿用全局 `--cyan` / `--cyan-rgb` 主题变量，五套主题色自动跟随；没有新增 `backdrop-filter`、WebGL 或常驻 rAF，静态透明 WebP 只有约 83KB，不依赖额外运行时；`prefers-reduced-motion` 关闭动画，高对比模式下入口、面板、气泡、输入框全部改为纯色 `#0b111b` 底、无背景图无阴影。
- **网络与回归**：助手只请求同源的静态大肥鱼图片与 `modules/assistant/assistant.css` / `assistant.js`，不加载任何模型或额外运行时。本地工作区的回归脚本 `assistant_test.mjs`（未入库）覆盖 63 项检查（桌面/手机/320/横屏、两段式入口、FAQ、追问、链接跳转、路由隐藏、高对比、无多余模型请求与零运行时错误）。
