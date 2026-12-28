# 字体与标题规范（Typography）

> 返回 [文档索引](README.md) · 相关实现：[`style.css`](../style.css)、[`shared/extruded-title.js`](../shared/extruded-title.js)、[`shared/hero-title-3d.js`](../shared/hero-title-3d.js)、[`shared/page-title-3d.js`](../shared/page-title-3d.js)、[`shared/title-depth.js`](../shared/title-depth.js)

本站只使用系统字体，不引入在线字体。所有标题按「品牌字 → 页面主标题 → 区块标题 → 卡片 / 弹窗标题 → 微标签」分层；3D 标题是**页面级稀缺效果**，不是通用装饰。

## 字体栈

| 变量 | 用途 | 字体栈 |
| --- | --- | --- |
| `--font-display` | 品牌字、页面主标题、弹窗标题（3D 正面 / 挤出同栈） | `Bahnschrift` → `Avenir Next Condensed` → `Arial Narrow` → `Segoe UI` → `PingFang SC` → `Microsoft YaHei` → `sans-serif` |
| `--font-sans` | 正文、区块标题、卡片 / 条目标题 | `Avenir Next` → `Segoe UI Variable Text` → `PingFang SC` → `Hiragino Sans GB` → `Microsoft YaHei` → `Noto Sans SC` → `system-ui` → `sans-serif` |
| `--font-mono` | 眉题、终端、标签、状态、代码式信息 | `Cascadia Code` → `SFMono-Regular` → `JetBrains Mono` → `Consolas` → `Liberation Mono` → `Microsoft YaHei` → `PingFang SC` → `Noto Sans SC` → `monospace` |

中文回退字（`PingFang SC` / `Microsoft YaHei` / `Noto Sans SC`）不可删除；等宽栈也保留中文字体，避免中文落到不可读的默认等宽字体。

## 标题层级

| 层级 | 角色 | 选择器 / 场景 | 字体 | 字重 | 字号 | 字距 / 行高 | 颜色与效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **L0 品牌字** | 首页品牌 `LOOSECK` | `h1.hero-title`（仅首页） | display + 大写 | 900 | `clamp(3.15rem, 10.6vw, 8.5rem)` | `-0.055em` / `0.83` | 白色正面 + 主题渐变强调段；3D 可交互 |
| **L1 页面主标题** | 每个路由唯一的主标题 | `.view-title`（游戏大厅 / 工具箱 / 立绘馆 / 关于我）；详情页 `.view-title.detail-title` | display | 900 | 页面 `clamp(3.2rem, 7.5vw, 5.9rem)`；详情 `clamp(2.65rem, 6vw, 4.7rem)`；≤600px 页面 `clamp(2.65rem, 14vw, 4rem)`、详情 `clamp(2.2rem, 11vw, 3rem)`；矮视口 页面 `clamp(1.8rem, 4.4vw, 2.4rem)`、详情 `clamp(1.7rem, 4vw, 2.2rem)` | `-0.055em` / `0.96` | 白色正面 + 最多一段主题渐变（`<span>` 强调）；立绘详情页中文名按角色属性色做白 → 属性色轻微渐变；3D 可交互；不进玻璃卡，直接放在页面深色背景上 |
| **L2 区块标题** | 主区块 / 子区块 | 主区块 `.section-title`（如「选择你的入口」）；子区块 `.about-block__title`（如「基地终端」「建造日志」） | sans | 760 | 主区块 `clamp(1.8rem, 3.6vw, 2.7rem)`；子区块 `clamp(1.45rem, 2.6vw, 2rem)` | `-0.045em` / `1.15` | 白字，可选一个强调词用 `--accent-gradient` 裁切文字；**一律不做 3D** |
| **L2 卡片小标题** | 玻璃卡内部的文档小标题 | `.about-panel__title`（如 README 卡里的「基地档案」） | sans | 760 | `clamp(1.25rem, 2.1vw, 1.6rem)`，比子区块小半档 | `-0.04em` / `1.2` | 白字 + 最多一个主题渐变强调词（「档案」）；**2D，不做 3D** |
| **L3 卡片 / 条目标题** | 入口卡、模块卡、建造日志条目 | `.portal-card__title`、`.module-card__title`、`.build-log__title` | sans | 720–730 | `clamp(1.15rem, 1.9vw, 1.32rem)` 至 `clamp(1.36rem, 2vw, 1.6rem)`，阅读字号模式按 `--reading-scale` 放大 | `-0.03em` 至 `-0.035em` / 1.25–1.35 | 纯白，无渐变、无 3D |
| **L3b 弹窗标题** | 外观设置、游戏切换确认等弹窗 | `.appearance-title`、`.game-confirm__title` | display | 850 | 外观 `1.65rem`；确认框 `clamp(1.35rem, 5vw, 1.7rem)` | `-0.02em` / `1.15` | 保留独立的弹窗标题小档，不改视觉；**2D** |
| **L4 微标签 / 状态** | 眉题、终端标题、时间与状态 | `.eyebrow`、`.terminal-block__title`、`.about-block__note` 等 | mono | 500–600 | 约 `0.56–0.76rem` | `0.08–0.18em` 大写（中文保持原形） | 静音灰或主题强调色；2D |

