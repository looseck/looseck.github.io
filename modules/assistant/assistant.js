/* ==========================================================================
   Local fat-fish assistant
   Static mascot + offline FAQ chat. No API keys, no network requests, and no
   WebGL runtime: all answers come from data.js metadata and local FAQ rules.
   ========================================================================== */

import { GAMES, TOOLS, SITE_FACTS } from '../../data.js';

const MOBILE_QUERY = '(max-width: 960px), (orientation: landscape) and (max-height: 520px)';
const PEEK_MS = 5000;
const IMAGE_URL = new URL('assets/fatfish/fatfish.webp', document.baseURI).href;
const AVATAR_URL = new URL('assets/fatfish/notify-done.png', document.baseURI).href;
const QUICK_QUESTIONS = ['有哪些游戏？', '立绘馆怎么用？', '外观设置怎么调？', '最近更新了什么？'];

const ALIASES = {
  snake: ['贪吃蛇', 'snake'],
  'number-merge': ['2048', '霓虹2048', '数字合并', 'numbermerge', 'number-merge'],
  freecell: ['空当接龙', '空档接龙', '空挡接龙', '自由接龙', 'freecell'],
  wuyiba: ['吴一把', '吴一把怎么玩', '猫猫对决', '双猫吵架', '炸毛大招', 'wuyiba', 'wu-yiba', 'wu yi ba'],
  'reflex-lab': ['神经反应实验室', '反应测试', '反应力测试', '反应力', '舒尔特', '舒尔特方格', 'reflex-lab', 'reflexlab', 'reflex'],
  sudoku: ['数独', '霓虹数独', '对角线数独', 'sudoku', 'sudoku.exe'],
  'cat-command': ['猫令如山', '大橘', '猫捉老鼠', '守夜', '猫猫指令', '猫猫守夜', 'cat-command', 'catcommand', 'cat_command', 'cat-command.exe'],
    'toybox-blaster': ['糖豆玩具枪', '玩具枪', '糖豆', '糖豆射击', '像素射击', '双摇杆', '糖果券', '肉鸽卡片', '充能布丁', '传送门', '弹簧兵', '气球怪', '布丁史莱姆', '橡皮鸭', '发条鼠', '积木炮台', '激光陀螺', '回魂木偶', '瞬移幽灵', '弹弓兵', '电池怪', '泡泡蟹', '刺刺球', '扭蛋机', '小丑怪', '巨型弹簧国王', '天使卡', '恶魔卡', '暴走波', '无限模式', '大招', '时间暂停', '鲸鱼', '糖分过载', '羁绊', '枪械觉醒', '图鉴', '巨型泡泡糖', '橡皮鸭枪', '爆米花机', '薄荷激光', 'Boss词缀', '元素卡', '酸雨软糖', '跳跳雷电糖', '薄荷冰晶糖', '爆辣火焰糖', '彩虹元素霜', 'toybox-blaster', 'toyboxblaster', 'toybox_blaster', 'toybox', 'blaster'],
  'cyber-fishing': ['霓虹钓手', '钓鱼', '钓鱼游戏', '赛博钓鱼', '像素钓鱼', '抛竿', '浮漂', '咬钩', '收线', '滑块', '判定', '剪影', '鱼竿', '钓点', '图鉴', '电子垃圾', '过期token', '大肥鱼', '彩蛋鱼', 'cyber-fishing', 'cyberfishing', 'cyber_fishing', 'fishing', 'neon-angler', 'neonangler'],
  'void-gacha': ['赛博垃圾桶', '垃圾桶', '抽卡', '抽卡模拟器', '开盒', '单抽', '十连', '保底', '欧皇', '非酋', 'SSR', 'UR', 'void-gacha', 'voidgacha', 'void_gacha', 'gacha'],
  'whale-eater': ['鲸吞万物', '大肥鱼吃垃圾', '吞噬', '吞噬游戏', '大鱼吃小鱼', '赛博鲲', '机械利维坦', '霓虹幼鲸', 'overload', '守门boss', '报错鮟鱇', '垃圾鲨', '防火墙乌贼', '终端母体', '吞噬图鉴', '小垃圾图鉴', 'whale-eater', 'whalereater', 'whale_eater', 'whale eater'],
  'brick-blocks': ['砖块方块', '砖块方块机', '砖块游戏机', '俄罗斯方块', '经典俄罗斯方块', '异变俄罗斯方块', 'brick-blocks', 'brickblocks', 'brick_blocks', 'BRICK_BLOCKS.EXE', '消行', 'overclock', '超频消行'],
  'tank-battle': ['坦克大战', '坦克', '砖块坦克', '坦克对战', 'tank', 'tank-battle', 'tankbattle', 'tank_battle', 'TD', '打坦克'],
  galaxian: ['小蜜蜂', '蜜蜂', 'galaxian', '小蜜蜂游戏', '砖块小蜜蜂', '蜂群', '旗舰', '狂暴蜂群', 'galaxian-core'],
  electricity: ['电费', '电费管家', '电表', 'electricity'],
  cooling: ['空调', '基地冷却核心', '基地温控', '冷却核心', '温控', 'cooling', 'aircon'],
  'cyber-muyu': ['电子木鱼', '木鱼', '功德舱', '敲木鱼', '敲大肥鱼', '功德', '求签', '摸鱼模式', 'cyber-muyu', 'muyu', 'merit'],
  'mini-bay': ['小工具舱', '小工具合集', '浮窗工作台', '浮窗', '工具坞', '天气观测站', '天气卡片', '杭州天气', '当地天气', 'IP定位', '自动定位', '天气定位', '文本净化器', '文本净化', '洗净链接', '洗链接', '洗白机', '隐私打码', '鲸语鲸言', '鲸语', '鲸语密文', 'whaletalk', 'whale-talk', '二维码', '条形码', '条码', '码图', '码图生成器', '大肥鱼', '二维码生成器', '条形码生成器', 'qrcode', 'barcode', 'code-forge', 'codeforge', 'mini-bay', 'minibay', 'textcleaner', '哈希', '哈希校验', 'sha-256', 'sha256', '文本对比', '文本对比器', 'diff', '逐行对比', '逐词对比', 'hash-check', 'text-diff'],
  'rng-arcade': ['乱数游艺厅', '游艺厅', '随机工具', '随机合集', '随机小工具', '今天吃什么', '吃什么', '吃啥', '命运转盘', '转盘', '今日运势', '赛博运势', '每日一签', '骰子', '赛博骰子', '抛硬币', '机选一注', '双色球', '大乐透', '随机分组', '分组抽签', '抽签', '黑暗料理', '刮刮乐', '电子刮刮乐', '赛博名片', '名片', '夸夸', '吐槽', '夸夸机', '吐槽机', '能量换算', '打工人能量', '电子垃圾', '抽象词条', '黑话', 'rng-arcade', 'rngarcade', 'random'],
  garden: ['微光花园', '花园', '种花', '种花工具', '发光的草', 'garden', 'glowgarden', 'glow-garden', 'glow_garden'],
  'rain-window': ['雨窗解压', '雨窗', '听雨', '下雨', '雨声', '白噪音', '解压', '擦玻璃', '擦雾', '哈气', '敲窗', '霓虹夜雨', '暖灯房间', '山雨木窗', 'rain-window', 'rainwindow', 'rain_window', 'rain'],
};

