/**
 * 全站动效规范静态回归：
 * 1. style.css 的 :root 动效令牌齐全且值符合 docs/motion.md；
 * 2. shared/motion.js 的 JS 常量与 CSS 令牌数值一致；
 * 3. 关键交互声明引用统一令牌（路由、导航、卡片、按钮、抽屉）；
 * 4. 文档索引与新增功能动效清单存在。
 * 运行：node tests/motion.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
const motionJs = fs.readFileSync(path.join(ROOT, 'shared/motion.js'), 'utf8');
const miniCss = fs.readFileSync(path.join(ROOT, 'modules/tools/mini-bay.css'), 'utf8');
const motionDoc = fs.readFileSync(path.join(ROOT, 'docs/motion.md'), 'utf8');
const docsIndex = fs.readFileSync(path.join(ROOT, 'docs/README.md'), 'utf8');

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` :: ${detail}`}`);
};

const tokens = {
  '--motion-press': '120ms',
  '--motion-fast': '160ms',
  '--motion-standard': '220ms',
  '--motion-emphasis': '260ms',
  '--motion-indicator': '420ms',
  '--motion-route-out': '170ms',
  '--motion-route-in': '260ms',
  '--ease-fast': 'ease-out',
  '--ease-standard': 'cubic-bezier(0.22, 0.8, 0.2, 1)',
  '--ease-emphasis': 'cubic-bezier(0.4, 0, 0.2, 1)'
};
const missingTokens = Object.entries(tokens)
  .filter(([name, value]) => !new RegExp(`${name}:\\s*${value.replace(/[()[\].]/g, '\\$&')};`).test(css))
  .map(([name]) => name);
check('style.css :root 定义完整动效令牌与统一曲线', missingTokens.length === 0, JSON.stringify({ missingTokens }));

const jsChecks = [
  ['press', 120], ['fast', 160], ['standard', 220], ['emphasis', 260],
  ['indicator', 420], ['routeOut', 170], ['routeIn', 260],
  ['stagger', 30], ['staggerList', 55], ['easeFast', 'ease-out'],
  ['easeStandard', 'cubic-bezier(0.22, 0.8, 0.2, 1)'], ['easeEmphasis', 'cubic-bezier(0.4, 0, 0.2, 1)']
];
const missingJs = jsChecks.filter(([key, value]) => !new RegExp(`${key}:\\s*${typeof value === 'number' ? value : `'${value.replace(/[()[\].]/g, '\\$&')}'`}`).test(motionJs)).map(([key]) => key);
check('shared/motion.js 常量与 CSS 令牌一致', missingJs.length === 0, JSON.stringify({ missingJs }));

const keyRefs = [
  /\.view\.is-entering\s*\{[^}]*animation:\s*view-enter\s+var\(--motion-route-in\)\s+var\(--ease-standard\)/s,
  /\.view\.is-leaving\s*\{[^}]*animation:\s*view-leave\s+var\(--motion-route-out\)\s+var\(--ease-emphasis\)/s,
  /\.nav-indicator\s*\{[^}]*transition:[^;]*transform\s+var\(--motion-indicator\)\s+var\(--ease-standard\)/s,
  /\.module-card\s*\{[^}]*animation:\s*module-card-in\s+var\(--motion-standard\)\s+var\(--ease-standard\)/s,
  /\.btn\s*\{[^}]*transition:[^;]*var\(--motion-standard\)\s+var\(--ease-standard\)/s,
  /\.mod-mb-sheet\s*\{[^}]*animation:\s*mod-mb-sheet-in\s+var\(--motion-emphasis\)\s+var\(--ease-emphasis\)/s
];
check('路由 / 导航 / 卡片 / 按钮 / 手机抽屉关键声明引用统一令牌',
  keyRefs.every((re) => re.test(css) || re.test(miniCss)),
  JSON.stringify({ missingRefs: keyRefs.filter((re) => !re.test(css) && !re.test(miniCss)).length }));

check('docs/motion.md 提供元素矩阵与新增功能动效清单，且文档索引已收录',
  motionDoc.includes('## 2. 元素动效矩阵')
  && motionDoc.includes('## 6. 新功能动效清单')
  && docsIndex.includes('[motion.md](motion.md)')
  && css.includes('--motion-press: 120ms'));

console.log(`RESULT ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
