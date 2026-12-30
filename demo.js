import * as plaque from './src/plaque.js';
import { Game, token } from './src/rules.js';
import { Scene } from './src/render.js';
import { bosses } from './src/units.js';
import { col, pathAt, row, stepRandom } from './src/field.js';
import { generate } from './src/camps.js';

const $ = (id) => document.getElementById(id);
const palette = {
  朱砂: '#b43322',
  石青: '#1e5f74',
  金: '#d49a38',
  花青: '#236b58',
  紫: '#6c3b7a',
  月白: '#f7f0d6',
  墨: '#1d2824',
};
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
function fakeTower(k, style, color, x, y) {
  return {
    k,
    awake: true,
    x,
    y,
    left: 0,
    right: 1,
    hubs: [],
    range: 2.4,
    def: { style, skillName: k + ' · 演示', color, support: false },
    clock: { rapid: 0, drunk: 0 },
  };
}
function build(field) {
  stop();
  scene?.destroy();
  game = new Game(572291, () => {});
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
  for (const i of [a, b, 12, 17, 39, 46, 55, 56, 65, 68]) game.s.open[i] = true;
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
  game.s.slots[12] = { ...token('李', ++game.s.id, 2), stele: true };
  for (const [i, k, lv] of [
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
  for (const i of [a, b, 46, 55, 56, 65, 68, 17, 39, 12]) {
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
      tile.className = 'piece ' + (u.stele ? 'word' : u.k === '弓' ? 'basic' : 'word awake');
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
  const fly = fakeTower('赵云', 'dash', palette.石青, 4.5, 4.5);
  const roar = fakeTower('张飞', 'roar', palette.朱砂, 4.5, 4.5);
  const thunder = fakeTower('张角', 'thunder', palette.紫, 4.5, 4.5);
  const poem = fakeTower('李白', 'poem', palette.石青, 4.5, 4.5);
  function defeat(m, gain) {
    canvasEvent('kill', { m, gain, cut: true, source: '白起' });
    game.s.mobs = game.s.mobs.filter((v) => v !== m);
  }
  acts = [
    [
      0,
      () => {
        canvasEvent('formation', { group: [], newBonds: [], awakened: [t] });
        if (!low) {
          for (const n of meters) n.classList.add('stamping');
          for (const slot of pair) slot.classList.add('welding');
        }
      },
    ],
    [0.45, () => canvasEvent('merge', { a, b, formed: [] })],
    [0.75, () => canvasEvent('attack', { t: fly, targets: [a1, a2, a3], special: true })],
    [
      1.05,
      () =>
        canvasEvent('skill', {
          t: fly,
          targets: [a1, a2, a3, a4],
          skillName: '七进七出',
          skillStyle: 'dash',
          points: [a1, a2, a3, a4].map((m) => ({ x: m.x, y: m.y })),
          ordered: false,
        }),
    ],
    [
      1.65,
      () => canvasEvent('skill', { t: poem, targets: [a1, a2], skillName: '青莲剑歌', skillStyle: 'poem' }),
    ],
    [2.0, () => canvasEvent('swordWave', { t: poem, first: a1, targets: [a1, a2, a3, a4] })],
    [
      2.35,
      () =>
        canvasEvent('skill', {
          t: thunder,
          targets: [a1, a2, a3, a4, boss],
          punished: boss,
          skillName: '天公雷法',
          skillStyle: 'thunder',
        }),
    ],
    [
      2.75,
      () => {
        a3.shield = 0;
        canvasEvent('shieldBreak', { m: a3 });
      },
    ],
    [
      3.0,
      () => {
        march = null;
        game.s.zones = [];
        canvasEvent('mine', { z: trap });
      },
    ],
    [
      3.3,
      () =>
        canvasEvent('skill', {
          t: roar,
          targets: [a1, a2],
          center: { x: a2.x, y: a2.y },
          from: [a1, a2],
          r: 1.5,
          skillName: '当阳断桥',
          skillStyle: 'roar',
        }),
    ],
    [
      3.8,
      () => {
        game.windUp(boss, bosses[boss.boss]);
        canvasEvent('warning', { boss });
      },
    ],
    [
      4.15,
      () => {
        const cells = boss.cells;
        boss.prep = 0;
        boss.cells = [];
        const { skill, tag } = bosses[boss.boss];
        canvasEvent('bossSkill', { boss, skill, name: tag, cells, hitCells: cells });
      },
    ],
    [4.55, () => canvasEvent('tactic', { targets: [a1, a2, a3, boss], field })],
    [5.25, () => canvasEvent('attack', { t: archer, targets: [boss] })],
    [
      5.7,
      () =>
        canvasEvent('skill', {
          t: hammer,
          targets: [boss],
          center: boss,
          skillName: '金锤破阵',
          skillStyle: 'hammer',
        }),
    ],
    [
      6.3,
      () =>
        canvasEvent('skill', {
          t: fakeTower('李广', 'arrow', palette.金, 1.5, 2.5),
          targets: [a1],
          target: a1,
          skillName: '百步穿杨',
          skillStyle: 'volley',
        }),
    ],
    [
      6.95,
      () => {
        const from = [{ x: a4.x, y: a4.y }];
        game.displace(a4, 2.5, 1);
        canvasEvent('skill', {
          t: fakeTower('项羽', 'smash', palette.朱砂, 2.5, 6.5),
          targets: [a4],
          from,
          collisions: [],
          skillName: '力拔山兮',
          skillStyle: 'quake',
        });
      },
    ],
    [7.55, () => canvasEvent('critical', { m: a1, damage: 1888 })],
    [8, () => defeat(a1, 2)],
    [8.45, () => defeat(boss, 18)],
    [8.8, () => canvasEvent('guard', {})],
  ];
  updateState('已载入 · ' + field + ' · 点击播放');
}
function updateState(text) {
  $('demoState').textContent = text;
}
function fire() {
  march?.();
  while (index < acts.length && acts[index][0] <= clock) {
    acts[index++][1]();
    meters.forEach((node, i) => node.style.setProperty('--fill', Math.min(100, (index + 2 * i) * 6) + '%'));
    updateState(index + ' / ' + acts.length + ' · ' + $('field').value);
  }
}
function stop() {
  if (raf !== null) cancelAnimationFrame(raf);
  raf = null;
  last = null;
}
function render(now) {
  const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  fire();
  scene.draw(dt);
  if (index === acts.length && !scene.needsClear) {
    stop();
    updateState('已完成 · ' + index + ' / ' + acts.length + ' · ' + $('field').value);
    return;
  }
  raf = requestAnimationFrame(render);
}
function play() {
  if (raf !== null) return;
  if (index === acts.length && !scene.needsClear) build($('field').value);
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
$('step').addEventListener('click', () => {
  stop();
  if (index === acts.length) build($('field').value);
  // 分段推进，避免直接跳过落石、金锤着地和留下裂纹的那一帧。
  const next = acts[index][0];
  for (let remaining = next - clock; remaining > 0; remaining -= 0.08) {
    scene.draw(Math.min(0.08, remaining));
  }
  clock = next;
  fire();
  scene.draw(0.08);
  clock += 0.08;
  march?.();
  scene.draw(0);
  updateState('单步 · ' + index + ' / ' + acts.length);
});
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
// 演示在第一幕静止等候，图片加载完成后补画一次兵身和伏兵。
window.addEventListener('load', () => {
  if (raf === null && index === 0) scene.draw(0);
});
cards();
motion();
build($('field').value);
