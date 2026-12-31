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
  snake: ['贪吃蛇', '霓虹贪吃蛇', 'snake'],
  'number-merge': ['2048', '霓虹2048', '数字合并', 'numbermerge', 'number-merge'],
  freecell: ['空当接龙', '空档接龙', '空挡接龙', '自由接龙', 'freecell'],
  wuyiba: ['吴一把', '吴一把怎么玩', '猫猫对决', '双猫吵架', '炸毛大招', 'wuyiba', 'wu-yiba', 'wu yi ba'],
  'reflex-lab': ['神经反应实验室', '反应测试', '反应力测试', '反应力', '舒尔特', '舒尔特方格', 'reflex-lab', 'reflexlab', 'reflex'],
  sudoku: ['数独', '霓虹数独', '对角线数独', 'sudoku', 'sudoku.exe'],
  'cat-command': ['猫令如山', '大橘', '猫捉老鼠', '守夜', '猫猫指令', '猫猫守夜', 'cat-command', 'catcommand', 'cat_command', 'cat-command.exe'],
    'toybox-blaster': ['糖豆玩具枪', '玩具枪', '糖豆', '糖豆射击', '像素射击', '双摇杆', '糖果券', '肉鸽卡片', '充能布丁', '传送门', '弹簧兵', '气球怪', '布丁史莱姆', '橡皮鸭', '发条鼠', '积木炮台', '激光陀螺', '回魂木偶', '瞬移幽灵', '弹弓兵', '电池怪', '泡泡蟹', '刺刺球', '扭蛋机', '小丑怪', '巨型弹簧国王', '天使卡', '恶魔卡', '暴走波', '无限模式', '大招', '时间暂停', '鲸鱼', '糖分过载', '羁绊', '枪械觉醒', '图鉴', '巨型泡泡糖', '橡皮鸭枪', '爆米花机', '薄荷激光', 'Boss词缀', '元素卡', '酸雨软糖', '跳跳雷电糖', '薄荷冰晶糖', '爆辣火焰糖', '彩虹元素霜', 'toybox-blaster', 'toyboxblaster', 'toybox_blaster', 'toybox', 'blaster'],
  'cyber-fishing': ['霓虹钓手', '钓鱼', '钓鱼游戏', '赛博钓鱼', '像素钓鱼', '抛竿', '浮漂', '咬钩', '收线', '张力条', '鱼竿', '钓点', '图鉴', '电子垃圾', '过期token', '大肥鱼', '彩蛋鱼', 'cyber-fishing', 'cyberfishing', 'cyber_fishing', 'fishing', 'neon-angler', 'neonangler'],
  electricity: ['电费', '电费管家', '电表', 'electricity'],
  cooling: ['空调', '基地冷却核心', '基地温控', '冷却核心', '温控', 'cooling', 'aircon'],
  'cyber-muyu': ['电子木鱼', '木鱼', '功德舱', '敲木鱼', '敲大肥鱼', '功德', '求签', '摸鱼模式', 'cyber-muyu', 'muyu', 'merit'],
  'mini-bay': ['小工具舱', '小工具合集', '浮窗工作台', '浮窗', '工具坞', '天气观测站', '天气卡片', '杭州天气', '当地天气', 'IP定位', '自动定位', '天气定位', '文本净化器', '文本净化', '洗净链接', '洗链接', '洗白机', '隐私打码', '鲸语鲸言', '鲸语', '鲸语密文', 'whaletalk', 'whale-talk', '二维码', '条形码', '条码', '码图', '码图生成器', '大肥鱼', '二维码生成器', '条形码生成器', 'qrcode', 'barcode', 'code-forge', 'codeforge', 'mini-bay', 'minibay', 'textcleaner', '哈希', '哈希校验', 'sha-256', 'sha256', '文本对比', '文本对比器', 'diff', '逐行对比', '逐词对比', 'hash-check', 'text-diff'],
  'rng-arcade': ['乱数游艺厅', '游艺厅', '随机工具', '随机合集', '随机小工具', '今天吃什么', '吃什么', '吃啥', '命运转盘', '转盘', '今日运势', '赛博运势', '每日一签', '骰子', '赛博骰子', '抛硬币', '机选一注', '双色球', '大乐透', '随机分组', '分组抽签', '抽签', '黑暗料理', '刮刮乐', '电子刮刮乐', '赛博名片', '名片', '夸夸', '吐槽', '夸夸机', '吐槽机', '能量换算', '打工人能量', '电子垃圾', '抽象词条', '黑话', 'rng-arcade', 'rngarcade', 'random'],
  garden: ['微光花园', '花园', '种花', '种花工具', '发光的草', 'garden', 'glowgarden', 'glow-garden', 'glow_garden'],
};

