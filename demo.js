import * as plaque from './src/plaque.js';
import { Game, token } from './src/rules.js';
import { Scene } from './src/render.js';
import { bosses, heroes, soldiers } from './src/units.js';
import { defend } from './src/court.js';
import { col, pathAt, row, stepRandom } from './src/field.js';
import { battlefields, generate } from './src/camps.js';
import { onArtReady } from './src/art.js';

const $ = (id) => document.getElementById(id);
const palette = { 朱砂: '#b43322', 花青: '#236b58', 月白: '#f7f0d6' };
let scene = null,
  game = null,
  clock = 0,
  low = matchMedia('(prefers-reduced-motion:reduce)').matches,
  raf = null,
  last = null,
  meters = [],
  acts = [],
  march = null,
  index = 0;

function cards() {
  const root = $('demoCards');
  root.replaceChildren();
  for (let lv = 1; lv <= 7; lv++) {
    const box = document.createElement('div');
    box.className = 'demo-card';
    box.dataset.kind = lv === 7 ? '将' : lv === 6 ? '影' : '兵';
    const piece = document.createElement('span');
    piece.className = 'piece ' + (lv === 7 ? 'word awake' : lv === 6 ? 'shadow' : 'basic');
    piece.dataset.lv = lv;
    piece.style.setProperty('--paint', lv > 4 ? palette.月白 : lv % 2 ? palette.花青 : palette.朱砂);
    piece.innerHTML =
      '<span class="letter">' +
      (lv === 7 ? '将' : lv === 6 ? '影' : '兵') +
      '</span><span class="rank">' +
      lv +
      '星</span>';
    box.append(piece);
    const label = document.createElement('small');
    label.textContent = lv + ' 星';
    box.append(label);
    root.append(box);
  }
}
function canvasEvent(name, p) {
  if (scene) scene.event(name, p, true);
}
function previewHero(k, x, y, awake = true) {
  const def = heroes[k];
  return { k, x, y, awake, def, range: def.range };
}
function showSkill(t, targets, extra = {}) {
  const { skillName, skillStyle } = t.def;
  canvasEvent('skill', { t, targets, skillName, skillStyle, ...extra });
}
function build(field) {
  stop();
  scene?.destroy();
  game = new Game(572291, (event, p) => {
    if (event === 'rout') canvasEvent(event, p);
  });
  // 演示镜头与牌位固定，不随正式局的战场选路变化。
  const path = [
    3, 13, 23, 33, 32, 42, 41, 51, 50, 60, 70, 71, 72, 82, 83, 84, 85, 86, 87, 88, 89, 79, 69, 59, 49, 48, 38,
    37, 36, 26, 25, 15, 5, 6, 7, 8, 9,
  ];
  const a = 34,
    b = 44,
    rng = { v: 572291 };
  game.road = new Set(path);
  game.s.path = path;
  game.s.open.fill(false);
  const squares = [a, b, 12, 14, 17, 39, 46, 55, 56, 65, 68];
  for (const i of squares) game.s.open[i] = true;
  Object.assign(
    game.s,
    generate(game.s, () => stepRandom(rng, 'v'), field)
  );
  game.s.phase = 'fight';
  game.s.mobs = [];
  game.s.bossId = bosses.findIndex((b) => b.skill === (field === '八卦阵' ? 'sima' : 'blaze'));
  if (field === '虎牢关' && !game.s.landform.includes('slope')) {
    game.s.landform[6] = game.s.landform[7] = 'slope';
  }
  game.s.slots.fill(null);
  game.s.slots[a] = token('白', ++game.s.id, 7);
  game.s.slots[b] = token('起', ++game.s.id, 7);
  // 固定地图中部留出一组混合材质的折角连营，复用正式局的阵型和绘制逻辑。
  game.s.ground[18] = 'rock';
  game.s.ground[64] = '';
  game.s.ground[68] = 'high';
  for (const i of [14, 16, 17]) game.s.ground[i] = '';
  game.s.slots[12] = { ...token('李', ++game.s.id, 2), stele: true };
  for (const [i, k, lv] of [
    [14, '索', 2],
    [17, '刀', 1],
    [46, '赵', 4],
    [55, '岳', 5],
    [56, '云', 2],
    [65, '飞', 3],
    [68, '弓', 4],
  ]) {
    game.s.slots[i] = token(k, ++game.s.id, lv);
  }
  game.rebuild();
  const t = game.towers.find((u) => u.k === '白起'),
    plan = plaque.layout(game);
  const land = $('land'),
    links = $('links');
  land.replaceChildren();
  links.replaceChildren();
  plaque.mount($('mounts'), plan);
  const pair = [];
  for (const i of squares) {
    const slot = document.createElement('span'),
      u = game.s.slots[i],
      ground = game.s.ground[i];
    slot.className = 'slot opened' + (u?.stele ? ' stele' : '');
    slot.dataset.ground = ground || '';
    slot.style.gridArea = row(i) + 1 + ' / ' + (col(i) + 1);
    plaque.decorate(slot, i, plan);
    slot.innerHTML = ground ? '<span class="terrain-base ' + ground + '"></span>' : '';
    if (u) {
      const tile = document.createElement('span');
      tile.className = 'piece ' + (u.stele ? 'word' : soldiers[u.k] ? 'basic' : 'word awake');
      if (soldiers[u.k]) tile.style.setProperty('--paint', soldiers[u.k].color);
      tile.dataset.lv = u.lv;
      tile.innerHTML =
        '<span class="letter">' +
        u.k +
        '</span><span class="rank">' +
        (u.stele ? '碑' : '★') +
        u.lv +
        '</span>';
      slot.append(tile);
    }
    if (i === a || i === b) {
      slot.style.setProperty('--pull-y', i === a ? '-.12em' : '.12em');
      slot.style.setProperty('--pull-x', '0em');
      pair.push(slot);
    }
    land.append(slot);
  }
  meters = game.towers.filter((t) => t.hero).map((t) => plaque.seal(links, t, plan));
  const archer = game.towers.find((t) => t.k === '弓'),
    hammer = game.towers.find((t) => t.k === '岳云');
  const starts = [4, 7, 8.6, 10];
  const foes = ['卒', '疾', '盾', '医'].map((k, i) => game.spawn(false, k, starts[i]));
  // 演示沿固定路线穿过左下转角，疾兵踏阵后停下，供后续招式瞄准。
  const trap = { style: 'mine', lane: 11, ...pathAt(path, 11), r: 1.55 };
  game.s.zones.push(trap);
  const stops = [7.8, trap.lane, 12.8, 14.8];
  march = () => {
    const progress = Math.min(1, clock / 3);
    foes.forEach((m, i) => {
      m.d = starts[i] + (stops[i] - starts[i]) * progress;
      Object.assign(m, pathAt(path, m.d));
    });
  };
  const boss = game.spawn(true);
  boss.d = 17;
  Object.assign(boss, pathAt(game.s.path, boss.d));
  scene = new Scene(game, low);
  clock = 0;
  index = 0;
  const [a1, a2, a3, a4] = foes;
  const fly = previewHero('赵云', 4.5, 4.5);
  const roar = previewHero('张飞', 4.5, 4.5);
  const thunder = previewHero('张角', 4.5, 4.5);
  const poem = previewHero('李白', 4.5, 4.5);
  const guan = previewHero('关羽', 3.5, 6.5, false);
  const guang = previewHero('李广', 1.5, 2.5);
  const xiang = previewHero('项羽', 2.5, 6.5);
  const mu = previewHero('李牧', 5.5, 5.5, false);
  const du = previewHero('杜甫', 4.5, 2.5);
  function defeat(m, gain) {
    canvasEvent('kill', { m, gain, cut: true, source: '白起' });
    game.s.mobs = game.s.mobs.filter((v) => v !== m);
  }
  // 触发时间、选幕名称、动作、单步时停在出招后的第几秒。
  acts = [
    [
      0,
      '连营觉醒',
      () => {
        canvasEvent('formation', { group: [], newBonds: [], awakened: [t] });
        if (!low) {
          for (const n of meters) n.classList.add('stamping');
          for (const slot of pair) slot.classList.add('welding');
        }
      },
    ],
    [0.45, '合星', () => canvasEvent('merge', { a, b, formed: [] })],
    [0.75, '枪芒', () => canvasEvent('attack', { t: fly, targets: [a1, a2, a3], special: true })],
    [
      1.05,
      fly.def.skillName,
      () => showSkill(fly, foes, { points: foes.map(({ x, y }) => ({ x, y })) }),
      0.15,
    ],
    [1.65, '李白饮酒', () => showSkill(poem, [a1, a2])],
    [2, poem.def.skillName, () => canvasEvent('swordWave', { t: poem, first: a1, targets: foes }), 0.2],
    [2.35, thunder.def.skillName, () => showSkill(thunder, [...foes, boss], { punished: boss }), 0.2],
    [
      2.75,
      '破盾',
      () => {
        a3.shield = 0;
        canvasEvent('shieldBreak', { m: a3 });
      },
    ],
    [
      3,
      '伏兵',
      () => {
        march = null;
        game.s.zones = [];
        canvasEvent('mine', { z: trap });
      },
    ],
    [3.3, roar.def.skillName, () => showSkill(roar, [a1, a2], { center: a2, from: [a1, a2], r: 1.5 })],
    [
      3.8,
      '敌将预警',
      () => {
        game.windUp(boss, bosses[boss.boss]);
        canvasEvent('warning', { boss });
      },
    ],
    [
      4.15,
      bosses[boss.boss].tag,
      () => {
        const cells = boss.cells;
        boss.prep = 0;
        boss.cells = [];
        const { skill, tag } = bosses[boss.boss];
        canvasEvent('bossSkill', { boss, skill, name: tag, cells, hitCells: cells });
      },
      0.17,
    ],
    [
      4.55,
      battlefields[field].name,
      () => canvasEvent('tactic', { targets: [a1, a2, a3, boss], field }),
      0.26,
    ],
    [5.25, '弓兵射箭', () => canvasEvent('attack', { t: archer, targets: [boss] }), 0.17],
    [5.7, hammer.def.skillName, () => showSkill(hammer, [boss], { center: boss }), 0.18],
    [6.3, guang.def.skillName, () => showSkill(guang, [a1], { target: a1 }), 0.17],
    [
      6.95,
      xiang.def.skillName,
      () => {
        const from = [{ x: a4.x, y: a4.y }];
        game.displace(a4, 2.5, 1);
        showSkill(xiang, [a4], { from, collisions: [] });
      },
    ],
    [7.55, '会心', () => canvasEvent('critical', { m: a1, damage: 1888 })],
    [8, '击破得桃', () => defeat(a1, 2)],
    [8.45, '斩将', () => defeat(boss, 18), 0.16],
    [8.72, '刀光', () => canvasEvent('attack', { t: guan, targets: [a3] })],
    [8.93, guan.def.skillName, () => showSkill(guan, [a2, a3]), 0.22],
    [9.43, mu.def.skillName, () => showSkill(mu, [a2, a3], { zone: { x: a3.x, y: a3.y, r: 1.8 } }), 0.17],
    [
      9.99,
      du.def.skillName,
      () =>
        showSkill(
          du,
          game.towers.filter((u) => u.hero)
        ),
      0.23,
    ],
    [
      10.72,
      '虎贲出城',
      () => {
        game.s.court.used = true;
        game.s.court.line = path.length - 1;
        canvasEvent('guard', {});
      },
      1.87,
    ],
  ];
  const select = $('act');
  select.replaceChildren(new Option('战场全貌', '0'));
  acts.forEach(([, name], i) => select.add(new Option(i + 1 + ' · ' + name, String(i + 1))));
  updateState('已载入 · ' + field + ' · 点击播放');
}
function updateState(text) {
  $('demoState').textContent = text;
}
function fire() {
  march?.();
  while (index < acts.length && acts[index][0] <= clock) {
    acts[index++][2]();
    $('act').value = String(index);
    meters.forEach((node, i) => node.style.setProperty('--fill', Math.min(100, (index + 2 * i) * 6) + '%'));
    updateState(index + ' / ' + acts.length + ' · ' + $('field').value);
  }
}
function stop() {
  if (raf !== null) cancelAnimationFrame(raf);
  raf = null;
  last = null;
}
function advance(dt) {
  if (game.s.court.line !== null) defend(game, dt);
  scene.draw(dt);
}
function complete() {
  return index === acts.length && game.s.court.line === null && !scene.needsClear;
}
function render(now) {
  const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  fire();
  advance(dt);
  if (complete()) {
    stop();
    updateState('已完成 · ' + index + ' / ' + acts.length + ' · ' + $('field').value);
    return;
  }
  raf = requestAnimationFrame(render);
}
function play() {
  if (raf !== null) return;
  if (complete()) build($('field').value);
  updateState('播放中 · ' + $('field').value);
  raf = requestAnimationFrame(render);
}
function motion() {
  document.body.classList.toggle('quiet', low);
  $('motion').setAttribute('aria-pressed', String(low));
  $('motion').textContent = low ? '低动效 · 开' : '低动效';
  if (scene) scene.reduced = low;
}
$('play').addEventListener('click', play);
$('pause').addEventListener('click', () => {
  stop();
  updateState('已暂停 · ' + $('field').value);
});
function stepTo(target) {
  stop();
  if (target <= index) build($('field').value);
  if (!target) return;
  while (index < target) {
    const next = acts[index][0];
    // 跳转时仍按时间顺序触发行军、击破等事件，保持后续播放连贯。
    for (let remaining = next - clock; remaining > 0; remaining -= 0.08) {
      advance(Math.min(0.08, remaining));
    }
    clock = next;
    fire();
  }
  const hold = acts[index - 1][3] ?? 0.08;
  advance(hold);
  clock += hold;
  march?.();
  scene.draw(0);
  updateState('单步 · ' + index + ' / ' + acts.length + ' · ' + acts[index - 1][1]);
}
$('step').addEventListener('click', () => stepTo((index % acts.length) + 1));
$('act').addEventListener('change', (e) => stepTo(Number(e.target.value)));
$('field').addEventListener('change', (e) => build(e.target.value));
$('motion').addEventListener('click', () => {
  low = !low;
  motion();
});
function setTilt(deg) {
  const frame = $('frame'),
    val = $('tiltVal');
  if (frame && frame.style && frame.style.setProperty) frame.style.setProperty('--tilt', deg + 'deg');
  if (val) val.textContent = deg + '°';
}
const tilt = $('tilt');
if (tilt) {
  tilt.addEventListener('input', (e) => setTilt(Number(e.target.value) || 0));
  setTilt(Number(tilt.value) || 14);
}
window.addEventListener('resize', () => scene.resize());
// 切换到八卦阵后若立刻选中定军，迟到的贴图也能替换暂停帧中的手绘阵纹。
onArtReady((name) => {
  if (name === 'formation' && scene && raf === null && scene.fx.some((f) => f.type === 'sigil'))
    scene.draw(0);
});
// 演示在第一幕静止等候，图片加载完成后补画一次兵身和伏兵。
window.addEventListener('load', () => {
  if (raf === null && index === 0) scene.draw(0);
});
cards();
motion();
build($('field').value);
