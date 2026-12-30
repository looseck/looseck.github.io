/**
 * 模块注册一致性静态校验（纯 Node，不需要浏览器）：
 * 1. data.js 的 GAMES / TOOLS 与 app.js 的 GAME_MODULES / TOOL_MODULES 一一对应，
 *    动态 import 路径与模块文件实际存在；
 * 2. MODULE_STYLES 与注册表键集合一致，目录与 .css 文件存在且非空；
 * 3. 每个游戏 / 工具模块导出 id / title / status / mount，id、title 与 data.js 一致；
 * 4. 封面文件存在（assets/covers/...）；
 * 5. 合集子工具（MINI_BAY_TOOLS / RNG_TOOLS）的元数据、*_TOOL_ASSETS 与子目录 .js / .css 一致。
 *
 * 目的：新增游戏 / 工具 / 子工具漏注册、注册了但文件缺失、id 写错时直接失败，
 * 不用等浏览器回归才发现「卡片点进去空白」。
 * 运行：node tests/module-registry.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const appSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const { GAMES, TOOLS, MINI_BAY_TOOLS, RNG_TOOLS } = await import(pathToFileURL(path.join(ROOT, 'data.js')).href);

let passed = 0;
let failed = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else {
    failed += 1;
    failures.push(`${name}${detail ? ` :: ${detail}` : ''}`);
  }
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` :: ${detail}`}`);
};

const KEY = `(?:'([^']+)'|([A-Za-z_$][\\w$]*))`;
const keyOf = (match) => match[1] || match[2];

function extractBlock(source, startMarker, endMarker = '\n});') {
  const start = source.indexOf(startMarker);
  if (start < 0) return null;
  const bodyStart = start + startMarker.length;
  const end = source.indexOf(endMarker, bodyStart);
  if (end < 0) return null;
  return source.slice(bodyStart, end);
}

function parseImportRegistry(source, marker) {
  const block = extractBlock(source, marker);
  const entries = new Map();
  if (block === null) return entries;
  const re = new RegExp(`${KEY}:\\s*\\(\\)\\s*=>\\s*import\\('([^']+)'\\)`, 'g');
  for (const match of block.matchAll(re)) entries.set(keyOf(match), match[3]);
  return entries;
}

function parseStylesRegistry(source) {
  const block = extractBlock(source, 'const MODULE_STYLES = Object.freeze({');
  const result = { game: new Map(), tool: new Map() };
  if (block === null) return result;
  for (const kind of ['game', 'tool']) {
    const sub = block.match(new RegExp(`${kind}:\\s*\\{([\\s\\S]*?)\\}`));
    if (!sub) continue;
    const re = new RegExp(`${KEY}:\\s*'([^']+)'`, 'g');
    for (const match of sub[1].matchAll(re)) result[kind].set(keyOf(match), match[3]);
  }
  return result;
}

const moduleRegistries = {
  game: {
    items: GAMES,
    dir: 'modules/games',
    registry: parseImportRegistry(appSource, 'const GAME_MODULES = Object.freeze({')
  },
  tool: {
    items: TOOLS,
    dir: 'modules/tools',
    registry: parseImportRegistry(appSource, 'const TOOL_MODULES = Object.freeze({')
  }
};
const styleRegistries = parseStylesRegistry(appSource);

const sameKeySet = (a, b) => a.size === b.size && [...a.keys()].every((key) => b.has(key));

for (const [kind, cfg] of Object.entries(moduleRegistries)) {
  const label = kind === 'game' ? '游戏' : '工具';
  const ids = cfg.items.map((item) => item.id);

  check(`${label}：data.js id 非空、唯一、kebab-case`, ids.every((id) => typeof id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) && new Set(ids).size === ids.length, JSON.stringify(ids));
  check(`${label}：GAME_MODULES / TOOL_MODULES 注册表存在`, cfg.registry.size > 0);
  check(`${label}：data.js 与 ${kind === 'game' ? 'GAME_MODULES' : 'TOOL_MODULES'} 键集合一致`,
    sameKeySet(new Set(ids), new Set(cfg.registry.keys())),
    `仅 data.js: ${ids.filter((id) => !cfg.registry.has(id)).join(', ') || '无'}；仅注册表: ${[...cfg.registry.keys()].filter((id) => !ids.includes(id)).join(', ') || '无'}`);

  const expectedPath = new Set(ids.map((id) => `./${cfg.dir}/${id}.js`));
  const registeredPaths = new Set(cfg.registry.values());
  check(`${label}：动态 import 路径均为 ./${cfg.dir}/<id>.js`, sameKeySet(expectedPath, registeredPaths), `实际: ${[...registeredPaths].filter((p) => !expectedPath.has(p)).join(', ') || '无'}`);

  const styles = styleRegistries[kind];
  check(`${label}：MODULE_STYLES.${kind} 与注册表键集合一致`,
    sameKeySet(new Set(cfg.registry.keys()), new Set(styles.keys())),
    `仅注册表: ${[...cfg.registry.keys()].filter((id) => !styles.has(id)).join(', ') || '无'}；仅 MODULE_STYLES: ${[...styles.keys()].filter((id) => !cfg.registry.has(id)).join(', ') || '无'}`);

  const expectedCss = new Map(ids.map((id) => [id, `${cfg.dir}/${id}.css`]));
  const wrongCss = [...styles.entries()].filter(([id, css]) => expectedCss.get(id) !== css);
  check(`${label}：MODULE_STYLES.${kind} 路径均为 ${cfg.dir}/<id>.css`, wrongCss.length === 0, JSON.stringify(wrongCss));

  const missingCss = ids.filter((id) => {
    const file = path.join(ROOT, `${cfg.dir}/${id}.css`);
    return !fs.existsSync(file) || fs.statSync(file).size === 0;
  });
  check(`${label}：模块 CSS 文件均存在且非空`, missingCss.length === 0, missingCss.join(', '));

  for (const item of cfg.items) {
    const jsPath = path.join(ROOT, `${cfg.dir}/${item.id}.js`);
    const exists = fs.existsSync(jsPath);
    check(`${label} ${item.id}：模块 JS 存在`, exists, `${cfg.dir}/${item.id}.js`);
    if (!exists) continue;
    const src = fs.readFileSync(jsPath, 'utf8');
    const exportId = src.match(/export\s+const\s+id\s*=\s*['"]([^'"]+)['"]/)?.[1] || null;
    const exportTitle = src.match(/export\s+const\s+title\s*=\s*['"]([^'"]+)['"]/)?.[1] || null;
    const exportStatus = src.match(/export\s+const\s+status\s*=\s*['"]([^'"]+)['"]/)?.[1] || null;
    const hasMount = /export\s+(?:async\s+)?function\s+mount\s*\(/.test(src) || /export\s+const\s+mount\s*=/.test(src);
    check(`${label} ${item.id}：模块导出 id 与 data.js 一致`, exportId === item.id, `export id=${exportId} / data id=${item.id}`);
    check(`${label} ${item.id}：模块导出 title 与 data.js 一致`, exportTitle === item.title, `export title=${exportTitle} / data title=${item.title}`);
    check(`${label} ${item.id}：模块导出 status 为 available`, exportStatus === 'available', `export status=${exportStatus}`);
    check(`${label} ${item.id}：模块导出 mount()`, hasMount);
    const cover = typeof item.cover === 'string' ? item.cover : '';
    const coverOk = cover.startsWith('assets/covers/') && fs.existsSync(path.join(ROOT, cover));
    check(`${label} ${item.id}：封面文件存在`, coverOk, cover || '缺少 cover 字段');
  }
}

// 合集型子工具：元数据 ↔ *_TOOL_ASSETS ↔ 子目录文件
const subCollections = [
  {
    name: '小工具舱',
    parent: 'mini-bay',
    metas: MINI_BAY_TOOLS,
    sourceFile: 'modules/tools/mini-bay.js',
    assetsMarker: 'const MINI_TOOL_ASSETS = Object.freeze({',
    assetDir: './mini-bay'
  },
  {
    name: '乱数游艺厅',
    parent: 'rng-arcade',
    metas: RNG_TOOLS,
    sourceFile: 'modules/tools/rng-arcade.js',
    assetsMarker: 'const RNG_TOOL_ASSETS = Object.freeze({',
    assetDir: './rng-arcade'
  }
];

for (const col of subCollections) {
  const toolIds = TOOLS.map((tool) => tool.id);
  check(`${col.name}：父工具 ${col.parent} 已在 TOOLS 与注册表登记`, toolIds.includes(col.parent) && moduleRegistries.tool.registry.has(col.parent));
  const ids = col.metas.map((meta) => meta.id);
  check(`${col.name}：子工具 id 唯一且为 kebab-case`, new Set(ids).size === ids.length && ids.every((id) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)), JSON.stringify(ids));

  const source = fs.readFileSync(path.join(ROOT, col.sourceFile), 'utf8');
  const block = extractBlock(source, col.assetsMarker);
  check(`${col.name}：${path.basename(col.sourceFile)} 的 ASSETS 映射存在`, block !== null);
  const assetIds = new Set();
  if (block !== null) {
    const re = new RegExp(`${KEY}:\\s*\\{`, 'g');
    for (const match of block.matchAll(re)) assetIds.add(keyOf(match));
  }
  check(`${col.name}：元数据与 ASSETS 键集合一致`, sameKeySet(new Set(ids), assetIds),
    `仅元数据: ${ids.filter((id) => !assetIds.has(id)).join(', ') || '无'}；仅 ASSETS: ${[...assetIds].filter((id) => !ids.includes(id)).join(', ') || '无'}`);

  for (const id of ids) {
    const asset = block || '';
    const hasStyleRef = asset.includes(`style: '${col.assetDir}/${id}.css'`) || asset.includes(`style: "${col.assetDir}/${id}.css"`);
    const hasLoadRef = asset.includes(`import('${col.assetDir}/${id}.js')`) || asset.includes(`import("${col.assetDir}/${id}.js")`);
    check(`${col.name} ${id}：ASSETS 指向 ${col.assetDir}/${id}.css 与 .js`, hasStyleRef && hasLoadRef, `style=${hasStyleRef} load=${hasLoadRef}`);
    const jsFile = path.join(ROOT, 'modules/tools', col.assetDir.replace('./', ''), `${id}.js`);
    const cssFile = path.join(ROOT, 'modules/tools', col.assetDir.replace('./', ''), `${id}.css`);
    check(`${col.name} ${id}：子工具 JS / CSS 文件存在且非空`, fs.existsSync(jsFile) && fs.statSync(jsFile).size > 0 && fs.existsSync(cssFile) && fs.statSync(cssFile).size > 0, `${jsFile} / ${cssFile}`);
  }
}

const subSetMatch = appSource.match(/const SUB_TOOL_COLLECTIONS = new Set\(\[([^\]]*)\]\)/);
const subKeys = subSetMatch ? [...subSetMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]) : [];
check('app.js：SUB_TOOL_COLLECTIONS 恰好登记 mini-bay 与 rng-arcade', subKeys.length === 2 && subKeys.includes('mini-bay') && subKeys.includes('rng-arcade'), JSON.stringify(subKeys));
check('app.js：SUB_TOOL_COLLECTIONS 的父工具均在 TOOL_MODULES 中', subKeys.every((key) => moduleRegistries.tool.registry.has(key)), JSON.stringify(subKeys));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.log('FAILURES:\n' + failures.map((line) => ` - ${line}`).join('\n'));
  process.exit(1);
}
