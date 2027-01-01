import { worksMenu, digMenu, pickSite, endPicking } from './works.js';
/* 本地单机入口。操作只改变棋盘，武将联动由规则层重新判定。 */
import * as tutorial from './tutorial.js';
import * as rules from './rules.js';
import { createBoardView } from './board.js';
import { bindBoardInput } from './input.js';
import { Scene } from './render.js';
import { Effects } from './sound.js';
import { FIELD, PACK, STASH, STEP, VERSION, clone } from './field.js';
import { bosses } from './units.js';
import { Archive, archiveKey, encode, unpack } from './archive.js';
import { Coach, lessons } from './coach.js';
import { Emblems, renderCapital } from './emblems.js';
import { Hall, nextLabel } from './hall.js';
import { createHUD, restWindow } from './hud.js';
import { bossPortrait } from './pieces.js';

import { $, icon, set, strTime, button, blink } from './ui.js';
import { stats, switchWarTab, report } from './reports.js';
import * as dialogs from './dialogs.js';

const key = 'changban.grid.' + VERSION,
  optionsKey = 'changban.options.' + VERSION;
let canSave = true;
function read(k) {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    canSave = false;
    return null;
  }
}
function store(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    canSave = false;
  }
}
const release = document.querySelector('meta[name="application-version"]').content;
const archive = new Archive({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});
const local = archive.open();
const saved = local?.state || rules.loadSave(read(key) ?? read('changban.grid.4'));
let profile = local?.profile || rules.newProfile();
const options = read(optionsKey) || read('changban.options.4') || read('changban.options.3') || {};
const audioLevel = (value, fallback) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);
const pref = {
  best: Number.isFinite(options.best) ? Math.max(0, options.best) : 0,
  speed: [1, 2, 5].includes(options.speed) ? options.speed : 1,
  volume: audioLevel(options.volume, 0.68),
  musicVolume: audioLevel(options.musicVolume, Math.min(0.32, audioLevel(options.volume, 0.68) / 2)),
  music: options.music !== false,
  quietFX: options.quietFX ?? matchMedia('(prefers-reduced-motion:reduce)').matches,
  sound: options.sound !== false,
  numbers: options.numbers !== false,
};
if (!local) profile.records.normal = Math.floor(pref.best);
let lastBest = 0,
  receipt = null,
  replayed = false;
let lesson = tutorial.initial(local, !!saved || !!pref.best || !!archive.last),
  practice = null,
  coach;
const currentTask = () => (lesson === 'board' ? tutorial.task(game.s) : null);
function finishBoardIfDone() {
  if (lesson !== 'board' || currentTask()) return;
  lesson = 'first';
  if (practice) queueMicrotask(() => practiceReport());
}
function teach() {
  if (!coach || (lesson !== 'board' && !coach.step)) return;
  coach.render(currentTask(), {
    selected: input.selected,
    practice: !!practice,
    speed: pref.speed,
    dragging: input.dragging,
    mobs: game.s.mobs.length,
  });
}
const best = () => rules.bestWaves(profile, rules.recordKey(game.s));
function save() {
  if (practice) return;
  if (!replayed) rules.recordProgress(profile, game.s);
  if (!archive.save(profile, game.s, lesson)) {
    if (archive.conflict) {
      if (overlay !== 'stale') queueMicrotask(staleSave);
    } else canSave = false;
  }
  saveAfter = 0;
}
function staleSave() {
  if (overlay === 'stale' || !archive.conflict) return;
  if (practice) leavePractice();
  previous = '';
  modal(
    'stale',
    '另一页更新了存档',
    `<p class="copy">本页已停止写入，以免覆盖更新的军功和战局。可以导出本页备份，或重新载入最新进度。</p>
    <div class="dialog-actions">${button('export', '导出本页')}${button('latest', '载入最新', 'green')}</div>`
  );
}
const slots = [],
  sfx = new Effects(),
  emblems = new Emblems(slots);
const board = createBoardView(slots, emblems);
let game,
  scene,
  overlay = '',
  previous = '',
  toImport = null;
let started = false,
  lastFrame = 0,
  delta = 0,
  saveAfter = 0;
let input, noticeTimer;
let undo = [],
  changed = false,
  lastFocus = null,
  pressedInDialog = false;
const seen = new Set();
let breath = null;
const hud = createHUD({ slots, emblems, sfx, pref });
let hintTimer,
  tierBannerTimer,
  tierAtWaveStart = 0;
const hintSeen = new Set();
const randomSeed = () => ((Date.now() >>> 0) ^ Math.floor(Math.random() * 4294967296)) >>> 0 || 11;
const routeKey = (s) => s.path.join('.');
function newRun() {
  const old = game?.s;
  for (let n = 0; n < 100; n++) {
    const g = new rules.Game(randomSeed(), notify, null, profile);
    if (
      !profile.history.includes(g.s.seed) &&
      !seen.has(routeKey(g.s)) &&
      (!old || old.open.some((v, i) => v !== g.s.open[i]))
    )
      return g;
  }
  return new rules.Game(randomSeed(), notify, null, profile);
}
function notice(message, ms = 1600) {
  clearTimeout(noticeTimer);
  const box = $('notice');
  box.hidden = false;
  box.textContent = message;
  noticeTimer = setTimeout(() => (box.hidden = true), ms);
}
function hideHint() {
  clearTimeout(hintTimer);
  $('hintBubble').hidden = true;
}
function lightTip(key, message, anchor = '') {
  if (hintSeen.has(key) || practice || lesson === 'board') return;
  hintSeen.add(key);
  clearTimeout(hintTimer);
  const bubble = $('hintBubble');
  bubble.textContent = message;
  bubble.hidden = false;
  const target = anchor && document.querySelector(anchor);
  const a = target?.getBoundingClientRect();
  const width = bubble.offsetWidth;
  const left = a
    ? Math.max(10, Math.min(innerWidth - width - 10, a.left + (a.width - width) / 2))
    : (innerWidth - width) / 2;
  const top = a ? Math.max(12, a.top - bubble.offsetHeight - 10) : 12;
  bubble.style.left = left + 'px';
  bubble.style.top = top + 'px';
  hintTimer = setTimeout(hideHint, 3000);
}

