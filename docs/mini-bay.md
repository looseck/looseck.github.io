# 小工具舱（`#tool/mini-bay`）

工具箱第三张卡片「小工具舱」是本站的**本地小工具合集**。它不是传统目录页：没有三级详情路由，打开 `#tool/mini-bay` 后，小工具直接以卡片形式内嵌在页面里就能用；卡片多了以后再考虑做折叠，现阶段保持全部直接可用。

## 入口与路由

- 元数据在 `data.js` 的 `TOOLS`：`id: "mini-bay"`、`title: "小工具舱"`、`order: 3`、`accent: "#74ffd0"`、封面 `assets/covers/mini-bay.svg`；`summary` 与 `tags` 包含「文本净化 / 洗净链接 / 隐私打码 / 本地处理」等关键词，命令面板和基地终端会自动收录并能搜到。
- `app.js` 的 `TOOL_MODULES` 登记 `'mini-bay': () => import('./modules/tools/mini-bay.js')`，`MODULE_STYLES` 登记 `modules/tools/mini-bay.css`，沿用既有 `#tool/{id}` 路由、详情壳与页面 3D 标题，不新增顶级视图或 `index.html` 样式链接。
- 卡片不跳转任何 `#tool/...` 子链接，避免用户点输入框时误触跳页。

## 模块结构

| 文件 | 职责 |
| --- | --- |
| `modules/tools/mini-bay.js` | 小工具舱外壳与卡片清单 `MINI_TOOLS`；创建卡片、按需注入子工具 CSS、动态加载子工具 JS、挂载 `mount(body)` 并收集 cleanup；离开路由统一清理 |
| `modules/tools/mini-bay.css` | 页面头部、卡片墙网格、卡片外壳样式；只使用 `.mod-mini-bay-*` / `.mod-mini-card*` 前缀与 `--mb-*` 局部变量 |
| `modules/tools/mini-bay/text-cleaner.js` | 首张卡片「文本净化器」：纯函数规则、界面模板、状态机、事件与清理 |
| `modules/tools/mini-bay/text-cleaner.css` | 文本净化器控件样式，只使用 `.mod-tc-*` 前缀 |
| `assets/covers/mini-bay.svg` | 800×400 封面：主舱 + 宽卡文本净化器 + 待接入小卡片示意 |
| `tests/mini-bay.test.mjs` | 26 项无头浏览器回归 |

### 卡片壳与加载

- `MINI_TOOLS` 每项包含 `id`、`title`、`code`（终端风副标题）、`desc`、`icon`（内联 SVG）、`style`（相对 `mini-bay.js` 的 CSS 路径）、`wide`（是否占满桌面两列）、`load`（`() => import(...)`）。
- 桌面 `.mod-mini-bay-grid` 为两列网格，宽卡 `grid-column: 1 / -1` 占满，普通卡占一列；≤760px 统一单列。入口头部只保留 `MINI_TOOL_BAY // LOCAL_ONLY` 眉题与「N 件工具 · 本地运行」胶囊，尽量把首张卡片留在首屏。
- 挂载时先 `ensureMiniStyle(styleHref)` 注入带 `data-mini-tool-style` 的 `<link>`（同一路径只注入一次，重复进入不重复添加），再 `import()` 子工具并调用 `mount(body)`；子工具可返回 cleanup，小工具舱统一收集并在离开路由时调用；每个 Promise 完成后都检查 `disposed`，切走后不再改 DOM。加载失败只在对应卡片内显示错误提示，不影响其他卡片。
- 卡片默认有 260ms 上浮淡入（按 `--mini-card-index` 错峰 70ms），`prefers-reduced-motion` 关闭；高对比切换为纯色深底 `#0b111b` + 白描边、无背景图与阴影。

### 新增一张小工具卡片

1. 在 `modules/tools/mini-bay/` 新建 `<id>.js`（导出 `mount(container)`，可返回 cleanup）与 `<id>.css`（使用 `.mod-{id}-*` 前缀，补高对比与减弱动效兜底）。
2. 在 `mini-bay.js` 的 `MINI_TOOLS` 追加一项，填好标题、终端代号、一句话说明、图标、样式路径、`wide` 与动态 `import()`。
3. 不需要修改 `data.js`、`app.js` 或 `index.html`。如果新工具需要持久化偏好，统一走 `shared/storage.js`，key 用 `mod-{id}-...-v1`；**不要保存用户正文或敏感输入**。
4. 在 `tests/mini-bay.test.mjs` 或新测试中补上挂载、交互、清理与 320 / 390 / 1280 布局断言。

