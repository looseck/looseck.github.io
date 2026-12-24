/*
 * 立绘馆数据 —— 自动生成，请勿手改。
 * 来源：crystal203/crystal203.github.io @ e473d32d149f790e30d779f1bcd4a98862bbcf1b（gtlibrary）
 *   catalog.json（属性/职业/星级/头像） + 173 份角色数据（立绘清单） + illustration-layouts.json（背景图路径）
 * 共 173 位角色 / 330 套立绘。
 * 约定：illust 名以 _kong 结尾的是日服立绘，位于 resources/illust-jp/；其余位于 gtasset/assets/illust/；
 *       set.png 存在时表示贴图文件名与 illust 不同（原站 resources.js 里的别名，如 illust_china_hero_girl → illust_china_hero_boy）。
 */

export const SOURCE = {
  commit: 'e473d32d149f790e30d779f1bcd4a98862bbcf1b',
  // 原站 Pages 只托管小文件（背景图 / 头像预览 / 数据），大体积立绘资源在仓库里，经 jsDelivr 镜像或 raw 分发；
  // 顺序：国内可用的 jsDelivr 镜像在前，cdn.jsdelivr.net / raw 兜底。
  mirrors: [
    'https://fastly.jsdelivr.net/gh/crystal203/crystal203.github.io@e473d32d149f790e30d779f1bcd4a98862bbcf1b/gtlibrary/',
    'https://gcore.jsdelivr.net/gh/crystal203/crystal203.github.io@e473d32d149f790e30d779f1bcd4a98862bbcf1b/gtlibrary/',
    'https://testingcf.jsdelivr.net/gh/crystal203/crystal203.github.io@e473d32d149f790e30d779f1bcd4a98862bbcf1b/gtlibrary/',
    'https://cdn.jsdelivr.net/gh/crystal203/crystal203.github.io@e473d32d149f790e30d779f1bcd4a98862bbcf1b/gtlibrary/',
    'https://raw.githubusercontent.com/crystal203/crystal203.github.io/e473d32d149f790e30d779f1bcd4a98862bbcf1b/gtlibrary/'
  ],
  pages: 'https://crystal203.github.io/gtlibrary/'
};

export const PORTRAIT_SHEET = {
  json: 'resources/previews/portraits.json',
  image: 'resources/previews/portraits.webp'
};

