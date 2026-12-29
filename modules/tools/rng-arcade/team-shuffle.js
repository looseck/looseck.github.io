/* --------------------------------------------------------------------------
   Cabinet: 随机分组抽签 (TEAM_SHUF.EXE)
   Three modes over a plain name list (not persisted): pick one (optional
   no-repeat), split into N teams, or shuffle into an order.
   -------------------------------------------------------------------------- */

import { createTimers, prefersReducedMotion, shuffle, pickOne, copyText, pulseStatus, bindSegmented } from './util.js';

export const id = 'team-shuffle';

const ROLL_MS = 600;
const MIN_TEAMS = 2;
const MAX_TEAMS = 10;
const MAX_NAMES = 80;

const SAMPLE_NAMES = ['小明', '小红', '阿强', '大美', '老王', '小陈', '阿杰', '豆豆'];

const TEMPLATE = `
  <div class="mod-ts">
    <div class="mod-ts-controls">
      <div class="mod-ts-modes" role="group" aria-label="抽签方式">
        <button type="button" class="mod-ts-mode" data-ts-mode="pick" aria-pressed="true">抽一个</button>
        <button type="button" class="mod-ts-mode" data-ts-mode="team" aria-pressed="false">分队伍</button>
        <button type="button" class="mod-ts-mode" data-ts-mode="order" aria-pressed="false">排顺序</button>
      </div>
      <div class="mod-ts-opts">
        <div class="mod-ts-opt" data-pick-opts>
          <label class="mod-ts-check">
            <input type="checkbox" data-no-repeat>
            <span>抽过不重复</span>
          </label>
          <button type="button" class="mod-ts-reset" data-reset-pick hidden>重置已抽</button>
        </div>
        <div class="mod-ts-opt" data-team-opts hidden>
          <span class="mod-ts-opt__label">队伍数</span>
          <button type="button" class="mod-ts-step" data-teams-minus aria-label="减少一队">−</button>
          <span class="mod-ts-teams-label" data-teams-label>2 队</span>
          <button type="button" class="mod-ts-step" data-teams-plus aria-label="增加一队">+</button>
        </div>
      </div>
    </div>

    <div class="mod-ts-input-wrap">
      <div class="mod-ts-input-head">
        <label class="mod-ts-label" for="mod-ts-names">名单（每行一个名字）</label>
        <div class="mod-ts-input-tools">
          <button type="button" class="mod-ts-tool" data-fill-sample>填入示例</button>
          <button type="button" class="mod-ts-tool" data-clear-names>清空名单</button>
        </div>
      </div>
      <textarea id="mod-ts-names" class="mod-ts-textarea" rows="5" spellcheck="false" autocomplete="off" data-names placeholder="小明&#10;小红&#10;阿强&#10;大美"></textarea>
      <p class="mod-ts-hint" data-hint></p>
    </div>

    <div class="mod-ts-actions">
      <button type="button" class="mod-ts-btn mod-ts-btn--primary" data-run>开始抽签</button>
      <button type="button" class="mod-ts-btn" data-copy disabled>复制结果</button>
    </div>

    <div class="mod-ts-output" data-output hidden></div>
    <div class="mod-ts-result" data-result hidden></div>

    <p class="mod-ts-note">名单只存在当前页面，刷新或离开就清空，不会上传也不会保存。</p>
  </div>
`;

