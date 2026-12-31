# 大肥鱼本地助手

> 返回 [项目概览](../README.md) · 文档索引 [docs/README.md](README.md)

页面右下角（手机端为右侧贴边细条）是静态大肥鱼 + 本地 FAQ 对话面板。当前**不接入任何外部 AI API**：不请求模型、不联网、不把输入或对话写入 localStorage，只使用 `assets/fatfish/fatfish.webp`（约 83KB 透明 WebP，桌面右下角全身入口立绘）、`assets/fatfish/notify-done.png`（192×192 透明头像，对话面板标题、欢迎卡、机器人消息头像以及手机端 52×52 鱼头像按钮，桌面与手机共用）和 `modules/assistant/assistant.js` / `assistant.css`。

- **桌面端入口**：右下角固定显示全高的大肥鱼立绘 +「大肥鱼 · 本地问答」标签，点击打开右下角浮窗（宽约 392px，高约 620px）；进入 `#game/{id}`、`#gallery`、`#gallery/{id}` 时自动隐藏入口，避免遮挡棋盘与立绘舞台，离开后恢复。
- **手机端入口**（≤960px 或横屏矮视口）：沿用右侧 16px 宽 `assistant-edge` 竖向细条，第一次点击弹出 52×52 鱼头像按钮 `assistant-peek`（使用 `notify-done.png` 透明头像），第二次点击打开对话面板；5 秒无操作、点击外部、滚动或切页自动收回细条。路由切换会自动关闭面板。
- **面板布局**：桌面端右下角浮窗；手机端为底部抽屉（宽 100%，高度 `min(620px, 74dvh)`，输入框 16px 防 iOS 自动放大）；横屏矮视口改为右侧卡片。支持点击遮罩、关闭按钮或 Esc 关闭，焦点回到入口。
- **本地 FAQ 能力**：问候 / 感谢 / 告别 / 身份介绍、游戏与工具列表、按名称或别名匹配具体游戏/工具（贪吃蛇、2048、空当接龙、吴一把、神经反应实验室、电费管家、基地冷却核心 / 空调、小工具舱、乱数游艺厅、微光花园、电子木鱼、雨窗解压）、追问玩法并复用上一轮主题（`lastTopic`）、立绘馆、外观设置、全局命令面板、最近更新、站点介绍、API/联网状态说明；未识别问题会提示可问范围并提示「清空对话」。所有回复用 `textContent` 渲染，站内链接只允许 `#game/snake`、`#game/number-merge`、`#game/freecell`、`#game/wuyiba`、`#tool/electricity`、`#tool/cooling`、`#tool/rain-window`、`#gallery`、`#about` 等白名单 hash，点击后自动关闭面板并跳转。
- **数据联动**：游戏数量、名称、简介与立绘角色数（173）直接来自 `data.js` 的 `GAMES` / `TOOLS` / `SITE_FACTS`；后续若把接口接到服务端代理，只需替换 `modules/assistant/assistant.js` 的 `answerQuestion`，前端答案渲染、限长输入与面板交互无需重写。
- **样式与性能**：沿用全局 `--cyan` / `--cyan-rgb` 主题变量，五套外观主题（含主题底色与共享控件强调色）自动跟随；没有新增 `backdrop-filter`、WebGL 或常驻 rAF，静态透明 WebP 只有约 83KB，不依赖额外运行时；`prefers-reduced-motion` 关闭动画；静态渐变背景只换页面背景，助手入口、面板、气泡与输入框保持普通模式样式。
- **网络与回归**：助手只请求同源的静态大肥鱼图片与 `modules/assistant/assistant.css` / `assistant.js`，不加载任何模型或额外运行时。当前仓库 `tests/` 覆盖立绘馆与移动端回归；助手专项脚本尚未入库——旧工作区 `assistant_test.mjs` 含过时的高对比断言，清理并参数化后再补 `tests/assistant.test.mjs`。

## 未来接入 AI 的硬规则（当前未启用）

大肥鱼当前仍是纯本地 FAQ；真要接模型时，以下规则是硬门槛，不能在前端直接放 Key 或直连模型厂商：

1. **密钥只放服务端环境变量**：API Key、上游地址与账号信息只存在 Cloudflare Worker / 腾讯云函数等 Serverless 环境变量或私有配置中，前端、仓库、文档示例、注释、提交信息和公开日志一律不得出现（文档举例用 `https://example.com/...`）。
2. **前端只调自己的代理**：前端只请求同源或受控的 `/api/assistant` 风格接口，由服务端代理转发；服务端校验请求方法、请求体大小与字段，不把上游错误详情或密钥回传前端。
3. **Origin / Referer 白名单不是鉴权**：默认只允许 `https://looseck.github.io`，本地开发通过服务端配置额外放行 `http://localhost` / `http://127.0.0.1`。Origin / Referer 只能减少跨站滥用，非浏览器客户端可以伪造，**不能单独当认证**；必须同时做按 IP 限流、全局每分钟 / 每日请求上限、最大并发与月度 token / 费用预算封顶，超限返回 429 / 503 并让前端回退本地 FAQ。当前没有账号体系，不虚构 `user_id` 限流。
4. **输入与输出约束**：截断用户输入、限制请求体大小、设置 `max_tokens`、超时和 `AbortController` 中断；回答优先使用站内 FAQ / `docs/` 索引，外网检索只走服务端白名单来源并标注来源，不把私有数据发给模型。模型返回内容一律按纯文本渲染（`textContent` 或 `escapeHTML`），禁止直接 `innerHTML`；链接只允许白名单 hash 与受控 `https` 来源。
5. **兜底与隐私**：本地 FAQ 永久保留为兜底；无 Key、代理失败、超时或额度用尽时明确说明，不假装已联网；不把对话正文、IP 等敏感信息写进公开仓库或未脱敏日志。