const DETAILS = {
  'cyber-fishing':
    '《霓虹钓手（NEON_ANGLER.EXE）》是第九款小游戏：赛博像素钓鱼，画面与音效全部由 Canvas 2D 与 Web Audio 现场生成，零外部图片 / 音频 / 库。\n界面以像素舞台为绝对视觉中心：左侧码头上站着一个提亮放大的像素钓鱼人，手持哪根鱼竿就画哪根（基础像素竿木头色 / 霓虹竿青粉发光 / 量子竿紫蓝几何 / 深渊竿暗金触装），鱼线颜色也跟着变；顶部只放金币、等级经验、钓点、潮汐和音效 / 震动小按钮，底部固定一排三个大按钮：抛竿、钓鱼竿、图鉴。\n一竿三段：长按画面或「抛竿」蓄力（力度条 0 → 1 → 0 往返，松手抛竿，落点分近岸 / 中距 / 远投）；落水后等口，浮漂有 1–2 次不惩罚的试探，真咬钩冒「！」气泡并给约 1.1 秒提竿窗口（好竿子更宽）。\n提竿后进入滑块拔河收线：舞台中下方出现半透明横向判定轨道，中间金色 GREAT、两侧薄荷绿 GOOD、再外一圈 OK，菱形滑块左右滚动，进判定区时点画面 / 轨道或按空格判定。GREAT 大量加左侧蓝条并飘字轻震，GOOD 中量，OK 少量；空按、按错、或鱼发力（轨道变红提示）时按下会加右侧红条，连续失误红条涨得更快。蓝条满自动上鱼结算，红条满自动脱钩（轻量提示不重罚）。滑块节奏由每条鱼的 sliderPattern 决定：steady 匀速、speedup 越滚越快、step 阶梯跳格、reverse 折返假动作、blink 闪现停顿、heavy 慢但失误代价大；鱼竿越好判定窗口越宽、蓝条收益越高。\n三处钓点按钓鱼等级解锁：霓虹港湾（Lv.1）/ 数据暗礁（Lv.3）/ 深渊核心（Lv.6）；共 24 条鱼，普通 / 稀有 / 史诗 / 传说四档，首发现金币翻倍、破纪录额外 +10；彩蛋「大肥鱼·赛博始祖」只在深渊核心远投时约 0.3% 出现。鱼池里还混着 12 件搞笑电子垃圾（三击鼠标、过期 Token、蓝屏键帽、泡水充电宝、陈年 Cookie、神秘 U 盘、单只耳机、缠草机械硬盘、打工人工牌、走丢的 404 页面、「明天一定」便签、传说级橡皮鸭），滑块宽容、图鉴单开「电子垃圾」页签。\n四档鱼竿（基础像素竿 / 霓虹竿 120 / 量子竿 480 / 深渊竿 1500）在「钓鱼竿」抽屉里买和换；潮汐每 45 秒换一段（平潮 → 涨潮 → 落潮）；音效全是实时合成的，音效与震动可单独关，支持减弱动效，切后台 / 失焦自动暂停，进度存在本机。\n钓手姿态与鱼线：待机时鱼线从竿尖垂到水面挂着小空钩；蓄力时浮漂收回竿尖旁悬空、人物后仰收竿，松手先向前甩竿再把浮漂抛向空中，落水后鱼线才接入水面；减弱动效下跳过大幅姿态但不出现提前入水的鱼线。',
  'void-gacha':
    '《赛博垃圾桶（VOID_GACHA.EXE）》是第十款小游戏：完全离线的抽卡模拟器，不接任何充值、广告或外链，抽卡结果只存在本机浏览器里。整站是 16-bit 像素废品站终端风：像素网格 + 扫描线、直角硬阴影边框、16×16 像素垃圾桶和 28 件像素垃圾图标。\n玩法就是点「单抽」或「十连」：单抽免费，先播按最高稀有度分级的像素开桶演出（N 盖弹灰烟 / R 青色扫描 / SR 紫光柱星粒 / SSR 金光柱白闪震屏 / UR 故障漩涡吸桶），可点「跳过」直接翻牌；动画播放中点空白处或按 Esc 也只会跳过开桶动画到出货界面，不会把结果吞掉关回待机；进到出货界面后，单抽翻面、十连逐张翻开或全部展开后的翻面动画没走完时，狂点空白或按 Esc 都会被吞掉不会关闭，等所有卡完整显示后再点空白 / Esc 才关闭；十连第 10 抽如果前 9 抽没有 SR 及以上，会强制出一张 SR+。\n概率按 N 60% / R 30% / SR 8.9% / SSR 1% / UR 0.1% 公示，页脚「概率公示」里能直接看，和代码里是同一份数值；连续 80 抽没出 SSR / UR，第 80 抽直接给 SSR。\n卡池共 28 张，从折断的数据线、空快递盒、祖传 U 盘 8G、电子咸鱼、前任的代码、矿卡版 4090，到 SSR 的老板画的饼、永不宕机符、大肥鱼本鱼，还有 0.1% 的隐藏款「真正的下班」与「服务器永动机」。\n十连只播一次最高稀有度的总开桶，然后按稀有度从高到低快速逐张翻牌；懒得看可以点「全部展开」，立刻铺成 5×2 网格并给出 NEW、碎片与最高稀有度统计，奖励和顺序都不变。音效是 8-bit 合成的小调子，受「音乐」键静音控制。\n重复卡自动碎成废料碎片（N2 / R5 / SR15 / SSR60 / UR120），碎片能在「商店」里换自选 SR（40）与自选 SSR（240），也能换黄金回收桶皮肤（120）和称号「赛博拾荒者」（60）。「图鉴」按稀有度分组显示 28 格收集进度，「战绩」里给出欧非称号、五档统计、最长无货连胜，并能导出 900×1260 的战绩卡 PNG。\n所有进度存在本机（mod-void-gacha-v1），换浏览器不会同步；支持音效开关、减弱动效与手机一屏操作，320 宽也不横向溢出。',
  'whale-eater':
    '《鲸吞万物（WHALE_EATER.EXE）》是第十一款小游戏，赛博深海吞噬终端：深渊黑蓝底配终端青、荧光紫、故障红与垃圾黄，像素硬键没有圆角。单指在舞台上按住或拖动，像素大肥鱼会带缓动跟过去，头顶留出一点距离不挡手指，松手有轻微惯性；沿途吞掉数据泡泡、旧键帽、键盘、工牌、保温杯、咸鱼、迷你 ERROR 弹窗、404 牌、软盘、文件夹、齿轮、电源键和像素小行星，撞到脉冲红的巨型残骸会掉 2 点质量并短暂无敌，但不会跌出当前阶段。质量阈值拉陡到 30 / 96 / 192：满 30 进化为霓虹幼鲸，满 96 触发 OVERLOAD 全屏震、终端狂刷 OVERLOAD、RGB 撕裂白闪与「MECH_LEVIATHAN」阶段印章进化为机械利维坦，满 192 再触发「ASCENDED // CYBER_KUN」进化为赛博鲲；进化时质量钉在新阶段门槛、不保留溢出。进化到幼鲸或利维坦后，进化进度条会先被当前守门 BOSS 锁住：吃普通小垃圾不加质量，只记垃圾件数并提示 LOCKED 与当前 BOSS 代码，HUD 当前段显示 LOCK，吞掉当前 BOSS 后才解锁并恢复涨进度，BOSS 奖励计入下一阶段。每阶段有位守门 BOSS，会先出 WARNING 预警与方向警戒条再入场：报错鮟鱇（灯诱冲锋）、垃圾鲨（垃圾旋涡吸人）、防火墙乌贼（正面护盾 + 三连慢弹）、终端母体（故障瞬移 + 原地脉冲）；锁定态撞到扣 2 质量并计一次受击，只有进化到对应阶段才能把它吞掉：进化到赛博鲲后四周边缘不会立刻弹出，必须先吞掉当前 BOSS 防火墙乌贼，0.35 秒后才弹出四边 32 块像素崩坏边缘并让终端母体锁定入场，吞完这 32 块边缘终端母体才破防；吞完当前 BOSS 后下一只排队登场并奖励 8 / 12 / 16 质量。待机屏和暂停弹窗都能打开吞噬图鉴：14 条小垃圾（含巨型残骸）与 4 只 BOSS，未收录显示剪影与 ???，已收录记录吞噬次数、首次日期或最快吞噬用时，点开单条详情会在图鉴面板之上弹出居中悬浮层，不顶开列表也不新增滚动条，存在本机 mod-whale-eater-v1。结算根据受击次数评 S / A / B 等级，并展示垃圾件数、BOSS 击杀、受击、吞掉边缘与图鉴收录。顶部轻 HUD 有 MASS / EVO / BEST、暂停 / 音效 / 震动三个 34px 小像素键（44px 热区）和四段进化条；底部只留一行「单指拖动 · 吞噬一切」提示，首次拖动后淡出。音效为纯 Web Audio 现场合成，音效与震动都能关闭并记住；粒子手机封顶 80、桌面 120，减弱动效下关掉震屏、RGB 撕裂与白闪，手机竖屏一屏可玩、320 宽不横向溢出。拖动时鱼会按目标方向左右掉头、按上下游动自然抬头低头（最多 ±8°），转向有一下像素压扁回弹，四个形态都支持且像素边缘保持硬边；减弱动效下直接切朝向、不倾斜。',
  'brick-blocks':
    '《砖块方块（BRICK_BLOCKS.EXE）》是第十二款小游戏，玩法是俄罗斯方块，套着童年黄色砖块游戏机外壳（SUPER / BRICK GAME），分「经典 / 异变」双模式：经典是灰绿点阵 LCD 和老式像素块，7-bag 随机、±1 墙踢、400ms 锁定延迟、只显示 1 个 NEXT，没有 Hold 与幽灵落点，消 1 / 2 / 3 / 4 行得 100 / 300 / 500 / 800 × 等级分；异变是深蓝黑霓虹扫描线屏，标准 SRS 旋转与墙踢、500ms 锁定延迟最多重置 15 次，解锁 HOLD、幽灵落点、3 个 NEXT 和七色方块，消行给 OVERCLOCK 能量 +8 / 20 / 36 / 60，满 100 进入 8 秒 OVERDRIVE 得分 ×2；每累计消 8 行会先预警 1.2 秒再从底部顶入一行带 1 个缺口的故障行 G，清掉故障行额外 +50 × 等级。屏幕下方是电源 ON/OFF、暂停 S/P、音效 SOUND、重置 RESET 与方向、旋转 ROTATE、硬降 DROP、HOLD 按键；支持键盘方向键 / WASD、空格硬降、Esc 暂停、P 暂停、C 切换模式 / HOLD 键。外壳样式抽成 shared/brick-handheld.css，以后经典游戏都能复用；最高分与音效开关存在 mod-brick-blocks-v1。',
  'tank-battle':
    '《坦克大战（TANK · 13）》是第十三款小游戏，复用童年砖块游戏机外壳（13 · TANK，BRICK GAME / 9999 in 1 / LOOSECK E-0013），玩法照 Brick Game 9999 in 1《01 · 坦克对战》重制：左边 11×24 空战场、右边 5 列状态面板（SCORE / HI / WAVE / ROUND / ENEMY / BOSS 血格 / LIFE / 道具徽章），没有砖墙，每波随机刷 8 / 10 / 12 / 14 / 16 辆敌坦，打完 5 波进 BOSS 战，击杀 BOSS 进下一轮并递增难度，无限循环。方向键 / WASD 移动，FIRE / 空格开火，3 条命；地图随机刷护盾、加速、三连发、冰冻等 6 种道具。经典是单色灰绿点阵 LCD；异变换青绿机身与霓虹扫描线，敌速弹速 ×1.25、同屏上限更高、玩家 3 发弹、掉率 60%，BOSS 36 格血半血狂暴放 5 向扇形弹和追踪快弹，且异变坦克画面升级为霓虹高精矢量发光风；两种最高分独立存档。',
  galaxian:
    '《小蜜蜂（GALAXIAN · 14）》是第十四款小游戏，复用童年砖块游戏机外壳（14 · GALAXIAN，BRICK GAME / 9999 in 1 / LOOSECK E-0014），按 1979 年 Namco 街机原版规则照搬，采用方案 A：顶部两行窄 HUD + 整块全宽 12×22 格 LCD 点阵主战场（没有右侧状态栏）+ 底部细状态条。10 列 6 行梯形蜂群共 46 只：顶行旗舰 2 架、第 2 行红护卫 6 架、第 3 行紫使者 8 架、第 4–6 行蓝工蜂 30 架，在 12 列战场内左右横移；炮台只左右移动，经典同屏 1 发子弹，按 FIRE 可长按连发，3 条命，受击后原地复活 1.5 秒无敌闪烁并清空敌弹，累计 7000 分奖励 1 条命（上限 5）。外侧列存活敌机偶尔脱队俯冲扫射：蓝蜂 2 发、紫蜂大角度拐弯 3 发、红护卫 3 发，俯冲飞过炮台上方两行线后停火，飞出顶部后归位；玩家子弹打空飞出顶部会让编队停顿约 120ms。旗舰会捕获下方 3 列红护卫，带队俯冲；击毁飞行旗舰计分：单机 150 / 带 1 护航 200 / 带 2 护航 300 / 先杀掉两架护航再杀旗舰 800；击毁飞行中旗舰全场停火约 1.2 秒且暂不发起新俯冲。旗舰的 3 架护卫全灭后会从编队顶部逃跑，下一波多带回一架旗舰（上限 4 架）。编队只剩 ≤3 只或蓝紫归零时触发「狂暴蜂群」：剩余敌机连续俯冲不再返回编队，掉命复活后重新判定。清完一波立刻接下一波并逐波提速，没有终点。经典「经典蜂群」是黄壳 + 灰绿点阵 LCD，8×8 单色点阵精灵 2 帧扇翅、俯冲拖尾点与 4 帧爆炸；异变「霓虹蜂群」换青绿毒液 ABS 机壳 + 深蓝黑扫描线，霓虹高精矢量发光飞虫与粒子爆炸，同屏 2 发弹、俯冲间隔 ×0.8、敌速 ×1.2、得分 ×1.5。实体键只绑定 ← → 与 FIRE，↑↓ 保留外观；也支持键盘 ←→ / A D、空格开火、P / Esc 暂停，手机上可在战场左右拖动并轻点开火。最高分与模式、音效设置存在本机（mod-galaxian-*），两种模式最高分独立。',
  electricity:
    '「电费管家」会自动同步电表余额，直观看今日用量和昨日同期对比，不用反复手动查表。打开工具页就能看当前数据。',
  cooling:
    '「基地冷却核心」是工具箱里的赛博空调：支持 16–30°C 温控旋钮、制冷 / 制热 / 除湿 / 送风、四档风速、摆风与节能模式，出风口带冷雾气流和结霜效果。它接入了按访客网络 IP 自动定位的实时天气（Open-Meteo，30 分钟定位缓存、15 分钟天气缓存，定位失败回退杭州，离线自动降级模拟），还能估算实时功率、本次耗电与电费（沿用「电费管家」电价）。底部控制台可以用 help、ac on 26、ac mode cool、ac fan 2、ac absolute、weather、status 等指令操作，手机端也完整适配。',
  'mini-bay':
    '「小工具舱」是工具箱里的本地优先小工具工作台：页面左侧是搜索与状态 / 来源筛选，右侧是摘要卡；桌面端点击摘要卡会打开可拖动的独立浮窗，可同时打开多个、拖动、置顶、最小化、最大化、整理窗口，底部工具坞负责恢复与切换；手机和矮横屏改为摘要目录 + 底部抽屉，同一时间显示一个工具，多个已打开工具可在抽屉顶部标签切换。内置六个工具：①「天气观测站（WEATHER_STATION.EXE）」置顶，联网读取 Open-Meteo 天气：按访客网络 IP 自动定位当地城市（双源定位、30 分钟定位缓存，失败回退杭州），天气按位置缓存 15 分钟，失败时模拟兜底，展示当前温度与体感、湿度、降水概率、风、气压、紫外线、日出日落、未来 24 小时和 7 天预报，并与「基地冷却核心」共用同一份天气缓存；②「文本净化器（TEXT_PURIFIER.EXE）」五条规则实时开关，选中即自动按原文重算、取消即撤销、全关还原，全本地处理；③「鲸语鲸言（WHALE_TALK.EXE）」用四个密语词编解码，默认「大肥鱼～」，密文无标点且首尾 3+1 个字符隐式携带词表，解码自动识别，支持自定义四个互不相同的单字符 / 符号 / 单个 emoji，逐格校验、合法即生效，只记住词表不保存正文；④「码图生成器（CODE_FORGE.EXE）」纯本地离线生成二维码与 5 种条形码，支持中心大肥鱼方形反色矢量徽章、经典黑白 / 赛博青 / 霓虹紫 / 自定义配色、PNG / SVG 下载，输入不保存不上传；⑤「哈希校验（HASH_CHECK.EXE）」用 Web Crypto 计算文本或本地文件的 SHA-256，支持粘贴期望哈希比对（忽略大小写、空格与 sha256: 前缀），文件只在内存读取，不保存正文；⑥「文本对比器（TEXT_DIFF.EXE）」逐行 / 逐词 LCS 差异高亮与增删统计，支持忽略大小写与空白、交换 / 清空 / 复制，文本不保存。除天气会联网外，其余工具内容都只在当前浏览器本地处理；子工具首次点击打开时才按需加载样式和脚本，离开页面统一清理，以后新增的小工具继续以摘要卡和浮窗 / 抽屉形式加入。',
  'rng-arcade':
    '「乱数游艺厅」是工具箱里和小工具舱平级的纯本地随机小工具合集：桌面端是霓虹机台墙，点击机台收起机台墙并单独打开舞台；手机端是单列机台列表 + 舞台，顶部可返回机台墙。机台墙支持按「全部 / 吃喝 / 决策 / 运气 / 整活」筛选，支持深链 #tool/rng-arcade/<机台id> 直达与命令面板搜索，全部随机结果都在本机用加密随机数生成，不联网、不上传。\n目前有十三台机台：①「今天吃什么（MEAL_SLOT.EXE）」三只滚轮老虎机从 38 道预设菜里抽菜，可切分类、避开最近 3 次并记最近 5 条，支持自定义菜单；②「万能命运转盘（FATE_WHEEL.EXE）」2–12 个选项画成转盘，带去哪玩 / 周末做什么 / 今晚喝什么模板，约 1.4 秒缓出落定；③「今日赛博运势（DAILY_FORTUNE.EXE）」按本地日期一天一签，翻牌给出签题、签诗、幸运色、幸运数字与宜忌；④「赛博骰子（NEON_DICE.EXE）」1–6 颗霓虹骰子加一枚硬币；⑤「机选一注（LUCKY_PICK.EXE）」双色球或大乐透机选一注，仅供娱乐；⑥「随机分组抽签（TEAM_SHUF.EXE）」支持抽一个（可不重复）、分 2–10 队和排顺序；⑦「黑暗料理（DARK_KITCHEN.EXE）」修饰词 + 做法 + 食材三格滚轮合成一道菜，配 1–5 星危险指数，词库可自定义；⑧「电子刮刮乐（SCRATCH_CARD.EXE）」Canvas 涂层手指或鼠标刮开，自动揭晓中奖 / 谢谢参与 / 大肥鱼彩蛋，可保存 PNG、复制分享与本地统计；⑨「赛博名片（CARD_FORGE.EXE）」输入昵称 / 状态 / 标签 / 颜文字，选终端 / 票根 / 工牌 / 立绘框四模板，实时 Canvas 预览并导出 PNG；⑩「赛博夸夸 / 吐槽机（PEP_TALK.EXE）」本地词库随机拼夸夸或吐槽，可自定义对象与一键复制；⑪「打工人能量换算器（ENERGY_CALC.EXE）」把任何东西换算成搬砖小时、奶茶杯数、大肥鱼摸鱼指数与离发疯秒数，带夸张柱状图、警报盖章与 900×1200 梗图导出；⑫「今天你是什么电子垃圾（E_WASTE_ID.EXE）」按本地日期抽今日身份，工牌 / 通缉令 / 机密档案三卡面，每天 1 次重抽并导出 PNG；⑬「抽象词条生成器（BUZZ_WORD.EXE）」拼接标题、副标题、三条要点与 16:9 假 PPT 封面，一键复制去群里装专家。自定义数据 / 今日身份存本机，其余输入不保存；减弱动效下所有机台直接出结果。',
  'cyber-muyu':
    '「电子木鱼 / 赛博功德舱（CYBER_MUYU.EXE）」是工具箱里的独立解压小工具：舞台可切换「木鱼 / 大肥鱼」两种外形，点击舞台或按空格敲击，显示今日功德、当前连击与最高连击；木槌会走弧线真敲到木鱼上并触发挤压、涟漪与粒子，连击 ≥2 有约 10% 概率暴击（10 次未暴击保底），暴击收益为 1×连击×10 并弹出「暴击 / CRITICAL MERIT」、莲花法阵与 8-bit 和弦；大肥鱼每次敲击随连击喷出越来越高、越来越宽的水花与泡泡（有明确上限，断连回落），暴击追加金色水柱、大金泡泡与小彩虹。每累计 10 下自动求一支本地赛博签，也可以点「求一签」看 360ms 扫描后出签；连击 1.6 秒不敲会断，10 / 20 / 50 连击有「功德圆满」里程碑。顶部还有摸鱼模式（隐藏数字、HUD 与签文，暂停连击倒计时，后台继续累计功德）、音效开关与震动开关（Web Audio 实时合成木鱼“咚”/大肥鱼“啵”，不加载音频文件）。今日功德在本地日期 00:00 重置，连同最高连击、皮肤、音效与震动设置保存在本机，正文与签文不联网；支持减弱动效。',
  garden:
    '「微光花园（GLOW_GARDEN.EXE）」是工具箱里的 Canvas 2D 纵深夜景互动小工具，不引入 Three.js 或任何第三方库，全程本地运行。\n在舞台下方土地带点击或轻触就能种下一朵发光花，共有莲花、雏菊、铃兰、星芒花、蒲公英光球、微光小蘑菇六种霓虹花卉；按住一朵花上下拖动控制花茎高度，左右拖动让花茎弯曲（整根花茎切线不超过 20°），花头会滞后轻摆、松手回弹。轻点已有花会摇晃提亮、抖出花粉星光并响起极轻的风铃；快速双击土地三连种；原地长按约 600ms 进入白金色超级蓄力，直接松手会慢慢长高并超级绽放；长按后拖动再松手会保留拖动高度并强制盛开。顶部有本次已种计数与清空花园（需二次确认，可撤销并带消散动画），底部单条 HUD 收纳提示、静音与导出 1200×800 明信片 PNG；花园布局与静音状态保存在本机，刷新可恢复。\n手机竖屏和横屏会把舞台与底部 HUD 一起收进一屏并自动贴齐顶部导航；系统开启减弱动效后跳过风摆、萤火虫、粒子和拖尾，直接落最终高度与盛开状态。',
  'rain-window':
    '「雨窗解压（RAIN_WINDOW.EXE）」是工具箱第 7 件独立解压小工具：一整块起雾的玻璃窗，全部用 Canvas 2D 与 Web Audio 本地程序化绘制，不加载任何外部图片、音频或第三方库。\n窗外有三种场景：霓虹夜雨（默认，霓虹夜景、车灯扫光与远处闪电）、暖灯房间（暖棕紫夜色、琥珀吊灯，雨声更闷）、山雨木窗（雾山剪影、墨绿青灰与木窗框，远雷更明显）；雨量分细雨 / 中雨 / 暴雨三档，会一起改变雨丝密度、雨滴下滑与合并速度、雾气回凝速度、雨声滤波层次和远雷频率。\n手势互斥：按住并拖动超过约 7px 就在起雾玻璃上擦出跟手的清晰水痕，松手后雾气慢慢重新凝结、可以一直擦；短按且几乎没位移是轻点敲窗，雨滴被震落、产生水圈并配一声闷闷的敲窗声；按住约 550ms 不动是长按哈气，让周围雾气变厚，允许轻微抖动，不会误触发擦窗或敲窗。画布聚焦时按空格 / 回车也能敲窗。\n声音使用 Web Audio 实时合成：持续雨声 + 偶尔玻璃雨滴轻响 + 稀疏克制的远雷 + 敲窗闷响；首次真正交互或打开音效时才创建 AudioContext，切后台自动 suspend，离开页面自动关闭并断开全部节点。顶部紧凑 HUD 收纳场景与雨量共享滑块、音效开关和专注模式入口；开启专注模式后约 4 秒无操作自动收起控制条，只留雨窗，第一次触摸只唤回控制条不会误敲窗或误擦雾。\n不设分数、任务和打卡，只有很轻的「本次听雨」计时；场景 / 雨量 / 音效开关保存在本机 mod-rain-window-v1，擦痕不落盘。手机竖屏一屏收进舞台、触控不带动页面滚动、320 宽不横向溢出；系统开启减弱动效后关闭连续雨丝、闪电与车灯扫光，保留静态雨滴、擦雾与音效开关。',
};