## 文本净化器（`TEXT_PURIFIER.EXE`）

### 界面与操作

- 顶部状态行（`role="status" aria-live="polite"`）显示 `等待输入` / `未启用规则 · 显示原文` / `正在编辑 · 停手后自动净化` / `已净化 · 规则统计` / `已清空` / `已复制到剪贴板`；右侧两个图标按钮负责**复制当前显示结果**与**清空**，无内容时禁用。
- 多行输入框下方显示 `N 字 · M 行`（按 Unicode 字符数）与 `切换规则即时生效` 提示，窄屏也保持显示；输入框字号固定 16px，避免 iOS 聚焦时自动放大。
- 规则区由标题行「净化规则」+「已开启 N / 5」与一条规则托盘组成，只保留五个规则格（图标 + 文字、`aria-pressed`），已移除「一键净化」「还原原文」两个大按钮、旧空输入 / 无规则警告与 `Ctrl / ⌘ + Enter` 快捷键。标签文案为 4 字短标签：`隐藏字符` / `洗净链接` / `整理换行` / `中英空格` / `隐私打码`；每个格内是 15px 线性图标气泡（斜杠眼睛 / 链接 / 换行弯箭头 / 语言 A / 盾牌对勾），未开启时图标压低透明度，开启后文字变亮薄荷色、图标气泡亮起绿色柔光。分组仍保留 `aria-label="净化规则"`，标题行 `aria-hidden="true"` 仅作视觉提示，按钮状态由 `aria-pressed` 表达。默认开启前三项，后两项默认关闭；**只持久化规则开关**到 `localStorage` 的 `mod-text-cleaner-rules-v1`，粘贴的文本不写入任何存储，也不发网络请求。
- **实时规则开关与原文基线**：
  - 输入框当前内容由后台 `originalText`（当前原文基线）派生；开启或关闭任意规则时立即按当前所有已开启规则从原文重算，顺序固定为 `隐藏字符 → 洗净链接 → 整理换行 → 中英空格 → 隐私打码`，不会在已处理结果上二次叠加。
  - 关闭某条规则只撤销该条效果，其余仍开启的规则继续生效；五条全部关闭时立即显示原文并提示「未启用规则 · 显示原文」。
  - 粘贴文本（`paste` 事件或 `insertFromPaste`）且有规则开启时立即自动处理；手动逐字输入不强行打断，停手约 420ms 后再处理（输入法组合输入期间暂停，组合结束后再计时），期间状态提示「正在编辑 · 停手后自动净化」。手动编辑后的内容会成为新的原文基线，之后切换规则从这份新原文重算；开启规则后点复制会先结算待处理的手动输入。
  - 空文本下切换规则不报错，状态回到「等待输入」；清空同时重置文本、原文基线与计数，保留规则开关；复制成功时图标切换为对勾、`aria-label` 变为「已复制」、状态临时提示「已复制到剪贴板」，约 1.6 秒后恢复原汇总状态。底部注明 `LOCAL_ONLY // 文本只在当前页面内存中处理，不上传、不保存；仅记住规则开关。`

### 五条规则

1. **隐藏字符**：移除零宽空格、零宽非连接符、词连接符、BOM、软连字符、除换行 / 制表符外的控制字符；不换行空格 `\u00A0` 换成普通空格；行分隔符 `\u2028` / `\u2029` 换成换行；CRLF 统一成 LF。保留 ZWJ（`\u200D`）避免拆坏组合 emoji。
2. **洗净链接**：只处理 `http(s)` 链接，使用字符串切分保留其余参数的原始编码与顺序，不用 `URLSearchParams` 重排 / 重编码；不联网展开短链，未知参数原样保留。
   - 通用：`utm_*`、`fbclid`、`gclid`、`gclsrc`、`dclid`、`gbraid`、`wbraid`、`msclkid`、`twclid`、`igshid`、`igsh`、`mc_cid`、`mc_eid`、`yclid`、`_hsenc`、`_hsmi`、`mkt_tok`、`oly_anon_id`、`oly_enc_id`、`vero_id`、`wickedid`、`rb_clickid`、`s_cid`、`_ga`、`_gl`、`ref_src`、`ref_url`、`spm`、`scm`、`share_*` 常见分享参数。
   - B 站（`bilibili.com` / `b23.tv`）：`vd_source`、`spm_id_from`、`from_spmid`、`share_*` / `share_id`、`unique_k`、`bbid`、`ts`、`buvid`、`up_id`、`plat_id`、`is_story_h5`；保留 `v`、`p`、`t`、`bvid`、`aid`、`cid` 等有意义参数。
   - 微信公众号（`mp.weixin.qq.com`）：`scene`、`subscene`、`from`、`isappinstalled`、`clicktime`、`enterid`、`ascene`、`devicetype`、`version`、`lang`、`nettype`、`fontscale`、`pass_ticket`、`wx_header`、`exportkey`、`srcid`、`sharer_share*`、`mpshare`；保留 `__biz`、`mid`、`idx`、`sn`、`chksm` 等文章必要参数。
   - YouTube（`youtube.com` / `youtu.be`）：`si`、`pp`、`feature`、`ab_channel`；保留 `v`、`list`、`index`、`t`。
   - X / Twitter（`twitter.com` / `x.com`）：`s`、`t`、`ref_src`、`ref_url`。
   - 链接末尾的 `.,;:!?` 与不成对的 `)` 会留在链接之外；参数全部清空时去掉多余的 `?`；状态汇总会报告去掉的参数数量并附上前两个参数名。
