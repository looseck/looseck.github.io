# 分享卡片、PWA 与站点文件

> 返回 [项目概览](../README.md) · 文档索引 [docs/README.md](README.md)

- `index.html` 头部包含 canonical、Open Graph 与 Twitter Card 元信息；分享封面为 `assets/og-cover.png`（1200×630，LOOSECK 品牌版）。改站名、主视觉或下线大功能时同步重做封面，避免社交预览停留在旧品牌。
- `manifest.webmanifest` 与 `assets/icons/` 下的 PNG 图标支持“添加到主屏幕”；`assets/icons/apple-touch-icon.png` 为 180×180（根目录旧版 `apple-touch-icon.png` 已移除，统一使用 `assets/icons/` 下的版本）。
- `404.html` 是 GitHub Pages 的兜底页，未知路径会落到这里，提供返回基地、游戏大厅、工具箱的入口。
- `robots.txt` 与 `sitemap.xml` 只收录首页；hash 路由的 `#arcade`、`#tools` 等由前端切换，不占用独立 URL。
- 暂未注册 Service Worker：GitHub Pages 自带约 10 分钟缓存，叠加离线缓存容易看到旧版本。