const DETAILS = {
  'cyber-fishing':
    '《霓虹钓手（NEON_ANGLER.EXE）》是第九款小游戏：赛博像素钓鱼，画面与音效全部由 Canvas 2D 与 Web Audio 现场生成，零外部图片 / 音频 / 库。\n一竿分三段：长按水面蓄力（力度条 0 → 1 → 0 往返，单程 900ms），松手抛竿，落点分近岸（鱼口最快）/ 中距（什么都有一点）/ 远投（稀有鱼更愿意来）三档；落水后等口，期间浮漂会有 1–2 次不惩罚的试探，真咬钩时会冒「！」气泡并给你 1.1 秒提竿窗口；提竿后进入张力条收线——按住收线让钩子上浮、松手放线让它下落，钩子覆盖住鱼就涨收线进度、错开就涨张力，进度满上鱼、张力满断线。\n三处钓点按钓鱼等级解锁：霓虹港湾（Lv.1）/ 数据暗礁（Lv.3）/ 深渊核心（Lv.6）；共 24 条鱼，普通 / 稀有 / 史诗 / 传说四档，体型越大越值钱，首发现金币翻倍、刷新最大重量额外 +10；另有彩蛋「大肥鱼·赛博始祖」只在深渊核心远投时以约 0.3% 概率出现，带专属鲸鸣音效。\n鱼池里混着 12 件搞笑电子垃圾：三击鼠标、过期 Token、蓝屏键帽、泡水充电宝、陈年 Cookie、神秘 U 盘（里面只有「重要资料最终版.exe」）、单只耳机、缠草机械硬盘、打工人工牌、走丢的 404 页面「明天一定」便签，还有传说级橡皮鸭——它们在任何钓点都会咬钩，收线又慢又稳，图鉴里单开「电子垃圾」页签单独收集。\n四档鱼竿：基础像素竿（初始）/ 霓虹竿 120 ◎（安全区 +15%、进度 +10%）/ 量子竿 480 ◎（安全区 +25%、张力 -15%、咬钩窗口 +0.15s）/ 深渊竿 1500 ◎（安全区 +35%、进度 +25%、窗口 +0.25s、稀有权重 +15%，垃圾更少）。\n潮汐 45 秒一轮：平潮 → 涨潮（鱼口更快、小鱼更多）→ 落潮（鱼口变慢、史诗与传说更容易来），顶部胶囊会显示潮汐名与剩余秒数。金币与经验用来升级（每级需 Lv×40 经验，最高 Lv.10），等级越高解锁更多钓点与鱼竿。\n音效全是实时合成：蓄力变调、抛竿 whoosh、入水、试探 blip、咬钩双音、卷线 tick、鱼冲刺、张力告急提示，以及普通 / 稀有 / 史诗 / 传说 / 赛博异变五档上鱼音；上鱼有像素粒子与水花、屏幕轻震，传说与彩蛋还有金粉与白闪，断线会边缘泛红。右上角可关音效与震动，支持减弱动效（不震不闪、粒子减少）。手机与桌面都只需按一下水面来蓄力 / 提竿 / 收线，进度保存在本机。',
  snake:
    '《霓虹贪吃蛇》要在霓虹网格里吃能量核心变长，每吃 3 个会提升一级速度，撞到边界或咬到自己就结束。\n电脑用方向键 / WASD，空格暂停；手机端顶部显示 NEON_SNAKE.EXE 标题行与状态胶囊，下方是倒 T 形方向键（↑ 在上，← ↓ → 在下），暂停 / 重开在控制面板右侧上下两排，带图标和文字（暂停 / 继续、重开），模式栏右侧有「滑动棋盘也能转向」提示，伪中心键已隐藏；启动后整块游戏区会收进一屏，卡片和顶部三行始终满宽，只有中间的方形棋盘在矮屏上按高度等比居中微缩，390 宽时棋盘与 2048 同宽，320 等小屏也保持卡片满宽、方向键和按钮完整可见；也能直接在棋盘上滑动转向，方向键、暂停 / 重开按钮和文字会跟随你的主题色。\n游戏支持「经典 / 异变」双模式：经典保持原规则；异变模式下每吃 3 个普通核心，下一个核心会交替变成限时 6 秒的脉冲核心（+30 分并缓速 2 秒）或风险核心（+50 分并过载加速 5 秒），5 秒内连续吃核心会累积连击，分数倍率最高 ×2.0。待机时点计分栏下方的模式条即可切换，对局中切换会先弹确认框；两个模式的最高分分开保存在本机，并会记住上次选择的模式。',
  'number-merge':
    '《霓虹 2048》是在 4×4 霓虹数字网格里滑动合并相同方块，目标是冲击 2048 终极核心。支持键盘方向键和手机触屏滑动，单步撤销，最高分保存在本机。\n游戏支持「经典 / 异变」双模式：经典保持原规则；异变模式每 7 步会生成一个霓虹百搭块（★，场上最多 2 个），可以和任意数字合并，结果取数字方 ×2，两个百搭块不能互相合并；一步内合并 2 次及以上会触发连锁加成，每多一段额外 +25% 合并分。撤销一步会同时恢复百搭块和分数。待机时点模式条直接切换，对局中切换会先弹确认框；两个模式的最高分分开保存，并会记住上次选择的模式。',
  freecell:
    '《霓虹空当接龙》是 8 列牌桌 + 4 个临时空槽 + 4 个回收位的经典 FreeCell。进入即自动发牌，点选一张牌或一段红黑交替、点数递减的合法序列，再点高亮的列、空槽或回收位放下。操作区提供重开本牌、新牌局、撤销一步、自动收牌与超频搬运，支持无限撤销和安全自动收牌（只收 A、2 及不会卡死牌局的牌），还提供按日期生成的每日同牌；有进度时重开本牌、新牌局、今日牌局或切换模式都会先弹确认框，取消可继续本局。\n异变模式「超频搬运」：每次有效移牌（含自动收牌）积攒超频能量，满 8 次充 1 格、最多 3 格；序列超过空槽和空列可搬张数时，先点「超频搬运」点亮武装态，就能消耗 1 格能量把这串牌搬过去，点数与红黑顺序仍要合法。经典 / 异变各自记录最佳步数，模式会记住，对局中切换先确认并按同一副牌重开。\n电脑和手机都只需点选；手机模式栏「经典 / 异变」右侧有「今日牌局」胶囊，当前为每日牌局时保持金色描边，点重开本牌不会变，点新牌局后恢复无描边。手机竖屏、矮屏与横屏会自动收紧牌高并贴齐顶部导航，尽量把牌桌和控制区收进一屏；320 窄屏四个操作按钮会收成一行。',
  wuyiba:
    '《吴一把》是霓虹巷口的猫猫嘴炮对决：老吴、基米、煤球、奶盖、奥利奥、蓝胖六只猫任选，每只都有独立被动、大招与打断键。\n对局按对手气泡里的招式读招拆招：老吴！克内个内个，内个内个克哈——！，哈——！克老吴！；在倒计时末尾的完美窗口内拆招伤害翻倍、能量 +18，每三连击额外 +8 能量；走位可闪避任意普通招但有几回合冷却。能量满 100 可放大招，对手先满能量时会先读条，在倒计时内按对高亮键可打断并反打 8 点；对手残血会触发贴脸三连，按顺序按对三招造成 16 点。\n经典模式按基础规则；异变模式第 3 回合起随机触发一次异变事件：起雾（偷看提示变模糊）、假动作（对手先亮假招再换真招）、王不见王（双方能量拉满）。胜利结算会按表现给出称号（吴门宗师 / 贴脸三连王 / 完美拆招王 / 巷口话事猫等）与 1–3 星，并记录最快获胜与最高连击。电脑按 1–4 或 J/K/L/空格，手机点底部四个大按钮；对局中切换模式或切其他游戏都会先确认，进度不丢。',
  'reflex-lab':
    '《神经反应实验室》是专注反应力与视觉搜索的小游戏，包含「反应测试」和「舒尔特方格」两个项目。\n反应测试共 5 轮：随机等待 0.8–2.5 秒后刺激面板变绿，用点击、触屏或空格尽快按下；抢跑会记为一次并需要重测本轮，最终记录 5 轮平均毫秒与最快单次毫秒，并按水平给出「超频反射 / 闪电神经 / 稳定输出」等评级。\n舒尔特方格为 5×5：经典模式按 1→25 顺序依次点击；异变模式顶部随机弹出下一个未点过的目标数字，点对后锁定并刷新下一个随机目标，点错会抖动并计错，目标指令不变，25 个点完成；有效成绩为实际用时加错点次数 × 1 秒，两种模式的最佳成绩分开记录。\n游戏只使用轻提示音（GO 变绿保持静音，不靠声音抢跑），右上角可随时静音；切到后台会中止本轮不记成绩，切换项目、子模式、重置或离开游戏时若正在进行会先弹确认框。手机竖屏按可用高度自适应棋盘与方格尺寸、触控目标不小于 44px，尽量一屏完整可玩；支持减弱动效，成绩与设置保存在本机。',
  sudoku:
    '《霓虹数独》是逻辑解谜小游戏，经典 9×9 数独与异变「对角线数独」双模式：对角线模式除同行、同列、同宫外，两条主对角线也不能重复。\n四档难度：入门 / 进阶 / 困难 / 专家，每局都由唯一解生成器实时出题，不用背固定题库；每模式每难度的最佳用时、最少错误与局数分开保存在本机。\n选格后高亮同行、同列、同宫与同数，对角线模式还会高亮两条对角线；填错会标红并记一次错误，正确填入会锁定。支持笔记候选数（填对自动清理同组笔记）、多步撤销、每局 3 次提示、暂停遮罩与停表（切到后台也会自动暂停）。\n手机竖屏把棋盘、模式 / 难度、5×2 数字键盘（含擦除）和四个操作收进一屏；桌面为左棋盘右控件双栏，支持方向键、1–9 填数、Backspace / Delete / 0 擦除、N 笔记、Z 撤销、H 提示、P 暂停。离开再回来会恢复未完成的进度，通关弹出结算并显示是否刷新最佳纪录；音效可随时静音，支持减弱动效。',
  'cat-command':
    '《猫令如山（CAT_COMMAND.EXE）》是第七款小游戏，也是软糖 Q 版 + 粗描边贴纸风的轻策略守夜游戏：厨房里的小老鼠想偷奶酪，你不是遥控器，而是通过七种指令引导大橘去抓老鼠。\n猫猫指令：指责（默契高时大橘会哈气，默契低时会反抗并扣更多默契）、鼓励（提升默契与专注，连续刷会递减）、奖励（消耗小鱼干，大幅回默契和专注并安抚情绪）、抱猫过去（按住大橘拖到目的地松手，或先点大橘再点地面；默契低于 50 它会挣扎，落地声会惊动老鼠）。物品指令：指向（点老鼠让大橘潜行盯住，点鼠洞埋伏，点铃铛球去玩，点食盆 / 奶酪去闻，点大橘是摸摸）、丢物（丢出铃铛球，落地响声让附近老鼠紧张）、拍物（拍响杯子、食盆、铃铛球、纸箱或奶酪盘吓唬附近老鼠）。\n老鼠有五类情绪反应：紧张、逃窜、呆住、反击、叫，每只在场老鼠头顶常驻「紧张 N%」仪表条和状态标签。紧张值满 100 老鼠会呆住约 1.6 秒，这时大橘扑击必抓；偷到奶酪的老鼠会先愣住 0.42 秒（显示「要跑了！」）再逃，大橘起跳扑击会锁定必中；大鼠没呆住被扑会反击把大橘吓退，机灵鼠会定时吱吱叫让附近同伴更紧张。鼠洞悬停会高亮并提示「鼠洞 · 点这里埋伏」。共九夜关卡，每关按是否丢奶酪、剩余时间和默契评 1–3 星，通关解锁下一夜；七种指令、猫鼠动作和结算都有 Web Audio 实时合成的音效（包括真实哈气声），右上角可静音。手机竖屏收进一屏操作，桌面为左舞台右指挥台双栏，也支持键盘 1–7 与 P / Esc 暂停；切到后台自动暂停，支持减弱动效。',
  'toybox-blaster':
    '《糖豆玩具枪（TOYBOX_BLASTER.EXE）》是第八款小游戏：明快治愈的桌面玩具盒 / 糖果工坊 2D 像素风轻量俯视角肉鸽射击，纯原生 Canvas 2D + ES Modules，配 Web Audio 实时合成的 8bit 背景音乐与全套音效，无外部 API、无 CDN、无外部图片 / 字体 / 音频文件。\n操作：桌面用 WASD / 方向键移动，鼠标瞄准，左键射击，R 换弹，右键在能量满且不在冷却时释放大招，ESC 暂停；手机竖屏是左移动摇杆 + 右瞄准开火摇杆，配换弹、大招、暂停三个 ≥44px 按钮，顶部还有「横屏放大」按钮；横屏会切到全屏放大舞台、隐藏站点顶栏，左右两侧操控。\n开局：准备页可从 4 个大招里选一个（糖分过载：8 秒射速 +40% / 伤害 +25% / 移速 +10%，结束后 4 秒虚弱；时间暂停：3.5 秒，Boss 1.5 秒；鲸鱼冲冲：全屏海浪从舞台下方向上方横扫，强制向上击退所有敌人含固定炮台、Boss 位移 ×0.35 并清空敌弹，普通 55 / Boss 130 伤害；奶盖结界：6 秒护盾 + 回 20% 生命），随后从 8 把玩具枪中随机 3 把三选一：焦糖豆豆枪（均衡速射）、太妃糖步枪（三连点射）、棒棒糖狙击枪（单发高伤高弱点点射程）、爆米花机（6 颗扇形霰弹带击退）、焦糖加特林（转管预热高射速）、薄荷激光枪（激光可穿敌人和障碍）、巨型泡泡糖枪（直击 8 点，爆开造成约 35% 范围伤害并留下减速黏胶区，可配合穿透与反射）、橡皮鸭追踪枪（放出会追踪敌人的橡皮小黄鸭）。准备页还可选 3 档挑战契约（标准 / 硬糖试炼 / 暴走契约）；30 波后每逢非 Boss 的 5 倍波变为混沌暴走波（敌人数量 ×1.25 并随机附加厚糖装甲 / 失控发条 / 爆辣糖粉之一）；击杀普通 / 精英 / Boss 分别 +3 / +10 / +20 大招能量，上限 100；释放后清零并进入冷却，冷却期间击杀不充能。\n玩法：无限闯关，每 5 波暴走波、每 10 波改造 Boss 关；从第 20 波起 Boss 额外带 8 种随机词缀（糖壳护盾 / 狂暴 / 再生 / 荆棘 / 激光眼 / 分裂 / 磁暴 / 厚皮），波次越高越容易出 1~2 个词缀。击败敌人主要掉「充能布丁」，每颗充 1 格，前 12 张需求 8+2n（共 228 颗，约 20 波拿满），充满自动弹出补给三选一（带 280ms 防误触锁与每局 1 次免费重抽）；满 12 张后改为恢复补给三选一（回血 / 护盾 / 加速 / 满弹），恢复需求按 32→40→48→56→64→72 逐档提高并封顶 72。低概率额外掉草莓回血、加速糖与奶盖护盾；清场后全部掉落物自动飞向主角，中央出现传送门，主角走入才随机换图并回到安全出生点（8 套舞台，含加速带、弹簧垫、糖浆、传送带、图钉陷阱）；清场时残留子弹自然消失、伤害数字与拾取物不残留。元素效果触发后都有内置冷却（毒 0.5s、雷 0.35s、冰 0.12s、火 0.15s；冻结结束后普通敌人 1.5s / Boss 2.0s 免冻；火焰点燃后锁印记 1.8s，同一敌人反应内置冷却 0.5s），防止无限冻结和无限火爆炸。\n敌人共 18 种普通怪（另含小布丁）：弹簧兵、气球怪、布丁史莱姆、橡皮鸭、积木兵、发条鼠、积木炮台、弹弹糖、激光陀螺、回魂木偶、糖霜祭司、瞬移幽灵，以及新增的橡皮筋弹弓兵（固定蓄力直射，可躲障碍后）、漏电电池怪（脉冲加速附近敌人并电击近身）、泡泡机蟹（吐大泡泡挡普通子弹，激光能穿过）、刺刺球玩偶（蜷缩成刺球反弹普通子弹，激光无视）、扭蛋机怪（血厚移速慢，召唤小布丁 / 弹簧兵最多 4 只）、小丑怪（周期虚化无敌，死亡延迟爆炸）；强力怪物随波次逐步解锁，出生点分散在场地各处。6 种改造 Boss 由普通怪放大改造（巨型弹簧国王 / 暴走气球王 / 布丁史莱姆王 / 钢铁橡皮鸭王 / 积木堡垒王 / 发条鼠王），共用弹幕、召唤与冲锋；击败 Boss 后除常规奖励外固定弹出天使 / 恶魔二选一：天使·圣光壁垒 / 生命泉 / 糖豆福泽 / 免死金牌偏守护，恶魔·血肉契约（最大生命 -25%，全部伤害 +45%）/ 狂潮（换弹 +25%，射速 +35%）/ 痛苦献祭（受伤 +25%，弱点伤害 +60%）必须付出属性代价，不占 12 张上限；神魔契约总上限 3（天使 ≤2 / 恶魔 ≤2 / 同卡 1 次），池内无卡可抽时自动跳过，也可主动跳过领取奶油大餐（回 25% 最大生命 + 20 大招能量）。\n补给卡共 49 张：25 张主题化基础卡（草莓奶油杯、焦糖加料、发条扳机、星星糖针、跳跳糖鞋、布丁护盾、幽灵糖、幸运四叶草、大号糖罐、快手装糖、糖纸回收、硬糖外壳、大号糖豆、爆裂糖花、双响糖豆、穿透糖针、弹力软糖、并排糖豆，以及 7 张元素与配套卡：酸雨软糖持续毒、跳跳雷电糖连锁最多 4 名、薄荷冰晶糖减速冻结、爆辣火焰糖 3 层延迟爆炸、彩虹元素霜增幅元素、元素调和糖提高反应伤害、引火糖纸火印记 3→2 次）+ 24 张专属强化卡（8 把枪各 3 张，只有当前枪械有 24% 概率在三选一里抽到最多 1 张，每第 5 次普通补给保底 1 张当前枪械相关卡）。元素还能触发 3 种反应：爆燃（火炸弹结算带毒目标剩余毒伤 50% 并溅射周围敌人 60%）、融化（火炸弹命中冻结目标 ×1.5 并解冻、命中冰缓 ×1.25）、脆化感电（雷链命中冻结或冰缓目标额外 +1 跳并附加 2 秒 +15% 易伤）。幽灵糖只能让主角穿过障碍物并免疫地形伤害，子弹仍然不能穿障碍（只有薄荷激光可以，且穿透后续命中也正确受伤、按 ×0.8 衰减最低 40%）；双响糖豆与并排糖豆可同时生效（各 1 层时一次左键耗 1 发打出 4 颗），双响 / 太妃糖三连后续子弹每 0.09 秒补射 1 发、整轮只扣 1 发。5 条卡片羁绊：爆米花狂热、硬糖防线、幸运甜点、甜点狙击手、灵异茶会，选卡与暂停时会提示进度 / 将激活，同枪集齐 2 张专属卡还会触发枪械觉醒。图鉴可在开局前、暂停与对局中打开：7 页签展示卡片（49 补给 + 7 天使/恶魔共 56 项）、8 把枪械、4 个大招、5 条羁绊、7 项元素（4 基础元素 + 3 种反应）、19 种敌人（18 普通 + 小布丁）、6 种改造 Boss + 8 种词缀的收集情况，进度保存在本机，支持重置。暂停面板可查看全部已选卡片、羁绊与设置：震动三档（100% / 50% / 关闭）、音乐 / 音效开关、音乐与音效独立音量、摇杆大小、控件透明度、手机自动开火、瞄准吸附、伤害数字档位、低血量红光开关；手机竖屏舞台满宽铺满，横屏切全屏放大舞台，低血量时舞台内侧泛红警告，低帧率自动降低粒子特效。最高分、最高波次、最长存活与设置存于本机。失焦或切后台自动暂停，切游戏先确认，退出时销毁 rAF / 监听器 / 定时器 / 音频 / 对象池与 portal，无残留；支持减弱动效。',
  electricity:
    '「电费管家」会自动同步电表余额，直观看今日用量和昨日同期对比，不用反复手动查表。打开工具页就能看当前数据。',
  cooling:
    '「基地冷却核心」是工具箱里的赛博空调：支持 16–30°C 温控旋钮、制冷 / 制热 / 除湿 / 送风、四档风速、摆风与节能模式，出风口带冷雾气流和结霜效果。它接入了按访客网络 IP 自动定位的实时天气（Open-Meteo，30 分钟定位缓存、15 分钟天气缓存，定位失败回退杭州，离线自动降级模拟），还能估算实时功率、本次耗电与电费（沿用「电费管家」电价）。底部控制台可以用 help、ac on 26、ac mode cool、ac fan 2、ac absolute、weather、status 等指令操作，手机端也完整适配。',
  'mini-bay':
    '「小工具舱」是工具箱里的本地优先小工具工作台：页面左侧是搜索与状态 / 来源筛选，右侧是摘要卡；桌面端点击摘要卡会打开可拖动的独立浮窗，可同时打开多个、拖动、置顶、最小化、最大化、整理窗口，底部工具坞负责恢复与切换；手机和矮横屏改为摘要目录 + 底部抽屉，同一时间显示一个工具，多个已打开工具可在抽屉顶部标签切换。内置六个工具：①「天气观测站（WEATHER_STATION.EXE）」置顶，联网读取 Open-Meteo 天气：按访客网络 IP 自动定位当地城市（双源定位、30 分钟定位缓存，失败回退杭州），天气按位置缓存 15 分钟，失败时模拟兜底，展示当前温度与体感、湿度、降水概率、风、气压、紫外线、日出日落、未来 24 小时和 7 天预报，并与「基地冷却核心」共用同一份天气缓存；②「文本净化器（TEXT_PURIFIER.EXE）」五条规则实时开关，选中即自动按原文重算、取消即撤销、全关还原，全本地处理；③「鲸语鲸言（WHALE_TALK.EXE）」用四个密语词编解码，默认「大肥鱼～」，密文无标点且首尾 3+1 个字符隐式携带词表，解码自动识别，支持自定义四个互不相同的单字符 / 符号 / 单个 emoji，逐格校验、合法即生效，只记住词表不保存正文；④「码图生成器（CODE_FORGE.EXE）」纯本地离线生成二维码与 5 种条形码，支持中心大肥鱼方形反色矢量徽章、经典黑白 / 赛博青 / 霓虹紫 / 自定义配色、PNG / SVG 下载，输入不保存不上传；⑤「哈希校验（HASH_CHECK.EXE）」用 Web Crypto 计算文本或本地文件的 SHA-256，支持粘贴期望哈希比对（忽略大小写、空格与 sha256: 前缀），文件只在内存读取，不保存正文；⑥「文本对比器（TEXT_DIFF.EXE）」逐行 / 逐词 LCS 差异高亮与增删统计，支持忽略大小写与空白、交换 / 清空 / 复制，文本不保存。除天气会联网外，其余工具内容都只在当前浏览器本地处理；子工具首次点击打开时才按需加载样式和脚本，离开页面统一清理，以后新增的小工具继续以摘要卡和浮窗 / 抽屉形式加入。',
  'rng-arcade':
    '「乱数游艺厅」是工具箱里和小工具舱平级的纯本地随机小工具合集：桌面端是霓虹机台墙，点击机台收起机台墙并单独打开舞台；手机端是单列机台列表 + 舞台，顶部可返回机台墙。机台墙支持按「全部 / 吃喝 / 决策 / 运气 / 整活」筛选，支持深链 #tool/rng-arcade/<机台id> 直达与命令面板搜索，全部随机结果都在本机用加密随机数生成，不联网、不上传。\n目前有十三台机台：①「今天吃什么（MEAL_SLOT.EXE）」三只滚轮老虎机从 38 道预设菜里抽菜，可切分类、避开最近 3 次并记最近 5 条，支持自定义菜单；②「万能命运转盘（FATE_WHEEL.EXE）」2–12 个选项画成转盘，带去哪玩 / 周末做什么 / 今晚喝什么模板，约 1.4 秒缓出落定；③「今日赛博运势（DAILY_FORTUNE.EXE）」按本地日期一天一签，翻牌给出签题、签诗、幸运色、幸运数字与宜忌；④「赛博骰子（NEON_DICE.EXE）」1–6 颗霓虹骰子加一枚硬币；⑤「机选一注（LUCKY_PICK.EXE）」双色球或大乐透机选一注，仅供娱乐；⑥「随机分组抽签（TEAM_SHUF.EXE）」支持抽一个（可不重复）、分 2–10 队和排顺序；⑦「黑暗料理（DARK_KITCHEN.EXE）」修饰词 + 做法 + 食材三格滚轮合成一道菜，配 1–5 星危险指数，词库可自定义；⑧「电子刮刮乐（SCRATCH_CARD.EXE）」Canvas 涂层手指或鼠标刮开，自动揭晓中奖 / 谢谢参与 / 大肥鱼彩蛋，可保存 PNG、复制分享与本地统计；⑨「赛博名片（CARD_FORGE.EXE）」输入昵称 / 状态 / 标签 / 颜文字，选终端 / 票根 / 工牌 / 立绘框四模板，实时 Canvas 预览并导出 PNG；⑩「赛博夸夸 / 吐槽机（PEP_TALK.EXE）」本地词库随机拼夸夸或吐槽，可自定义对象与一键复制；⑪「打工人能量换算器（ENERGY_CALC.EXE）」把任何东西换算成搬砖小时、奶茶杯数、大肥鱼摸鱼指数与离发疯秒数，带夸张柱状图、警报盖章与 900×1200 梗图导出；⑫「今天你是什么电子垃圾（E_WASTE_ID.EXE）」按本地日期抽今日身份，工牌 / 通缉令 / 机密档案三卡面，每天 1 次重抽并导出 PNG；⑬「抽象词条生成器（BUZZ_WORD.EXE）」拼接标题、副标题、三条要点与 16:9 假 PPT 封面，一键复制去群里装专家。自定义数据 / 今日身份存本机，其余输入不保存；减弱动效下所有机台直接出结果。',
  'cyber-muyu':
    '「电子木鱼 / 功德舱（CYBER_MUYU.EXE）」是工具箱里的独立解压小工具：舞台可切换「木鱼 / 大肥鱼」两种外形，点击舞台或按空格敲击，显示今日功德、当前连击与最高连击；每累计 10 下自动求一支本地赛博签，也可以点「求一签」手动抽签。顶部还有摸鱼模式（隐藏数字、HUD 与签文，只保留敲击动画，后台继续累计功德）和音效开关（Web Audio 实时合成木鱼“咚”/大肥鱼“啵”，不加载音频文件）。今日功德在本地日期 00:00 重置，连同最高连击、皮肤和音效设置保存在本机，正文与签文不联网；支持减弱动效。',
  garden:
    '「微光花园（GLOW_GARDEN.EXE）」是工具箱里的 Canvas 2D 轻量互动小工具，不引入 Three.js 或任何第三方库，全程本地运行。\n在舞台下方土地带点击或轻触就能种下一朵发光花；按住一朵花上下拖动控制花茎高度，左右拖动让花茎弯曲（整根花茎切线不超过 20°），松手后花会继续长高并逐圈开花。快速双击土地会三连种；原地长按约 600ms 进入白金色超级蓄力，直接松手会慢慢长高并超级绽放；长按后拖动再松手会保留拖动高度并强制盛开。每次种花后舞台下方会淡入提示「一束微光正悄悄醒来」，顶部按钮可以清空花园，只显示本次已种朵数，刷新即重开不保存布局。\n手机竖屏和横屏会把舞台与下方提示位一起收进一屏并自动贴齐顶部导航；系统开启减弱动效后跳过风摆、粒子和拖尾，直接落最终高度与盛开状态。',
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
        '最近这几次更新主要是：\n• 工具箱新增独立工具「电子木鱼 / 功德舱（CYBER_MUYU.EXE）」：木鱼 / 大肥鱼共享滑块切换，点击或空格敲击累计今日功德、连击与最高连击，每 10 下自动求签，摸鱼模式隐藏数字与签文继续累计；\n• 乱数游艺厅扩充到十三台：新增「赛博夸夸 / 吐槽机」「打工人能量换算器（可导出梗图 PNG）」「今天你是什么电子垃圾（每日一次重抽 + 三卡面导出）」「抽象词条生成器（16:9 假 PPT 封面 + 一键复制）」，机台墙分类调整为吃喝 2 / 决策 3 / 运气 4 / 整活 4；\n• 小工具舱新增「哈希校验（SHA-256 文本 / 文件与期望比对）」与「文本对比器（逐行 / 逐词 Diff）」，并给这两个工具页签、文本对比模式与赛博名片四模板补齐 420ms 共享滑块动效；\n• 糖豆玩具枪 v6（元素反应 + 手机专项）：元素效果全部加入内置冷却（毒 0.5s / 雷 0.35s / 冰 0.12s / 火 0.15s；冻结结束普通 1.5s、Boss 2.0s 免冻；火印记点燃后锁 1.8s；同一敌人反应冷却 0.5s），防止无限冻结与无限火爆炸；新增爆燃（火炸弹结算带毒目标剩余毒伤 50% 并溅射周围 60%）、融化（冻结目标 ×1.5 解冻 / 冰缓 ×1.25）、脆化感电（雷链额外 +1 跳并附加 2 秒 +15% 易伤），卡池扩到 49 张（新增元素调和糖与引火糖纸），图鉴新增元素页签共 7 项；手机竖屏舞台 100vw 满宽（390 下 382 宽，380 窄屏不再横向溢出），顶栏紧凑并新增「横屏放大」按钮，横屏进入全屏沉浸舞台（844×390 下约 494×281）并隐藏站点顶栏；暂停设置新增震动三档与低血量红光开关，低血量舞台内侧红色脉冲暗角，低帧率自动降低粒子特效；\n• 糖豆玩具枪 v5：Boss 血条改舞台内浮层不再引发滚动，泡泡糖枪直击 8 点 + 35% 范围爆炸并兼容穿透/反射，新增 5 张元素卡；\n• 糖豆玩具枪 v4：满 12 张恢复补给 32→72 封顶，神魔契约上限 3 并可跳过，每第 5 次补给保底 + 免费重抽 + 280ms 防误触，双响/三连 0.09s 补射只扣 1 弹，鲸鱼全屏上扫强制击退，图鉴 6 页签与挑战契约、混沌暴走波，8bit BGM 动态加强；\n• 小游戏大厅上线第七款「猫令如山（CAT_COMMAND.EXE）」：软糖 Q 版 + 粗描边贴纸风的厨房守夜轻策略，七种指令（指责 / 鼓励 / 奖励 / 抱猫 / 指向 / 丢物 / 拍物）引导大橘捉老鼠；把铃铛球、杯盆或地板拍响，让老鼠紧张值满 100 呆住再扑击；九夜关卡、三星记录与本地最佳，猫鼠动作和哈气等音效全部 Web Audio 实时合成，手机竖屏一屏、桌面双栏并支持键盘 1–7；\n• 小游戏大厅上线第六款「霓虹数独（SUDOKU.EXE）」：经典 9×9 与异变「对角线数独」双模式，入门 / 进阶 / 困难 / 专家四档难度，每局唯一解生成，支持笔记、多步撤销、每局 3 次提示、暂停停表与本地最佳纪录；手机竖屏一屏可玩，桌面左棋盘右控件双栏并支持键盘操作；\n• 小工具舱上线第四件工具「码图生成器（CODE_FORGE.EXE）」：纯本地离线生成二维码（文本 / 网址、Wi-Fi、名片 vCard，L / M / Q / H 容错）与 5 种条形码（Code 128、EAN-13、EAN-8、UPC-A、Code 39，自动补校验位并提示错误），支持中心大肥鱼方形反色矢量徽章（小 12% / 中 16% / 大 20%，正方形底板取二维码前景色、鲸鱼反色取背景色，开启自动锁定 H 容错）、经典黑白 / 赛博青 / 霓虹紫 / 自定义配色、PNG / SVG 下载与复制图片，输入不上传不保存，手机与桌面浮窗均适配；\n• 手机端从游戏大厅 / 工具箱卡片或游戏详情下拉打开任意工具与游戏时，页面会自动把交互区定位到顶部导航下方，不用再手动往下翻；桌面端保持从标题开始；\n• 工具箱上线「微光花园（GLOW_GARDEN.EXE）」：Canvas 2D 轻量互动种花工具，不引入 Three.js；种植区收窄到下方土地带，花茎弯曲限制在 20° 内、最大高度降到舞台 62%；点击或轻触种花，按住上下拖动调高、左右拖动弯曲；原地长按 600ms 后松手会慢慢长高并白金色超级绽放，长按后拖动松手会保留高度强制盛开；双击三连种、清空花园，种花后舞台下方淡入「一束微光正悄悄醒来」，手机竖屏与横屏把提示位一起收进一屏，减弱动效直接落终态；\n• 小游戏大厅上线第五款「神经反应实验室（REFLEX_LAB.EXE）」：双项目反应力实验室，包含 5 轮点击式反应测试与 5×5 舒尔特方格（经典按 1→25、异变随机弹目标数字，错点 +1 秒计入有效成绩）；两项目与两种舒尔特模式纪录独立保存，带轻提示音与静音开关，抢跑重测、切后台中止，离开或切换前先确认，手机端一屏可玩；\n• 工具箱上线「乱数游艺厅（RNG_ARCADE）」：和小工具舱平级的纯本地随机合集，七台机台一次安排——今天吃什么老虎机、万能命运转盘、今日赛博运势、赛博骰子（含硬币）、机选一注（双色球 / 大乐透）、随机分组抽签与黑暗料理；桌面机台墙 + 舞台单开、手机单列机台列表，支持分类筛选、#tool/rng-arcade/<id> 深链与命令面板直达，减弱动效直接出结果；\n• 小游戏大厅加入第四款「吴一把（WU_YIBA.EXE）」：霓虹巷口猫猫嘴炮对决，老吴 / 基米 / 煤球 / 奶盖 / 奥利奥 / 蓝胖六只猫各有独立被动、大招与打断键；读招拆招、走位冷却、完美拆招双倍伤害、连击炸毛、残血贴脸三连与结算称号 / 星级；异变模式加入起雾、假动作、王不见王三种随机事件，手机端选猫与对战一屏可玩；\n• 外观设置里的开关重构为「静态渐变背景」：只关闭流动背景并换成当前主题低饱和的多色柔和静态渐变壁纸，文字、卡片、毛玻璃与装饰动画保持原样，弹窗保留随主题色实时变化的壁纸预览条；小工具舱工具卡片补上与其他卡片一致的悬停抬升动画；\n• 小游戏大厅加入第三款「霓虹空当接龙（FreeCell）」：8 列牌桌 + 4 空槽 + 4 回收位，点选移牌、撤销一步、重开本牌 / 新牌局、安全自动收牌与每日同牌；换牌先确认，手机模式栏可一键今日牌局并保持金色激活态；异变「超频搬运」每次有效移牌充能、满 8 次充 1 格（最多 3 格），可消耗 1 格突破普通搬运张数，经典 / 异变最佳步数分开记录；手机端按高度收紧牌面并贴齐顶部导航，尽量一屏显示，320 窄屏四个操作按钮收成一行；\n• 小工具舱升级为浮窗工作台：左侧搜索 / 筛选 + 右侧摘要卡，桌面端可同时打开多个可拖动浮窗、置顶 / 最小化 / 最大化，底部工具坞统一管理，手机端改为摘要目录 + 底部抽屉与工具切换标签；子工具首次打开才按需加载，离开页面统一清理；\n• 新增置顶「天气观测站（WEATHER_STATION.EXE）」：联网读取 Open-Meteo 天气并按访客网络 IP 自动定位当地城市（定位失败回退杭州），展示当前温度体感、湿度、降水、风、气压、紫外线、日出日落、24 小时与 7 天预报，并与基地冷却核心共用定位与按位置 15 分钟缓存，离线自动降级模拟；\n• 小工具舱新增「鲸语鲸言（WHALE_TALK.EXE）」：默认用「大、肥、鱼、～」四个密语词把文字翻成无标点鲸语密文，密文首尾 3+1 个字符隐式携带词表，解码自动识别，切换自定义词后旧密文仍能还原；自定义限 4 个互不相同的单字符 / 符号 / 单个 emoji，逐格校验、合法即时生效；只在本机记住密语词，不保存输入；\n• 建造日志精简：每条正文压成一两句短摘要，默认只展示最近 8 条，早期记录可点按钮展开 / 收起；\n• 小工具舱内「文本净化器（文本洗白机）」改版：去掉「一键净化」「还原原文」两个大按钮，只留 5 个规则开关，选中即自动按原文重算、取消即撤销效果、全关还原原文；粘贴立即处理、手动输入停手后处理，保留复制 / 清空和本地隐私；规则区改为五列图标托盘（手机纵向格、桌面横排铺满），320 小屏 / 高对比 / 减弱动效均适配；\n• 立绘详情页桌面端「上一 / 下一」分页遇到长角色名不再挤出按钮或把箭头裁掉，名字改为省略号截断，鼠标悬停 title 可看全名；角色中文名的 3D 标题也按属性上色了，正面是白到属性色的轻微渐变，挤出层是同属性深色，切换角色与高对比模式下都同步生效；\n• 外观设置弹窗修好了右侧按钮点击时底部闪现横向滚动条的问题：外层只做圆角裁切、内层负责滚动，水波纹被裁在弹窗里面；同时主题强调色和阅读字号切换都加上了与游戏模式一致的 420ms 共享滑块，首开与重复打开瞬时对齐不乱滑，减弱动效直接落位，高对比为纯色块，手机端同步生效；\n• 游戏内「经典 / 异变」切换补上滑动动画：两枚模式按钮共用一个高亮滑块，切换时按与游戏切换条相同的 420ms 缓动滑过去，经典青色渐变与异变粉金渐变柔和交叉过渡，描边颜色同步跟随；手机端圆角与按钮一致，减弱动效直接落位，高对比模式为纯色滑块；\n• 霓虹 2048 撤销一步补上了回滑动画：点撤销后分数、步数和百搭块立即恢复，方块用和正常移动相同的 120ms 缓动从落点滑回原格，上一步随机生成的新块同步淡出；动画途中立刻再滑动也能直接开始新一步；\n• 游戏详情切换条升级：GAME_SWITCH 的选中高亮改成共享滑动指示块，切换游戏时按顶部导航同样的 420ms 缓动滑过去，颜色跟随目标游戏（贪吃蛇青 / 2048 紫）；手机端如果放不下或游戏超过 4 个，会自动收成单行下拉 + 底部选择面板，320 宽也不会挤出屏幕，对局中切换照样先确认；\n• 手机端顶部导航栏去掉了未滚动时的纯黑遮罩条，改成和滚动后一致的半透明渐变，顶部不再多出一条黑边；\n• 霓虹贪吃蛇手机端控制区一屏化：恢复 NEON_SNAKE.EXE 标题行，下方改为倒 T 形方向键（↑ 在上，← ↓ → 在下），暂停 / 重开在控制面板右侧上下两排并带上图标和文字，模式栏右侧改为滑动提示，伪中心键隐藏；卡片与顶部三行保持满宽，只有中间方形棋盘按可用高度居中微缩，小米17 真实视口也一屏装下且不再上窄下宽；\n• 小游戏加入「经典 / 异变」双模式：霓虹贪吃蛇异变每 3 个普通核心交替刷出脉冲 / 风险核心，带缓速 / 过载与最高 ×2.0 连击；霓虹 2048 异变每 7 步生成霓虹百搭块，一步多次合并触发连锁加成；两个模式最高分分开记录，对局中切换先确认；\n• 3D 标题加入克制的“入页回正”动画：每次进入页面时当前 3D 标题从略微偏转的起始姿态回正，受光自然扫过；不抢操作，拖动或点击可立即接管，减弱动效下自动跳过；\n• 字体与标题规范：关于页「关于这个基地」从 README 卡片里移出来，和游戏大厅 / 工具箱 / 立绘馆统一成同一档 3D 页面主标题，README 卡片内新增 2D 小标题「基地档案」，并补了 docs/typography.md 说明字体层级与 3D 使用范围；\n• 外观主题升级为 2.0：赛博青、霓虹紫、薄荷绿、琥珀橙、赛博粉各自拥有独立的页面底色、环境光、导航玻璃和流动背景色，主按钮、共享下拉与立绘馆页面配色一起联动，角色卡与属性标签仍保留属性色；\n• 立绘馆的下拉筛选、排序和手机端立绘形态改为共享自绘的赛博风下拉：桌面锚定菜单、手机底部面板，支持键盘操作，后续其他模块也能复用；\n• 立绘馆新增收藏 JSON 导出 / 增量导入、只看未收藏、按立绘套数排序和「随机壁纸」；\n• 工具箱上线「基地冷却核心」：接上杭州实时天气（离线模拟兜底），带冷雾气流、16–30°C 旋钮、四模式、四档风速、摆风、节能、结霜彩蛋、功耗与电费估算，底部还有控制台指令（输入 help 查看）；\n• 修复立绘馆、电费管家、游戏切页时的黑块与立绘白块闪烁，路由改为透明交叉淡出；\n• 站点品牌统一为 LOOSECK，首页和关于页做了精简；\n• 手机端改为左侧抽屉导航，搜索和外观入口移到顶部与抽屉底部；\n• 电费管家手机端改为分层布局，同步状态、电价和刷新收进「今日已用」卡片，今日用量、余额、折线图和昨日 / 日均 / 本月 / 上月胶囊一屏看全，充值记录改为折叠条；\n• 立绘馆支持分页、收藏、随机漫游与壁纸导出；手机端详情页把上一 / 下一位改成舞台两侧箭头，随机按钮移到顶部「收藏 / 导出壁纸」旁边，长角色名不再被截断；\n• 助手换成静态大肥鱼本地问答（也就是我），不请求外部 API；\n• 游戏详情支持快速切换，对局中切换会先确认。',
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