> 备注：`.about-block__title` 虽用 `h3` 语义标签，但视觉与 `.section-title` 同属 L2 子区块档；`h3/h4` 不进入 3D。

## 3D 标题的组成元素

首页品牌字与页面主标题共用同一套「正面文字 + 多层 Z 轴挤出副本」结构；3D 标题由以下元素组成：

1. **视觉正面（face）**：保持可读的主文字。普通文字为 `#f0f8ff` 白字，带一层很淡的主题辉光；`<span>` 强调段透明填充，显示 `--accent-title-gradient` 主题渐变，`background-position` 跟随 `--title-light` 移动，形成随拖动变化的受光感。
2. **挤出副本（back layers）**：同一文字沿 Z 轴向前叠多层，颜色取 `--back-color`（由 `shared/title-depth.js` 依据当前主题的 `--title-accent-near-rgb` / `--title-accent-far-rgb` 混合计算；立绘详情页标题 `data-title-tone="element"` 例外，用 `readElementDepth()` 按角色 `--el-rgb` 算出近 `×0.62` / 远 `×0.22` 的同色系深色），从靠近正面的亮色过渡到远处深色。首页 `LOOSECK` 桌面 18 层 / 紧凑屏 12 层，步进 `0.95px`；页面标题按字号自适应总深度（`fontSize × 0.14`，限制 `5.6–12.5px`，桌面 `0.8px` 步进每段最多 15 层副本，紧凑屏 `0.55px` 步进每段最多 11 层）。
3. **场景与透视**：外层场景设 `perspective: 900px`、`perspective-origin: 50% 45%`、`transform-style: preserve-3d`；页面标题默认 `rotateX(7deg) rotateY(-14deg)`，首页 `rotateX(8deg) rotateY(-16deg)`。这些倾斜角度让「厚度」在不操作时也能被看见。
4. **交互与光照**：`shared/extruded-title.js` 负责指针拖动（横向约 `0.42°/px`、纵向约 `0.34°/px`，带范围限制）、松手惯性、点击整圈旋转（首页 680ms / 页面 640ms）、停手约 2.4–2.6 秒后回正、`--title-light` 受光更新、路由进入时的入页回正、可见性暂停与 `prefers-reduced-motion` 静止降级。标题横向拖动由 `touch-action: pan-y` 承接，纵向滑动仍用于页面滚动。
5. **无障碍文本**：原 `h1/h2` 保留在 DOM 并加 `.sr-only` 与 `aria-label`（页面标题由 `page-title-3d.js` 接管），所有视觉层 `aria-hidden`、不接收指针事件；键盘焦点仍落在原 `h2` 上，焦点轮廓保持 `none`。
6. **主题联动与静态背景**：切换外观主题时，背面层级颜色、正面渐变与受光位置随 `appearancechange` 更新；静态渐变背景只替换页面背景层，3D 几何、标题配色与关于页长文排版均保持普通模式原样。
7. **主题色边界**：3D 字体默认只使用主题强调色与白 / 深色过渡，不使用立绘馆六属性色（火 / 水 / 土 / 光 / 暗 / 虚）、角色卡识别色或首页四入口卡固定色。唯一例外是立绘馆详情页角色中文名：按用户要求，正面用 `#f4fbff` → `--el` 的轻微渐变，挤出层用同属性深色（`data-element` + `data-title-tone="element"`），跨外观主题保持不变；其他任何 3D 标题仍不套用模块识别色。

## 入场动画（入页回正）