function drawGrid(moveResult) {
  board.render(game, profile, scene, pref.quietFX, moveResult);
  hud.board(game.s);
  drawMarks();
  scene?.draw(0);
}
function drawMarks() {
  board.mark(game, scene, input, currentTask(), undo.length > 0);
  teach();
}
function musicScene() {
  if (overlay === 'stale') {
    sfx.setScene(null);
    sfx.setMusicDucked(false);
    return;
  }
  let sceneName = 'prep';
  if (overlay !== 'hall') {
    if (game.s.phase === 'ended') sceneName = 'report';
    else if (rules.inProgress(game.s)) sceneName = 'fight';
  }
  const ordinaryDialog = overlay && !['end', 'hall', 'intro', 'stale'].includes(overlay);
  const soften = sceneName === 'fight' && (game.s.phase === 'prep' || ordinaryDialog);
  sfx.setScene(sceneName);
  sfx.setMusicDucked(soften);
}
function preferences() {
  sfx.configure(pref.sound, pref.volume, pref.musicVolume, pref.music);
  if (scene) scene.reduced = pref.quietFX;
  document.body.classList.toggle('quiet', pref.quietFX);
  $('sound').innerHTML = icon(pref.sound ? 'speaker' : 'muted');
  $('sound').setAttribute('aria-pressed', String(pref.sound));
  $('coachSound').innerHTML = $('sound').innerHTML;
  $('coachSound').setAttribute('aria-pressed', String(pref.sound));
  const speedButton = $('speedToggle');
  if (speedButton) {
    speedButton.dataset.rate = String(pref.speed);
    speedButton.textContent = pref.speed + '×';
    speedButton.setAttribute('aria-label', '切换倍速，当前 ' + pref.speed + ' 倍');
    speedButton.classList.add('on');
    speedButton.setAttribute('aria-pressed', 'true');
  }
  if (!practice) store(optionsKey, pref);
}
function updateRest(elapsed = 0) {
  const busy = !$('sites').hidden || input.selected >= 0 || input.pressed || !game.ready || !!currentTask();
  return breath.update(busy, elapsed);
}
function renderHUD() {
  hud.render(game, input, breath, Math.max(best(), replayed ? 0 : rules.clearedWaves(game.s)));
}
function updateHUD() {
  if (board.warningsChanged(game)) {
    drawMarks();
    input.refreshPreview();
  } else teach();
  board.refresh(game, scene, input.selected);
  if (breath) updateRest();
  renderHUD();
}
function updateDiscoveries() {
  hud.updateDiscoveries(game, profile, replayed);
}
function notify(ev, p) {
  if (ev === 'discovery') {
    updateDiscoveries();
    return;
  }
  if (ev === 'start') {
    tierAtWaveStart = rules.barracksTier(game.s.defeated, game.terms);
    musicScene();
    changed = true;
    breath = null;
    undo = [];
    input.clearSelection();
    $('works').hidden = true;
    drawMarks();
    $('notice').hidden = true;
    updateDiscoveries();
    if (game.s.wave >= 2 && game.s.wave <= 3) lightTip('speed', '熟悉节奏后可点此加速', '#speed');
  }
  if (ev === 'formation') {
    if (game.towers.filter((t) => t.hero).length >= 2)
      lightTip('details', '长按字牌可看绝技与羁绊', '#bench');
  }
  if (ev === 'elite') lightTip('elite', '强敌压境，留战法集火', '#alarm');
  if (ev === 'boss' && game.s.wave >= 3) lightTip('boss', '点军情查看敌将招式', '#alarm');
  if (ev === 'waveClear') {
    musicScene();
    finishBoardIfDone();
    breath = practice ? null : restWindow(game.s);
    hud.waveCleared(p);
    const tier = rules.barracksTier(game.s.defeated, game.terms);
    if (tier > tierAtWaveStart) showTierBanner(game.s.defeated);
    tierAtWaveStart = tier;
    sfx.play('waveClear', p);
    drawGrid();
    updateHUD();
    updateDiscoveries();
    save();
    return;
  }
  if (ev === 'warning') hud.warning(p.name);
  if (ev === 'perk') {
    const rewards = {
      goldShield: '仁政金盾 · 可挡一次漏敌',
      shieldBlock: '金盾已挡下敌军',
      orphan: '托孤死守 · 低星兵牌升星',
      recast: '虎符重铸 · 卫队归阵',
      lastStand: '常山血战 · 免疫干扰',
      goldShovel: '天工开物 · 金铲 +1，整备时可营造',
      shadowGift: p.queued ? '词牌重影 · 影牌已留存' : '词牌重影 · 获得影牌',
      bless: p.t?.k + ' · 加封觉醒 8 秒',
    };
    if (rewards[p.key]) notice(rewards[p.key], 1750);
    if (p.key === 'orphan' || p.key === 'shadowGift') drawGrid();
    if (p.key === 'hold') {
      const speed = game.terms.escort ? ' · 兵速 +' + (game.terms.life - game.s.life) * 25 + '%' : '';
      notice('缓兵 · 停步 3 秒' + speed, 2100);
    }
    if (p.key === 'edict') notice('急诏 · 易伤 6 秒' + (p.orders ? ' · 敕令 ×' + p.orders : ''), 1900);
    return;
  }
  if (ev === 'draw') {
    const list = [];
    if (p.hits.length) {
      const names = p.hits.map((u) => u.k);
      list.push('钦点命中 ' + (names.length > 2 ? names.length + ' 张' : names.join('·')));
    }
    if (p.review) list.push('天子大阅');
    if (p.refund) list.push('返 ' + p.refund + ' 桃');
    if (p.trained.length) list.push('精练 ' + p.trained.length + ' 张');
    if (list.length) notice(list.join(' · '), 1800);
  }
  if (scene) scene.event(ev, p, pref.numbers);
  if (ev === 'fieldChanged') {
    input.checkSource();
    drawGrid();
    input.refreshPreview();
    return;
  }
  if (!['hit', 'heal', 'snare', 'echo'].includes(ev)) sfx.play(ev, p);
  if (ev === 'skill') board.lightPlaque(scene, p.t);
  if (ev === 'attack' && !scene.reduced && !p.t.hero) {
    const dir = Math.atan2(p.targets[0].y - p.t.y, p.targets[0].x - p.t.x);
    for (const i of new Set([p.t.left, p.t.right])) {
      const n = slots[i];
      if (n.classList.contains('shoot')) continue;
      n.style.setProperty('--dx', Math.cos(dir) * 0.044 + 'em');
      n.style.setProperty('--dy', Math.sin(dir) * 0.044 + 'em');
      n.classList.add('shoot');
    }
  }
  if (ev === 'kill' && p.m.k === '将') {
    const fled = game.s.dispersedAt !== undefined ? ' · 援军溃散' : '';
    notice(`击退${bosses[p.m.boss].name}${fled} · 桃子 +${p.gain}${p.recover ? ' · 体力 +1' : ''}`);
  }
  if (ev === 'kill' && p.m.elite) {
    const seconds = Math.round(p.eliteCut * 10) / 10;
    const cut = seconds > 0 ? ` · 战法 −${seconds}秒` : '';
    notice(`击破校尉 · 桃子 +${p.gain}${cut}`, 1800);
  }
  if (ev === 'leak') {
    saveAfter = 1;
    blink($('vignette'), 'hurt');
    blink($('capital'), 'struck');
    emblems.payAid(p.aid, scene.reduced);
    notice(`${game.ruler.name}体力 −${p.harm} · 桃子 +${p.aid}`, 1800);
  }
  if (ev === 'guard') {
    saveAfter = 1;
    renderCapital(game);
    notice('虎符已用 · 虎贲出城', 2500);
  }
  if (ev === 'guardEnd') {
    renderCapital(game);
    notice(`虎贲驱退 ${p.count} 敌 · 虎符已用`, 2050);
  }
  if (ev === 'boss') notice(`${bosses[p.mob.boss].name} 入阵`, 1100);
  if (ev === 'bossSkill' && p.cells.length) {
    if (!p.hitCells.length) notice('撤离成功 · 未损失阵牌', 1100);
    else notice(`${p.name} · ${p.hitCells.length} 格受影响`, 1250);
  }
  if (ev === 'kill' && p.m.k === '将') updateDiscoveries();
  if (ev === 'lost') {
    input.cancel();
    input.select(-1);
    receipt = rules.settle(profile, game.s);
    if ((lesson === 'first' || lesson === 'board') && receipt) lesson = tutorial.hallStep('book');
    updateDiscoveries();
    save();
    endReport();
  }
}
function changePrep(operation, message) {
  if (game.s.phase !== 'prep') return;
  const snapshot = clone(game.s);
  if (!operation()) return;
  undo.push(snapshot);
  if (undo.length > 24) undo.shift();
  changed = true;
  if (overlay) closeModal();
  endPicking(game);
  input.clearSelection();
  scene.reset(game);
  drawGrid();
  updateHUD();
  save();
  notice(message);
}
function buildAt(kind, i) {
  changePrep(
    () => rules.construct(game, kind, i),
    (rules.terrain[kind] || rules.landforms[kind]).title + ' · 营造完成'
  );
}
function move(a, b, terrain) {
  if (a === b || !game.s.slots[a]) return;
  const step = currentTask();
  if (step && (step.from !== a || step.to !== b)) {
    coach.nudge();
    return;
  }
  if (!terrain && game.terms.buildTerrain && game.s.slots[a].k === rules.TOOL && game.checkMove(a, b).built) {
    input.select(-1);
    modal('detail', '择地造景', digMenu(game, a, b));
    return;
  }
  const snapshot = game.s.phase === 'prep' ? clone(game.s) : null;
  const r = game.put(a, b, terrain);
  if (r.error) {
    notice(r.error, 1050);
    return;
  }
  if (snapshot) {
    undo.push(snapshot);
    if (undo.length > 24) undo.shift();
  }
  if (r.type === 'merge' && !pref.quietFX) board.converge(a, b);
  finishBoardIfDone();
  if (r.formed?.some((t) => t.hero) && game.towers.filter((t) => t.hero).length >= 2)
    lightTip('details', '长按字牌可看绝技与羁绊', '#land');
  changed = true;
  input.clearSelection();
  drawGrid(r);
  updateHUD();
  save();
  $('notice').hidden = true;
  if (r.type === 'dig') {
    if (r.extra) notice('残营 · 一铲开 ' + (1 + r.extra.length) + ' 格', 1300);
    else if (r.treasure) notice(`藏宝 · 桃子 +${r.treasure}，战法冷却 −8 秒`);
    else if (r.quarry) notice('开山劈石 · 高台落成，桃子 +' + r.quarry);
    else if (r.built && game.terms.buildTerrain)
      notice(rules.terrain[terrain].title + '落成 · 还可造景 ' + game.buildsLeft + ' 次');
    else if (r.built)
      notice('筑台 · 新高台 ' + game.s.run.built + '/2' + (game.terms.join ? ' · 兼得聚灵' : ''), 1700);
    else if (game.s.ground[b]) notice(rules.terrain[game.s.ground[b]].title + ' 已开启', 900);
    return;
  }
  if (r.favored !== undefined) notice('点墨入词 · ' + game.s.slots[r.favored].k + ' 升星');
  if (r.type === 'copy') {
    notice('影已化为「' + game.s.slots[a].k + '」', 1000);
    blink(slots[a], 'flash');
  }
  if (r.type === 'merge') {
    const card = game.s.slots[b];
    const matched = game.byCell[b]?.filter((t) => t.harmony) || [];
    const reward = r.grant ? '返桃并赠抽' : r.bonusFood ? '桃子 +' + r.bonusFood : '';
    const match = matched.length
      ? (matched.length === 1 ? matched[0].k : matched.length + ' 将') + '合璧'
      : '';
    notice([`${card.k} ★${card.lv}`, match, reward].filter(Boolean).join(' · '), 1150);
    if (!pref.quietFX) blink(slots[b], 'pressed');
  }
  if (r.formed.length) {
    // 单将也有落成声。同一落子若已触发连营或觉醒，音效限流会保留先到的完整提示。
    sfx.play('formation');
    if (r.formed.some((t) => !t.coverage.length)) notice('已成将，射程未覆盖道路');
    else if (game.terms.couplet && r.formed.some((t) => t.camp > 1))
      notice('对句 · 攻速 +25% 射程 +0.4', 1400);
    else if (r.formed.some((t) => t.harmony)) notice('珠联璧合 · 绝技冷却缩短', 1250);
  } else if (r.lost.length) notice(r.lost.map((t) => t.k).join('、') + ' 离阵', 900);
  else if (r.type !== 'merge') blink(slots[b], 'bounce');
}
function revert() {
  if (input.selected >= 0) {
    input.select(-1);
    return;
  }
  if (game.s.phase !== 'prep') return;
  if (!undo.length) return;
  const previous = undo.pop();
  if (game.s.awoke) previous.awoke = true; // 撤销阵位时不重复播放本局首次觉醒题字。
  game = new rules.Game(1, notify, previous);
  scene.reset(game);
  hud.forgetResources();
  input.clearSelection();
  drawGrid();
  updateHUD();
  save();
  notice('已撤销布阵', 600);
}
function buy() {
  $('notice').hidden = true;
  const msg = game.recruit();
  if (msg) {
    notice(msg);
    return;
  }
  finishBoardIfDone();
  undo = [];
  changed = true;
  input.clearSelection();
  drawGrid();
  updateHUD();
  save();
  if (game.s.draws === 2 && game.s.slots.slice(FIELD, FIELD + PACK).some(Boolean))
    lightTip('stash', '好牌拖进「留」，换牌不丢', `[data-index="${STASH}"]`);
  for (let i = FIELD; i < FIELD + PACK; i++) blink(slots[i], game.s.slots[i].writ ? 'flash' : 'bounce');
}
function drawCard() {
  if (game.s.food < game.cost) {
    notice('桃子不足，击破敌军可获得补给');
    return;
  }
  const hand = game.s.slots.slice(FIELD, FIELD + PACK).filter(Boolean);
  if (currentTask()?.button === 'recruit') {
    buy();
    return;
  }
  if (hand.length && (game.s.draws === 0 || hand.some((u) => u.lv > 1))) {
    modal(
      'replace',
      '替换兵营',
      `<p class="copy">还剩 ${hand.length} 张，换牌后将全部舍弃，不返还桃子。${game.cost ? '花 <b>' + game.cost + '</b> 桃子' : game.s.court.review ? '使用天子大阅' : '免费'}换五张？</p>
      <div class="dialog-actions">${button('back', '先布阵')}${button('buy', '换五张', 'green')}</div>`
    );
    return;
  }
  buy();
}
function startWave() {
  // start 成功才由 start 事件清掉呼吸窗。没有火力时等补齐阵容，不循环报错。
  if (!game.start()) {
    notice('请先布下一名能打到道路的兵将');
    return;
  }
  lastFrame = performance.now();
  delta = 0;
  updateHUD();
  save();
}
function primary() {
  if (game.s.phase === 'prep' && !rules.inProgress(game.s)) {
    startWave();
    return;
  }
  if (game.canCast) {
    activate();
    return;
  }
  notice(game.s.tactic ? '战法蓄力中' : '待敌军入场后释放', 900);
}
function changeSpeed(n) {
  pref.speed = n;
  preferences();
  updateHUD();
  sfx.play('ui');
}
function sound() {
  pref.sound = !pref.sound;
  preferences();
  if (pref.sound) {
    sfx.unlock();
    sfx.play('ui');
  }
  notice(pref.sound ? '声音已开' : '已静音', 620);
}
function modal(type, title, content, wide = false) {
  endPicking(game);
  input.cancel();
  $('notice').hidden = true;
  if (!overlay) lastFocus = document.activeElement;
  overlay = type;
  musicScene();
  pressedInDialog = false;
  $('modal').hidden = false;
  const close = ['end', 'stale', 'intro'].includes(type)
    ? ''
    : `<button class="close" data-do="back" aria-label="关闭">${icon('cross')}</button>`;
  $('sheet').dataset.page = type;
  $('sheet').className = wide ? 'wide' : type === 'end' ? 'final-report' : '';
  $('sheet').innerHTML = `${close}<h2 id="dlgTitle">${title}</h2>${content}`;
  $('sheet').scrollTop = 0;
  ($('sheet').querySelector('[data-focus]') || $('sheet').querySelector('button'))?.focus({
    preventScroll: true,
  });
}
function percent(n) {
  return +(n * 100).toFixed(1) + '%';
}
function barracksGuide() {
  const current = rules.barracksTier(game.s.defeated, game.terms),
    rows = game.terms.stages
      .map((stage, i) => {
        const odds = stage.odds
          .map((n, j) => (n ? `★${j + 1} ${percent(n)}` : ''))
          .filter(Boolean)
          .join('　');
        return `<div class="${i === current ? 'current' : ''}"><b>${stage.seal} · ${stage.name}</b><span>${odds}　谋/索 ${percent(stage.support)}　影 ${percent(stage.shadow)}</span></div>`;
      })
      .join('');
  const next =
    current < game.terms.stages.length - 1
      ? '再击退 1 位敌将升至' + game.terms.stages[current + 1].seal
      : '已达' + game.stage.name + '，牌库进入终极阶位';
  return `<p class="subtitle">已击退 ${game.s.defeated} 位敌将 · ${next}</p><div id="tierTable">${rows}</div><p class="small">铲子固定 1 星。影牌在牌库中固定 1 星，谋士与绊马索会随阶位加入牌池。</p>`;
}
function showTierBanner(defeated) {
  const tier = rules.barracksTier(defeated, game.terms);
  if (!tier) return;
  const stage = game.terms.stages[tier],
    banner = $('tierBanner');
  banner.querySelector('b').textContent = '兵营晋升 · ' + stage.seal + stage.name;
  banner.querySelector('span').textContent =
    (stage.odds[4] ? '★5 ' + percent(stage.odds[4]) : '★2 ' + percent(stage.odds[1])) +
    ' · 谋/索 ' +
    percent(stage.support) +
    ' · 影 ' +
    percent(stage.shadow);
  banner.hidden = false;
  clearTimeout(tierBannerTimer);
  tierBannerTimer = setTimeout(() => (banner.hidden = true), 2250);
  sfx.play('formation');
}
function closeModal() {
  overlay = '';
  musicScene();
  $('modal').hidden = true;
  $('sheet').innerHTML = '';
  lastFrame = performance.now();
  delta = 0;
  if (lastFocus?.isConnected && lastFocus.matches('button')) lastFocus.focus({ preventScroll: true });
  lastFocus = null;
}
function back() {
  if (['end', 'stale', 'intro'].includes(overlay)) return;
  if (overlay === 'hall') {
    if (hall.dismiss()) return;
    if (practice) {
      leavePractice();
      return;
    }
    if (tutorial.hallPage(lesson)) {
      lesson = '';
      save();
    }
  }
  const go = previous;
  previous = '';
  if (go === 'menu') menu();
  else if (go === 'end') endReport();
  else if (go === 'hall') openHall();
  else closeModal();
}
const toggle = (k, label) =>
  `<label>${label}<input type="checkbox" data-pref="${k}" ${pref[k] ? 'checked' : ''}><i></i></label>`;