const FAQ = [
  {
    id: 'games',
    test: (q) => /(有哪些|全部|所有|几个|什么).*游戏|游戏.*(有哪些|列表|几个|什么)|^游戏$|^games?$/.test(q),
    answer: () => {
      const list = availableGames();
      const lines = list.map((item) => `• ${item.title}：${item.summary}`).join('\n');
      return makeReply(
        `游戏大厅目前有 ${list.length} 款可玩游戏：\n${lines}\n\n想了解玩法可以直接问我游戏名字。`,
        list.map((item) => ({ label: item.title, href: `#game/${item.id}` }))
      );
    },
    topic: () => 'games',
  },
  {
    id: 'tools',
    test: (q) => /(有哪些|全部|所有|几个|什么).*工具|工具.*(有哪些|列表|几个|什么)|^工具$|^工具箱$|^tools?$/.test(q),
    answer: () => {
      const list = availableTools();
      const lines = list.map((item) => `• ${item.title}：${item.summary}`).join('\n');
      return makeReply(
        `工具箱目前有 ${list.length} 个工具：\n${lines}`,
        list.map((item) => ({ label: item.title, href: `#tool/${item.id}` }))
      );
    },
    topic: () => 'tools',
  },
  {
    id: 'switch',
    test: (q) => /切换游戏|快速切换|换游戏|游戏切换|放弃.*进度|对局.*切换/.test(q),
    answer: () =>
      makeReply(
        '在游戏详情页顶部的 GAME_SWITCH 切换条里，可以直接点另一款游戏切换。如果当前对局还没结束，会先弹出确认框：继续游戏会保留当前对局，放弃并切换才会离开。',
        []
      ),
  },
  {
    id: 'appearance',
    test: (q) => /外观|主题色|强调色|字号|字体大小|高对比|静态背景|静态阅读|静态渐变|阅读模式|赛博粉|换颜色/.test(q),
    answer: () =>
      makeReply(
        '外观设置现在支持 5 套外观主题：赛博青（默认）、霓虹紫、薄荷绿、琥珀橙、赛博粉。每套主题会一起换页面底色、环境光、导航玻璃和流动背景色，主按钮、共享下拉与立绘馆页面配色也会跟着变；立绘馆角色卡和属性标签保留自己的属性色。还能切换三档阅读字号，以及开启「静态渐变背景」：只关闭流动背景，改用当前主题低饱和的柔和静态渐变壁纸，文字、卡片、毛玻璃和装饰动画都保持原样；弹窗里带实时壁纸预览条。系统开启减弱动效且你没手动选过时，会自动默认开启静态渐变背景，手动选择始终优先。主题色与阅读字号切换时，高亮滑块都会按 420ms 缓动滑到新选项。设置会保存在本机浏览器里。\n桌面端点顶部导航里的滑块图标按钮；手机端点顶部右侧的滑块图标，或者从左侧抽屉底部点「外观设置」就行。',
        []
      ),
    topic: () => 'appearance',
  },
  {
    id: 'gallery',
    test: (q) => /立绘|壁纸|收藏|漫游|gallery|角色.*(有|多少|怎么)/.test(q),
    answer: () =>
      makeReply(
        `立绘馆收录了 ${SITE_FACTS.galleryHeroes} 位角色，可以按条件筛选、搜索角色，也支持只看收藏 / 未收藏、按立绘套数排序和收藏 JSON 导出 / 增量导入。职业、初始星级、排序和手机详情页的立绘形态使用全站统一的赛博风自绘下拉：桌面端是锚定菜单，手机端是底部面板，支持键盘操作。进入详情可查看立绘、随机漫游、使用列表「随机壁纸」直接打开对应壁纸导出面板，并导出高清 PNG 和手机动态壁纸 MP4。\n列表会按屏幕列数自动分页：桌面 5 列每页 20 位、窄屏 4 列每页 16 位，手机 2 列每页 18 位；从详情返回列表时，会回到你离开前的分页和滚动位置。`,
        [{ label: '打开立绘馆', href: '#gallery' }]
      ),
    topic: () => 'gallery',
  },
  {
    id: 'commands',
    test: (q) => /命令面板|快捷键|ctrl|⌘|cmd|搜索框|终端/.test(q),
    answer: () =>
      makeReply(
        '桌面端按 Ctrl+K / Cmd+K，或者输入 /，可以打开全局命令面板，搜索页面、游戏、工具和立绘馆角色；手机端点顶部放大镜图标，或者从左侧抽屉底部点「搜索」快捷入口。',
        []
      ),
  },
  {
    id: 'updates',
    test: (q) => /更新|新功能|最近.*(加|改|做|上线)|版本|改动|changelog|最新/.test(q),
    answer: () =>
      makeReply(
        '最近这几次更新主要是：\n• 小游戏大厅第十四款「小蜜蜂（GALAXIAN）」按 1979 街机原版上线砖块游戏机：方案 A 整块全宽 12×22 LCD 主战场 + 顶部窄 HUD，46 只蜂群 10 列编队、外侧俯冲扫射、旗舰护航 150 / 200 / 300 / 800 分、旗舰逃跑继承下一波、剩 3 只触发狂暴蜂群；经典单色点阵单发，异变「霓虹蜂群」高精矢量发光 + 双发弹 ×1.5；\n• 小游戏大厅第十三款「坦克大战（TANK）」按砖块机 9999 in 1《01 · 坦克对战》重制：左 11×24 空战场 + 右 5 列状态面板，随机刷怪 5 波后打 BOSS、击杀进下一轮循环，地图刷 6 种道具；经典单色点阵，异变高压场 + 霓虹高精矢量坦克与狂暴 BOSS；第 13 款封面同步重绘；\n• 空当接龙迁入 Windows 95 经典窗口风外壳（异变换深绿黑毛毡）；数独迁入 1979 报纸谜题版面风；2048 迁入 2014 简洁网页风；\n• 小游戏大厅上线第十二款「砖块方块（BRICK_BLOCKS.EXE）」：玩法是俄罗斯方块，外壳复刻童年黄色砖块游戏机（SUPER / BRICK GAME），纯 CSS + 内联 SVG 实现并抽成共享的 shared/brick-handheld.css，以后经典游戏都能套；分「经典」（灰绿点阵 LCD、7-bag、±1 墙踢、400ms 锁定、单 NEXT、无 Hold / 幽灵）与「异变」（SRS、500ms 锁定最多重置 15 次、HOLD、幽灵、3 NEXT、七色方块、OVERCLOCK 能量满进入 8 秒 OVERDRIVE 得分 ×2、每 8 行预警 1.2 秒后顶入带缺口故障行，清掉额外加分）双模式，最高分与音效开关存在 mod-brick-blocks-v1；\n• 鲸吞万物最终阶段顺序修正：进化到赛博鲲后四周屏幕边缘不再立刻弹出，必须先吞掉当前 BOSS 防火墙乌贼，延迟 0.35 秒后才触发 EDGE_BREACH 弹出 32 块边缘遮罩，接着终端母体锁定入场；吞完 32 块边缘才破防，吞掉母体才结算，避免提前清边缘让最终 BOSS 一出生就能被吞；\n• 赛博垃圾桶出货界面防连点：开桶动画期间点空白 / Esc 仍只跳过动画到出货界面；进入出货界面后必须等所有卡完整显示（单抽翻面过渡结束；十连逐张翻开结束或全部展开后十张翻面过渡结束）才允许点空白 / Esc 关闭，疯狂连点会被吞掉，不再出现第一下跳动画、第二下直接关掉结果；\n• 霓虹钓手抛竿期间禁止换竿：已经抛竿（鱼线飞行 / 等口 / 咬钩 / 收线）时点「钓鱼竿」仍可打开面板查看，但点任意钓竿不会切换也不会扣金币买竿，面板内提示「先收线别急着换钓竿。」；关闭重开面板会清除提示，回到待机或上鱼结算后照常换竿；\n• 糖豆玩具枪防卡障碍 + 手机顶部空气墙修正：怪物不再被同伴分离推挤、鲸鱼大招强制击退或分裂 / 召唤落点塞进障碍物里；碰撞推出改为多轮交替校验边界与障碍并带窄缝兜底，固定炮台只吃鲸鱼伤害不再被推位移，冻结敌人在分离后也会于帧末拉出障碍物，避免怪卡进书堆 / 积木后子弹被障碍挡住导致卡关；手机端可玩上边界收到 top:4 贴画布顶沿（主角最小中心 y=9、贴图顶刚好贴边不裁切），顶部区域不再被空气墙挡住；\n• 赛博垃圾桶开桶动画修正：单抽 / 十连的总开桶动画播放期间点空白处或按 Esc，不再直接关掉浮层退回待机，而是和「跳过」一样只结束动画进入出货界面；等出货界面展示后，点空白或 Esc 才关闭浮层；\n• 鲸吞万物体验修正：图鉴单条详情改为浮在图鉴面板之上的居中悬浮弹层（列表不再被顶开出现滚动条，点遮罩 / Esc 先关详情并归还焦点，同时修正小垃圾中文名不显示）；阶段门槛再拉陡到 30 / 96 / 192，进化不保留溢出，进化到幼鲸 / 利维坦后进化进度条锁定，必须吞掉当前守门 BOSS（报错鮟鱇 / 垃圾鲨）后吃垃圾才继续涨进度，锁定时吃垃圾提示 LOCKED；\n• 鲸吞万物 BOSS 战扩展：阶段门槛拉陡到 30 / 96 / 192，新增报错鮟鱇 / 垃圾鲨 / 防火墙乌贼 / 终端母体四只守门 BOSS（先出 WARNING 与方向警戒条再入场，各有专属前摇与特殊动作，阶段进化后才能吞，吞完下一只排队；最终 BOSS 要吞完 32 块边缘破防、吞掉才结算），待机屏与暂停弹窗都能打开小垃圾 + BOSS 图鉴，结算加入 S / A / B 评级与垃圾 / BOSS / 受击 / 边缘 / 图鉴数据；\n• 鲸吞万物补上主角朝向表现：拖动时大肥鱼和霓虹幼鲸 / 机械利维坦 / 赛博鲲会按目标方向左右掉头，按上下游动自然抬头低头（最多 ±8°），转向带 120ms 像素压扁回弹；用离屏像素缓冲做最近邻旋转，像素硬边不发糊；减弱动效下直接切朝向、过载演出期间冻结，碰撞与数值不变；\n• 小游戏大厅上线第十一款「鲸吞万物（WHALE_EATER.EXE）」：赛博深海吞噬终端的单指拖动吞噬游戏，像素大肥鱼一路进化成霓虹幼鲸 / 机械利维坦 / 赛博鲲，满 60 / 120 触发 OVERLOAD 过载演出，最终吞掉四边 32 块像素崩坏边缘；待机屏吐泡泡、启动吞噬硬键、四段进化条、音效与震动可关、本地最高质量存档，手机竖屏一屏可玩；\n• 霓虹街机机柜外壳铺开：贪吃蛇（NEON_SNAKE.EXE）补上可关闭的按键音效（方向 / 开始 / 暂停 / 吃食等，纯 Web Audio 合成、零音频文件），整机套着 4px 金属外框 + 切角铭牌 + 内凹 HUD + 加厚 CRT 屏窗 + 5px 底厚键帽，蛇是明暗分段发光方块、食物是像素环能量核心；霓虹 2048（MERGE_2048.EXE）换成芯片铭牌 + 四格 HUD + 4×4 数据核心屏窗，瓦片按数值分层配色（2 青 / 4 蓝 / 8 紫 / 16 品红 / 32 橙 / 64 金 / 128+ 全息白）并带合成火花与轻微震屏；霓虹数独（SUDOKU_TRAINER.EXE）换成锁徽章铭牌 + 脉冲状态灯 + 强宫线棋盘（选中描边、冲突红闪）+ 键帽数字盘（保留剩余数角标）+ 模式 / 难度拨片；赛博青主题下机柜强调色分别是 #00F5D4 / #b08cff / #74ffd0，其余四套主题跟随主题色，玩法 / 计分 / 存档 / 路由均未改；空当接龙仍保留原牌桌等后续微调；\n• 「赛博垃圾桶（VOID_GACHA.EXE）」整站 16-bit 像素美术重做：像素网格与扫描线、直角硬阴影边框、16×16 像素垃圾桶和 28 件像素图鉴图标，抽卡升级五档像素开桶演出与 8-bit 音效（可跳过），十连总开桶后按稀有度逐张翻并可一键展 5×2，全部弹窗与遮罩同步像素化，玩法、概率、保底与本地存档不变；\n• 工具箱新增第 7 件独立工具「雨窗解压（RAIN_WINDOW.EXE）」：Canvas 2D 与 Web Audio 全本地绘制的起雾雨窗，擦雾 / 敲窗 / 长按哈气互斥，霓虹夜雨 / 暖灯房间 / 山雨木窗三场景、三档雨量与专注模式，带合成雨声远雷与本地设置存档；\n• 微光花园升级 v2：加入纵深夜景（星尘 / 薄雾 / 远山 / 萤火虫）与六种霓虹花卉，点花有风铃、摇晃与花粉星光，清空改为二次确认 + 渐隐消散 + 撤销，新增本地存档恢复、1200×800 明信片 PNG 导出与单条底部 HUD，手机端隐藏悬浮鲸鱼避免遮挡；\n• 赛博木鱼升级「赛博功德舱 v2」：木鱼与大肥鱼重绘为赛博 Q 版霓虹插画的圆润墨玉木鱼与对称圆胖鲸鱼，金青像素槌按木鱼实际几何精准落到右上敲击点并伴随挤压、涟漪和粒子；连击 ≥2 约 10% 暴击（10 次保底），暴击结算 1×连击×10 并弹莲花法阵、暴击飘字与 8-bit 和弦，新增可关的震动开关；大肥鱼随连击喷出递增且有上限的水花泡泡，暴击追加金色水柱、大金泡泡与小彩虹，摸鱼模式暂停连击倒计时且不衰减，10 / 20 / 50 连击有里程碑；\n• 新增全站通用加载进度条：游戏、工具、立绘馆和小工具舱 / 游艺厅子工具加载时显示深蓝黑终端进度面板，实时展示样式、脚本、装配阶段与百分比，慢网追加提示，挂载完成才到 100%；\n• 工具箱新增独立工具「电子木鱼 / 功德舱（CYBER_MUYU.EXE）」：木鱼 / 大肥鱼共享滑块切换，点击或空格敲击累计今日功德、连击与最高连击，每 10 下自动求签，摸鱼模式隐藏数字与签文继续累计；\n• 乱数游艺厅扩充到十三台：新增「赛博夸夸 / 吐槽机」「打工人能量换算器（可导出梗图 PNG）」「今天你是什么电子垃圾（每日一次重抽 + 三卡面导出）」「抽象词条生成器（16:9 假 PPT 封面 + 一键复制）」，机台墙分类调整为吃喝 2 / 决策 3 / 运气 4 / 整活 4；\n• 小工具舱新增「哈希校验（SHA-256 文本 / 文件与期望比对）」与「文本对比器（逐行 / 逐词 Diff）」，并给这两个工具页签、文本对比模式与赛博名片四模板补齐 420ms 共享滑块动效；\n• 糖豆玩具枪 v6（元素反应 + 手机专项）：元素效果全部加入内置冷却（毒 0.5s / 雷 0.35s / 冰 0.12s / 火 0.15s；冻结结束普通 1.5s、Boss 2.0s 免冻；火印记点燃后锁 1.8s；同一敌人反应冷却 0.5s），防止无限冻结与无限火爆炸；新增爆燃（火炸弹结算带毒目标剩余毒伤 50% 并溅射周围 60%）、融化（冻结目标 ×1.5 解冻 / 冰缓 ×1.25）、脆化感电（雷链额外 +1 跳并附加 2 秒 +15% 易伤），卡池扩到 49 张（新增元素调和糖与引火糖纸），图鉴新增元素页签共 7 项；手机竖屏舞台 100vw 满宽（390 下 382 宽，380 窄屏不再横向溢出），顶栏紧凑并新增「横屏放大」按钮，横屏进入全屏沉浸舞台（844×390 下约 494×281）并隐藏站点顶栏；暂停设置新增震动三档与低血量红光开关，低血量舞台内侧红色脉冲暗角，低帧率自动降低粒子特效；\n• 糖豆玩具枪 v5：Boss 血条改舞台内浮层不再引发滚动，泡泡糖枪直击 8 点 + 35% 范围爆炸并兼容穿透/反射，新增 5 张元素卡；\n• 糖豆玩具枪 v4：满 12 张恢复补给 32→72 封顶，神魔契约上限 3 并可跳过，每第 5 次补给保底 + 免费重抽 + 280ms 防误触，双响/三连 0.09s 补射只扣 1 弹，鲸鱼全屏上扫强制击退，图鉴 6 页签与挑战契约、混沌暴走波，8bit BGM 动态加强；\n• 小游戏大厅上线第七款「猫令如山（CAT_COMMAND.EXE）」：软糖 Q 版 + 粗描边贴纸风的厨房守夜轻策略，七种指令（指责 / 鼓励 / 奖励 / 抱猫 / 指向 / 丢物 / 拍物）引导大橘捉老鼠；把铃铛球、杯盆或地板拍响，让老鼠紧张值满 100 呆住再扑击；九夜关卡、三星记录与本地最佳，猫鼠动作和哈气等音效全部 Web Audio 实时合成，手机竖屏一屏、桌面双栏并支持键盘 1–7；\n• 小游戏大厅上线第六款「霓虹数独（SUDOKU.EXE）」：经典 9×9 与异变「对角线数独」双模式，入门 / 进阶 / 困难 / 专家四档难度，每局唯一解生成，支持笔记、多步撤销、每局 3 次提示、暂停停表与本地最佳纪录；手机竖屏一屏可玩，桌面左棋盘右控件双栏并支持键盘操作；\n• 小工具舱上线第四件工具「码图生成器（CODE_FORGE.EXE）」：纯本地离线生成二维码（文本 / 网址、Wi-Fi、名片 vCard，L / M / Q / H 容错）与 5 种条形码（Code 128、EAN-13、EAN-8、UPC-A、Code 39，自动补校验位并提示错误），支持中心大肥鱼方形反色矢量徽章（小 12% / 中 16% / 大 20%，正方形底板取二维码前景色、鲸鱼反色取背景色，开启自动锁定 H 容错）、经典黑白 / 赛博青 / 霓虹紫 / 自定义配色、PNG / SVG 下载与复制图片，输入不上传不保存，手机与桌面浮窗均适配；\n• 手机端从游戏大厅 / 工具箱卡片或游戏详情下拉打开任意工具与游戏时，页面会自动把交互区定位到顶部导航下方，不用再手动往下翻；桌面端保持从标题开始；\n• 工具箱上线「微光花园（GLOW_GARDEN.EXE）」：Canvas 2D 轻量互动种花工具，不引入 Three.js；种植区收窄到下方土地带，花茎弯曲限制在 20° 内、最大高度降到舞台 62%；点击或轻触种花，按住上下拖动调高、左右拖动弯曲；原地长按 600ms 后松手会慢慢长高并白金色超级绽放，长按后拖动松手会保留高度强制盛开；双击三连种、清空花园，种花后舞台下方淡入「一束微光正悄悄醒来」，手机竖屏与横屏把提示位一起收进一屏，减弱动效直接落终态；\n• 小游戏大厅上线第五款「神经反应实验室（REFLEX_LAB.EXE）」：双项目反应力实验室，包含 5 轮点击式反应测试与 5×5 舒尔特方格（经典按 1→25、异变随机弹目标数字，错点 +1 秒计入有效成绩）；两项目与两种舒尔特模式纪录独立保存，带轻提示音与静音开关，抢跑重测、切后台中止，离开或切换前先确认，手机端一屏可玩；\n• 工具箱上线「乱数游艺厅（RNG_ARCADE）」：和小工具舱平级的纯本地随机合集，七台机台一次安排——今天吃什么老虎机、万能命运转盘、今日赛博运势、赛博骰子（含硬币）、机选一注（双色球 / 大乐透）、随机分组抽签与黑暗料理；桌面机台墙 + 舞台单开、手机单列机台列表，支持分类筛选、#tool/rng-arcade/<id> 深链与命令面板直达，减弱动效直接出结果；\n• 小游戏大厅加入第四款「吴一把（WU_YIBA.EXE）」：霓虹巷口猫猫嘴炮对决，老吴 / 基米 / 煤球 / 奶盖 / 奥利奥 / 蓝胖六只猫各有独立被动、大招与打断键；读招拆招、走位冷却、完美拆招双倍伤害、连击炸毛、残血贴脸三连与结算称号 / 星级；异变模式加入起雾、假动作、王不见王三种随机事件，手机端选猫与对战一屏可玩；\n• 外观设置里的开关重构为「静态渐变背景」：只关闭流动背景并换成当前主题低饱和的多色柔和静态渐变壁纸，文字、卡片、毛玻璃与装饰动画保持原样，弹窗保留随主题色实时变化的壁纸预览条；小工具舱工具卡片补上与其他卡片一致的悬停抬升动画；\n• 小游戏大厅加入第三款「霓虹空当接龙（FreeCell）」：8 列牌桌 + 4 空槽 + 4 回收位，点选移牌、撤销一步、重开本牌 / 新牌局、安全自动收牌与每日同牌；换牌先确认，手机模式栏可一键今日牌局并保持金色激活态；异变「超频搬运」每次有效移牌充能、满 8 次充 1 格（最多 3 格），可消耗 1 格突破普通搬运张数，经典 / 异变最佳步数分开记录；手机端按高度收紧牌面并贴齐顶部导航，尽量一屏显示，320 窄屏四个操作按钮收成一行；\n• 小工具舱升级为浮窗工作台：左侧搜索 / 筛选 + 右侧摘要卡，桌面端可同时打开多个可拖动浮窗、置顶 / 最小化 / 最大化，底部工具坞统一管理，手机端改为摘要目录 + 底部抽屉与工具切换标签；子工具首次打开才按需加载，离开页面统一清理；\n• 新增置顶「天气观测站（WEATHER_STATION.EXE）」：联网读取 Open-Meteo 天气并按访客网络 IP 自动定位当地城市（定位失败回退杭州），展示当前温度体感、湿度、降水、风、气压、紫外线、日出日落、24 小时与 7 天预报，并与基地冷却核心共用定位与按位置 15 分钟缓存，离线自动降级模拟；\n• 小工具舱新增「鲸语鲸言（WHALE_TALK.EXE）」：默认用「大、肥、鱼、～」四个密语词把文字翻成无标点鲸语密文，密文首尾 3+1 个字符隐式携带词表，解码自动识别，切换自定义词后旧密文仍能还原；自定义限 4 个互不相同的单字符 / 符号 / 单个 emoji，逐格校验、合法即时生效；只在本机记住密语词，不保存输入；\n• 建造日志精简：每条正文压成一两句短摘要，默认只展示最近 8 条，早期记录可点按钮展开 / 收起；\n• 小工具舱内「文本净化器（文本洗白机）」改版：去掉「一键净化」「还原原文」两个大按钮，只留 5 个规则开关，选中即自动按原文重算、取消即撤销效果、全关还原原文；粘贴立即处理、手动输入停手后处理，保留复制 / 清空和本地隐私；规则区改为五列图标托盘（手机纵向格、桌面横排铺满），320 小屏 / 高对比 / 减弱动效均适配；\n• 立绘详情页桌面端「上一 / 下一」分页遇到长角色名不再挤出按钮或把箭头裁掉，名字改为省略号截断，鼠标悬停 title 可看全名；角色中文名的 3D 标题也按属性上色了，正面是白到属性色的轻微渐变，挤出层是同属性深色，切换角色与高对比模式下都同步生效；\n• 外观设置弹窗修好了右侧按钮点击时底部闪现横向滚动条的问题：外层只做圆角裁切、内层负责滚动，水波纹被裁在弹窗里面；同时主题强调色和阅读字号切换都加上了与游戏模式一致的 420ms 共享滑块，首开与重复打开瞬时对齐不乱滑，减弱动效直接落位，高对比为纯色块，手机端同步生效；\n• 游戏内「经典 / 异变」切换补上滑动动画：两枚模式按钮共用一个高亮滑块，切换时按与游戏切换条相同的 420ms 缓动滑过去，经典青色渐变与异变粉金渐变柔和交叉过渡，描边颜色同步跟随；手机端圆角与按钮一致，减弱动效直接落位，高对比模式为纯色滑块；\n• 霓虹 2048 撤销一步补上了回滑动画：点撤销后分数、步数和百搭块立即恢复，方块用和正常移动相同的 120ms 缓动从落点滑回原格，上一步随机生成的新块同步淡出；动画途中立刻再滑动也能直接开始新一步；\n• 游戏详情切换条升级：GAME_SWITCH 的选中高亮改成共享滑动指示块，切换游戏时按顶部导航同样的 420ms 缓动滑过去，颜色跟随目标游戏（贪吃蛇青 / 2048 紫）；手机端如果放不下或游戏超过 4 个，会自动收成单行下拉 + 底部选择面板，320 宽也不会挤出屏幕，对局中切换照样先确认；\n• 手机端顶部导航栏去掉了未滚动时的纯黑遮罩条，改成和滚动后一致的半透明渐变，顶部不再多出一条黑边；\n• 贪吃蛇手机端控制区一屏化：恢复 NEON_SNAKE.EXE 标题行，下方改为倒 T 形方向键（↑ 在上，← ↓ → 在下），暂停 / 重开在控制面板右侧上下两排并带上图标和文字，模式栏右侧改为滑动提示，伪中心键隐藏；卡片与顶部三行保持满宽，只有中间方形棋盘按可用高度居中微缩，小米17 真实视口也一屏装下且不再上窄下宽；\n• 小游戏加入「经典 / 异变」双模式：贪吃蛇异变每 3 个普通核心交替刷出脉冲 / 风险核心，带缓速 / 过载与最高 ×2.0 连击；霓虹 2048 异变每 7 步生成霓虹百搭块，一步多次合并触发连锁加成；两个模式最高分分开记录，对局中切换先确认；\n• 3D 标题加入克制的“入页回正”动画：每次进入页面时当前 3D 标题从略微偏转的起始姿态回正，受光自然扫过；不抢操作，拖动或点击可立即接管，减弱动效下自动跳过；\n• 字体与标题规范：关于页「关于这个基地」从 README 卡片里移出来，和游戏大厅 / 工具箱 / 立绘馆统一成同一档 3D 页面主标题，README 卡片内新增 2D 小标题「基地档案」，并补了 docs/typography.md 说明字体层级与 3D 使用范围；\n• 外观主题升级为 2.0：赛博青、霓虹紫、薄荷绿、琥珀橙、赛博粉各自拥有独立的页面底色、环境光、导航玻璃和流动背景色，主按钮、共享下拉与立绘馆页面配色一起联动，角色卡与属性标签仍保留属性色；\n• 立绘馆的下拉筛选、排序和手机端立绘形态改为共享自绘的赛博风下拉：桌面锚定菜单、手机底部面板，支持键盘操作，后续其他模块也能复用；\n• 立绘馆新增收藏 JSON 导出 / 增量导入、只看未收藏、按立绘套数排序和「随机壁纸」；\n• 工具箱上线「基地冷却核心」：接上杭州实时天气（离线模拟兜底），带冷雾气流、16–30°C 旋钮、四模式、四档风速、摆风、节能、结霜彩蛋、功耗与电费估算，底部还有控制台指令（输入 help 查看）；\n• 修复立绘馆、电费管家、游戏切页时的黑块与立绘白块闪烁，路由改为透明交叉淡出；\n• 站点品牌统一为 LOOSECK，首页和关于页做了精简；\n• 手机端改为左侧抽屉导航，搜索和外观入口移到顶部与抽屉底部；\n• 电费管家手机端改为分层布局，同步状态、电价和刷新收进「今日已用」卡片，今日用量、余额、折线图和昨日 / 日均 / 本月 / 上月胶囊一屏看全，充值记录改为折叠条；\n• 立绘馆支持分页、收藏、随机漫游与壁纸导出；手机端详情页把上一 / 下一位改成舞台两侧箭头，随机按钮移到顶部「收藏 / 导出壁纸」旁边，长角色名不再被截断；\n• 助手换成静态大肥鱼本地问答（也就是我），不请求外部 API；\n• 游戏详情支持快速切换，对局中切换会先确认。',
        []
      ),
  },
  {
    id: 'api',
    test: (q, raw) => /api|人工智能|大模型|deepseek|联网|豆包接口|模型接口|会不会上网/.test(q) || /(^|[^a-z])ai([^a-z]|$)/.test(raw),
    answer: () =>
      makeReply(
        '现在还没有接入任何 AI API。我是纯本地 FAQ 模式，所有回答都来自站点内置规则，你输入的内容不会发送到网络，也不会被上传或保存到服务器。等后续接入的话也会通过服务端代理，不会把 API Key 写进前端。',
        []
      ),
  },
  {
    id: 'site',
    test: (q) => /关于|这个网站|网站.*(什么|介绍)|数字基地|geekbase|looseck|建站|首页/.test(q),
    answer: () =>
      makeReply(
        `数字基地是主人的个人网站，用原生 HTML、CSS、JavaScript 写成，部署在 GitHub Pages 上，整体是蓝黑赛博霓虹风格。站点从 ${SITE_FACTS.launchedAt} 上线，主要分为首页、游戏大厅、工具箱、立绘馆和关于我五个部分。`,
        [{ label: '查看关于我', href: '#about' }]
      ),
  },
];

