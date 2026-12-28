/**
 * 无头浏览器回归测试公共基础设施。
 *
 * 不依赖 npm 包：Node 22+ 内置 WebSocket / fetch，静态服务器与 Chromium
 * 都使用随机空闲端口，测试站点默认取仓库根目录，所有可配置项均可通过
 * CLI 参数或环境变量覆盖，避免把本机路径、端口写死在脚本里。
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4'
};

function parseCliArgs(argv = process.argv.slice(2)) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--keep-artifacts') args.keepArtifacts = true;
    else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq > 0) args[arg.slice(2, eq)] = arg.slice(eq + 1);
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) args[arg.slice(2)] = argv[++i];
    }
  }
  return args;
}

function findChrome(explicit) {
  const candidates = [
    explicit,
    process.env.CHROME_BIN,
    process.env.CHROME_PATH,
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome']) {
    const tool = process.platform === 'win32' ? 'where' : 'which';
    const found = spawnSync(tool, [name], { encoding: 'utf8' });
    if (found.status === 0) {
      const first = found.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
      if (first) return first;
    }
  }
  throw new Error('未找到 Chromium / Chrome，请用 --chrome <path> 或 CHROME_BIN 指定可执行文件');
}

function safeSitePath(siteRoot, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const rel = decoded.replace(/^\/+/, '');
  const target = path.resolve(siteRoot, rel || 'index.html');
  if (target !== siteRoot && !target.startsWith(siteRoot + path.sep)) return null;
  return target;
}

function createStaticServer(siteRoot) {
  return http.createServer((req, res) => {
    let pathname;
    try {
      pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = safeSitePath(siteRoot, pathname);
    if (!file) {
      res.writeHead(403);
      res.end();
      return;
    }
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      res.writeHead(404);
      res.end();
      return;
    }
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': 'no-store'
    });
    fs.createReadStream(file).pipe(res);
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launchTestSite({ name = 'looseck-test' } = {}) {
  const cli = parseCliArgs();
  const siteRoot = path.resolve(cli.site || process.env.SITE_ROOT || REPO_ROOT);
  const chromePath = findChrome(cli.chrome);
  const explicitShots = cli.shots || process.env.TEST_SHOTS_DIR || '';
  const keepArtifacts = Boolean(cli.keepArtifacts || process.env.KEEP_TEST_ARTIFACTS === '1');
  const shotsDir = explicitShots
    ? path.resolve(explicitShots)
    : fs.mkdtempSync(path.join(os.tmpdir(), `looseck-${name.replace(/[^a-z0-9-]/gi, '-')}-`));
  if (explicitShots) fs.mkdirSync(shotsDir, { recursive: true });

  if (!fs.existsSync(path.join(siteRoot, 'index.html'))) {
    throw new Error(`站点根目录缺少 index.html：${siteRoot}`);
  }

  const server = createStaticServer(siteRoot);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;

  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'looseck-chrome-'));
  let chromeStderr = '';
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--no-sandbox',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--ignore-gpu-blocklist',
      '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage',
      'about:blank'
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );
  chrome.stderr?.on('data', (chunk) => {
    if (chromeStderr.length < 4000) chromeStderr += chunk.toString();
  });
  chrome.once('error', (error) => {
    chromeStderr += `\n${error.message}`;
  });

  let wsUrl = '';
  const portFile = path.join(userDir, 'DevToolsActivePort');
  for (let i = 0; i < 120 && !wsUrl; i += 1) {
    try {
      const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      const debugPort = Number(lines[0]);
      const browserPath = lines[1] || '';
      if (debugPort && browserPath) {
        wsUrl = `ws://127.0.0.1:${debugPort}${browserPath}`;
      }
    } catch {}
    if (!wsUrl) await sleep(100);
  }
  if (!wsUrl) {
    try { chrome.kill('SIGKILL'); } catch {}
    server.close();
    throw new Error(`Chromium DevTools 端口未就绪（${chromePath}）${chromeStderr ? `\n${chromeStderr}` : ''}`);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('无法连接 Chromium DevTools WebSocket')), { once: true });
  });

  let seq = 0;
  const pending = new Map();
  const runtimeErrors = [];
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      runtimeErrors.push(
        message.params.exceptionDetails?.exception?.description
        || message.params.exceptionDetails?.text
        || 'Runtime exception'
      );
    }
    if (message.method === 'Log.entryAdded' && message.params.entry?.level === 'error') {
      runtimeErrors.push(`log: ${message.params.entry.text}${message.params.entry.url ? ` [${message.params.entry.url}]` : ''}`);
    }
    if (message.id && pending.has(message.id)) {
      const item = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) item.reject(new Error(JSON.stringify(message.error)));
      else item.resolve(message.result);
    }
  });

  const rawSend = (method, params = {}, sessionId) => {
    const id = ++seq;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    ws.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  };

  const { targetId } = await rawSend('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await rawSend('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params = {}, sid = sessionId) => rawSend(method, params, sid);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  const js = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description
        || result.exceptionDetails.text
        || 'Runtime.evaluate failed'
      );
    }
    return result.result.value;
  };

  async function waitFor(expression, timeout = 6000, interval = 80) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        if (await js(expression)) return true;
      } catch {}
      await sleep(interval);
    }
    return false;
  }

  async function setViewport(width, height, options = {}) {
    const mobile = options.mobile ?? true;
    const touch = options.touch ?? mobile;
    const dpr = options.dpr ?? 2;
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: dpr,
      mobile,
      screenWidth: width,
      screenHeight: height
    });
    await send('Emulation.setTouchEmulationEnabled', {
      enabled: Boolean(touch),
      maxTouchPoints: touch ? 5 : 1
    });
  }

  async function setReducedMotion(enabled) {
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: enabled ? 'reduce' : 'no-preference' }]
    });
  }

  let navSeq = 0;
  async function goto(route = 'portals', wait = 450) {
    navSeq += 1;
    await send('Page.navigate', { url: `${origin}/?v=${navSeq}#${route}` });
    await waitFor(`document.readyState !== 'loading' && Boolean(document.body)`, 8000);
    await sleep(wait);
  }

  const touch = async (type, points = []) => {
    await send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, index) => ({
        x: point.x,
        y: point.y,
        id: point.id ?? index + 1,
        radiusX: point.radiusX ?? 2,
        radiusY: point.radiusY ?? 2,
        force: point.force ?? 1
      }))
    });
  };
  async function tapPoint(x, y, hold = 45) {
    await touch('touchStart', [{ x, y }]);
    if (hold) await sleep(hold);
    await touch('touchEnd', []);
  }

  const shots = [];
  async function shot(filename, clip) {
    const params = { format: 'png' };
    if (clip) params.clip = { scale: 1, ...clip };
    const result = await send('Page.captureScreenshot', params);
    const file = path.join(shotsDir, filename);
    fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
    shots.push(file);
    return file;
  }

  let passed = 0;
  const failures = [];
  function check(label, condition, detail = '') {
    const ok = Boolean(condition);
    if (ok) {
      passed += 1;
      console.log(`PASS ${label}`);
    } else {
      const text = detail === '' ? label : `${label} :: ${detail}`;
      failures.push(text);
      console.log(`FAIL ${text}`);
    }
    return ok;
  }

  function finish() {
    if (runtimeErrors.length) {
      check('runtime errors zero', false, JSON.stringify(runtimeErrors));
    }
    console.log(`RESULT ${passed} passed, ${failures.length} failed`);
    return failures.length;
  }

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    const exited = new Promise((resolve) => {
      if (chrome.exitCode !== null) resolve(); else chrome.once('exit', resolve);
    });
    try { await Promise.race([rawSend('Browser.close'), sleep(250)]); } catch {}
    try { ws.close(); } catch {}
    // 先给 Browser.close 正常退出的时间；超时才强杀，避免子进程在目录删除后又把缓存写回来。
    if (chrome.exitCode === null) await Promise.race([exited, sleep(1200)]);
    if (chrome.exitCode === null) {
      try { chrome.kill('SIGKILL'); } catch {}
      await Promise.race([exited, sleep(800)]);
    }
    try { server.close(); } catch {}
    await sleep(80);
    if (keepArtifacts) {
      console.log(`ARTIFACTS ${shotsDir}`);
    } else if (shotsDir.startsWith(os.tmpdir()) && !explicitShots) {
      try { fs.rmSync(shotsDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch {}
    }
    for (let i = 0; i < 5; i += 1) {
      try { fs.rmSync(userDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch {}
      if (!fs.existsSync(userDir)) break;
      await sleep(150);
    }
  }

  return {
    name,
    siteRoot,
    chromePath,
    origin,
    sessionId,
    runtimeErrors,
    shotsDir,
    send,
    js,
    sleep,
    waitFor,
    setViewport,
    setReducedMotion,
    goto,
    touch,
    tapPoint,
    shot,
    check,
    finish,
    close
  };
}

export { sleep };