function volumeControl(key, label) {
  const percent = Math.round(pref[key] * 100);
  return `<label class="volume">${label}<input type="range" min="0" max="100" step="1" data-pref="${key}" value="${percent}"><output id="${key}">${percent}%</output></label>`;
}
function menu() {
  previous = '';
  save();
  modal(
    'menu',
    '设置与存档',
    `${stats(game)}<div class="settings">
      ${toggle('sound', '游戏声音')}
      ${toggle('music', '背景音乐')}
      ${volumeControl('volume', '音效音量')}
      ${volumeControl('musicVolume', '音乐音量')}
      ${toggle('numbers', '显示伤害数字')}${toggle('quietFX', '精简特效')}
    </div>
    ${lessons.entry}
    <p class="small">${canSave ? '军府和战局保存在当前浏览器。换设备前请导出全档。' : '自动保存不可用，请导出存档。'}</p>
    <div class="dialog-actions">${button('reset', '换图重开')}<button data-focus class="btn green" data-do="back">返回战场</button></div>
    <div class="footlinks"><button data-do="guide">玩法兵书</button><button data-do="hall">军府</button><button data-do="export">导出全档</button><button data-do="import">导入存档</button></div>
    <p class="small" id="release">字镇山河 · 无尽 v${release}</p>
    <input type="file" accept=".json,application/json" id="file" hidden><p id="feedback" class="feedback" hidden></p>`
  );
}
function endReport() {
  previous = '';
  const { title, body } = report(game, profile, {
    lessonReport: tutorial.hallPage(lesson),
    receipt,
    practice,
    record: !practice && !replayed && rules.clearedWaves(game.s) > lastBest,
    best: best(),
  });
  modal('end', title, body);
}
const planChanged = () => rules.planChanged(game.s, profile);
const untouched = () => game.s.phase === 'prep' && !rules.inProgress(game.s) && !changed;
function applyToEmptyBoard() {
  // 尚未布牌时，按当前种子和新编成重新生成开局。
  const seed = game.s.seed;
  game = new rules.Game(seed, notify, null, profile);
  lastBest = best();
  hud.forgetResources();
  scene.reset(game);
  input.clearSelection();
  drawGrid();
  updateHUD();
}
function hallFooter() {
  const s = game.s;
  if (s.phase === 'ended') return { tip: '下局 · ' + nextLabel(profile), label: '再战布阵' };
  if (rules.inProgress(s)) {
    const bill = rules.estimate(profile, s);
    const tip = replayed
      ? '已结算战局，不重复发奖'
      : planChanged()
        ? '已保存 · 下局生效'
        : '本局预计 +' + bill.total + ' 军功';
    return { tip, label: planChanged() ? '换阵新局' : '返回战场' };
  }
  if (changed && planChanged()) return { tip: '已保存 · 下局生效', label: '重新布阵' };
  return { tip: nextLabel(profile), label: '去布阵' };
}
function applyPlan() {
  if (practice) {
    leavePractice();
    return;
  }
  if (tutorial.hallPage(lesson)) {
    lesson = '';
    save();
  }
  const s = game.s;
  if (s.phase === 'ended') {
    reset();
    return;
  }
  if (!planChanged()) {
    back();
    return;
  }
  if (!untouched()) {
    requestReset();
    return;
  }
  // 换战场会改路线和地形，同种子的兵营手牌不变。
  applyToEmptyBoard();
  save();
  closeModal();
  notice('已按军府编成布阵');
}
const hall = new Hall({
  profile: () => profile,
  state: () => game.s,
  apply: applyPlan,
  footer: hallFooter,
  practice: () => !!practice,
  viewed: () => {
    updateDiscoveries();
    save();
  },
  tour: (tab) => (tutorial.hallPage(lesson) ? lessons.hallLesson(tab, profile, !!practice) : null),
  navigate: (tab) => {
    if (tutorial.hallPage(lesson) && tutorial.pages.includes(tab)) {
      lesson = tutorial.hallStep(tab);
      save();
    }
  },
  commit: (paid) => {
    if (untouched() && planChanged()) applyToEmptyBoard();
    updateDiscoveries();
    save();
    if (paid) sfx.play('seal');
  },
});
function openHall() {
  previous = game.s.phase === 'ended' ? 'end' : overlay === 'menu' ? 'menu' : '';
  modal('hall', '军府', '');
  hall.open(tutorial.hallPage(lesson));
}
function requestReset() {
  const s = game.s;
  if (untouched()) {
    reset();
    return;
  }
  previous = overlay;
  const eligible = !replayed && rules.canRetire(s);
  const bill = eligible ? rules.estimate(profile, s) : null;
  const note = !rules.inProgress(s)
    ? '当前布阵将丢弃。'
    : replayed
      ? '已结算的战局不会重复发奖。'
      : bill
        ? '收兵可结算 <b>' + bill.total + ' 军功</b>，本局发现会记入字谱。'
        : '破 ' +
          rules.retireWaves +
          ' 波或坚守满 ' +
          rules.retireAt +
          ' 秒后可收兵。现在放弃不会结算军功和字谱。';
  modal(
    'confirm',
    eligible ? '收兵再战' : '换图重开',
    `<p class="copy">${note}</p>
    <p class="copy"><b>下局</b>${nextLabel(profile)}。将重新生成路线、地格和开局手牌。</p>
    <div class="dialog-actions">${button('back', '取消')}${button('fresh', eligible ? '结算并重开' : '换图重开', 'red')}</div>`
  );
}
function reset(incoming = null) {
  const bill = !incoming && !replayed && rules.canRetire(game.s) ? rules.settle(profile, game.s, true) : null;
  if (incoming || tutorial.hallPage(lesson) || lesson === 'board') lesson = '';
  if (bill && lesson === 'first') lesson = tutorial.hallStep('book');
  input.cancel();
  closeModal();
  receipt = null;
  previous = '';
  hud.reset();
  game = incoming ? new rules.Game(1, notify, incoming, profile) : newRun();
  musicScene();
  seen.add(routeKey(game.s));
  breath = restWindow(game.s);
  lastBest = best();
  replayed = profile.history.includes(game.s.seed);
  changed = !!incoming;
  undo = [];
  scene.reset(game);
  input.clearSelection();
  drawGrid();
  updateHUD();
  updateDiscoveries();
  save();
  if (tutorial.hallPage(lesson)) {
    openHall();
    return;
  }
  if (bill) {
    notice('收兵 · 军功 +' + bill.total + '　结余 ' + profile.merit, 2400);
    return;
  }
  const stone = game.s.slots.find((u) => u?.stele);
  if (!incoming && stone) {
    notice(`发现二星「${stone.k}」碑，向旁边开格可成将`, 2500);
    return;
  }
  notice(
    replayed
      ? '本局已结算，仅供重温'
      : incoming
        ? '已恢复第 ' + game.s.wave + ' 波'
        : '新路线和初始阵位已生成',
    1500
  );
}
function exportFile() {
  const state = game.s.phase === 'ended' ? rules.fresh(randomSeed(), profile) : game.s;
  const out = encode(profile, state);
  const url = URL.createObjectURL(new Blob([out], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = '字镇山河-军府' + profile.history.length + '局-' + Math.floor(state.time) + '秒.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function importFile(file) {
  if (!file) return;
  try {
    if (file.size > 1500000) throw Error();
    const data = JSON.parse(await file.text());
    if (overlay !== 'menu') return;
    const incoming = unpack(data);
    if (!incoming) throw Error();
    toImport = incoming;
    previous = 'menu';
    const copy = incoming.profile,
      already = profile.history.includes(incoming.state.seed);
    modal(
      'load',
      '读取存档',
      `<p class="copy">存档坚守 ${strTime(incoming.state.time)}，击破 ${incoming.state.kills} 人。读取将替换当前战局，不结算旧局。</p>
      <p class="copy">${already ? '本局已结算，重玩不会重复发奖。' : '只读战局会保留本机军府。'}</p>
      ${copy ? `<p class="copy"><b>全档</b>含 ${copy.history.length} 局记录、${copy.merit} 军功。恢复全档将替换本机字谱与养成，不叠加军功。</p>` : ''}
      <div class="dialog-actions">${button('back', '取消')}${button('load', copy ? '只读战局' : '确认读取', 'green')}</div>
      ${copy ? '<div class="footlinks"><button data-do="restore">恢复整份档案</button></div>' : ''}`
    );
  } catch {
    if ($('feedback')) {
      $('feedback').textContent = '无法读取，请使用本游戏导出的有效存档。';
      $('feedback').hidden = false;
    }
  }
}
function restoreProfile() {
  if (!toImport?.profile) return;
  previous = 'menu';
  modal(
    'restore',
    '替换本机军府',
    `<p class="copy">本机 ${profile.history.length} 局、${profile.merit} 军功将替换为存档的 ${toImport.profile.history.length} 局、${toImport.profile.merit} 军功。当前战局会被覆盖，建议先导出备份。</p>
    <div class="dialog-actions">${button('back', '取消')}${button('load-all', '确认替换', 'red')}</div>`
  );
}

function alarmClick() {
  if (breath && !currentTask()) {
    startWave();
    return;
  }
  detailModal(dialogs.waveInfo(game));
}
function detailModal({ title, body, bossIndex, roster }) {
  previous = '';
  modal('detail', title, body + `<div class="dialog-actions">${button('back', '返回战场', 'green')}</div>`);
  if (bossIndex !== undefined) bossPortrait($('sheet').querySelector('.boss-portrait'), bossIndex);
  if (roster) $('sheet').classList.add('final-report', 'army-report');
}
function details(i) {
  detailModal(dialogs.cellInfo(game, profile, i));
}
function inspectTactic() {
  detailModal(dialogs.tacticInfo(game));
}
function activate() {
  if (!game.useTactic()) {
    inspectTactic();
    return;
  }
  if (lesson === 'board' && game.s.wave === 1) game.s.run.tutorialCast = true;
  undo = [];
  input.clearSelection();
  drawGrid();
  updateHUD();
  save();
}
function guide() {
  if (overlay !== 'guide') previous = overlay;
  modal('guide', '布阵兵书', dialogs.guideContent(game), true);
}
function startLesson() {
  lesson = 'board';
  closeModal();
  input.select(-1);
  save();
}
function exitLesson() {
  if (practice) {
    leavePractice();
    return;
  }
  const first = lesson === 'welcome';
  lesson = '';
  if (first) {
    reset();
  } else {
    input.cancel();
    input.select(-1);
    save();
  }
  notice('设置中可随时重温教程', 2200);
}
// 演练只替换内存中的视图上下文，正式战局本身不走时，撤销栈与原战报一起保留。
function showSession() {
  input.cancel();
  closeModal();
  previous = '';
  hud.reset();
  delta = saveAfter = 0;
  scene.reset(game);
  input.clearSelection();
  drawGrid();
  updateHUD();
  updateDiscoveries();
  $('notice').hidden = true;
}
function enterPractice(jumpToHall) {
  if (practice) return;
  save();
  if (archive.conflict) return;
  practice = {
    game,
    profile,
    lesson,
    undo,
    changed,
    replayed,
    receipt,
    lastBest,
    breath,
    speed: pref.speed,
    sound: pref.sound,
  };
  breath = null;
  if (jumpToHall) {
    practiceReport(true);
    return;
  }
  profile = rules.newProfile();
  game = new rules.Game(tutorial.seed, notify, null, profile);
  undo = [];
  changed = replayed = false;
  lastBest = 0;
  receipt = null;
  lesson = 'board';
  showSession();
}
function practiceReport(jumpToHall = false) {
  const sample = tutorial.example();
  game = sample.game;
  profile = sample.profile;
  receipt = sample.receipt;
  undo = [];
  changed = replayed = false;
  lastBest = 0;
  lesson = tutorial.hallStep('book');
  showSession();
  if (jumpToHall) openHall();
  else endReport();
}
function leavePractice() {
  if (!practice) return;
  ({ game, profile, lesson, undo, changed, replayed, receipt, lastBest, breath } = practice);
  pref.speed = practice.speed;
  pref.sound = practice.sound;
  preferences();
  practice = null;
  showSession();
  if (game.s.phase === 'ended') endReport();
  else notice(game.s.phase === 'fight' ? '已回到迎敌拍' : '已回到整备拍', 1400);
}
function bind() {
  let tacticTimer;
  $('tactic').addEventListener('pointerdown', () => {
    if (!overlay && !input.pressed && !currentTask())
      tacticTimer = setTimeout(() => {
        if (!overlay && !input.pressed) inspectTactic();
      }, 440);
  });
  for (const e of ['pointerup', 'pointercancel', 'pointerleave'])
    $('tactic').addEventListener(e, () => clearTimeout(tacticTimer));
  $('tactic').addEventListener('contextmenu', (e) => e.preventDefault());
  const buttons = {
    office: openHall,
    capital: () => detailModal(dialogs.courtInfo(game)),
    tactic: inspectTactic,
    march: inspectTactic,
    roster: () => detailModal(dialogs.rosterInfo(game)),
    menu,
    sound,
    recruit: drawCard,
    primary,
    works: () => {
      input.select(-1);
      modal('detail', '天工营造', worksMenu(game));
    },
    undo: revert,
    alarm: alarmClick,
  };
  $('coachSound').addEventListener('click', () => {
    if (!overlay && !input.pressed) sound();
  });
  $('coachExit').addEventListener('click', () => {
    if (!overlay && !input.pressed) exitLesson();
  });
  for (const [id, fn] of Object.entries(buttons))
    $(id).addEventListener('click', () => {
      if (!started || overlay || input.pressed) return;
      if (!tutorial.accepts(currentTask(), id)) {
        coach.nudge();
        return;
      }
      if (!$('sites').hidden) {
        endPicking(game);
        if (id === 'works' || id === 'undo') return;
      }
      if (!['sound', 'primary', 'recruit'].includes(id)) sfx.play('ui');
      fn();
    });
  $('recruit').addEventListener('animationend', () => $('recruit').classList.remove('funded'));
  $('speed').addEventListener('click', () => {
    if (overlay || input.pressed) return;
    if (!tutorial.accepts(currentTask(), 'speed')) {
      coach.nudge();
      return;
    }
    const rates = [1, 2, 5],
      next = rates[(rates.indexOf(pref.speed) + 1) % rates.length];
    changeSpeed(next);
  });
  $('tierBadge').addEventListener('click', () => {
    if (!started || overlay || input.pressed) return;
    sfx.play('ui');
    modal('detail', '兵营阶位', barracksGuide());
  });
  // 移动端长按会先打开详情，抬手产生的点击有时落在新弹窗的按钮上。
  $('modal').addEventListener('pointerdown', (e) => {
    pressedInDialog = e.isPrimary;
  });
  $('modal').addEventListener('pointercancel', () => {
    pressedInDialog = false;
  });
  $('modal').addEventListener('click', (e) => {
    if (e.detail && !pressedInDialog) {
      e.preventDefault();
      return;
    }
    if (e.target === $('modal')) {
      back();
      return;
    }
    if (overlay === 'hall' && e.target.classList.contains('inset-dialog')) {
      hall.dismiss();
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    sfx.play('ui');
    if (overlay === 'hall' && b.dataset.h) {
      hall.handle(b);
      return;
    }
    switch (b.dataset.do) {
      case 'terrain':
        closeModal();
        move(Number(b.dataset.from), Number(b.dataset.to), b.dataset.kind);
        break;
      case 'engineer':
        closeModal();
        if (!pickSite(game, b.dataset.kind, buildAt)) notice('暂无可营造的位置');
        break;
      case 'build':
        buildAt(b.dataset.kind, Number(b.dataset.to));
        break;
      case 'deputy':
        changePrep(
          () => rules.chooseDeputy(game, b.dataset.id),
          '副诏 · ' + rules.battlefields[b.dataset.id].name
        );
        break;
      case 'war-tab':
        switchWarTab(b);
        break;
      case 'first-merit': {
        const tab = $('sheet').querySelector('.war-tabs [data-view="rank"]');
        switchWarTab(tab);
        $('battle-rank').scrollTop = 0;
        tab.focus({ preventScroll: true });
        break;
      }
      case 'deploy':
        startLesson();
        break;
      case 'skip-intro':
        exitLesson();
        break;
      case 'old-player':
        exitLesson();
        menu();
        $('file').click();
        break;
      case 'lessons':
        if (overlay !== 'guide') previous = overlay;
        modal('lessons', '新手教程', lessons.replay);
        break;
      case 'practice-board':
        enterPractice(false);
        break;
      case 'practice-hall':
        enterPractice(true);
        break;
      case 'leave':
        leavePractice();
        break;
      case 'guide':
        guide();
        break;
      case 'back':
        back();
        break;
      case 'reset':
        requestReset();
        break;
      case 'fresh':
        reset();
        break;
      case 'export':
        exportFile();
        break;
      case 'import':
        $('file').click();
        break;
      case 'load':
        reset(toImport.state);
        toImport = null;
        break;
      case 'hall':
        openHall();
        break;
      case 'restore':
        restoreProfile();
        break;
      case 'load-all':
        profile = toImport.profile;
        reset(toImport.state);
        toImport = null;
        break;
      case 'latest':
        location.reload();
        break;
      case 'buy':
        closeModal();
        buy();
        break;
    }
  });
  $('sheet').addEventListener('input', (e) => {
    const key = e.target.dataset.pref;
    if (key !== 'volume' && key !== 'musicVolume') return;
    pref[key] = Number(e.target.value) / 100;
    set(key, e.target.value + '%');
    sfx.configure(pref.sound, pref.volume, pref.musicVolume, pref.music);
    sfx.unlock();
  });
  $('sheet').addEventListener('change', (e) => {
    const k = e.target.dataset.pref;
    if (k === 'volume' || k === 'musicVolume') {
      if (!practice) store(optionsKey, pref);
      if (k === 'volume') sfx.play('move');
    } else if (['numbers', 'sound', 'music', 'quietFX'].includes(k)) {
      pref[k] = e.target.checked;
      preferences();
      if (['sound', 'music'].includes(k) && pref[k]) {
        sfx.unlock();
        if (k === 'sound') sfx.play('ui');
      }
    } else if (e.target.id === 'file') {
      importFile(e.target.files[0]);
      e.target.value = '';
    }
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      sfx.unlock();
      if (!$('hintBubble').hidden && !e.target.closest('#hintBubble')) hideHint();
      if (!overlay && !input.pressed && e.target === document.body) input.select(-1);
    },
    { capture: true }
  );
  // 键盘激活按钮、触屏抬手也给受自动播放限制的设备一次解锁机会。
  document.addEventListener('click', () => sfx.unlock(), { capture: true });
  const onHide = () => {
    sfx.setHidden(true);
    if (!started) return;
    input.cancel();
    if (game.s.phase === 'fight') {
      hud.resume();
      updateHUD();
    }
    save();
  };
  window.addEventListener('storage', (e) => {
    if (started && e.key === archiveKey && e.newValue !== archive.last) {
      archive.conflict = true;
      staleSave();
    }
  });
  function resumePage() {
    sfx.setHidden(false);
    if (started) scene.resize();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onHide();
    else resumePage();
  });
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && !document.hidden) resumePage();
  });
  window.addEventListener('blur', input.cancel);
  new ResizeObserver(() => {
    input.cancel();
    scene.resize();
  }).observe($('board'));
}
function loop(now) {
  requestAnimationFrame(loop);
  let real = Math.max(0, Math.min(0.18, (now - lastFrame) / 1000));
  lastFrame = now;
  if (overlay || document.hidden || !started) return;
  // 击退主将或虎符出城时短暂停在冲击帧。只推迟下一次固定步进，输入照常响应。
  if (scene.impact > 0) {
    const hold = Math.min(real, scene.impact);
    scene.impact -= hold;
    real -= hold;
    if (!real) return;
  }
  if (breath) {
    // 休整时棋盘静止，只有倒计时或操作状态变化才需要刷新波次栏。
    const { tenths } = breath;
    if (updateRest(real)) {
      startWave();
      scene.draw(0);
      return;
    }
    if (breath.tenths !== tenths) renderHUD();
  }
  const fighting = game.s.phase === 'fight';
  if (fighting) {
    const tempo = hud.tempo(game, input.aiming, real);
    scene.tempo = tempo;
    delta += real * tempo;
    while (delta >= STEP && game.s.phase === 'fight') {
      game.tick();
      delta -= STEP;
      if (scene.impact > 0) break;
    }
    saveAfter += real;
    if (saveAfter >= 1) save();
    updateHUD();
  }
  if (!fighting) scene.tempo = 1;
  if (fighting || scene.fx.length || scene.particles.length || scene.damaged.size || scene.needsClear)
    scene.draw(real);
}
async function init() {
  input = bindBoardInput(slots, {
    session: () => ({ game, profile, scene }),
    canPlay: () => started && !overlay && $('sites').hidden,
    currentTask,
    onSelect: () => {
      drawMarks();
      updateHUD();
    },
    onDragStart: () => {
      if (game.s.phase === 'fight') lightTip('drag', '拖牌时可安心调阵', '#board');
    },
    move,
    details,
    notice,
    nudge: () => coach.nudge(),
    pickSound: () => sfx.play('ui'),
  });
  const restore = !!saved && saved.phase !== 'ended';
  if (saved?.phase === 'ended') seen.add(routeKey(saved));
  const legacySetup = restore && !saved.run && saved.phase === 'prep';
  game = restore
    ? new rules.Game(1, notify, saved, profile)
    : lesson === 'welcome'
      ? new rules.Game(tutorial.seed, notify, null, profile)
      : newRun();
  tierAtWaveStart = rules.barracksTier(game.s.defeated, game.terms);
  lastBest = best();
  replayed = profile.history.includes(game.s.seed);
  seen.add(routeKey(game.s));
  changed = restore;
  if (
    restore &&
    saved.phase === 'prep' &&
    !rules.inProgress(saved) &&
    !saved.draws &&
    !saved.dug &&
    !saved.merges
  ) {
    const initial = rules.fresh(saved.seed, saved.run.pure ? null : profile);
    if (
      ['slots', 'path', 'open', 'ground', 'landform'].every(
        (k) => JSON.stringify(saved[k]) === JSON.stringify(initial[k])
      )
    ) {
      changed = false;
      if (legacySetup) {
        game = new rules.Game(saved.seed, notify, null, profile);
        lastBest = best();
      }
    }
  }
  breath = restWindow(game.s);
  preferences();
  sfx.setHidden(document.hidden);
  musicScene();
  sfx.preload();
  drawGrid();
  updateHUD();
  updateDiscoveries();
  await document.fonts.ready;
  scene = new Scene(game, pref.quietFX);
  coach = new Coach();
  bind();
  started = true;
  save();
  teach();
  if (lesson === 'welcome') modal('intro', '拼字成将', lessons.intro);
  else if (tutorial.hallPage(lesson)) openHall();
  else if (!restore) notice('首波点「开战」，之后自动迎敌', 2700);
  if (archive.failure || !canSave) notice(archive.failure || '自动保存不可用，可在设置里导出存档', 3500);
  document.body.classList.add('ready');
  lastFrame = performance.now();
  requestAnimationFrame(loop);
}
init();