const TOPIC_FOLLOW_UP =
  /怎么玩|怎么用|怎么操作|操作|按键|控制|功能|有什么用|能做什么|是什么|介绍|在哪里|怎么打开|怎么调|再来|打开/;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobileMedia = window.matchMedia(MOBILE_QUERY);

let launcher;
let edgeTab;
let peek;
let dialog;
let shell;
let scrollBody;
let input;
let closeButton;
let peekTimer = 0;
let peekOpen = false;
let isOpen = false;
let restoreFocusAfterClose = true;
let lastTopic = null;

function availableGames() {
  return (GAMES || []).filter((item) => item && item.status === 'available');
}

function availableTools() {
  return (TOOLS || []).filter((item) => item && item.status === 'available');
}

function makeReply(text, links = []) {
  return { text, links };
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\s\u3000，。,.!?！？、；;：:…~～"'“”‘’（）()【】\[\]《》<>]/g, '');
}

function safeHash(href) {
  return typeof href === 'string' && href.startsWith('#') ? href : '#portals';
}

function itemTopic(kind, item) {
  return `${kind}:${item.id}`;
}

function describeItem(kind, item) {
  const isGame = kind === 'game';
  const detail =
    DETAILS[item.id] ||
    `${item.summary || ''}${item.tags && item.tags.length ? `\n标签：${item.tags.join(' / ')}` : ''}`;
  const route = isGame ? `#game/${item.id}` : `#tool/${item.id}`;
  return makeReply(detail, [{ label: `打开${item.title}`, href: route }]);
}