3. **整理换行**：统一换行后逐行处理；空行保留段落，行尾空白去掉，首尾空行清理，连续三个以上换行压成一个空行；被硬换行拆开的普通文本行合并（两侧都是英文 / 数字时补一个空格，其余直接拼接）；标题 `#`、引用 `>`、列表（`- * + • · 1. 1) 1、 一、`）、表格、代码围栏、缩进代码与分隔线保留原换行；行尾冒号的行不与下一行合并。
4. **中英空格**：只在 CJK（汉字 / 假名 / 谚文）与拉丁字母或数字相邻处补一个空格；链接、邮箱、行内代码与围栏代码块整体跳过；全角标点旁不处理；已有空格不会重复添加。
5. **隐私打码**：纯本地正则规则，按顺序处理并汇总分类数量：常见密钥（`password=` / `token:` 等键值、`Bearer ...`、`sk-` / `sk_live_` / `ghp_` / `github_pat_` / `AKIA` / `AIza` / `xox?-` 前缀）→ 邮箱（保留前 1–2 位与域名）→ 18 位身份证（保留前 3 后 4）→ 16–19 位银行卡 / 长数字（保留前 4 后 4）→ 大陆手机号（保留前 3 后 4）→ 带连字符座机（保留区号与后 4 位）。界面提示「本地规则脱敏，不能保证 100%，请人工复核」。

### 布局 / 无障碍 / 模式

- 桌面端：卡片宽度占满两列网格，输入框高 168px 起（可纵向拉伸，最大 360px）；规则托盘与输入框等宽铺满卡片，5 个规则格以 5 列等宽网格排成一行（托盘圆角 16px、内边距 6px、格间距 6px）；每格横排图标 + 文字、最小高度 50px、圆角 11px、图标气泡 26px；复制 / 清空图标按钮 38px。
- ≤760px：单列网格、卡片内边距收紧；规则托盘改为 5 列等宽纵向格（圆角 15px、内边距 5px、格间距 4px），每格图标在上文字在下、最小高度 60px、圆角 10px、图标气泡 28px；所有触控按钮高度 ≥44px，输入框保持 16px 字号。
- ≤380px：输入框略降高到 148px，托盘间距 / 内边距收紧为 3px / 4px，规则标签字号降到 0.68rem，仍保持 5 格一行且标签不溢出；320px 下五个规则格、输入框与复制 / 清空按钮全部收在卡片内且无横向溢出；提示「切换规则即时生效」保持可见。
- 高对比模式：卡片 `#0b111b`、输入框与规则托盘 `#05080d`，开启态规则格为实心 `#74ffd0` 绿块配 `#04141a` 深色文字与图标（开启态图标气泡改为透明底），复制成功态同为实心绿块；无背景图与阴影。减弱动效：关闭卡片入场、控件过渡降为瞬时。图标按钮都有 `aria-label` 与 `title`，状态行使用 `aria-live="polite"`。

## 验证

```bash
node tests/mini-bay.test.mjs --chrome <path>
node tests/mobile-regression.test.mjs --chrome <path>
```

`mini-bay.test.mjs` 覆盖：工具箱第三张卡片与封面、路由与单页直接挂载、5 格规则托盘与 4 字标签、无旧操作按钮、粘贴立即自动净化、手动输入防抖与旧快捷键移除、规则开关从原文重算、全部关闭还原、手动编辑成为新原文、复制反馈、清空 / 空文本切换、仅规则持久化、离开清理不重复挂载、1280 / 390 / 320 / 844×390 布局与触控目标、赛博粉主题下保留识别色、高对比与减弱动效。全站移动端回归已将 `tool/mini-bay` 纳入 6 个视口 × 10 条路由。