function parseNames(text) {
  const seen = new Set();
  const out = [];
  String(text || '')
    .split(/\r?\n/)
    .forEach((line) => {
      const name = line.trim().replace(/\s+/g, ' ');
      if (!name || name.length > 20) return;
      if (seen.has(name)) return;
      seen.add(name);
      out.push(name);
    });
  return out;
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-ts');
  const modeButtons = Array.from(host.querySelectorAll('[data-ts-mode]'));
  const pickOpts = host.querySelector('[data-pick-opts]');
  const teamOpts = host.querySelector('[data-team-opts]');
  const noRepeat = host.querySelector('[data-no-repeat]');
  const resetPick = host.querySelector('[data-reset-pick]');
  const teamsMinus = host.querySelector('[data-teams-minus]');
  const teamsPlus = host.querySelector('[data-teams-plus]');
  const teamsLabel = host.querySelector('[data-teams-label]');
  const namesInput = host.querySelector('[data-names]');
  const fillSample = host.querySelector('[data-fill-sample]');
  const clearNames = host.querySelector('[data-clear-names]');
  const hint = host.querySelector('[data-hint]');
  const runBtn = host.querySelector('[data-run]');
  const copyBtn = host.querySelector('[data-copy]');
  const outputEl = host.querySelector('[data-output]');
  const resultEl = host.querySelector('[data-result]');

  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const modeIndicator = bindSegmented(host.querySelector('.mod-ts-modes'), modeButtons, { signal });

  let mode = 'pick';
  let teamCount = 2;
  let depleted = new Set();
  let running = false;
  let current = null; // { text, html }

  function names() {
    return parseNames(namesInput.value).slice(0, MAX_NAMES);
  }

  function setHint(message, state = '') {
    hint.textContent = message;
    hint.dataset.state = state;
  }

  function refreshHint() {
    const list = names();
    const total = list.length;
    if (total === 0) {
      setHint('先把名单贴进来，每行一个名字。', '');
      return;
    }
    let message = `已识别 ${total} 个名字`;
    let state = '';
    if (total > MAX_NAMES) {
      message = `名单超过 ${MAX_NAMES} 个，只取前 ${MAX_NAMES} 个。`;
      state = 'warn';
    } else if (mode === 'team' && total < teamCount) {
      message = `${total} 个人分不了 ${teamCount} 队，减少队伍数或再加几个人。`;
      state = 'warn';
    } else if (mode === 'order' && total < 2) {
      message = '排顺序至少需要 2 个名字。';
      state = 'warn';
    } else if (mode === 'pick' && noRepeat.checked) {
      const left = list.filter((name) => !depleted.has(name)).length;
      message = `已抽 ${total - left} 人，还剩 ${left} 人可抽`;
      state = left === 0 ? 'warn' : '';
      if (left === 0) message = '名单里的人都被抽过一轮了，点「重置已抽」再来一轮。';
    }
    setHint(message, state);
  }

  function refreshControls() {
    modeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.tsMode === mode)));
    modeIndicator?.move(true);
    pickOpts.hidden = mode !== 'pick';
    teamOpts.hidden = mode !== 'team';
    teamsLabel.textContent = `${teamCount} 队`;
    teamsMinus.disabled = teamCount <= MIN_TEAMS;
    teamsPlus.disabled = teamCount >= MAX_TEAMS;
    resetPick.hidden = depleted.size === 0;
    root.dataset.mode = mode;
    refreshHint();
  }

  function clearResult() {
    current = null;
    copyBtn.disabled = true;
    copyBtn.textContent = '复制结果';
    resultEl.hidden = true;
    resultEl.replaceChildren();
    outputEl.hidden = true;
    outputEl.textContent = '';
  }

  function setMode(next) {
    if (running || next === mode || !['pick', 'team', 'order'].includes(next)) return;
    mode = next;
    clearResult();
    refreshControls();
  }

  function showRolling(list) {
    outputEl.hidden = false;
    resultEl.hidden = true;
    outputEl.textContent = '……';
    if (prefersReducedMotion()) return;
    const tick = () => {
      if (!running) return;
      outputEl.textContent = pickOne(list);
      sound('tick', { pitch: 0.86 });
      timers.set(tick, 80);
    };
    tick();
  }

  function animateIn(node, index) {
    node.style.setProperty('--ts-i', String(index));
    node.classList.add('mod-ts-anim');
  }

  function renderPickResult(name) {
    const p = document.createElement('p');
    p.className = 'mod-ts-pick mod-ts-anim';
    p.style.setProperty('--ts-i', '0');
    p.innerHTML = '<span class="mod-ts-pick__label">抽中</span>';
    const strong = document.createElement('strong');
    strong.className = 'mod-ts-pick__name';
    strong.textContent = name;
    p.append(strong);
    resultEl.replaceChildren(p);
    resultEl.hidden = false;
    current = { text: `抽中：${name}` };
  }

  function renderTeamsResult(teams) {
    const grid = document.createElement('div');
    grid.className = 'mod-ts-teams';
    const lines = [];
    let index = 0;
    teams.forEach((team, teamIndex) => {
      const card = document.createElement('section');
      card.className = 'mod-ts-team';
      animateIn(card, teamIndex);
      const head = document.createElement('h4');
      head.className = 'mod-ts-team__head';
      head.innerHTML = `<span>队伍 ${teamIndex + 1}</span><em>${team.length} 人</em>`;
      const ul = document.createElement('ul');
      ul.className = 'mod-ts-team__list';
      team.forEach((name) => {
        const li = document.createElement('li');
        li.className = 'mod-ts-chip';
        animateIn(li, index);
        li.textContent = name;
        ul.append(li);
        index += 1;
      });
      card.append(head, ul);
      grid.append(card);
      lines.push(`队伍 ${teamIndex + 1}（${team.length} 人）：${team.join('、')}`);
    });
    resultEl.replaceChildren(grid);
    resultEl.hidden = false;
    current = { text: lines.join('\n') };
  }

  function renderOrderResult(list) {
    const ol = document.createElement('ol');
    ol.className = 'mod-ts-order';
    list.forEach((name, index) => {
      const li = document.createElement('li');
      li.className = 'mod-ts-order__item';
      animateIn(li, index);
      const rank = document.createElement('span');
      rank.className = 'mod-ts-rank';
      rank.textContent = String(index + 1).padStart(2, '0');
      const label = document.createElement('span');
      label.className = 'mod-ts-order__name';
      label.textContent = name;
      li.append(rank, label);
      ol.append(li);
    });
    resultEl.replaceChildren(ol);
    resultEl.hidden = false;
    current = { text: list.map((name, index) => `${index + 1}. ${name}`).join('\n') };
  }

  function finalize() {
    running = false;
    runBtn.disabled = false;
    outputEl.hidden = true;
    outputEl.textContent = '';
    refreshHint();

    const list = names();
    if (mode === 'pick') {
      let pool = list;
      if (noRepeat.checked) pool = list.filter((name) => !depleted.has(name));
      const name = pickOne(pool);
      if (!name) return;
      if (noRepeat.checked) {
        depleted.add(name);
        resetPick.hidden = false;
        refreshHint();
      }
      renderPickResult(name);
      pulseStatus(resultEl);
      sound('pickReveal');
    } else if (mode === 'team') {
      const shuffled = shuffle(list);
      const teams = Array.from({ length: teamCount }, () => []);
      shuffled.forEach((name, index) => teams[index % teamCount].push(name));
      renderTeamsResult(teams);
      pulseStatus(resultEl);
      sound('teamReveal', { count: teams.length });
    } else {
      const ordered = shuffle(list);
      renderOrderResult(ordered);
      pulseStatus(resultEl);
      sound('orderReveal', { count: Math.min(ordered.length, 8) });
    }
    copyBtn.disabled = !current;
    copyBtn.textContent = '复制结果';
  }

  function run() {
    if (running) return;
    const list = names();
    if (!list.length) {
      setHint('名单是空的，先写下几个名字。', 'warn');
      namesInput.focus();
      return;
    }
    if (mode === 'team' && list.length < teamCount) {
      setHint(`${list.length} 个人不够分 ${teamCount} 队，减少队伍或加人。`, 'warn');
      return;
    }
    if (mode === 'order' && list.length < 2) {
      setHint('排顺序至少需要 2 个名字。', 'warn');
      return;
    }
    let pool = list;
    if (mode === 'pick' && noRepeat.checked) {
      pool = list.filter((name) => !depleted.has(name));
      if (!pool.length) {
        setHint('名单里的人都被抽过一轮了，点「重置已抽」再来一轮。', 'warn');
        return;
      }
    }

    timers.clearAll();
    running = true;
    runBtn.disabled = true;
    copyBtn.disabled = true;
    resultEl.hidden = true;
    resultEl.replaceChildren();
    current = null;

    if (prefersReducedMotion()) {
      finalize();
      return;
    }
    sound('shuffleStart');
    showRolling(pool);
    timers.set(finalize, ROLL_MS);
  }

  modeButtons.forEach((btn) => btn.addEventListener('click', () => setMode(btn.dataset.tsMode), { signal }));
  teamsMinus.addEventListener('click', () => {
    if (running || teamCount <= MIN_TEAMS) return;
    teamCount -= 1;
    refreshControls();
  }, { signal });
  teamsPlus.addEventListener('click', () => {
    if (running || teamCount >= MAX_TEAMS) return;
    teamCount += 1;
    refreshControls();
  }, { signal });
  noRepeat.addEventListener('change', () => {
    if (running) return;
    clearResult();
    refreshControls();
  }, { signal });
  resetPick.addEventListener('click', () => {
    if (running) return;
    depleted = new Set();
    resetPick.hidden = true;
    refreshHint();
  }, { signal });
  namesInput.addEventListener('input', () => {
    if (running) return;
    clearResult();
    refreshHint();
  }, { signal });
  fillSample.addEventListener('click', () => {
    if (running) return;
    namesInput.value = SAMPLE_NAMES.join('\n');
    clearResult();
    refreshHint();
    namesInput.focus();
  }, { signal });
  clearNames.addEventListener('click', () => {
    if (running) return;
    namesInput.value = '';
    clearResult();
    refreshHint();
    namesInput.focus();
  }, { signal });
  runBtn.addEventListener('click', run, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!current) return;
    const ok = await copyText(current.text);
    if (ok) sound('copyOk');
    copyBtn.textContent = ok ? '已复制' : '复制失败';
    timers.set(() => {
      if (copyBtn.isConnected) copyBtn.textContent = '复制结果';
    }, 1600);
  }, { signal });

  refreshControls();

  return function cleanup() {
    timers.clearAll();
    running = false;
    abort.abort();
  };
}