function findItem(q) {
  const candidates = [
    ...availableGames().map((item) => ({ kind: 'game', item })),
    ...availableTools().map((item) => ({ kind: 'tool', item })),
  ];
  for (const { kind, item } of candidates) {
    const names = [item.title, item.id, ...(ALIASES[item.id] || [])].map(normalize).filter(Boolean);
    if (names.some((name) => q.includes(name) || (q.length >= 2 && name.includes(q)))) {
      return { kind, item };
    }
  }
  return null;
}

function followUpReply(topic) {
  if (!topic) return null;
  if (topic === 'games') {
    return makeReply(`想了解哪一款？目前有${availableGames().map((item) => `《${item.title}》`).join('、')}，直接说名字我就能介绍玩法。`, []);
  }
  if (topic === 'tools') {
    const names = availableTools().map((item) => `「${item.title}」`).join('、');
    return makeReply(`工具箱里现在有${names}，直接说名字我就能介绍作用。`, []);
  }
  if (topic === 'appearance' || topic === 'gallery') {
    const entry = FAQ.find((item) => item.id === topic);
    return entry ? entry.answer() : null;
  }
  const [kind, id] = String(topic).split(':');
  const collection = kind === 'game' ? availableGames() : availableTools();
  const item = collection.find((entry) => entry.id === id);
  return item ? describeItem(kind, item) : null;
}

