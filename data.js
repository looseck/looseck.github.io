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
  {
    id: "reflex-lab",
    title: "神经反应实验室",
    summary: "双项目反应力实验室：5 轮视觉亮灯测平均反应，或挑战 5×5 舒尔特方格；经典按 1→25 顺序点击，异变随机弹出目标数字，纪录本地分开保存。",
    tags: ["反应测试", "舒尔特方格", "双项目", "本地最佳"],
    status: "available",
    featured: true,
    order: 5,
    accent: "#7dff9b",
    cover: "assets/covers/reflex-lab.svg",
    coverAlt: "神经反应实验室封面：霓虹绿反应测试面板与舒尔特方格",
  },
  {
    id: "sudoku",
    title: "霓虹数独",
    summary: "经典 9×9 逻辑数独与异变「对角线数独」：四档难度、唯一解生成器，支持笔记、撤销、提示与暂停；每模式每难度最佳纪录本地分开保存。",
    tags: ["逻辑解谜", "对角线数独", "四档难度", "本地最佳"],
    status: "available",
    featured: true,
    order: 6,
    accent: "#64e7ff",
    cover: "assets/covers/sudoku.svg",
    coverAlt: "霓虹数独封面：青蓝霓虹 9×9 数独棋盘与对角线异变光轨",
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
    summary: "随开随用的工具工作台：摘要卡一键打开可拖动浮窗，手机用底部抽屉；含联网天气观测站、本地文本净化器、鲸语鲸言与码图生成器。",
    tags: ["小工具合集", "天气观测站", "文本净化", "鲸语鲸言", "二维码", "条形码", "本地处理", "联网天气"],
    status: "available",
    featured: true,
    order: 3,
    accent: "#74ffd0",
    cover: "assets/covers/mini-bay.svg",
    coverAlt: "小工具舱卡片墙封面",
  },
  {
    id: "rng-arcade",
    title: "乱数游艺厅",
    summary: "全是随机小工具的赛博游艺厅：老虎机决定今天吃什么、命运转盘、每日赛博运势、骰子硬币、机选一注、随机分组抽签与黑暗料理，七台机台全部本地运行。",
    tags: ["随机合集", "今天吃什么", "命运转盘", "赛博骰子", "每日运势"],
    status: "available",
    featured: true,
    order: 4,
    accent: "#c58bff",
    cover: "assets/covers/rng-arcade.svg",
    coverAlt: "乱数游艺厅霓虹街机机台封面",
  },
  {
    id: "garden",
    title: "微光花园",
    summary: "点击草地种下发光花朵，按住上下拖动控制花茎高度、左右拖动弯曲；双击三连种、长按超级绽放，纯本地 Canvas 2D 互动小花园。",
    tags: ["Canvas 2D", "点击种花", "拖动调高", "本地互动"],
    status: "available",
    featured: true,
    order: 5,
    accent: "#7dffe0",
    cover: "assets/covers/garden.svg",
    coverAlt: "微光花园赛博夜色霓虹花朵封面",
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
  },
  {
    id: "code-forge",
    title: "码图生成器",
    code: "CODE_FORGE.EXE",
    desc: "把文本、网址、Wi-Fi 和名片生成二维码，把商品编码生成 5 种条形码；支持中心大肥鱼方形反色矢量徽章，纯本地离线编码，支持 PNG / SVG 下载与复制图片。",
    summary: "输入内容实时生成二维码或条形码，支持中心大肥鱼方形反色徽章、容错与配色可调。",
    paletteSubtitle: "小工具舱 · 本地处理 · 码图生成与中心大肥鱼徽章",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["码图", "二维码", "条形码", "条码", "生成器", "大肥鱼", "qrcode", "barcode", "wifi", "名片", "ean13", "code128", "本地"],
    aliases: ["码图", "码图生成器", "二维码", "条形码", "条码", "生成二维码", "收款码", "wifi二维码", "名片二维码", "大肥鱼", "barcode", "qrcode", "code128", "ean13", "upc"]
  }
]);