- **触发**：`app.js` 的 `route()` 在更新 `body.dataset.view` 后派发 `viewentered` 事件；`shared/hero-title-3d.js` 监听首页视图，`shared/page-title-3d.js` 只对当前活动视图的唯一 `.view-title` 播放。详情 / 立绘馆动态标题在 `enhanceHeading()` 创建时若已是当前活动标题也会自动播放一次，因此首次打开深链、切页、进入详情与返回首页都会播放；同页筛选、翻页、弹窗不触发路由，不重播。
- **参数**：在默认姿态上额外偏转横向 `+6°`、纵向 `-12°`（页面标题 `13° / -26°` 回到 `7° / -14°`，首页品牌字 `14° / -28°` 回到 `8° / -16°`），延迟约 `70ms` 起步，时长 `560ms`，`easeOutBack` 约 7% 峰值过冲（对应约 `0.5–1°` 的轻过冲）；只做回正，不新增位移、缩放、弹跳或扫光层。`--title-light` 随 `ry` 自然变化，受光渐变随之扫过。
- **接管与降级**：入场过程中按下 / 拖动指针会立即取消入场并由交互接管（不跳变），点击整圈旋转也会取消入场；入场完成前不会触发空闲自动旋转；`prefers-reduced-motion: reduce` 下直接跳过，保持默认姿态。
- **回归**：`tests/title-entry.test.mjs` 覆盖首次进入、路由切换、首页品牌字、详情动态标题、立绘馆列表 / 详情、同页翻页不重播、交互接管、减弱动效与 390 手机端无溢出。

## 3D 使用门槛（硬规则）

- **一页一主标题**：每个路由只允许一个 3D 标题；仅限 L0 品牌字（仅首页）与 L1 页面主标题（`h1` / `h2`），不给 `h3` / `h4`、区块标题、卡片标题、弹窗标题加 3D。
- **字号门槛**：常规视口下页面主标题计算字号至少约 `2.2rem`（35px）才启用 3D；矮视口（高度 ≤520px）沿用现有紧凑档下限 `1.8rem`（约 28.8px），这是唯一例外，不得再新增更小字号的 3D 标题，更小的文字用 2D 层级表达。
- **容器限制**：3D 标题必须放在页面深色背景上，不能放进 `overflow: hidden` 的玻璃卡、弹窗或卡片内（会被裁切，透视也会失效）。关于页标题已移出 `.about-panel`，与其他三个路由一样直接放在 `.view-shell` 顶部。
- **强调段限制**：最多一个 `<span>` 强调段；只使用 `--accent-title-gradient` 与已算好的 `--title-accent-near/far-rgb`，不要手写新渐变或新挤出颜色。
- **入口收敛**：只通过 `shared/hero-title-3d.js`（首页）与 `shared/page-title-3d.js` 的 `.view-title` 选择器增强；不要手写层叠 DOM，也不要给新标题类直接套 `data-title-3d` 之外的私有层结构。
- **长标题回退**：详情页长角色名继续逐字拆段并允许自然换行；当主标题在目标视口预计超过约两行时回退为 2D 标题，不强行挤压。

## 当前落点

- 首页：`h1#hero-title.hero-title`（L0，`shared/hero-title-3d.js`）。
- 页面主标题：`#arcade-title`、`#tools-title`、`#gallery-title`、`#about-title`，以及游戏 / 工具 / 立绘详情 `h2.view-title.detail-title`（L1，`shared/page-title-3d.js` 只扫描 `.view-title`）。
- 区块标题：首页 `#portals-title.section-title`、关于页 `.about-block__title`（L2，2D）；`.about-title` 旧类已移除，关于页标题不再有独立的字体 / 字号覆盖。
- 关于页：`#about-title` 位于 `.about-header` 内、`.about-panel.glass` 之外（卡片外只保留主标题）；卡片内阅读顺序为 `IDENTITY_FILE // README.md` 眉题 → `.about-panel__title`「基地档案」（“档案”主题渐变）→ `.about-lede` 正文，标题与正文间距 14px；卡片与页面标题左右对齐。

## 变更约定

1. 新增页面标题时复用 `.view-title`，并确保当前路由只有它一个 3D 标题；新增区块标题时按 L2 的「主区块 / 子区块」两档选择字号，不要另起字重和字距。
2. 卡片内文档型小标题统一复用 `.about-panel__title`；调整标题大小、字重、字距或行高时，同步更新本规范、`style.css` 对应规则与 `tests/typography.test.mjs`。
3. 不引入在线字体、新字体文件或打包器；字体栈变化需同时检查中文回退与 320px 窄屏换行。
4. 主题相关改动需同时验证 `tests/theme-surfaces.test.mjs` 与 `tests/typography.test.mjs`，确保 3D 颜色边界不被打破。