function answerQuestion(rawText) {
  const raw = String(rawText || '').trim().toLowerCase();
  const q = normalize(rawText);
  if (!q) return makeReply('可以输入一个关于本站的问题，比如「有哪些游戏？」');

  if (/^(清空对话|清空|重置对话|重置|清除对话|重新开始)$/.test(q)) {
    return { reset: true };
  }

  if (/^(你好|嗨|哈喽|hello|hi|在吗|在不在|早上好|早安|上午好|中午好|下午好|晚上好|晚安|嗨嗨)$/.test(q)) {
    return makeReply('你好呀，我是大肥鱼。现在只靠本地 FAQ 值班，可以问我本站的游戏、工具、立绘馆或者外观设置。', []);
  }

  if (/^(谢谢|谢谢你|感谢|多谢|thanks|thankyou|thx|好的|好|嗯|明白了)$/.test(q)) {
    return makeReply('不客气～有需要随时再叫我。', []);
  }

  if (/^(再见|拜拜|bye|下次见|晚安啦)$/.test(q)) {
    return makeReply('拜拜，下次再来找大肥鱼玩。', []);
  }

  if (/你是谁|叫什么|大肥鱼|你能做什么|你会什么|怎么用你|如何用你|帮助|help|^功能$/.test(q)) {
    return makeReply(
      '我是大肥鱼，现在住在数字基地的右下角（手机端在右侧细条里）。目前是本地 FAQ 模式，可以回答站点游戏、工具、立绘馆、外观设置和最近更新等基础问题。直接把问题打给我就行。',
      []
    );
  }

  for (const entry of FAQ) {
    if (!entry.test(q, raw)) continue;
    const reply = entry.answer();
    if (entry.topic) lastTopic = entry.topic();
    return reply;
  }

  const found = findItem(q);
  if (found) {
    lastTopic = itemTopic(found.kind, found.item);
    return describeItem(found.kind, found.item);
  }

  if (TOPIC_FOLLOW_UP.test(q)) {
    const reply = followUpReply(lastTopic);
    if (reply) return reply;
  }

  if (/^[?？]+$/.test(raw)) {
    return makeReply('你想问什么？可以试试「有哪些游戏？」或「立绘馆怎么用？」。', []);
  }

  return makeReply(
    '这个问题我还没收录到本地 FAQ 里。可以问我：有哪些游戏、贪吃蛇怎么玩、立绘馆怎么用、外观设置怎么调、最近更新了什么；也可以说「清空对话」重新开始。',
    []
  );
}

