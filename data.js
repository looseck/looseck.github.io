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
  {
    id: "wuyiba",
    title: "吴一把",
    summary: "霓虹巷口的猫猫嘴炮对决：6 只猫各有被动与炸毛大招，读招拆招、抓金圈完美反击，残血触发贴脸三连；经典 / 异变双模式。",
    tags: ["读招拆招", "六猫可选", "双模式", "本地记录"],
    status: "available",
    featured: true,
    order: 4,
    accent: "#ffb35c",
    cover: "assets/covers/wuyiba.png",
    coverAlt: "吴一把猫猫嘴炮对决封面：霓虹巷口的橘猫与狸花猫",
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

// 小工具舱（#tool/mini-bay/<id>）的单一元数据源：
// 小工具舱卡片、全局命令面板搜索、子工具直达路由与页面标题全部从这里读取。
// 新增小工具时只需在这里追加元数据，并在 mini-bay.js 的 MINI_TOOL_ASSETS 补上图标/样式/加载函数。
export const MINI_BAY_TOOLS = Object.freeze([
  {
    id: "weather",
    title: "天气观测站",
    code: "WEATHER_STATION.EXE",
    desc: "按访客网络 IP 自动定位当地天气：当前温度、当前指标、未来 24 小时与 7 天预报；和基地冷却核心共用同一份 Open-Meteo 天气数据。",
    summary: "正在定位并同步当地天气…",
    paletteSubtitle: "小工具舱 · 联网天气 · 定位当地天气、24 小时与 7 天预报",
    source: "live",
    sourceBadge: "OPEN-METEO",
    sourceLabel: "联网天气",
    featured: true,
    tags: ["天气", "定位", "当地", "杭州", "气温", "温度", "预报", "逐小时", "7天", "降水", "紫外线", "风力", "open-meteo", "live"],
    aliases: ["天气", "气温", "温度", "预报", "当地天气", "24小时", "七天天气", "weather", "forecast"]
  },
  {
    id: "text-cleaner",
    title: "文本净化器",
    code: "TEXT_PURIFIER.EXE",
    desc: "把链接、长段落、聊天记录和日志洗干净：清掉隐藏字符与追踪参数，合并乱换行，按需补中英空格、遮挡隐私信息。",
    summary: "粘贴文本，5 条规则可随时开关；文本只在当前浏览器本地处理。",
    paletteSubtitle: "小工具舱 · 本地处理 · 粘贴文本，5 条规则可随时开关",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["文本", "净化", "清洗", "链接", "空格", "换行", "隐私", "打码", "本地"],
    aliases: ["文字", "文本", "净化", "清洗", "洗白", "去隐藏字符", "空格", "换行", "隐私", "打码", "text", "clean"]
  },
  {
    id: "whale-talk",
    title: "鲸语鲸言",
    code: "WHALE_TALK.EXE",
    desc: "把普通文字翻译成由「大、肥、鱼、～」组成的鲸语密文，也能从任意鲸语密文自动识别词表还原原文；支持自定义 4 个单字符密语词。",
    summary: "输入明文一键加密，或粘贴鲸语密文自动识别词表解密；支持自定义四词。",
    paletteSubtitle: "小工具舱 · 本地处理 · 明文一键加密，密文自动识别词表解密",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["鲸语", "加密", "解密", "密文", "词表", "编码", "本地"],
    aliases: ["加密", "解密", "密文", "翻译", "密语", "词表", "编码", "鲸语", "文字加密", "whale"]
  }
]);

// 关于页基地终端、README 与命令面板共用的站点事实数据。
export const SITE_FACTS = Object.freeze({
  launchedAt: "2026-10-27",
  galleryHeroes: 173,
});
