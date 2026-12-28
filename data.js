/* --------------------------------------------------------------------------
   Module metadata
   GAMES / TOOLS are the single source of truth for list cards.
   The `id` here must match both the registry key in app.js and module.id.
   -------------------------------------------------------------------------- */

export const GAMES = [
  {
    id: "snake",
    title: "霓虹贪吃蛇",
    summary: "在霓虹网格中吞噬能量核心，避开边界与自己的身体，挑战更高分。",
    tags: ["Canvas", "原生 JS", "触屏"],
    status: "available",
    featured: true,
    order: 1,
    accent: "#64e7ff",
    cover: "assets/covers/snake.webp",
    coverAlt: "",
  },
  {
    id: "number-merge",
    title: "霓虹 2048",
    summary: "在 4×4 霓虹数字网格中滑动合并相同方块，冲击 2048 终极核心并刷新最高分。",
    tags: ["数字合并", "键盘 / 触屏", "本地最高分"],
    status: "available",
    featured: true,
    order: 2,
    accent: "#b08cff",
    cover: "assets/covers/number-merge.svg",
    coverAlt: "霓虹 2048 数字网格封面",
  },
  {
    id: "freecell",
    title: "霓虹空当接龙",
    summary: "经典 8 列全明牌空当接龙：4 个空槽与 4 个回收位，点选移牌、无限撤销，换牌先确认；异变「超频搬运」可攒能量无视容量搬运整段序列。",
    tags: ["空当接龙", "点击 / 触屏", "双模式", "本地最高分"],
    status: "available",
    featured: true,
    order: 3,
    accent: "#ffd479",
    cover: "assets/covers/freecell.svg",
    coverAlt: "霓虹空当接龙牌桌封面",
  },
];

export const TOOLS = [
  {
    id: "electricity",
    title: "电费管家",
    summary: "自动同步电表余额，直观看今日用量与昨日同期对比。",
    tags: ["自动采集", "今日用量", "两日对比"],
    status: "available",
    featured: true,
    order: 1,
    accent: "#ffd166",
    cover: "assets/covers/electricity.svg",
  },
  {
    id: "cooling",
    title: "基地冷却核心",
    summary: "接上实时天气的赛博空调：冷雾气流、功耗电费估算与终端指令一步到位。",
    tags: ["实时天气", "电费估算", "终端指令"],
    status: "available",
    featured: true,
    order: 2,
    accent: "#64e7ff",
    cover: "assets/covers/cooling.svg",
    coverAlt: "基地冷却核心空调机组封面",
  },
  {
    id: "mini-bay",
    title: "小工具舱",
    summary: "随开随用的工具工作台：摘要卡一键打开可拖动浮窗，手机用底部抽屉；含联网天气观测站、本地文本净化器与鲸语鲸言。",
    tags: ["小工具合集", "天气观测站", "文本净化", "鲸语鲸言", "本地处理", "联网天气"],
    status: "available",
    featured: true,
    order: 3,
    accent: "#74ffd0",
    cover: "assets/covers/mini-bay.svg",
    coverAlt: "小工具舱卡片墙封面",
  },
];

// 关于页基地终端、README 与命令面板共用的站点事实数据。
export const SITE_FACTS = Object.freeze({
  launchedAt: "2026-10-27",
  galleryHeroes: 173,
});