function makeLauncher() {
  launcher = document.createElement('button');
  launcher.className = 'assistant-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.setAttribute('aria-controls', 'assistant-panel');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-label', '打开大肥鱼本地问答');
  launcher.innerHTML = `
    <span class="assistant-launcher__art" aria-hidden="true">
      <img src="${IMAGE_URL}" alt="" width="460" height="994" decoding="async">
    </span>
    <span class="assistant-launcher__tag">大肥鱼 · 本地问答</span>
  `;
}

function makeMobileEntries() {
  edgeTab = document.createElement('button');
  edgeTab.className = 'assistant-edge';
  edgeTab.type = 'button';
  edgeTab.hidden = true;
  edgeTab.setAttribute('aria-label', '展开大肥鱼助手入口');
  edgeTab.setAttribute('aria-controls', 'assistant-panel');
  edgeTab.setAttribute('aria-expanded', 'false');
  edgeTab.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3.5 12c2.4-3.3 5.5-5 9.2-5 2.8 0 5.2 1.5 7.1 4.2-1.9 3-4.3 4.5-7.1 4.5-3.7 0-6.8-1.7-9.2-5Z"></path>
      <path d="M19.8 11.2 22 8.8v6.4l-2.2-2.4"></path>
      <circle cx="8" cy="11" r="0.9" fill="currentColor" stroke="none"></circle>
    </svg>
  `;

  peek = document.createElement('button');
  peek.className = 'assistant-peek';
  peek.type = 'button';
  peek.hidden = true;
  peek.setAttribute('aria-label', '打开大肥鱼本地问答');
  peek.setAttribute('aria-controls', 'assistant-panel');
  peek.innerHTML = `<img src="${AVATAR_URL}" alt="" width="192" height="192" decoding="async">`;
}

function makePanel() {
  dialog = document.createElement('dialog');
  dialog.className = 'assistant-panel';
  dialog.id = 'assistant-panel';
  dialog.setAttribute('aria-labelledby', 'assistant-panel-title');
  dialog.innerHTML = `
    <div class="assistant-panel__shell" tabindex="-1">
      <header class="assistant-panel__head">
        <span class="assistant-panel__avatar" aria-hidden="true">
          <img src="${AVATAR_URL}" alt="" width="192" height="192" decoding="async">
        </span>
        <span class="assistant-panel__ident">
          <span class="assistant-panel__kicker">FATFISH // LOCAL_FAQ</span>
          <strong class="assistant-panel__title" id="assistant-panel-title">大肥鱼助手</strong>
        </span>
        <span class="assistant-panel__badge" title="不联网，回答来自本地 FAQ">本地模式</span>
        <button class="assistant-panel__close" type="button" aria-label="关闭对话">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="m5 5 10 10M15 5 5 15"></path>
          </svg>
        </button>
      </header>
      <div class="assistant-panel__body" id="assistant-scroll">
        <div class="assistant-welcome" id="assistant-welcome">
          <img class="assistant-welcome__art" src="${AVATAR_URL}" alt="大肥鱼头像" width="64" height="64" decoding="async">
          <div class="assistant-welcome__copy">
            <p class="assistant-welcome__kicker">NO_API // OFFLINE_FAQ</p>
            <p class="assistant-welcome__text">我是大肥鱼。现在不联网，只靠本地 FAQ 回答站点里的内容，可以先从下面的问题试试。</p>
          </div>
        </div>
        <div class="assistant-chips" aria-label="快捷问题">
          ${QUICK_QUESTIONS.map((question) => `<button type="button" data-question="${question}">${question}</button>`).join('')}
        </div>
        <div class="assistant-messages" id="assistant-messages" role="log" aria-live="polite" aria-relevant="additions"></div>
      </div>
      <form class="assistant-composer" novalidate>
        <label class="assistant-sr-only" for="assistant-input">输入问题</label>
        <input class="assistant-composer__input" id="assistant-input" type="text" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="问问游戏、工具或最近更新…">
        <button class="assistant-composer__send" type="submit" aria-label="发送问题">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4.5 12h14M12.5 6l6 6-6 6"></path>
          </svg>
        </button>
      </form>
    </div>
  `;
  shell = dialog.querySelector('.assistant-panel__shell');
  scrollBody = dialog.querySelector('.assistant-panel__body');
  input = dialog.querySelector('.assistant-composer__input');
  closeButton = dialog.querySelector('.assistant-panel__close');
}

function scrollToLatest() {
  if (!scrollBody) return;
  scrollBody.scrollTop = scrollBody.scrollHeight;
}

function appendMessage(role, text, links = []) {
  const messages = dialog.querySelector('.assistant-messages');
  dialog.classList.add('has-messages');

  const row = document.createElement('div');
  row.className = `assistant-message assistant-message--${role}`;

  if (role === 'bot') {
    const avatar = document.createElement('span');
    avatar.className = 'assistant-message__avatar';
    avatar.setAttribute('aria-hidden', 'true');
    const img = document.createElement('img');
    img.src = AVATAR_URL;
    img.alt = '';
    img.width = 192;
    img.height = 192;
    img.decoding = 'async';
    avatar.append(img);
    row.append(avatar);
  }

  const bubble = document.createElement('div');
  bubble.className = 'assistant-message__bubble';

  const textEl = document.createElement('span');
  textEl.className = 'assistant-message__text';
  textEl.textContent = text;
  bubble.append(textEl);

  const validLinks = links.filter((link) => link && link.label && typeof link.href === 'string' && link.href.startsWith('#'));
  if (validLinks.length) {
    const linksEl = document.createElement('div');
    linksEl.className = 'assistant-message__links';
    for (const link of validLinks) {
      const anchor = document.createElement('a');
      anchor.className = 'assistant-link';
      anchor.href = safeHash(link.href);
      anchor.textContent = link.label;
      anchor.addEventListener('click', () => closePanel(false));
      linksEl.append(anchor);
    }
    bubble.append(linksEl);
  }

  row.append(bubble);
  messages.append(row);
  scrollToLatest();
}

function clearChat() {
  const messages = dialog.querySelector('.assistant-messages');
  if (messages) messages.replaceChildren();
  dialog.classList.remove('has-messages');
  lastTopic = null;
  scrollToLatest();
}

function ask(question) {
  const text = String(question || '').trim();
  if (!text) {
    input?.focus({ preventScroll: true });
    return;
  }

  const reply = answerQuestion(text);
  if (reply.reset) {
    clearChat();
    return;
  }

  appendMessage('user', text);
  appendMessage('bot', reply.text, reply.links);
}

function syncLauncher() {
  if (!launcher) return;
  const route = currentRoute();
  const hide =
    mobileMedia.matches ||
    route.startsWith('game/') ||
    route === 'gallery' ||
    route.startsWith('gallery/');
  launcher.classList.toggle('is-route-hidden', hide);
  launcher.tabIndex = hide ? -1 : 0;
  launcher.setAttribute('aria-hidden', hide ? 'true' : 'false');
}

function currentRoute() {
  return (window.location.hash || '#portals').replace(/^#\/?/, '') || 'portals';
}

function clearPeekTimer() {
  if (peekTimer) {
    window.clearTimeout(peekTimer);
    peekTimer = 0;
  }
}

function closePeek(restoreFocus = false) {
  if (!peekOpen) return;
  peekOpen = false;
  clearPeekTimer();
  syncMobileRail();
  if (restoreFocus && !isOpen && mobileMedia.matches && edgeTab) {
    edgeTab.focus({ preventScroll: true });
  }
}

function openPeek() {
  if (!mobileMedia.matches || isOpen) return;
  peekOpen = true;
  syncMobileRail();
  clearPeekTimer();
  peekTimer = window.setTimeout(() => closePeek(false), PEEK_MS);
}

function syncMobileRail() {
  if (!edgeTab || !peek) return;
  if (!mobileMedia.matches || isOpen) {
    edgeTab.hidden = true;
    peek.hidden = true;
    edgeTab.setAttribute('aria-expanded', 'false');
    return;
  }
  edgeTab.hidden = peekOpen;
  edgeTab.setAttribute('aria-expanded', String(peekOpen));
  peek.hidden = !peekOpen;
}

function openPanel() {
  if (isOpen) return;
  closePeek(false);
  isOpen = true;
  document.documentElement.classList.add('is-assistant-open');
  if (!dialog.open) dialog.showModal();
  launcher?.setAttribute('aria-expanded', 'true');
  syncMobileRail();
  if (window.matchMedia(MOBILE_QUERY).matches) {
    shell?.focus({ preventScroll: true });
  } else {
    input?.focus({ preventScroll: true });
  }
  scrollToLatest();
}

function closePanel(restoreFocus = true) {
  restoreFocusAfterClose = restoreFocus;
  if (!isOpen && !dialog.open) return;
  isOpen = false;
  document.documentElement.classList.remove('is-assistant-open');
  launcher?.setAttribute('aria-expanded', 'false');
  if (dialog.open) dialog.close();
  syncMobileRail();
}

function handleRouteChange() {
  closePeek(false);
  if (isOpen || dialog.open) closePanel(false);
  syncLauncher();
  syncMobileRail();
}

function handleViewportChange() {
  if (!mobileMedia.matches) closePeek(false);
  syncLauncher();
  syncMobileRail();
}

function bindEvents() {
  launcher.addEventListener('click', openPanel);
  edgeTab.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!mobileMedia.matches) return;
    if (peekOpen) closePeek(true);
    else openPeek();
  });
  peek.addEventListener('click', () => {
    closePeek(false);
    openPanel();
  });
  closeButton.addEventListener('click', () => closePanel(true));

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closePanel(true);
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closePanel(true);
  });
  dialog.addEventListener('close', () => {
    isOpen = false;
    document.documentElement.classList.remove('is-assistant-open');
    launcher?.setAttribute('aria-expanded', 'false');
    syncMobileRail();
    syncLauncher();
    const shouldRestore = restoreFocusAfterClose;
    restoreFocusAfterClose = true;
    if (!shouldRestore) return;
    const target = mobileMedia.matches
      ? edgeTab
      : launcher && !launcher.classList.contains('is-route-hidden')
        ? launcher
        : null;
    if (target && !target.hidden) target.focus({ preventScroll: true });
  });

  dialog.querySelector('.assistant-chips').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-question]');
    if (!chip) return;
    ask(chip.dataset.question);
  });

  dialog.querySelector('.assistant-composer').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) {
      input.focus({ preventScroll: true });
      return;
    }
    input.value = '';
    ask(text);
    input.focus({ preventScroll: true });
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.isComposing) event.preventDefault();
  });

  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!peekOpen || isOpen) return;
      if (peek?.contains(event.target) || edgeTab?.contains(event.target)) return;
      closePeek(false);
    },
    true
  );

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && peekOpen) {
      event.preventDefault();
      closePeek(true);
    }
  });

  window.addEventListener('scroll', () => closePeek(false), { passive: true });
  window.addEventListener('resize', handleViewportChange, { passive: true });
  if (mobileMedia.addEventListener) mobileMedia.addEventListener('change', handleViewportChange);
  else if (mobileMedia.addListener) mobileMedia.addListener(handleViewportChange);

  window.addEventListener('hashchange', handleRouteChange);
  window.addEventListener('popstate', handleRouteChange);
  window.addEventListener('app:routechange', handleRouteChange);
  window.addEventListener('appearance:open', () => closePeek(false));
  window.addEventListener('assistant:open', openPanel);
}

function init() {
  if (!document.body || document.getElementById('assistant-panel')) return;
  makeLauncher();
  makeMobileEntries();
  makePanel();
  document.body.append(launcher, edgeTab, peek, dialog);
  bindEvents();
  syncLauncher();
  syncMobileRail();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