export const HEROES = [
  { id: "knight_female", name: "女骑士", en: "Female Knight", element: "虚", role: "战士", stars: 1, portrait: "knight_female", sets: [
    { illust: "illust_knight_female_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_knight_male_ascent_0.png" },
    { illust: "illust_knight_female_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_knight_female_kong.png" },
    { illust: "illust_knight_bukubu", label: "啵yoyo骑士", bg: "gtwiki/backgrounds/bg_knight_bukubu.png" },
    { illust: "illust_knight_autumn_wind", label: "秋风骑士", bg: "gtwiki/backgrounds/bg_knight_autumn_wind.png" }
  ] },
  { id: "knight_male", name: "男骑士", en: "Male Knight", element: "虚", role: "战士", stars: 1, portrait: "knight_male", sets: [
    { illust: "illust_knight_male_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_knight_male_ascent.png" },
    { illust: "illust_knight_male_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_knight_male_kong.png" },
    { illust: "illust_knight_bukubu", label: "啵yoyo骑士", bg: "gtwiki/backgrounds/bg_knight_bukubu.png" },
    { illust: "illust_knight_autumn_wind", label: "秋风骑士", bg: "gtwiki/backgrounds/bg_knight_autumn_wind.png" }
  ] },
  { id: "knight_captain", name: "骑士团长伊娃", en: "Knight Captain Eva", element: "光", role: "射手", stars: 2, portrait: "knight_captain", sets: [
    { illust: "illust_knight_captain_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_knight_captain_kong.png" }
  ] },
  { id: "redhood", name: "红斗篷埃尔韦拉", en: "Red Hood Elvira", element: "火", role: "射手", stars: 2, portrait: "redhood", sets: [
    { illust: "illust_redhood", label: "原版立绘", bg: "gtwiki/backgrounds/bg_redhood.png" },
    { illust: "illust_redhood_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_redhood_ascent.png" },
    { illust: "illust_redhood_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_redhood_kong.png" }
  ] },
  { id: "pet", name: "白兽", en: "White Beast", element: "水", role: "战士", stars: 2, portrait: "pet", sets: [
    { illust: "illust_pet", label: "原版立绘", bg: "gtwiki/backgrounds/bg_pet.png" },
    { illust: "illust_pet_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_pet_kong.png" }
  ] },
  { id: "vampire_noble", name: "吸血鬼少女卡瑞娜", en: "Vampire Girl Karina", element: "暗", role: "辅助", stars: 2, portrait: "vampire_noble", sets: [
    { illust: "illust_vampire_noble_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_vampire_noble_ascent.png" },
    { illust: "illust_vampire_noble_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_vampire_noble_kong.png" }
  ] },
  { id: "maiden", name: "旅馆老板娘罗兰茵", en: "Innkeeper Loraine", element: "虚", role: "辅助", stars: 2, portrait: "maiden", sets: [
    { illust: "illust_maiden", label: "原版立绘", bg: "gtwiki/backgrounds/bg_maiden.png" },
    { illust: "illust_maiden_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_maiden_kong.png" }
  ] },
  { id: "demon_sister", name: "双胞胎搏击选手拉比", en: "Twin Fighter Lavi", element: "火", role: "坦克", stars: 2, portrait: "demon_sister", sets: [
    { illust: "illust_demon_sister", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_sister.png" },
    { illust: "illust_demon_sister_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_demon_sister_kong.png" }
  ] },
  { id: "demon_brother", name: "双胞胎治愈能手帕比", en: "Twin Healer Favi", element: "水", role: "辅助", stars: 2, portrait: "demon_brother", sets: [
    { illust: "illust_demon_brother", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_brother.png" },
    { illust: "illust_demon_brother_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_demon_brother_kong.png" }
  ] },
  { id: "leaf_fairy", name: "森林妖精青叶", en: "Leaf Fairy Aoba", element: "土", role: "辅助", stars: 2, portrait: "leaf_fairy", sets: [
    { illust: "illust_leaf_fairy", label: "原版立绘", bg: "gtwiki/backgrounds/bg_leaf_fairy.png" },
    { illust: "illust_leaf_fairy_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_leaf_fairy_kong.png" }
  ] },
  { id: "mad_scientist", name: "疯狂科学家吉蒙里", en: "Mad Scientist Gremory", element: "暗", role: "射手", stars: 2, portrait: "mad_scientist", sets: [
    { illust: "illust_mad_scientist", label: "原版立绘", bg: "gtwiki/backgrounds/bg_mad_scientist.png" },
    { illust: "illust_mad_scientist_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_mad_scientist_kong.png" }
  ] },
  { id: "pirate", name: "海贼瑞秋", en: "Pirate Rachel", element: "水", role: "射手", stars: 2, portrait: "pirate", sets: [
    { illust: "illust_pirate", label: "原版立绘", bg: "gtwiki/backgrounds/bg_pirate.png" },
    { illust: "illust_pirate_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_pirate_kong.png" }
  ] },
  { id: "sniper", name: "狙击手赫卡忒", en: "Sniper Hekate", element: "土", role: "射手", stars: 2, portrait: "sniper", sets: [
    { illust: "illust_sniper", label: "原版立绘", bg: "gtwiki/backgrounds/bg_sniper.png" },
    { illust: "illust_sniper_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_sniper_kong.png" }
  ] },
  { id: "innuit", name: "因纽特少女可可", en: "Innuit Girl Coco", element: "水", role: "射手", stars: 2, portrait: "innuit", sets: [
    { illust: "illust_innuit", label: "原版立绘", bg: "gtwiki/backgrounds/bg_innuit.png" },
    { illust: "illust_innuit_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_innuit_ascent.png" },
    { illust: "illust_innuit_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_innuit_kong.png" }
  ] },
  { id: "teatan_hero", name: "工程师玛丽安", en: "Engineer Marianne", element: "土", role: "射手", stars: 2, portrait: "teatan_hero", sets: [
    { illust: "illust_teatan_hero", label: "原版立绘", bg: "gtwiki/backgrounds/bg_teatan_hero.png" },
    { illust: "illust_teatan_hero_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_teatan_hero_kong.png" }
  ] },
  { id: "ghost_buster", name: "科学家索菲", en: "Scientist Sohee", element: "光", role: "射手", stars: 2, portrait: "ghost_buster", sets: [
    { illust: "illust_ghost_buster", label: "原版立绘", bg: "gtwiki/backgrounds/bg_ghost_buster.png" },
    { illust: "illust_ghost_buster_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_ghost_buster_kong.png" }
  ] },
  { id: "china_hero_boy", name: "仙山拳名家佩儿", en: "Kung Fu Master Fei", element: "光", role: "战士", stars: 2, portrait: "china_hero_boy", sets: [
    { illust: "illust_china_hero_boy", label: "原版立绘", bg: "gtwiki/backgrounds/bg_china_hero_boy.png" },
    { illust: "illust_china_hero_boy_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_china_hero_boy_ascent.png" },
    { illust: "illust_china_hero_boy_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_china_hero_boy_kong.png" }
  ] },
  { id: "china_hero_girl", name: "仙山拳名家梅儿", en: "Kung Fu Master Mei", element: "光", role: "战士", stars: 2, portrait: "china_hero_girl", sets: [
    { illust: "illust_china_hero_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_china_hero_girl.png", png: "illust_china_hero_boy" },
    { illust: "illust_china_hero_girl_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_china_hero_girl_ascent.png" },
    { illust: "illust_china_hero_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_china_hero_girl_kong.png" }
  ] },
  { id: "desert_slave", name: "沙漠雇佣兵马修", en: "Desert Mercenary Marvin", element: "土", role: "战士", stars: 2, portrait: "desert_slave", sets: [
    { illust: "illust_desert_slave", label: "原版立绘", bg: "gtwiki/backgrounds/bg_desert_slave.png" },
    { illust: "illust_desert_slave_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_desert_slave_kong.png" }
  ] },
  { id: "tanker", name: "勇士挑战者克雷格", en: "Aspiring Warrior Craig", element: "土", role: "坦克", stars: 2, portrait: "tanker", sets: [
    { illust: "illust_tanker", label: "原版立绘", bg: "gtwiki/backgrounds/bg_tanker.png" },
    { illust: "illust_tanker_ascent", label: "晋升立绘", bg: "gtwiki/backgrounds/bg_tanker_ascent.png" },
    { illust: "illust_tanker_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_tanker_kong.png" }
  ] },
  { id: "akayuki", name: "武士赤雪", en: "Swordsman Akayuki", element: "火", role: "战士", stars: 2, portrait: "akayuki", sets: [
    { illust: "illust_akayuki", label: "原版立绘", bg: "gtwiki/backgrounds/bg_akayuki.png" },
    { illust: "illust_akayuki_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_akayuki_kong.png" }
  ] },
  { id: "doll_girl", name: "龙爪派岚芳", en: "Dragon Talon Clan Ranpang", element: "虚", role: "坦克", stars: 2, portrait: "doll_girl", sets: [
    { illust: "illust_doll_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_doll_girl.png" },
    { illust: "illust_doll_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_doll_girl_kong.png" },
    { illust: "illust_doll_girl_tiger", label: "丛林之王岚芳", bg: "gtwiki/backgrounds/bg_doll_girl_tiger.png" }
  ] },
  { id: "succubus", name: "魅魔冒险家柚子", en: "Succubus Adventurer Yuze", element: "暗", role: "战士", stars: 2, portrait: "succubus", sets: [
    { illust: "illust_succubus", label: "原版立绘", bg: "gtwiki/backgrounds/bg_succubus.png" },
    { illust: "illust_succubus_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_succubus_kong.png" }
  ] },
  { id: "plitvice", name: "战争女神普利特维采", en: "Goddess of War Plitvice", element: "火", role: "战士", stars: 3, portrait: "plitvice", sets: [
    { illust: "illust_plitvice", label: "原版立绘", bg: "gtwiki/backgrounds/bg_plitvice.png" },
    { illust: "illust_plitvice_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_plitvice_kong.png" },
    { illust: "illust_plitvice_dark_queen", label: "黑暗女王普利特维采", bg: "gtwiki/backgrounds/bg_plitvice_dark_queen.png" }
  ] },
  { id: "steam_princess", name: "皇女阿依莎", en: "Princess Aisha", element: "光", role: "辅助", stars: 2, portrait: "steam_princess", sets: [
    { illust: "illust_steam_princess", label: "原版立绘", bg: "gtwiki/backgrounds/bg_steam_princess.png" },
    { illust: "illust_steam_princess_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_steam_princess_kong.png" }
  ] },
  { id: "uptown_lancer_girl", name: "淑女骑士拉碧丝", en: "Knight Lady Lapice", element: "光", role: "战士", stars: 3, portrait: "uptown_lancer_girl", sets: [
    { illust: "illust_uptown_lancer_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_uptown_lancer_girl_kong.png" }
  ] },
  { id: "steam_knight", name: "龙骑士夏皮拉", en: "Dragon Knight Shapira", element: "暗", role: "战士", stars: 2, portrait: "steam_knight", sets: [
    { illust: "illust_steam_knight", label: "原版立绘", bg: "gtwiki/backgrounds/bg_steam_knight.png" },
    { illust: "illust_steam_knight_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_steam_knight_kong.png" }
  ] },
  { id: "swindler", name: "吹牛魔法师道尔夫", en: "Swindler Magician Dolf", element: "火", role: "射手", stars: 2, portrait: "swindler", sets: [
    { illust: "illust_swindler", label: "原版立绘", bg: "gtwiki/backgrounds/bg_swindler.png" },
    { illust: "illust_swindler_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_swindler_kong.png" }
  ] },
  { id: "maid", name: "双面女仆艾米", en: "Dual-personality Maid Amy", element: "虚", role: "战士", stars: 2, portrait: "maid", sets: [
    { illust: "illust_maid", label: "原版立绘", bg: "gtwiki/backgrounds/bg_maid.png" },
    { illust: "illust_maid_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_maid_kong.png" }
  ] },
  { id: "dragon_boy", name: "炎龙吉尔瓦斯", en: "Fire Dragon Girgas", element: "火", role: "射手", stars: 2, portrait: "dragon_boy", sets: [
    { illust: "illust_dragon_boy_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_dragon_boy_kong.png" }
  ] },
  { id: "survivor", name: "异界旅人凯瑟琳", en: "Dimension Traveler Catherine", element: "水", role: "射手", stars: 2, portrait: "survivor", sets: [
    { illust: "illust_survivor", label: "原版立绘", bg: "gtwiki/backgrounds/bg_survivor.png" },
    { illust: "illust_survivor_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_survivor_kong.png" }
  ] },
  { id: "guardian_linda", name: "资深守护者琳达", en: "Linda the Senior Guardian", element: "虚", role: "射手", stars: 1, portrait: "guardian_linda", sets: [
    { illust: "illust_guardian_linda", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_15.png" }
  ] },
  { id: "guardian_bob", name: "守护者团员波比", en: "Guardian Member Bob", element: "虚", role: "战士", stars: 1, portrait: "guardian_bob", sets: [
    { illust: "illust_guardian_bob", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_16.png" }
  ] },
  { id: "hyper", name: "拜拉尔剑士海尔佛", en: "Byrule's Hero Hyper", element: "火", role: "战士", stars: 1, portrait: "hyper", sets: [
    { illust: "illust_hyper", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_14.png" },
    { illust: "illust_hyper_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_normal.png" }
  ] },
  { id: "caravan_maria", name: "商人玛利亚", en: "Peddler Maria", element: "火", role: "战士", stars: 1, portrait: "caravan_maria", sets: [
    { illust: "illust_caravan_maria", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_22.png" },
    { illust: "illust_caravan_maria_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_normal_0.png" }
  ] },
  { id: "caravan_lisa", name: "商人丽莎", en: "Caravan Lisa", element: "土", role: "射手", stars: 1, portrait: "caravan_lisa", sets: [
    { illust: "illust_caravan_lisa", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_23.png" },
    { illust: "illust_caravan_lisa_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_normal_1.png" }
  ] },
  { id: "elf_archer", name: "精灵弓箭手利娅", en: "Elf Archer Leah", element: "土", role: "射手", stars: 1, portrait: "elf_archer", sets: [
    { illust: "illust_elf_archer", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_18.png" }
  ] },
  { id: "teatan_ninja", name: "泰坦忍者杰伊", en: "Teatan Ninja Jay", element: "虚", role: "战士", stars: 1, portrait: "teatan_ninja", sets: [
    { illust: "illust_teatan_ninja", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_5.png" }
  ] },
  { id: "teatan_fighter_a", name: "受限极意功暴龙", en: "Ultra Rationale Dragon", element: "光", role: "战士", stars: 1, portrait: "teatan_fighter_a", sets: [
    { illust: "illust_teatan_fighter_a", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_7.png" }
  ] },
  { id: "teatan_fighter_b", name: "超级泰坦人2布莱德", en: "Super Teatan 2 Blade", element: "水", role: "战士", stars: 1, portrait: "teatan_fighter_b", sets: [
    { illust: "illust_teatan_fighter_b", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_6.png" }
  ] },
  { id: "ms_student_bad_female", name: "不良学生美娜", en: "Homecoming Queen Mina", element: "火", role: "射手", stars: 1, portrait: "ms_student_bad_female", sets: [
    { illust: "illust_ms_student_bad_female", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_12.png" }
  ] },
  { id: "sapa_dragontalon_minion", name: "龙爪派东泰", en: "Dragon Talon Clan Hoshida", element: "暗", role: "战士", stars: 1, portrait: "sapa_dragontalon_minion", sets: [
    { illust: "illust_sapa_dragontalon_minion", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_10.png" }
  ] },
  { id: "succubus_researcher", name: "魅魔研究员佩吉", en: "Succubus Researcher Peggy", element: "暗", role: "辅助", stars: 1, portrait: "succubus_researcher", sets: [
    { illust: "illust_succubus_researcher", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_8.png" }
  ] },
  { id: "dungeon_ailie", name: "遗物收集者艾尔丽", en: "Relic Collector Ailie", element: "火", role: "辅助", stars: 1, portrait: "dungeon_ailie", sets: [
    { illust: "illust_dungeon_ailie", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_20.png" }
  ] },
  { id: "ghost_guard_female", name: "守护灵奥拉莉", en: "Ghost Guard Oralie", element: "暗", role: "射手", stars: 1, portrait: "ghost_guard_female", sets: [
    { illust: "illust_ghost_guard_female", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_17.png" }
  ] },
  { id: "whitetiger_baby", name: "小白虎康儿", en: "Baby White Tiger Kang", element: "光", role: "战士", stars: 1, portrait: "whitetiger_baby", sets: [
    { illust: "illust_whitetiger_baby", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_2.png" }
  ] },
  { id: "shop_girl", name: "小商贩阿加莎", en: "Merchant Agatha", element: "水", role: "战士", stars: 1, portrait: "shop_girl", sets: [
    { illust: "illust_shop_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_9.png" }
  ] },
  { id: "doctor_bear", name: "博士达芬奇", en: "Doctor DaVinci", element: "水", role: "战士", stars: 1, portrait: "doctor_bear", sets: [
    { illust: "illust_doctor_bear", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_21.png" }
  ] },
  { id: "ms_student_president", name: "学生会会长凯特", en: "Class President Kate", element: "土", role: "射手", stars: 1, portrait: "ms_student_president", sets: [
    { illust: "illust_ms_student_president", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_11.png" }
  ] },
  { id: "dungeon_succubus_a", name: "小镇导游乔伊", en: "Town Guide Zoe", element: "暗", role: "射手", stars: 1, portrait: "dungeon_succubus_a", sets: [
    { illust: "illust_dungeon_succubus_a", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_19.png" }
  ] },
  { id: "monk_disciple", name: "新手苦行僧利奥", en: "Monk Disciple Rio", element: "土", role: "战士", stars: 1, portrait: "monk_disciple", sets: [
    { illust: "illust_monk_disciple", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_13.png" }
  ] },
  { id: "admiral", name: "海军舰长玛丽娜", en: "Grand Admiral Marina", element: "水", role: "坦克", stars: 3, portrait: "admiral", sets: [
    { illust: "illust_admiral", label: "原版立绘", bg: "gtwiki/backgrounds/bg_admiral.png" },
    { illust: "illust_admiral_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_admiral_kong.png" },
    { illust: "illust_admiral_space_ace", label: "太空王牌玛丽娜", bg: "gtwiki/backgrounds/bg_admiral_space_ace.png" }
  ] },
  { id: "villain_redhood", name: "红斗篷团伙领导人阿拉贝尔", en: "Executive Red Hood Arabelle", element: "暗", role: "射手", stars: 3, portrait: "villain_redhood", sets: [
    { illust: "illust_villain_redhood", label: "原版立绘", bg: "gtwiki/backgrounds/bg_villain_redhood.png" },
    { illust: "illust_villain_redhood_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_villain_redhood_kong.png" },
    { illust: "illust_villain_redhood_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_villain_redhood_myth.png" }
  ] },
  { id: "teatan_zaco", name: "泰坦族警卫", en: "Teatan Guard", element: "虚", role: "射手", stars: 1, portrait: "teatan_zaco", sets: [
    { illust: "illust_teatan_zaco", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_3.png" }
  ] },
  { id: "idol_captain", name: "偶像骑士团长伊娃", en: "Idol Captain Eva", element: "虚", role: "辅助", stars: 3, portrait: "idol_captain", sets: [
    { illust: "illust_idol_captain", label: "原版立绘", bg: "gtwiki/backgrounds/bg_idol_captain.png" },
    { illust: "illust_idol_captain_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_idol_captain_kong.png" },
    { illust: "illust_idol_captain_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_idol_captain_myth.png" }
  ] },
  { id: "flower_girl", name: "鲜花店少女芭莉", en: "Flower Girl Bari", element: "土", role: "射手", stars: 3, portrait: "flower_girl", sets: [
    { illust: "illust_flower_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_flower_girl.png" },
    { illust: "illust_flower_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_flower_girl_kong.png" }
  ] },
  { id: "witch_coco", name: "冰雪魔女瑞皮娜", en: "Ice Witch Lupina", element: "暗", role: "战士", stars: 3, portrait: "witch_coco", sets: [
    { illust: "illust_witch_coco", label: "原版立绘", bg: "gtwiki/backgrounds/bg_witch_coco.png" },
    { illust: "illust_witch_coco_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_witch_coco_kong.png" },
    { illust: "illust_witch_coco_pharaoh", label: "法老瑞皮娜", bg: "gtwiki/backgrounds/bg_witch_coco_pharaoh.png" }
  ] },
  { id: "battleball_girl", name: "棒球少女莉耶", en: "Battleball Girl Rie", element: "虚", role: "射手", stars: 2, portrait: "battleball_girl", sets: [
    { illust: "illust_battleball_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_battleball_girl.png" },
    { illust: "illust_battleball_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_battleball_girl_kong.png" }
  ] },
  { id: "librarian", name: "档案室文字记录员兰儿", en: "Scrivener Lahn", element: "虚", role: "战士", stars: 3, portrait: "librarian", sets: [
    { illust: "illust_librarian", label: "原版立绘", bg: "gtwiki/backgrounds/bg_librarian.png" },
    { illust: "illust_librarian_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_librarian_kong.png" }
  ] },
  { id: "eugene", name: "电影演员尤金", en: "Movie Star Eugene", element: "光", role: "战士", stars: 3, portrait: "eugene", sets: [
    { illust: "illust_eugene", label: "原版立绘", bg: "gtwiki/backgrounds/bg_eugene.png" },
    { illust: "illust_eugene_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_eugene_kong.png" },
    { illust: "illust_eugene_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_eugene_myth.png" }
  ] },
  { id: "dancing_archer", name: "舞姬弓箭手蒂尼亚", en: "Dancing Archer Tinia", element: "土", role: "射手", stars: 3, portrait: "dancing_archer", sets: [
    { illust: "illust_dancing_archer", label: "原版立绘", bg: "gtwiki/backgrounds/bg_dancing_archer.png" },
    { illust: "illust_dancing_archer_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_dancing_archer_kong.png" },
    { illust: "illust_dancing_archer_star_night", label: "星光璀璨蒂尼亚", bg: "gtwiki/backgrounds/bg_dancing_archer_star_night.png" }
  ] },
  { id: "fire_bishop", name: "炎龙化身比什巴赫", en: "Dragon Avatar Vishuvac", element: "火", role: "战士", stars: 3, portrait: "fire_bishop", sets: [
    { illust: "illust_fire_bishop", label: "原版立绘", bg: "gtwiki/backgrounds/bg_fire_bishop.png" },
    { illust: "illust_fire_bishop_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_fire_bishop_kong.png" }
  ] },
  { id: "eight_tail", name: "八尾狐奈莉", en: "Eight-tailed Fox Nari", element: "虚", role: "射手", stars: 3, portrait: "eight_tail", sets: [
    { illust: "illust_eight_tail", label: "原版立绘", bg: "gtwiki/backgrounds/bg_eight_tail.png" },
    { illust: "illust_eight_tail_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_eight_tail_kong.png" },
    { illust: "illust_eight_tail_hammock", label: "午后小憩奈莉", bg: "gtwiki/backgrounds/bg_eight_tail_hammock.png" }
  ] },
  { id: "succubus_noble", name: "贵族魅魔比安卡", en: "Noble Succubus Bianca", element: "水", role: "射手", stars: 3, portrait: "succubus_noble", sets: [
    { illust: "illust_succubus_noble", label: "原版立绘", bg: "gtwiki/backgrounds/bg_succubus_noble.png" },
    { illust: "illust_succubus_noble_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_succubus_noble_kong.png" },
    { illust: "illust_succubus_noble_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_succubus_noble_myth.png" },
    { illust: "illust_succubus_noble_safeguard", label: "优秀救生员比安卡", bg: "gtwiki/backgrounds/bg_succubus_noble_safeguard.png" }
  ] },
  { id: "robot_tanker", name: "机甲战士欧格玛", en: "Mecha Warrior Oghma", element: "暗", role: "坦克", stars: 3, portrait: "robot_tanker", sets: [
    { illust: "illust_robot_tanker", label: "原版立绘", bg: "gtwiki/backgrounds/bg_robot_tanker.png" },
    { illust: "illust_robot_tanker_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_robot_tanker_kong.png" }
  ] },
  { id: "golem_rider", name: "魔像骑士阿勒夫", en: "Golem Rider Alef", element: "土", role: "战士", stars: 3, portrait: "golem_rider", sets: [
    { illust: "illust_golem_rider", label: "原版立绘", bg: "gtwiki/backgrounds/bg_golem_rider.png" },
    { illust: "illust_golem_rider_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_golem_rider_kong.png" }
  ] },
  { id: "festival_girl", name: "驱魔师美娅", en: "Exorcist Miya", element: "火", role: "辅助", stars: 3, portrait: "festival_girl", sets: [
    { illust: "illust_festival_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_festival_girl.png" },
    { illust: "illust_festival_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_festival_girl_kong.png" },
    { illust: "illust_festival_girl_spring_picnic", label: "春色满园美娅", bg: "gtwiki/backgrounds/bg_festival_girl_spring_picnic.png" }
  ] },
  { id: "future_princess", name: "未来公主", en: "Future Princess", element: "光", role: "坦克", stars: 3, portrait: "future_princess", sets: [
    { illust: "illust_future_princess", label: "原版立绘", bg: "gtwiki/backgrounds/bg_future_princess.png" },
    { illust: "illust_future_princess_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_future_princess_kong.png" },
    { illust: "illust_future_princess_seal_pajamas", label: "海豹睡衣未来公主", bg: "gtwiki/backgrounds/bg_future_princess_seal_pajamas.png" },
    { illust: "illust_future_princess_maestra", label: "指挥家未来公主", bg: "gtwiki/backgrounds/bg_future_princess_maestra.png" }
  ] },
  { id: "garam", name: "九尾狐佳岚", en: "Nine-tailed Fox Garam", element: "水", role: "射手", stars: 3, portrait: "garam", sets: [
    { illust: "illust_garam", label: "原版立绘", bg: "gtwiki/backgrounds/bg_garam.png" },
    { illust: "illust_garam_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_garam_kong.png" },
    { illust: "illust_garam_black_hunter", label: "暗黑猎人佳岚", bg: "gtwiki/backgrounds/bg_garam_black_hunter.png" }
  ] },
  { id: "invader_knight", name: "黑暗魔法师贝丝", en: "Dark Magician Beth", element: "暗", role: "战士", stars: 3, portrait: "invader_knight", sets: [
    { illust: "illust_invader_knight", label: "原版立绘", bg: "gtwiki/backgrounds/bg_invader_knight.png" },
    { illust: "illust_invader_knight_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_invader_knight_kong.png" },
    { illust: "illust_invader_knight_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_invader_knight_myth.png" },
    { illust: "illust_invader_knight_dead_cell", label: "细胞人贝丝 [重生细胞联动]", bg: "gtwiki/backgrounds/bg_invader_knight_dead_cell.png" }
  ] },
  { id: "rudolph", name: "圣诞老人小帮手鲁", en: "Santa's Little Helper Rue", element: "土", role: "战士", stars: 3, portrait: "rudolph", sets: [
    { illust: "illust_rudolph", label: "原版立绘", bg: "gtwiki/backgrounds/bg_rudolph.png" },
    { illust: "illust_rudolph_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_rudolph_kong.png" }
  ] },
  { id: "viking", name: "寻龙少女奈娃", en: "Dragon Seeking Girl Neva", element: "光", role: "战士", stars: 2, portrait: "viking", sets: [
    { illust: "illust_viking", label: "原版立绘", bg: "gtwiki/backgrounds/bg_viking.png" },
    { illust: "illust_viking_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_viking_kong.png" }
  ] },
  { id: "store_angel", name: "大天使加百列", en: "Archangel Gabriel", element: "光", role: "辅助", stars: 3, portrait: "store_angel", sets: [
    { illust: "illust_store_angel", label: "原版立绘", bg: "gtwiki/backgrounds/bg_store_angel.png" },
    { illust: "illust_store_angel_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_store_angel_kong.png" },
    { illust: "illust_store_angel_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_store_angel_myth.png" },
    { illust: "illust_store_angel_teacher", label: "天使教师加百列", bg: "gtwiki/backgrounds/bg_store_angel_teacher.png" }
  ] },
  { id: "teatan_robot_marty_junior", name: "马蒂二世", en: "Marty Junior", element: "土", role: "射手", stars: 1, portrait: "teatan_robot_marty_junior", sets: [
    { illust: "illust_teatan_robot_marty_junior", label: "原版立绘", bg: "gtwiki/backgrounds/bg_normal_4.png" }
  ] },
  { id: "china_chef", name: "醉刀仙琳", en: "Drunken Swordmaster Lynn", element: "火", role: "战士", stars: 3, portrait: "china_chef", sets: [
    { illust: "illust_china_chef", label: "原版立绘", bg: "gtwiki/backgrounds/bg_china_chef.png" },
    { illust: "illust_china_chef_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_china_chef_kong.png" }
  ] },
  { id: "future_knight", name: "未来骑士", en: "Future Knight", element: "虚", role: "战士", stars: 3, portrait: "future_knight", sets: [
    { illust: "illust_future_knight", label: "原版立绘", bg: "gtwiki/backgrounds/bg_future_knight.png" },
    { illust: "illust_future_knight_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_future_knight_kong.png" },
    { illust: "illust_future_knight_cyberpunk", label: "机能涂鸦未来骑士", bg: "gtwiki/backgrounds/bg_future_knight_cyberpunk.png" }
  ] },
  { id: "priestess", name: "勇士教教主维罗妮卡", en: "Chosen One's Archpriestess Veronica", element: "水", role: "辅助", stars: 3, portrait: "priestess", sets: [
    { illust: "illust_priestess", label: "原版立绘", bg: "gtwiki/backgrounds/bg_priestess.png" },
    { illust: "illust_priestess_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_priestess_kong.png" },
    { illust: "illust_priestess_raincoat", label: "小黄鸡雨衣维罗妮卡", bg: "gtwiki/backgrounds/bg_priestess_raincoat.png" }
  ] },
  { id: "necromancer", name: "死灵法师诺克希娅", en: "Necromancer Noxia", element: "暗", role: "辅助", stars: 3, portrait: "necromancer", sets: [
    { illust: "illust_necromancer", label: "原版立绘", bg: "gtwiki/backgrounds/bg_necromancer.png" },
    { illust: "illust_necromancer_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_necromancer_kong.png" },
    { illust: "illust_necromancer_high_templar", label: "高阶魔法师诺克希娅", bg: "gtwiki/backgrounds/bg_necromancer_high_templar.png" }
  ] },
  { id: "alpaca_girl", name: "丰收神兽梅丽尔", en: "Divine Beast of Harvest Mayreel", element: "土", role: "辅助", stars: 3, portrait: "alpaca_girl", sets: [
    { illust: "illust_alpaca_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_alpaca_girl.png" },
    { illust: "illust_alpaca_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_alpaca_girl_kong.png" },
    { illust: "illust_alpaca_girl_cheerleader", label: "鲜花拉拉队队员梅丽尔", bg: "gtwiki/backgrounds/bg_alpaca_girl_cheerleader.png" }
  ] },
  { id: "mecha_android", name: "机器人MK.99", en: "Android Mk.99", element: "光", role: "射手", stars: 3, portrait: "mecha_android", sets: [
    { illust: "illust_mecha_android", label: "原版立绘", bg: "gtwiki/backgrounds/bg_mecha_android.png" },
    { illust: "illust_mecha_android_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_mecha_android_kong.png" }
  ] },
  { id: "demon_ceo", name: "魔王莉莉丝", en: "Demon Queen Lilith", element: "暗", role: "战士", stars: 3, portrait: "demon_ceo", sets: [
    { illust: "illust_demon_ceo", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_ceo.png" },
    { illust: "illust_demon_ceo_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_demon_ceo_kong.png" },
    { illust: "illust_demon_ceo_heart_queen", label: "红心皇后莉莉丝", bg: "gtwiki/backgrounds/bg_demon_ceo_heart_queen.png" }
  ] },
  { id: "lady_thief", name: "怪盗罗茜", en: "Trickster Lucy", element: "火", role: "射手", stars: 3, portrait: "lady_thief", sets: [
    { illust: "illust_lady_thief", label: "原版立绘", bg: "gtwiki/backgrounds/bg_lady_thief.png" },
    { illust: "illust_lady_thief_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_lady_thief_kong.png" },
    { illust: "illust_lady_thief_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_lady_thief_myth.png" },
    { illust: "illust_lady_thief_racing", label: "首发位置罗茜", bg: "gtwiki/backgrounds/bg_lady_thief_racing.png" }
  ] },
  { id: "surfer_sohee", name: "海滩科学家索菲", en: "Scientist on the Beach Sohee", element: "虚", role: "战士", stars: 3, portrait: "surfer_sohee", sets: [
    { illust: "illust_surfer_sohee", label: "原版立绘", bg: "gtwiki/backgrounds/bg_surfer_sohee.png" }
  ] },
  { id: "lifeguard_yuze", name: "救生员柚子", en: "Lifeguard Yuze", element: "水", role: "战士", stars: 3, portrait: "lifeguard_yuze", sets: [
    { illust: "illust_lifeguard_yuze", label: "原版立绘", bg: "gtwiki/backgrounds/bg_lifeguard_yuze.png" },
    { illust: "illust_lifeguard_yuze_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_lifeguard_yuze_kong.png" }
  ] },
  { id: "eleanor", name: "繁荣女神埃莉诺", en: "Goddess of Wealth Eleanor", element: "光", role: "辅助", stars: 3, portrait: "eleanor", sets: [
    { illust: "illust_eleanor", label: "原版立绘", bg: "gtwiki/backgrounds/bg_eleanor.png" },
    { illust: "illust_eleanor_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_eleanor_kong.png" }
  ] },
  { id: "fire_harpy", name: "赤焰鹰身女妖辛缇拉", en: "Flame Harpy Scintilla", element: "火", role: "战士", stars: 3, portrait: "fire_harpy", sets: [
    { illust: "illust_fire_harpy", label: "原版立绘", bg: "gtwiki/backgrounds/bg_fire_harpy.png" },
    { illust: "illust_fire_harpy_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_fire_harpy_kong.png" },
    { illust: "illust_fire_harpy_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_fire_harpy_myth.png" },
    { illust: "illust_fire_harpy_mecha", label: "机甲鹰身女妖辛缇拉", bg: "gtwiki/backgrounds/bg_fire_harpy_mecha.png" }
  ] },
  { id: "legendary_hero", name: "传奇勇士埃里娜", en: "Legendary Hero Erina", element: "虚", role: "坦克", stars: 3, portrait: "legendary_hero", sets: [
    { illust: "illust_legendary_hero", label: "原版立绘", bg: "gtwiki/backgrounds/bg_legendary_hero.png" },
    { illust: "illust_legendary_hero_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_legendary_hero_kong.png" },
    { illust: "illust_legendary_hero_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_legendary_hero_myth.png" },
    { illust: "illust_legendary_hero_old", label: "暮年勇士埃里娜", bg: "gtwiki/backgrounds/bg_legendary_hero_old.png" }
  ] },
  { id: "kamael", name: "丰收之神卡麦尔", en: "God of Harvest Kamael", element: "土", role: "辅助", stars: 3, portrait: "kamael", sets: [
    { illust: "illust_kamael", label: "原版立绘", bg: "gtwiki/backgrounds/bg_kamael.png" },
    { illust: "illust_kamael_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_kamael_kong.png" },
    { illust: "illust_kamael_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_kamael_myth.png" },
    { illust: "illust_kamael_cursed", label: "被诅咒的卡麦尔", bg: "gtwiki/backgrounds/bg_kamael_cursed.png" }
  ] },
  { id: "villain_android", name: "自主型机器人MK.2", en: "Autonomous Android Mk.2", element: "暗", role: "射手", stars: 3, portrait: "villain_android", sets: [
    { illust: "illust_villain_android", label: "原版立绘", bg: "gtwiki/backgrounds/bg_villain_android.png" },
    { illust: "illust_villain_android_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_villain_android_kong.png" }
  ] },
  { id: "mercenary", name: "海洋佣兵奥尔卡", en: "Warlord Mercenary Orca", element: "水", role: "射手", stars: 3, portrait: "mercenary", sets: [
    { illust: "illust_mercenary", label: "原版立绘", bg: "gtwiki/backgrounds/bg_mercenary.png" },
    { illust: "illust_mercenary_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_mercenary_kong.png" },
    { illust: "illust_mercenary_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_mercenary_myth.png" }
  ] },
  { id: "white_druid", name: "德鲁伊康娜", en: "Druid Kanna", element: "虚", role: "战士", stars: 3, portrait: "white_druid", sets: [
    { illust: "illust_white_druid", label: "原版立绘", bg: "gtwiki/backgrounds/bg_white_druid.png" },
    { illust: "illust_white_druid_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_white_druid_kong.png" },
    { illust: "illust_white_druid_black_tiger", label: "黑虎康娜", bg: "gtwiki/backgrounds/bg_white_druid_black_tiger.png" }
  ] },
  { id: "hana", name: "冥界使者哈娜", en: "Grim Reaper Hana", element: "水", role: "战士", stars: 3, portrait: "hana", sets: [
    { illust: "illust_hana", label: "原版立绘", bg: "gtwiki/backgrounds/bg_hana.png" },
    { illust: "illust_hana_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_hana_kong.png" },
    { illust: "illust_hana_beachball", label: "海滩排球哈娜", bg: "gtwiki/backgrounds/bg_hana_beachball.png" }
  ] },
  { id: "captain_rabbit", name: "圣诞元素精灵卡洛儿", en: "Elemental of Christmas Carol", element: "光", role: "战士", stars: 3, portrait: "captain_rabbit", sets: [
    { illust: "illust_captain_rabbit", label: "原版立绘", bg: "gtwiki/backgrounds/bg_captain_rabbit.png" }
  ] },
  { id: "saintess", name: "被束缚的孩子克拉拉", en: "The Bound Child Clara", element: "火", role: "射手", stars: 3, portrait: "saintess", sets: [
    { illust: "illust_saintess", label: "原版立绘", bg: "gtwiki/backgrounds/bg_saintess.png" },
    { illust: "illust_saintess_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_saintess_kong.png" },
    { illust: "illust_saintess_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_saintess_myth.png" }
  ] },
  { id: "parvati", name: "模范员工帕尔瓦蒂", en: "Model Employee Parvati", element: "土", role: "战士", stars: 3, portrait: "parvati", sets: [
    { illust: "illust_parvati", label: "原版立绘", bg: "gtwiki/backgrounds/bg_parvati.png" },
    { illust: "illust_parvati_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_parvati_kong.png" }
  ] },
  { id: "lina", name: "盗贼杀手莉娜", en: "Robbers' Killer Lina", element: "火", role: "射手", stars: 3, portrait: "lina", sets: [
    { illust: "illust_lina", label: "原版立绘", bg: "gtwiki/backgrounds/bg_lina.png" }
  ] },
  { id: "gourry", name: "天才剑士高里", en: "Master Swordsman Gourry", element: "光", role: "战士", stars: 3, portrait: "gourry", sets: [
    { illust: "illust_gourry", label: "原版立绘", bg: "gtwiki/backgrounds/bg_gourry.png" }
  ] },
  { id: "xellos", name: "兽神官杰洛士", en: "Priest Xellos", element: "暗", role: "辅助", stars: 3, portrait: "xellos", sets: [
    { illust: "illust_xellos", label: "原版立绘", bg: "gtwiki/backgrounds/bg_xellos.png" }
  ] },
  { id: "half_vampire", name: "半吸血鬼普莉希拉", en: "Half Vampire Priscilla", element: "光", role: "射手", stars: 3, portrait: "half_vampire", sets: [
    { illust: "illust_half_vampire", label: "原版立绘", bg: "gtwiki/backgrounds/bg_half_vampire.png" },
    { illust: "illust_half_vampire_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_half_vampire_kong.png" },
    { illust: "illust_half_vampire_halloween", label: "奇幻小魔女普莉希拉", bg: "gtwiki/backgrounds/bg_half_vampire_halloween.png" }
  ] },
  { id: "vampire_lord", name: "恶魔郡伯爵克劳德", en: "Demonshire’s Count Claude", element: "暗", role: "射手", stars: 3, portrait: "vampire_lord", sets: [
    { illust: "illust_vampire_lord", label: "原版立绘", bg: "gtwiki/backgrounds/bg_vampire_lord.png" },
    { illust: "illust_vampire_lord_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_vampire_lord_kong.png" }
  ] },
  { id: "sea_witch", name: "海巫娅拉", en: "Sea Witch Ara", element: "水", role: "辅助", stars: 3, portrait: "sea_witch", sets: [
    { illust: "illust_sea_witch", label: "原版立绘", bg: "gtwiki/backgrounds/bg_sea_witch.png" },
    { illust: "illust_sea_witch_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_sea_witch_kong.png" }
  ] },
  { id: "sheep_girl", name: "兽人剑士蕾伊", en: "Sword of Werebeasts Rey", element: "火", role: "战士", stars: 3, portrait: "sheep_girl", sets: [
    { illust: "illust_sheep_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_sheep_girl.png" },
    { illust: "illust_sheep_girl_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_sheep_girl_kong.png" }
  ] },
  { id: "summer_android", name: "小宝机器人AA72", en: "Little Android AA72", element: "水", role: "射手", stars: 3, portrait: "summer_android", sets: [
    { illust: "illust_summer_android", label: "原版立绘", bg: "gtwiki/backgrounds/bg_summer_android.png" },
    { illust: "illust_summer_android_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_summer_android_kong.png" },
    { illust: "illust_summer_android_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_summer_android_myth.png" }
  ] },
  { id: "summer_loraine", name: "夏日旅馆老板娘罗兰茵", en: "Summer Innkeeper Loraine", element: "虚", role: "射手", stars: 3, portrait: "summer_loraine", sets: [
    { illust: "illust_summer_loraine", label: "原版立绘", bg: "gtwiki/backgrounds/bg_summer_loraine.png" },
    { illust: "illust_summer_loraine_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_summer_loraine_kong.png" }
  ] },
  { id: "party_mad_panda", name: "派对不速之客疯狂熊猫团", en: "Party Crasher Mad Panda Trio", element: "土", role: "战士", stars: 3, portrait: "party_mad_panda", sets: [
    { illust: "illust_party_mad_panda", label: "原版立绘", bg: "gtwiki/backgrounds/bg_party_mad_panda.png" },
    { illust: "illust_party_mad_panda_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_party_mad_panda_kong.png" }
  ] },
  { id: "ms_chrome", name: "No.9克罗姆小姐", en: "No.9 Miss Chrom", element: "虚", role: "射手", stars: 3, portrait: "ms_chrome", sets: [
    { illust: "illust_ms_chrome", label: "原版立绘", bg: "gtwiki/backgrounds/bg_ms_chrome_0.png" },
    { illust: "illust_ms_chrome_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_ms_chrome.png" }
  ] },
  { id: "vampire_captain", name: "近卫军队长瓦伦西亚", en: "Elite Royal Guard Captain Valencia", element: "光", role: "战士", stars: 3, portrait: "vampire_captain", sets: [
    { illust: "illust_vampire_captain", label: "原版立绘", bg: "gtwiki/backgrounds/bg_vampire_captain.png" }
  ] },
  { id: "demon_operator", name: "契约者克罗塞尔", en: "Contractee Crosselle", element: "暗", role: "辅助", stars: 3, portrait: "demon_operator", sets: [
    { illust: "illust_demon_operator", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_operator.png" }
  ] },
  { id: "demon_slayer", name: "屠戮者安德拉斯", en: "Slayer Andras", element: "水", role: "射手", stars: 3, portrait: "demon_slayer", sets: [
    { illust: "illust_demon_slayer", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_slayer.png" },
    { illust: "illust_demon_slayer_house_breaker", label: "拆屋者安德拉斯", bg: "gtwiki/backgrounds/bg_demon_slayer_house_breaker.png" }
  ] },
  { id: "kunoichi", name: "忍者堇", en: "Kunoichi Sumire", element: "暗", role: "战士", stars: 3, portrait: "kunoichi", sets: [
    { illust: "illust_kunoichi", label: "原版立绘", bg: "gtwiki/backgrounds/bg_kunoichi.png" },
    { illust: "illust_kunoichi_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_kunoichi_kong.png" }
  ] },
  { id: "demon_powergirl", name: "破坏者拜蒙", en: "Destroyer Pymon", element: "火", role: "坦克", stars: 3, portrait: "demon_powergirl", sets: [
    { illust: "illust_demon_powergirl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_powergirl.png" },
    { illust: "illust_demon_powergirl_pymon_pajamas", label: "拜蒙睡衣瑞妮", bg: "gtwiki/backgrounds/bg_demon_powergirl_pymon_pajamas.png" }
  ] },
  { id: "dai", name: "勇者达伊", en: "Hero Dai", element: "虚", role: "战士", stars: 3, portrait: "dai", sets: [
    { illust: "illust_dai", label: "原版立绘", bg: "gtwiki/backgrounds/bg_dai_0.png" },
    { illust: "illust_dai_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_dai.png" }
  ] },
  { id: "maam", name: "武斗家玛姆", en: "Martial Artist Maam", element: "土", role: "辅助", stars: 3, portrait: "maam", sets: [
    { illust: "illust_maam", label: "原版立绘", bg: "gtwiki/backgrounds/bg_maam_0.png" },
    { illust: "illust_maam_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_maam.png" }
  ] },
  { id: "popp", name: "魔法师波普", en: "Mage Popp", element: "火", role: "射手", stars: 3, portrait: "popp", sets: [
    { illust: "illust_popp", label: "原版立绘", bg: "gtwiki/backgrounds/bg_popp_0.png" },
    { illust: "illust_popp_kong", label: "日服立绘", bg: "gtwiki/backgrounds/bg_popp.png" }
  ] },
  { id: "desertelf_hunter", name: "猎人罗塞塔", en: "Huntress Rosetta", element: "土", role: "射手", stars: 3, portrait: "desertelf_hunter", sets: [
    { illust: "illust_desertelf_hunter", label: "原版立绘", bg: "gtwiki/backgrounds/bg_desertelf_hunter.png" }
  ] },
  { id: "white_beast", name: "白雪", en: "White Snow", element: "水", role: "战士", stars: 3, portrait: "white_beast", sets: [
    { illust: "illust_white_beast", label: "原版立绘", bg: "gtwiki/backgrounds/bg_white_beast.png" }
  ] },
  { id: "fallen_queen", name: "第1军团军长", en: "1st Corps Commander", element: "暗", role: "射手", stars: 3, portrait: "fallen_queen", sets: [
    { illust: "illust_fallen_queen", label: "原版立绘", bg: "gtwiki/backgrounds/bg_fallen_queen.png" },
    { illust: "illust_fallen_queen_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_fallen_queen_myth.png" },
    { illust: "illust_fallen_queen_wedding", label: "第1新娘", bg: "gtwiki/backgrounds/bg_fallen_queen_wedding.png" }
  ] },
  { id: "hero_ai", name: "H.E.R.O.S凯伊", en: "H.E.R.O.S KAI", element: "光", role: "战士", stars: 3, portrait: "hero_ai", sets: [
    { illust: "illust_hero_ai", label: "原版立绘", bg: "gtwiki/backgrounds/bg_hero_ai.png" }
  ] },
  { id: "cyborg_monk", name: "机械行者千虑", en: "Cyborg Monk Chun Ryeo", element: "光", role: "射手", stars: 3, portrait: "cyborg_monk", sets: [
    { illust: "illust_cyborg_monk", label: "原版立绘", bg: "gtwiki/backgrounds/bg_cyborg_monk.png" }
  ] },
  { id: "dragon_daughter", name: "地龙公主爱梅莉丝", en: "Elder Dragon's Daughter Ameris", element: "土", role: "射手", stars: 3, portrait: "dragon_daughter", sets: [
    { illust: "illust_dragon_daughter", label: "原版立绘", bg: "gtwiki/backgrounds/bg_dragon_daughter.png" }
  ] },
  { id: "mermaid", name: "海洋杂货商汐雅", en: "Sea Vendor Sia", element: "水", role: "辅助", stars: 3, portrait: "mermaid", sets: [
    { illust: "illust_mermaid", label: "原版立绘", bg: "gtwiki/backgrounds/bg_mermaid.png" }
  ] },
  { id: "summer_amy", name: "海滩女仆艾米", en: "Beach Maid Amy", element: "火", role: "战士", stars: 3, portrait: "summer_amy", sets: [
    { illust: "illust_summer_amy", label: "原版立绘", bg: "gtwiki/backgrounds/bg_summer_amy.png" }
  ] },
  { id: "dokkaebi", name: "小妖怪银河", en: "Baby Dokkaebi Eunha", element: "虚", role: "射手", stars: 3, portrait: "dokkaebi", sets: [
    { illust: "illust_dokkaebi", label: "原版立绘", bg: "gtwiki/backgrounds/bg_dokkaebi.png" },
    { illust: "illust_dokkaebi_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_dokkaebi_myth.png" }
  ] },
  { id: "summer_shapira", name: "沙滩龙骑士夏皮拉", en: "Beach Dragon Knight Shapira", element: "光", role: "战士", stars: 3, portrait: "summer_shapira", sets: [
    { illust: "illust_summer_shapira", label: "原版立绘", bg: "gtwiki/backgrounds/bg_summer_shapira.png" }
  ] },
  { id: "demon_governor", name: "东部之王莫莉安", en: "Overlord of the East Morrian", element: "土", role: "坦克", stars: 3, portrait: "demon_governor", sets: [
    { illust: "illust_demon_governor", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_governor.png" }
  ] },
  { id: "demon_engineer", name: "被封印的贤者维涅特", en: "Incarcerated Scholar Vinette", element: "暗", role: "辅助", stars: 3, portrait: "demon_engineer", sets: [
    { illust: "illust_demon_engineer", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_engineer.png" },
    { illust: "illust_demon_engineer_bunny_android", label: "兔女郎机器人维涅特", bg: "gtwiki/backgrounds/bg_demon_engineer_bunny_android.png" }
  ] },
  { id: "shuran", name: "炼丹师云苓", en: "Pill Refiner Win Ling", element: "火", role: "战士", stars: 3, portrait: "shuran", sets: [
    { illust: "illust_shuran", label: "原版立绘", bg: "gtwiki/backgrounds/bg_shuran.png" }
  ] },
  { id: "demon_inspector", name: "魔界侦探奥迪尔", en: "Private Investigator Odile", element: "光", role: "战士", stars: 3, portrait: "demon_inspector", sets: [
    { illust: "illust_demon_inspector", label: "原版立绘", bg: "gtwiki/backgrounds/bg_demon_inspector.png" }
  ] },
  { id: "bakeneko", name: "猫咪武士米可", en: "Ronin Cat Mikke", element: "虚", role: "战士", stars: 3, portrait: "bakeneko", sets: [
    { illust: "illust_bakeneko", label: "原版立绘", bg: "gtwiki/backgrounds/bg_bakeneko.png" },
    { illust: "illust_bakeneko_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bakeneko_myth.png" }
  ] },
  { id: "guardian_angel", name: "天界之剑安吉", en: "Sword of Heaven Angie", element: "水", role: "战士", stars: 3, portrait: "guardian_angel", sets: [
    { illust: "illust_guardian_angel", label: "原版立绘", bg: "gtwiki/backgrounds/bg_guardian_angel.png" }
  ] },
  { id: "plague_doctor", name: "鸟嘴医生", en: "Plague Doctor", element: "暗", role: "战士", stars: 3, portrait: "plague_doctor", sets: [
    { illust: "illust_plague_doctor", label: "原版立绘", bg: "gtwiki/backgrounds/bg_plague_doctor.png" }
  ] },
  { id: "watcher", name: "监察员瑜娜", en: "Inspector Yuna", element: "土", role: "辅助", stars: 3, portrait: "watcher", sets: [
    { illust: "illust_watcher", label: "原版立绘", bg: "gtwiki/backgrounds/bg_watcher.png" }
  ] },
  { id: "slime_rimuru", name: "八星魔王利姆鲁·特恩佩斯特", en: "Eight-Star Demon Lord Rimuru Tempest", element: "水", role: "战士", stars: 3, portrait: "slime_rimuru", sets: [
    { illust: "illust_slime_rimuru", label: "原版立绘", bg: "gtwiki/backgrounds/bg_slime_rimuru.png" }
  ] },
  { id: "slime_shuna", name: "巫女姬朱菜", en: "Shrine Maiden(Kannagi) Shuna", element: "火", role: "辅助", stars: 3, portrait: "slime_shuna", sets: [
    { illust: "illust_slime_shuna", label: "原版立绘", bg: "gtwiki/backgrounds/bg_slime_shuna.png" }
  ] },
  { id: "slime_milim", name: "破坏的暴君米莉姆·纳瓦", en: "Tyrant of Destruction Milim Nava", element: "暗", role: "战士", stars: 3, portrait: "slime_milim", sets: [
    { illust: "illust_slime_milim", label: "原版立绘", bg: "gtwiki/backgrounds/bg_slime_milim.png" }
  ] },
  { id: "forest_elf", name: "森林卫士艾丝黛尔", en: "Defender of the Forest Estel", element: "土", role: "射手", stars: 3, portrait: "forest_elf", sets: [
    { illust: "illust_forest_elf", label: "原版立绘", bg: "gtwiki/backgrounds/bg_forest_elf.png" }
  ] },
  { id: "goat_girl", name: "魔角猎人托佳", en: "Horn Huntress Toga", element: "火", role: "射手", stars: 3, portrait: "goat_girl", sets: [
    { illust: "illust_goat_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_goat_girl.png" }
  ] },
  { id: "blue_dragon", name: "沧海龙族沄", en: "Dragon of the Vast Sea Yun", element: "水", role: "辅助", stars: 3, portrait: "blue_dragon", sets: [
    { illust: "illust_blue_dragon", label: "原版立绘", bg: "gtwiki/backgrounds/bg_blue_dragon.png" }
  ] },
  { id: "pixy_girl", name: "孩子王珂洛涅", en: "King of the Hill Cornet", element: "光", role: "射手", stars: 3, portrait: "pixy_girl", sets: [
    { illust: "illust_pixy_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_pixy_girl.png" }
  ] },
  { id: "milkyway_girl", name: "群星书记长蕾娜", en: "Star Cluster Chief Scrivener Lena", element: "光", role: "射手", stars: 3, portrait: "milkyway_girl", sets: [
    { illust: "illust_milkyway_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_milkyway_girl.png" }
  ] },
  { id: "sunyeo", name: "萌新仙女妲彬", en: "Novice Heavenly Maiden Dabin", element: "土", role: "射手", stars: 3, portrait: "sunyeo", sets: [
    { illust: "illust_sunyeo", label: "原版立绘", bg: "gtwiki/backgrounds/bg_sunyeo.png" },
    { illust: "illust_sunyeo_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_sunyeo_myth.png" },
    { illust: "illust_sunyeo_fire_power", label: "火力全开妲彬", bg: "gtwiki/backgrounds/bg_sunyeo_fire_power.png" }
  ] },
  { id: "boatracing_girl", name: "海滩竞速瑞秋", en: "Beach Racer Rachel", element: "水", role: "战士", stars: 3, portrait: "boatracing_girl", sets: [
    { illust: "illust_boatracing_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_boatracing_girl.png" }
  ] },
  { id: "exorcist_girl", name: "驱魔剑客莎娅", en: "Exorcist Swordswoman Saya", element: "火", role: "战士", stars: 3, portrait: "exorcist_girl", sets: [
    { illust: "illust_exorcist_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_exorcist_girl.png" }
  ] },
  { id: "secret_agent", name: "鱼鹰安娜", en: "Osprey Anna", element: "虚", role: "射手", stars: 3, portrait: "secret_agent", sets: [
    { illust: "illust_secret_agent", label: "原版立绘", bg: "gtwiki/backgrounds/bg_secret_agent.png" }
  ] },
  { id: "streamer_girl", name: "主播露莉", en: "Streamer Ruri", element: "光", role: "射手", stars: 3, portrait: "streamer_girl", sets: [
    { illust: "illust_streamer_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_streamer_girl.png" }
  ] },
  { id: "soulpower_girl", name: "灵魂术士桃花", en: "Soul Mage Dohwa", element: "虚", role: "射手", stars: 3, portrait: "soulpower_girl", sets: [
    { illust: "illust_soulpower_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_soulpower_girl.png" }
  ] },
  { id: "ninja_leader", name: "雪华众上忍枣", en: "Elite Ninja Natsume", element: "水", role: "战士", stars: 3, portrait: "ninja_leader", sets: [
    { illust: "illust_ninja_leader", label: "原版立绘", bg: "gtwiki/backgrounds/bg_ninja_leader.png" }
  ] },
  { id: "jade_shaman", name: "翡翠驱魔师塔莎", en: "Jade Exorcist Tasha", element: "土", role: "战士", stars: 3, portrait: "jade_shaman", sets: [
    { illust: "illust_jade_shaman", label: "原版立绘", bg: "gtwiki/backgrounds/bg_jade_shaman.png" }
  ] },
  { id: "frieren", name: "活了千年以上的魔法使芙莉莲", en: "Mage of Over 1000 Years Frieren", element: "光", role: "射手", stars: 3, portrait: "frieren", sets: [
    { illust: "illust_frieren", label: "原版立绘", bg: "gtwiki/backgrounds/bg_frieren.png" }
  ] },
  { id: "fern", name: "一级魔法使菲伦", en: "First-class Mage Fern", element: "虚", role: "射手", stars: 3, portrait: "fern", sets: [
    { illust: "illust_fern", label: "原版立绘", bg: "gtwiki/backgrounds/bg_fern.png" }
  ] },
  { id: "stark", name: "战士休塔尔克", en: "Warrior Stark", element: "火", role: "战士", stars: 3, portrait: "stark", sets: [
    { illust: "illust_stark", label: "原版立绘", bg: "gtwiki/backgrounds/bg_stark.png" }
  ] },
  { id: "twins_android", name: "双胞胎机器人妮芙缇", en: "Android Twin Nifty", element: "暗", role: "射手", stars: 3, portrait: "twins_android", sets: [
    { illust: "illust_twins_android", label: "原版立绘", bg: "gtwiki/backgrounds/bg_twins_android.png" },
    { illust: "illust_twins_android_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_twins_android_myth.png" }
  ] },
  { id: "valentine_ameris", name: "巧克力收藏家爱梅莉丝", en: "Chocolate Collector Ameris", element: "虚", role: "辅助", stars: 3, portrait: "valentine_ameris", sets: [
    { illust: "illust_valentine_ameris", label: "原版立绘", bg: "gtwiki/backgrounds/bg_valentine_ameris.png" }
  ] },
  { id: "whiteday_girgas", name: "甜心捣蛋鬼吉尔瓦斯", en: "Sweet Troublemaker Girgas", element: "虚", role: "战士", stars: 3, portrait: "whiteday_girgas", sets: [
    { illust: "illust_whiteday_girgas", label: "原版立绘", bg: "gtwiki/backgrounds/bg_whiteday_girgas.png" }
  ] },
  { id: "wrestler", name: "主赛选手凯莉", en: "Main Eventer Callie", element: "暗", role: "战士", stars: 3, portrait: "wrestler", sets: [
    { illust: "illust_wrestler", label: "原版立绘", bg: "gtwiki/backgrounds/bg_wrestler.png" },
    { illust: "illust_wrestler_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_wrestler_myth.png" }
  ] },
  { id: "panda_girl", name: "懒懒美食家小满", en: "Laid-back Muncher Xiaoman", element: "土", role: "战士", stars: 3, portrait: "panda_girl", sets: [
    { illust: "illust_panda_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_panda_girl.png" },
    { illust: "illust_panda_girl_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_panda_girl_myth.png" }
  ] },
  { id: "mermaid_spy", name: "代号J", en: "Codename J", element: "水", role: "射手", stars: 3, portrait: "mermaid_spy", sets: [
    { illust: "illust_mermaid_spy", label: "原版立绘", bg: "gtwiki/backgrounds/bg_mermaid_spy.png" },
    { illust: "illust_mermaid_spy_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_mermaid_spy_myth.png" }
  ] },
  { id: "adela_noble", name: "女男爵黛西", en: "Little Baroness Daisy", element: "水", role: "坦克", stars: 3, portrait: "adela_noble", sets: [
    { illust: "illust_adela_noble", label: "原版立绘", bg: "gtwiki/backgrounds/bg_adela_noble.png" },
    { illust: "illust_adela_noble_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_adela_noble_myth.png" }
  ] },
  { id: "summer_rie", name: "海滩王牌击球手莉耶", en: "Beach Cleanup Hitter Rie", element: "虚", role: "战士", stars: 3, portrait: "summer_rie", sets: [
    { illust: "illust_summer_rie", label: "原版立绘", bg: "gtwiki/backgrounds/bg_summer_rie.png" },
    { illust: "illust_summer_rie_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_summer_rie_myth.png" }
  ] },
  { id: "battleball_pitcher", name: "火焰左投手兰迪", en: "", element: "火", role: "射手", stars: 3, portrait: "battleball_pitcher", sets: [
    { illust: "illust_battleball_pitcher", label: "原版立绘", bg: "gtwiki/backgrounds/bg_battleball_pitcher.png" },
    { illust: "illust_battleball_pitcher_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_battleball_pitcher_myth.png" }
  ] },
  { id: "squirrel_girl", name: "自由松鼠克莉希尔", en: "", element: "土", role: "射手", stars: 3, portrait: "squirrel_girl", sets: [
    { illust: "illust_squirrel_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_squirrel_girl.png" },
    { illust: "illust_squirrel_girl_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_squirrel_girl_myth.png" }
  ] },
  { id: "first_bishop", name: "最初的化身凯勒", en: "", element: "火", role: "战士", stars: 3, portrait: "first_bishop", sets: [
    { illust: "illust_first_bishop", label: "原版立绘", bg: "gtwiki/backgrounds/bg_first_bishop.png" },
    { illust: "illust_first_bishop_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_first_bishop_myth.png" }
  ] },
  { id: "eternal_flame", name: "纯净之火伊露妮", en: "", element: "光", role: "射手", stars: 3, portrait: "eternal_flame", sets: [
    { illust: "illust_eternal_flame", label: "原版立绘", bg: "gtwiki/backgrounds/bg_eternal_flame.png" },
    { illust: "illust_eternal_flame_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_eternal_flame_myth.png" }
  ] },
  { id: "fox_shikigami", name: "阴阳师若藻", en: "", element: "水", role: "辅助", stars: 3, portrait: "fox_shikigami", sets: [
    { illust: "illust_fox_shikigami", label: "原版立绘", bg: "gtwiki/backgrounds/bg_fox_shikigami.png" },
    { illust: "illust_fox_shikigami_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_fox_shikigami_myth.png" }
  ] },
  { id: "magical_girl", name: "神秘紫罗兰遥", en: "", element: "光", role: "战士", stars: 3, portrait: "magical_girl", sets: [
    { illust: "illust_magical_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_magical_girl.png" },
    { illust: "illust_magical_girl_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_magical_girl_myth.png" }
  ] },
  { id: "gnome_doctor", name: "地精医生诺艾尔", en: "", element: "土", role: "辅助", stars: 3, portrait: "gnome_doctor", sets: [
    { illust: "illust_gnome_doctor", label: "原版立绘", bg: "gtwiki/backgrounds/bg_gnome_doctor.png" },
    { illust: "illust_gnome_doctor_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_gnome_doctor_myth.png" }
  ] },
  { id: "klen", name: "魔兽之王克伦", en: "", element: "暗", role: "射手", stars: 3, portrait: "klen", sets: [
    { illust: "illust_klen", label: "原版立绘", bg: "gtwiki/backgrounds/bg_klen.png" }
  ] },
  { id: "nelluru", name: "温和的乳母涅露露", en: "", element: "火", role: "坦克", stars: 3, portrait: "nelluru", sets: [
    { illust: "illust_nelluru", label: "原版立绘", bg: "gtwiki/backgrounds/bg_nelluru.png" }
  ] },
  { id: "alicia", name: "尸之勇者阿莉西亚", en: "", element: "虚", role: "战士", stars: 3, portrait: "alicia", sets: [
    { illust: "illust_alicia", label: "原版立绘", bg: "gtwiki/backgrounds/bg_alicia.png" },
    { illust: "illust_alicia_yuusha", label: "十三勇者阿莉西亚", bg: "gtwiki/backgrounds/bg_alicia_yuusha.png" }
  ] },
  { id: "second_bishop", name: "均衡的化身拉克里玛", en: "", element: "光", role: "射手", stars: 3, portrait: "second_bishop", sets: [
    { illust: "illust_second_bishop", label: "原版立绘", bg: "gtwiki/backgrounds/bg_second_bishop.png" },
    { illust: "illust_second_bishop_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_second_bishop_myth.png" }
  ] },
  { id: "carp_girl", name: "福运金鲤金鳞儿", en: "", element: "水", role: "战士", stars: 3, portrait: "carp_girl", sets: [
    { illust: "illust_carp_girl", label: "原版立绘", bg: "gtwiki/backgrounds/bg_carp_girl.png" },
    { illust: "illust_carp_girl_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_carp_girl_myth.png" }
  ] },
  { id: "bridge_messenger", name: "反击的使者塞拉", en: "", element: "土", role: "辅助", stars: 3, portrait: "bridge_messenger", sets: [
    { illust: "illust_bridge_messenger", label: "原版立绘", bg: "gtwiki/backgrounds/bg_bridge_messenger.png" },
    { illust: "illust_bridge_messenger_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_bridge_messenger_myth.png" }
  ] },
  { id: "bridge_driver", name: "bridge_driver", en: "", element: "暗", role: "战士", stars: 3, portrait: "bridge_driver", sets: [
    { illust: "illust_bridge_driver", label: "原版立绘", bg: "gtwiki/backgrounds/bg_bridge_driver.png" },
    { illust: "illust_bridge_driver_myth", label: "开花立绘", bg: "gtwiki/backgrounds/bg_bridge_driver_myth.png" }
  ] },
];

export const ELEMENTS = ['火', '水', '土', '光', '暗', '虚'];
export const ROLES = ['战士', '射手', '辅助', '坦克'];
export const STARS = [3, 2, 1];
