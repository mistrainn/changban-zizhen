import * as plaque from './src/plaque.js';
import { Game, newProfile, token } from './src/rules.js';
import { landmark } from './src/ui.js';
import { Scene } from './src/render.js';
import { bossPortrait } from './src/pieces.js';
import { renderCapital } from './src/emblems.js';
import { bosses, heroes, soldiers } from './src/units.js';
import { defend } from './src/court.js';
import { col, pathAt, row, SHADOW, stepRandom } from './src/field.js';
import { battlefields, generate } from './src/camps.js';
import { onArtReady, preloadArt, skillArt } from './src/art.js';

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
  bossChoice = null,
  march = null,
  index = 0;

function bossCards() {
  const root = $('demoBosses');
  bosses.forEach((def, id) => {
    const button = document.createElement('button');
    const image = document.createElement('canvas');
    image.width = 288;
    image.height = 240;
    button.type = 'button';
    button.setAttribute('aria-label', def.name + ' · ' + def.tag);
    button.addEventListener('click', () => {
      // 同一幕横向比较敌将。斩将之后换人则回到出场画面。
      const target = !$('hero').value && game.s.mobs.some((m) => m.k === '将') ? index : 0;
      $('hero').value = '';
      bossChoice = id;
      build($('field').value);
      if (target) stepTo(target);
    });
    button.append(image);
    root.append(button);
    bossPortrait(image, id);
  });
}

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
// 试招使用正式战斗的索敌、技能和攻击事件。演示对象独立于存档，只推进画面和增益计时。
function heroActs(t) {
  const army = ['医', '疾', '卒', '盾', '卒'].map((k, i) => {
    const m = game.spawn(false, k, 12.1 + i * 1.2);
    m.max = m.hp = 100000;
    return m;
  });
  if (t.k === '吴广' && t.awake) game.ignite(army[3], 3, 50, false, t);
  // 枪挑追击需要先命中受控目标。
  if (t.k === '马超') army[3].freeze = 1;
  const frames = [
    [
      0,
      t.awake?.[0] || t.def.skillName,
      () => game.castSkill(t, game.targets(t)),
      t.k === '马超' ? 0.18 : 0.25,
    ],
  ];
  if (t.k === '李白') frames.push([0.72, '醉剑', () => game.attack(t, game.targets(t)), 0.16]);
  if (t.k === '马良') {
    frames.push([
      0.85,
      '墨龙追击',
      () => {
        for (const ally of game.towers) {
          if (ally.clock.inkDragon) game.attack(ally, game.targets(ally));
        }
      },
      0.16,
    ]);
  }
  return frames;
}
function build(field) {
  stop();
  scene?.destroy();
  const hero = $('hero').value;
  const awake = $('awaken').getAttribute('aria-pressed') === 'true';
  $('awaken').disabled = $('recast').disabled = !hero;
  // 用独立的三级阿斗展示缓兵路段，无需读取玩家的军府和存档。
  const profile = newProfile();
  profile.rulers.han = 3;
  game = new Game(
    572291,
    (event, p) => {
      if (
        event === 'rout' ||
        event === 'bossSkill' ||
        (hero && ['attack', 'swordWave', 'skill', 'shieldBreak'].includes(event))
      )
        canvasEvent(event, p);
      if (event === 'guardEnd') renderCapital(game);
    },
    null,
    profile
  );
  // 演示镜头与牌位固定，不随正式局的战场选路变化。
  const path = hero
    ? [
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 19, 29, 28, 27, 26, 25, 24, 23, 22, 21, 31, 32, 33, 43, 42, 41, 40, 50,
        60, 70, 71, 72, 82, 83, 84, 85, 86, 87, 88, 89, 79, 69, 59, 49, 48, 38,
      ]
    : [
        3, 13, 23, 33, 32, 42, 41, 51, 50, 60, 70, 71, 72, 82, 83, 84, 85, 86, 87, 88, 89, 79, 69, 59, 49, 48,
        38, 37, 36, 26, 25, 15, 5, 6, 7, 8, 9,
      ];
  const a = 34,
    b = 44,
    rng = { v: 572291 };
  game.road = new Set(path);
  game.s.path = path;
  game.s.open.fill(false);
  const squares = [a, b, 39, 46, 55, 56, 63, 65, 68];
  if (!hero) squares.push(12, 14, 17);
  if (hero === '马良') squares.push(36);
  for (const i of squares) game.s.open[i] = true;
  Object.assign(
    game.s,
    generate(game.s, () => stepRandom(rng, 'v'), field)
  );
  game.s.phase = 'fight';
  game.s.mobs = [];
  const defaultBoss = { 官渡: '陆逊', 八卦阵: '司马懿', 虎牢关: '吕布' };
  game.s.bossId = bossChoice ?? bosses.findIndex((b) => b.name === defaultBoss[field]);
  const enemy = bosses[game.s.bossId];
  $('bossSkill').textContent = enemy.name + ' · ' + enemy.tag;
  Array.from($('demoBosses').children).forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === game.s.bossId));
  });
  if (field === '虎牢关' && !game.s.landform.includes('slope')) {
    game.s.landform[6] = game.s.landform[7] = 'slope';
  }
  // 演示的伏兵固定在左下转角，官渡火油挪到同一条路的下段。
  if (game.s.landform[71] === 'oil') {
    game.s.landform[71] = game.s.landform[72] = '';
    game.s.landform[84] = game.s.landform[85] = 'oil';
  }
  // 试招只保留下半场的路格摆件，让上方的敌阵和水墨落点清晰可见。
  if (hero) game.s.landform.fill('', 21, 30);
  game.s.slots.fill(null);
  const stars = hero && !awake ? 2 : 7;
  game.s.slots[a] = token(hero[0] || '白', ++game.s.id, stars);
  game.s.slots[b] = token(hero[1] || '起', ++game.s.id, stars);
  // 保证墨龙赋能后有远射兵能实际接敌，便于比较单龙和双龙追击。
  if (hero === '马良') game.s.slots[36] = token('弓', ++game.s.id, 7);
  // 固定地图中部留出一组混合材质的折角连营，复用正式局的阵型和绘制逻辑。
  const sites = { 18: 'rock', 20: 'high', [hero ? 61 : 29]: 'chest', 52: 'focus', 67: 'inkwell', 74: 'camp' };
  game.s.ground.fill('');
  Object.assign(game.s.ground, sites);
  game.s.ground[68] = 'high';
  if (!hero) {
    game.s.slots[12] = { ...token('李', ++game.s.id, 2), stele: true };
    game.s.slots[14] = token('索', ++game.s.id, 2);
    game.s.slots[17] = token('刀', ++game.s.id, 1);
  }
  for (const [i, k, lv] of [
    [46, '赵', 4],
    [55, '岳', hero === '马良' ? 4 : 5],
    [56, '云', 2],
    [63, SHADOW, 3],
    [65, '飞', 3],
    [68, '弓', 4],
  ]) {
    game.s.slots[i] = token(k, ++game.s.id, lv);
  }
  game.rebuild();
  renderCapital(game);
  const t = game.towers.find((u) => u.left === a && u.right === b),
    plan = plaque.layout(game);
  const land = $('land'),
    links = $('links');
  land.replaceChildren();
  links.replaceChildren();
  plaque.mount($('mounts'), plan);
  const pair = [];
  for (const i of [...squares, ...Object.keys(sites).map(Number)]) {
    const slot = document.createElement('span'),
      u = game.s.slots[i],
      ground = game.s.ground[i];
    slot.className = (game.s.open[i] ? 'slot opened' : 'slot locked') + (u?.stele ? ' stele' : '');
    slot.dataset.ground = ground || '';
    slot.style.gridArea = row(i) + 1 + ' / ' + (col(i) + 1);
    plaque.decorate(slot, i, plan);
    if (ground)
      slot.innerHTML = game.s.open[i]
        ? '<span class="terrain-base ' + ground + '"></span>'
        : landmark(ground);
    if (u) {
      const tile = document.createElement('span');
      const kind = u.stele ? 'word' : u.k === SHADOW ? 'shadow' : soldiers[u.k] ? 'basic' : 'word awake';
      tile.className = 'piece ' + kind;
      if (soldiers[u.k]) tile.style.setProperty('--paint', soldiers[u.k].color);
      tile.dataset.lv = u.lv;
      tile.innerHTML =
        '<span class="letter">' +
        u.k +
        '</span><span class="rank">' +
        (u.stele ? '碑' : u.k === SHADOW ? '' : '★') +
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
  clock = index = 0;
  if (hero) {
    march = null;
    acts = heroActs(t);
    scene = new Scene(game, low);
    updateActs(field);
    return;
  }
  const archer = game.towers.find((t) => t.k === '弓'),
    hammer = game.towers.find((t) => t.k === '岳云');
  const starts = [4, 7, 8.6, 10];
  const foes = ['卒', '疾', '盾', '医'].map((k, i) => game.spawn(false, k, starts[i]));
  // 疾兵踏阵后再走一格，让开地上的伏兵残印。
  const trap = { style: 'mine', lane: 11, ...pathAt(path, 11), r: 1.55 };
  game.s.zones.push(trap);
  const stops = [7.8, trap.lane, 12.8, 14.8];
  march = () => {
    const progress = Math.min(1, clock / 3);
    foes.forEach((m, i) => {
      m.d = starts[i] + (stops[i] - starts[i]) * progress;
      if (m.k === '疾' && clock > 3) m.d += Math.min(1, (clock - 3) / 0.48);
      Object.assign(m, pathAt(path, m.d));
    });
    if (clock >= 3.48) march = null;
  };
  const boss = game.spawn(true, null, 25);
  scene = new Scene(game, low);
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
      '首次觉醒',
      () => {
        canvasEvent('formation', { group: [], newBonds: [], awakened: [t], firstAwakening: true });
        if (!low) {
          for (const n of meters) n.classList.add('stamping');
          for (const slot of pair) slot.classList.add('welding');
        }
      },
    ],
    [
      0.45,
      '三将连营',
      () => {
        canvasEvent('merge', { a, b, formed: [] });
        const group = game.towers.filter((u) => u.hero && u !== t);
        canvasEvent('formation', { group, newBonds: [], awakened: [] });
      },
      0.16,
    ],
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
        game.s.zones = [];
        canvasEvent('mine', { z: trap });
      },
    ],
    [3.3, roar.def.skillName, () => showSkill(roar, [a1, a2], { center: a2, from: [a1, a2], r: 1.5 })],
    [
      3.8,
      '敌将预警',
      () => {
        // 固定镜头里的四名小兵在对侧，给一统六合留两名随行部下。
        if (enemy.skill === 'qin') {
          game.spawn(false, '卒', boss.d - 2.2);
          game.spawn(false, '疾', boss.d + 1.9);
          boss.hp = Math.round(boss.max * 0.7);
        }
        game.windUp(boss, enemy);
        canvasEvent('warning', { boss });
      },
    ],
    [
      4.15,
      enemy.tag,
      () => {
        game.triggerBossSkill(boss, boss.prep);
        game.s.mobs = game.s.mobs.filter((mob) => mob.hp > 0);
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
    [8, '白起斩杀得桃', () => defeat(a1, 2), 0.21],
    [8.45, '斩将', () => defeat(boss, 18), 0.16],
    [8.72, '刀光', () => canvasEvent('attack', { t: guan, targets: [a3] })],
    [8.93, guan.def.skillName, () => showSkill(guan, [a2, a3]), 0.22],
    [
      9.43,
      mu.def.skillName,
      () => {
        const zone = { style: 'rain', x: a3.x, y: a3.y, r: 1.8, ttl: 4 };
        game.s.zones.push(zone);
        showSkill(mu, [a2, a3], { zone });
      },
      0.17,
    ],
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
        renderCapital(game);
        canvasEvent('guard', {});
      },
      1.83,
    ],
  ];
  updateActs(field);
}
function updateActs(field) {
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
  for (const t of game.towers) {
    if (t.clock.inkDragon) t.clock.inkDragon = Math.max(0, t.clock.inkDragon - dt);
  }
  for (const z of game.s.zones) {
    if (z.style === 'rain' || z.style === 'inkShoal') {
      z.ttl -= dt;
      if (z.ttl <= 0) game.s.zones = game.s.zones.filter((item) => item !== z);
    }
  }
  scene.draw(dt);
}
function complete() {
  return (
    index === acts.length &&
    game.s.court.line === null &&
    !scene.needsClear &&
    !game.s.zones.some((z) => z.style === 'inkShoal') &&
    !game.towers.some((t) => t.clock.inkDragon)
  );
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
function previewSelection() {
  build($('field').value);
  if ($('hero').value) stepTo(1);
}
for (const name of Object.keys(skillArt)) {
  $('hero').add(new Option(name + ' · ' + heroes[name].skillName, name));
}
$('hero').addEventListener('change', previewSelection);
$('awaken').addEventListener('click', () => {
  const button = $('awaken');
  button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
  previewSelection();
});
$('recast').addEventListener('click', () => {
  build($('field').value);
  play();
});
$('field').addEventListener('change', () => {
  bossChoice = null;
  previewSelection();
});
$('bossSkill').addEventListener('click', () => {
  if ($('hero').value) {
    $('hero').value = '';
    build($('field').value);
  }
  stepTo(acts.findIndex(([, name]) => name === bosses[game.s.bossId].tag) + 1);
});
$('motion').addEventListener('click', () => {
  low = !low;
  motion();
  if ($('hero').value && raf === null && index) stepTo(index);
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
window.addEventListener('resize', () => scene?.resize());
// 切换到八卦阵后若立刻选中定军，迟到的贴图也能替换暂停帧中的手绘阵纹。
onArtReady((name) => {
  if (name === 'formation' && scene && raf === null && scene.fx.some((f) => f.type === 'sigil'))
    scene.draw(0);
});
// 首屏载入期间也可选幕。图片和字体就绪后补画当前暂停帧。
window.addEventListener('load', () => {
  if (raf === null) scene?.draw(0);
});
cards();
bossCards();
motion();
const options = new URLSearchParams(location.search);
const requested = options.get('hero');
if (Object.hasOwn(skillArt, requested)) $('hero').value = requested;
if (options.has('awake')) $('awaken').setAttribute('aria-pressed', 'true');
previewSelection();
preloadArt([...Object.values(skillArt), 'inkpool']).then(() => {
  // 弱网下可能在图片到达前已经切将或选幕，补画当前定格即可。
  if ($('hero').value && raf === null && index) stepTo(index);
});