// 乱数游艺厅（#tool/rng-arcade/<id>）的单一元数据源：
// 机台墙卡片、分类筛选、全局命令面板搜索、子工具直达路由与页面标题全部从这里读取。
// 新增机台时只需在这里追加元数据，并在 rng-arcade.js 的 RNG_TOOL_ASSETS 补上图标/样式/加载函数。
// category：food（吃喝）/ decision（决策）/ luck（运气）。
export const RNG_TOOLS = Object.freeze([
  {
    id: "what-to-eat",
    title: "今天吃什么",
    code: "MEAL_SLOT.EXE",
    category: "food",
    desc: "三只霓虹滚轮从菜单里随机抽一道菜：内置常见菜谱，可按口味分类筛选，能自定义菜单并自动避开最近吃过的。",
    summary: "拉下老虎机，随机决定这顿吃什么。",
    paletteSubtitle: "乱数游艺厅 · 本地处理 · 老虎机随机抽今天的饭",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    featured: true,
    tags: ["吃什么", "今天吃什么", "随机", "老虎机", "午餐", "晚餐", "夜宵", "菜单"],
    aliases: ["吃什么", "今天吃什么", "午饭吃什么", "晚饭吃什么", "吃啥", "随机吃饭", "选菜", "老虎机", "food", "eat", "meal", "lunch", "dinner"]
  },
  {
    id: "fate-wheel",
    title: "万能命运转盘",
    code: "FATE_WHEEL.EXE",
    category: "decision",
    desc: "把任意选项写成转盘，指针停在哪里就听天由命；内置去哪玩、周末做什么、今晚喝什么等模板，最多 12 个选项。",
    summary: "输入选项转一把，让转盘替你做决定。",
    paletteSubtitle: "乱数游艺厅 · 本地处理 · 自定义选项的命运转盘",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["转盘", "决定", "选择困难", "随机选择", "模板", "抽签"],
    aliases: ["转盘", "命运转盘", "决定", "选择困难", "随机选择", "抽签", "选哪个", "wheel", "decide", "spin"]
  },
  {
    id: "daily-fortune",
    title: "今日赛博运势",
    code: "DAILY_FORTUNE.EXE",
    category: "luck",
    desc: "每天抽一张赛博签文：整体运势、签诗、幸运色、幸运数字与今日宜忌；一天只解锁一次，明天再来。",
    summary: "一日一签，看看今天的赛博运势和幸运色。",
    paletteSubtitle: "乱数游艺厅 · 本地处理 · 一日一签的赛博运势",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["运势", "抽签", "每日一签", "幸运色", "幸运数字"],
    aliases: ["运势", "今日运势", "抽签", "每日一签", "幸运色", "幸运数字", "赛博运势", "fortune", "luck", "daily"]
  },
  {
    id: "neon-dice",
    title: "赛博骰子",
    code: "NEON_DICE.EXE",
    category: "decision",
    desc: "1–6 颗霓虹骰子加一枚硬币：摇一次看点数、总和、正反面与连摇记录，随你调骰子数量。",
    summary: "摇骰子或抛硬币，看看今天的运气点数。",
    paletteSubtitle: "乱数游艺厅 · 本地处理 · 霓虹骰子与硬币",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["骰子", "硬币", "摇点", "正反面", "随机"],
    aliases: ["骰子", "色子", "硬币", "抛硬币", "摇骰子", "掷骰子", "dice", "coin", "roll"]
  },
  {
    id: "lucky-pick",
    title: "机选一注",
    code: "LUCKY_PICK.EXE",
    category: "luck",
    desc: "随机生成一注双色球或大乐透号码：红球蓝球分区落位，可一键复制，仅供娱乐，理性购彩。",
    summary: "双色球 / 大乐透随机一注，图个乐子。",
    paletteSubtitle: "乱数游艺厅 · 本地处理 · 双色球 / 大乐透机选",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["双色球", "大乐透", "彩票", "机选", "号码"],
    aliases: ["机选", "彩票", "双色球", "大乐透", "号码", "选号", "lotto", "lottery", "pick"]
  },
  {
    id: "team-shuffle",
    title: "随机分组抽签",
    code: "TEAM_SHUF.EXE",
    category: "decision",
    desc: "把名单随机打乱：抽一个人、按数量分成 N 队或直接排出顺序，支持抽过不重复。",
    summary: "名单洗牌，随机抽人或分成小组。",
    paletteSubtitle: "乱数游艺厅 · 本地处理 · 名单抽签 / 分组 / 排序",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["分组", "抽签", "名单", "点名", "随机"],
    aliases: ["分组", "抽签", "点名", "抽人", "名单", "组队", "洗牌", "排顺序", "team", "shuffle", "group"]
  },
  {
    id: "dark-kitchen",
    title: "黑暗料理",
    code: "DARK_KITCHEN.EXE",
    category: "food",
    desc: "把食材、做法和形容词随机拼成一道离谱料理：自带危险指数与厨师评语，词库可以自定义，一键复制菜名整活。",
    summary: "随机拼一道黑暗料理，看看今天能有多离谱。",
    paletteSubtitle: "乱数游艺厅 · 本地处理 · 随机黑暗料理菜名",
    source: "local",
    sourceBadge: "LOCAL",
    sourceLabel: "本地处理",
    tags: ["黑暗料理", "整活", "随机", "菜名", "梗"],
    aliases: ["黑暗料理", "怪菜", "料理", "整活", "菜名", "做菜", "kitchen", "cook", "recipe"]
  }
]);

// 关于页基地终端、README 与命令面板共用的站点事实数据。
export const SITE_FACTS = Object.freeze({
  launchedAt: "2026-10-27",
  galleryHeroes: 173,
});
