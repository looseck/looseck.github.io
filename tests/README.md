# 回归测试（`tests/`）

这里是随仓库维护的无头 Chromium 回归脚本，全部使用 Node 内置模块，**不需要 `npm install`、Playwright 或打包步骤**。

## 运行

环境要求：**Node.js 22+**（内置 `WebSocket` / `fetch`）与本机 Chromium / Chrome。

```bash
# 运行全部脚本（顺序执行）
node tests/run-all.mjs

# 只跑某一个脚本
node tests/gallery-enhance.test.mjs

# 指定站点目录或浏览器可执行文件
node tests/gallery-pagination.test.mjs --site /path/to/site --chrome /path/to/chromium
```

也支持环境变量 `SITE_ROOT`、`CHROME_BIN`（或 `CHROME_PATH`）、`TEST_SHOTS_DIR`。默认：

- **站点根目录**：自动取本仓库根目录（`tests/` 的上一级），不依赖某个人的本机路径；
- **静态服务器**：`127.0.0.1` 随机空闲端口，关闭 `cache`；
- **Chromium**：`--remote-debugging-port=0` + 临时用户目录，CDP 端口也随机；
- **截图**：写到系统临时目录，测试结束后自动删除；需要排查可加 `--shots preview/test-shots` 或 `--keep-artifacts`（`preview/` 已被 `.gitignore` 忽略，不要提交截图）。

## 脚本清单

| 脚本 | 覆盖内容 |
| --- | --- |
| `gallery-stage-nav.test.mjs` | 立绘馆详情手机舞台左右箭头：44×60 触控区、不压右侧工具轨、真实触摸拖动不误切、单指短按切换、首尾禁用、头部随机按钮旋转反馈、桌面基线不出现手机箭头 |
| `gallery-pagination.test.mjs` | 立绘馆分页：390/320 每页 18 张、翻页过渡与焦点/滚动定位、筛选重置、进入详情后返回保留页码与卡片偏移、`history.back`、桌面数字页码与末页、减弱动效、高对比 |
| `gallery-enhance.test.mjs` | 立绘馆轻量增强：收藏 JSON 导出、非法/超大/错误版本导入拒绝、增量合并与过滤未知重复 id、只看收藏/只看未收藏互斥、套数排序与详情侧栏顺序、重置、随机壁纸跳转与自动弹窗（离线接受明确降级提示）、320/390/1280 布局、高对比与减弱动效 |
| `gallery-select.test.mjs` | 立绘馆共享自绘下拉：390 手机底部面板与 1280 桌面锚定菜单、原生 select 同步、三组筛选与详情形态点选、键盘（Enter/Space/方向键/Home/End/Escape）、关闭按钮 / 遮罩 / 外部点击、互斥与滚动锁、焦点归还、路由清理、高对比、减弱动效、320 与 844×390 不溢出 |
| `theme-surfaces.test.mjs` | 五套外观主题 2.0：外观弹窗切换并持久化、底色 / 环境光 / 网格光球 / 导航玻璃 / 主按钮 / 3D 标题逐套校验且两两不同、WebGL 流动背景 `uniform3fv` 三色随 `appearancechange` 更新、立绘馆页面 chrome 与共享下拉跟主题而角色卡 / 六属性按钮保持元素色、首页入口卡固定色、390 手机底部面板无溢出、高对比纯色 `#04070d` 与减弱动效暂停 / 恢复 |
| `title-entry.test.mjs` | 3D 标题「入页回正」入场动画：首次打开与每次路由进入（首页品牌字、游戏 / 工具 / 立绘馆列表与详情动态标题）从额外 +6° / -12° 回正、约 1° 轻过冲、`--title-light` 自然扫光、延迟约 70ms 后起步、同页翻页不重播、按住拖动立即接管取消、减弱动效跳过、390 手机端无溢出 |
| `typography.test.mjs` | 字体与标题规范：关于页主标题移出 README 卡片并与游戏大厅 / 工具箱 / 立绘馆共用 `.view-title` 字号 / 字体 / 字重 / 3D；卡片内「基地档案」小标题 2D / 主题渐变；L2 区块标题 2D 统一、L3 卡片标题 2D；1280 / 390 / 844×390 / 320 无溢出与左对齐 |
| `mobile-regression.test.mjs` | 6 个手机视口（390×844 / 375×667 / 360×640 / 320×568 / 844×390 / 667×375）× 9 条路由的关键内容、无横向溢出、手机抽屉入口；390 立绘馆双击 100%↔200%、双指放大、放大后单指平移 |

## 约定与注意

- 公共能力在 `helpers/browser.mjs`：静态服务器、Chrome 定位、CDP 会话、视口/触摸模拟、`waitFor`、截图和断言计数。新增脚本直接 `import { launchTestSite } from './helpers/browser.mjs'`。
- 脚本里**不要写死本机绝对路径、固定端口、Token 或账号**；截图和临时文件不要入库。
- 立绘馆的立绘贴图与背景来自外站 CDN（jsDelivr / 原站 Pages），因此涉及舞台缩放/随机壁纸的用例会依赖网络；`gallery-enhance` 的随机壁纸断言同时接受在线自动弹窗与离线的明确失败/超时提示，避免把网络波动误判成代码回归。
- 旧的 `assistant_test.mjs` 等本地脚本仍留在云主机工作区，其中包含过时的高对比断言与旧选择器，未原样迁入；后续清理并参数化后再补充对应测试。
- 新增功能时按 `AGENTS.md` 第 8 节：至少补充或运行对应脚本，再更新文档与交接快照。