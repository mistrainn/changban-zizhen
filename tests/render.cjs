// tests/render.cjs — 离线冒烟：渲染层不改规则状态、不吐非有限数值、save/restore 守恒。运行：node tests/render.cjs
'use strict';
const assert = require('assert/strict');
const { C, ctxs } = require('./canvas.cjs');

let notified = 0;
const g = new C.Game(572291, () => {
  notified++;
});
assert.ok(g && g.s, 'Game 应暴露 g.s');
const totalCalls = () => ctxs.reduce((n, c) => n + c.calls(), 0);
let frames = 0;
for (const field of ['官渡', '八卦阵', '虎牢关']) {
  g.s.field = field;
  g.s.mobs = [];
  const mobs = ['卒', '盾', '疾', '医'].map((t) => {
    const u = g.spawn(false, t, 5);
    assert.ok(u && typeof u === 'object', `spawn ${t} 应返回单位`);
    return u;
  });
  const m = mobs[0];
  const shield = mobs[1];
  g.s.bossId = 0;
  const boss = g.spawn(true);
  assert.ok(boss && typeof boss === 'object', 'spawn(true) 应返回 boss');
  g.windUp(boss, C.bosses[boss.boss]);
  assert.ok(boss.prep > 0, 'boss 蓄力应设置 boss.prep');
  assert.ok(Array.isArray(boss.cells), 'boss 蓄力应设置 boss.cells');
  const before = totalCalls();
  const scene = new C.Scene(g);
  assert.ok(totalCalls() > before, `new C.Scene 应在 ${field} 画板面`);
  scene.event('hit', { m, damage: 2, special: true }, true);
  scene.event('shieldBreak', { m: shield }, true);
  scene.event('kill', { m, gain: 2, recover: false, cut: true, source: '白起' }, true);
  scene.event('tactic', { targets: g.s.mobs, field: g.s.field, name: '战法' }, true);
  const snap = JSON.stringify(g.s);
  for (const r of [false, true, false]) {
    scene.reduced = r;
    for (let i = 0; i < 12; i++) {
      scene.draw(1 / 60);
      frames++;
    }
    assert.equal(JSON.stringify(g.s), snap, `${field} reduced=${r}：绘制改了规则状态`);
    assert.ok(
      ctxs.every((c) => c.depth() === 0),
      `${field} reduced=${r}：save/restore 不守恒`
    );
  }
}
assert.equal(frames, 108);
assert.ok(ctxs.length > 0 && ctxs.every((c) => c.depth() === 0));
console.log(`ok render smoke · 3 场 × 36 帧 · ctx×${ctxs.length} · 回调 ${notified} 次`);

// 用真实攻击、施法和死亡事件检查每位武将的渲染参数，覆盖连锁、空目标辅助和高倍速。
for (const name of C.names)
  for (const lv of [1, 7]) {
    const game = new C.Game(2907),
      s = game.s;
    s.slots.fill(null);
    const lane = s.path.findIndex(
      (cell, d) =>
        d > 4 && C.near[cell].some((i) => game.onLand(i) && C.forward(i).some((j) => game.onLand(j)))
    );
    const left = C.near[s.path[lane]].find((i) => game.onLand(i) && C.forward(i).some((j) => game.onLand(j)));
    const right = C.forward(left).find((j) => game.onLand(j));
    for (const [n, i] of [left, right].entries()) {
      s.open[i] = true;
      s.slots[i] = C.token(name[n], ++s.id, lv);
    }
    s.phase = 'fight';
    game.rebuild();
    const unit = game.towers[0],
      scene = new C.Scene(game),
      events = [];
    assert.equal(!!unit.awake, lv === 7);
    game.emit = (e, p) => {
      events.push(e);
      scene.event(e, p, true);
    };
    const enemies = ['盾', '卒', '疾', '医'].map((k, i) => game.spawn(false, k, lane + i * 0.12));
    for (const m of enemies) m.hp = m.max = 1e7;
    game.castSkill(unit, game.targets(unit));
    assert.ok(events.includes('skill'), name);
    game.attack(unit, game.targets(unit));
    if (name === '岳云') assert.equal(events.filter((e) => e === 'shieldBreak').length, 1);
    if (name === '韩信') scene.event('mine', { z: s.zones[0] }, true);
    if (name === '白起') {
      enemies[0].hp = 1e4;
      game.damageMob(enemies[0], 1, unit, true, 1, lv === 1);
      assert.ok(scene.fx.some((f) => f.type === 'remains' && f.cut));
      assert.ok(scene.stains.some((f) => f.kind === 'blood'));
    }
    const snap = JSON.stringify(s);
    for (let frame = 0; frame < 55; frame++) scene.draw(0.03);
    assert.equal(JSON.stringify(s), snap, name);
    assert.equal(scene.fx.length, 0);
    assert.ok(
      ctxs.every((c) => !c.depth()),
      name
    );
  }
const stress = new C.Scene(g);
stress.tempo = 5;
for (let i = 0; i < 90; i++) stress.event('mine', { z: { x: 4, y: 3, r: 1.55 } }, true);
assert.equal(stress.stains.length, 25);
assert.ok(stress.particles.length <= 58);
for (let i = 0; i < 100; i++) stress.draw(0.04);
assert.equal(stress.stains.length, 0);
assert.equal(stress.needsClear, false);
stress.reduced = true;
stress.event('mine', { z: { x: 4, y: 3, r: 1.55 } }, true);
assert.equal(stress.stains.length + stress.fx.length + stress.particles.length, 0);
console.log('通过 · 18 位名将普通与觉醒、战痕回收、五倍速粒子上限与精简特效');

// 会心小于一万时也必须用可测量长度的文字计算印章位置。
const feedback = new C.Scene(g, false);
const target = g.s.mobs[0];
for (const damage of [0, 1, 1888.4, 9999, 10000, 199999]) {
  feedback.event('critical', { m: target, damage }, true);
  feedback.draw(0.1);
  feedback.draw(1);
}
feedback.event('guard', {}, true);
feedback.event('mine', { z: { x: 4, y: 3, r: 1.55 } }, true);
feedback.event('hit', { m: target, damage: 8 }, true);
assert.ok(feedback.stains.length && feedback.particles.length && feedback.impact && feedback.damaged.size);
feedback.reduced = true;
feedback.event('hit', { m: target, damage: 8 }, true);
assert.equal(
  feedback.stains.length +
    feedback.particles.length +
    feedback.damaged.size +
    feedback.impact +
    feedback.shake,
  0
);
assert.ok(feedback.fx.some((f) => f.type === 'damage'));
assert.ok(feedback.fx.every((f) => ['damage', 'skillTag'].includes(f.type)));
feedback.reduced = false;
assert.equal(feedback.stains.length + feedback.particles.length, 0);

// 短线保留笔锋，长直线分段受控。
const pen = feedback.fg;
let segments = 0;
const lineTo = pen.lineTo;
pen.lineTo = (...args) => {
  segments++;
  lineTo(...args);
};
C.ink.brush(
  pen,
  [
    { x: 0, y: 0 },
    { x: 9, y: 0 },
  ],
  5,
  '#236b58'
);
assert.ok(segments >= 16);
segments = 0;
C.ink.brush(
  pen,
  [
    { x: 0, y: 0 },
    { x: 960, y: 0 },
  ],
  5,
  '#236b58'
);
assert.ok(segments > 0 && segments < 500);
delete pen.lineTo;
assert.ok(ctxs.every((c) => !c.depth()));
console.log('通过 · 会心数字、战中切换低动效、长短笔触采样');

// 用相同的「白」同时拼两组李白和白起，覆盖十字、T、L、单将与完全拆散。
{
  const game = new C.Game(572291, () => {}),
    s = game.s;
  s.slots.fill(null);
  s.ground.fill('');
  s.ground[55] = 'high';
  for (const [i, k, lv] of [
    [45, '李', 5],
    [54, '李', 4],
    [55, '白', 2],
    [56, '起', 3],
    [65, '起', 6],
    [68, '白', 2],
  ]) {
    s.open[i] = true;
    s.slots[i] = C.token(k, ++s.id, lv);
  }
  game.rebuild();
  const check = (directions, corners) => {
    const plan = C.plaque.layout(game),
      root = {};
    assert.equal(plan, C.plaque.layout(game), '重复渲染应复用本轮布局');
    assert.deepEqual(plan.cells.get(55)?.joins, directions);
    C.plaque.mount(root, plan);
    if (!directions) {
      assert.equal(root.innerHTML, '');
      return;
    }
    assert.equal(plan.teams.length, 1);
    assert.equal(plan.teams[0].lift, 0);
    assert.equal(plan.teams[0].high, true);
    assert.deepEqual(
      plan.teams[0].loops.map((l) => l.length),
      [corners]
    );
    assert.doesNotMatch(root.innerHTML, /NaN|Infinity|undefined/);
  };
  check(['t', 'r', 'b', 'l'], 12);
  assert.equal(game.put(68, 55).type, 'merge');
  assert.equal(s.slots[55].lv, 3);
  check(['t', 'r', 'b', 'l'], 12);
  s.hexes[45] = { skill: 'sima', left: 1 };
  game.rebuild();
  check(['r', 'b', 'l'], 8);
  s.hexes[45] = null;
  game.rebuild();
  check(['t', 'r', 'b', 'l'], 12);
  assert.equal(game.put(45, 68).type, 'move');
  check(['r', 'b', 'l'], 8);
  for (const [i, joins, n] of [
    [54, ['r', 'b'], 6],
    [56, ['b'], 4],
    [65, undefined, 0],
  ]) {
    s.slots[i] = null;
    game.rebuild();
    check(joins, n);
  }
  const ring = [11, 12, 13, 23, 33, 32, 31, 21];
  const team = ring.map((left, n) => ({ left, right: ring[(n + 1) % ring.length] }));
  const hollow = C.plaque.layout({ s, groups: [team] });
  assert.deepEqual(
    hollow.teams[0].loops.map((l) => l.length),
    [4, 4],
    '内孔也要闭合'
  );
  const edge = C.plaque.layout({ s, groups: [[{ left: 9, right: 10 }]] });
  assert.deepEqual(edge.cells.get(9).joins, [], '换行处不能误连');
}
console.log('通过 · 十字、T、L、混星、高台、冻结拆营、单字合星与轮廓内孔');

{
  const game = new C.Game(572291, () => {}),
    scene = new C.Scene(game);
  const first = game.spawn(false, '卒', 1),
    second = game.spawn(false, '盾', 2),
    boss = game.spawn(true);
  Object.assign(first, { x: 3, y: 6 });
  Object.assign(second, { x: 4, y: 2 });
  Object.assign(boss, { x: 5, y: 2 });
  const original = game.s.mobs.slice(),
    draw = C.drawEnemy,
    seen = [];
  C.drawEnemy = (c, m, sc, air) => {
    seen.push({ m, air });
    draw(c, m, sc, air);
  };
  try {
    scene.draw(0);
    assert.deepEqual(
      seen.map((v) => v.m),
      [second, boss, first]
    );
    assert.deepEqual(game.s.mobs, original);
    const t = { k: '项羽', x: 2, y: 2, range: 2 };
    scene.event('skill', {
      t,
      targets: [first],
      from: [{ x: 1, y: 4 }],
      collisions: [],
      skillStyle: 'quake',
      skillName: '力拔山兮',
    });
    scene.draw(0.19);
    seen.length = 0;
    scene.draw(0);
    const airborne = seen.filter((v) => v.m === first);
    assert.equal(airborne.length, 1);
    assert.equal(airborne[0].air.h, 72);
    assert.equal(airborne[0].air.y, 5 * 96);
    assert.equal(first.y, 6);
  } finally {
    C.drawEnemy = draw;
  }
  scene.reset(game);
  const source = { x: 310, y: 390 },
    q = { x: 310, y: 190 };
  scene.add('arrow', source, 1, { q, color: '#d49a38' });
  const f = scene.fx[0];
  scene.draw(0.5);
  scene.draw(0);
  assert.equal(f.pose.x, 310, '竖直射箭时抛物线不能朝侧面弯');
  assert.equal(f.pose.y, 290);
  assert.ok(f.pose.h > 0);
  f.t = f.d;
  scene.draw(0);
  assert.equal(f.pose.h, 0);
  assert.equal(f.pose.y, q.y);
  assert.ok(ctxs.every((c) => c.depth() === 0));
}
console.log('通过 · 兵棋纵深与同排敌将、击飞单次绘制、抛射顶点与着地');

{
  const w = 600,
    h = 540,
    ox = 420,
    oy = 340;
  for (const [tilt, depth] of [
    [0, 1480],
    [9, 1180],
    [13, 1480],
    [14, 1480],
    [14, 1180],
    [22, 1200],
  ]) {
    const rad = (tilt * Math.PI) / 180,
      sin = Math.sin(rad),
      cos = Math.cos(rad);
    const project = (cx, cy) => {
      const u = (cx / C.COLS - 0.5) * w,
        v = (cy / C.ROWS - 0.5) * h;
      const s = tilt ? depth / (depth - v * sin) : 1;
      return { x: ox + u * s, y: oy + v * cos * s };
    };
    const tl = project(0, 0),
      br = project(C.COLS, C.ROWS),
      bl = project(0, C.ROWS);
    const rect = {
      left: bl.x,
      right: br.x,
      top: tl.y,
      bottom: br.y,
      width: br.x - bl.x,
      height: br.y - tl.y,
    };
    const view = { rect, w, h, tilt, depth };
    for (const [cx, cy] of [
      [0, 0],
      [10, 0],
      [0, 9],
      [10, 9],
      [5, 4.5],
      [2.3, 1.7],
      [8.6, 7.4],
    ]) {
      const p = project(cx, cy),
        got = C.plaque.unproject(p.x, p.y, view);
      assert.ok(Math.abs(got.cx - cx) < 1e-6 && Math.abs(got.cy - cy) < 1e-6, `tilt=${tilt} (${cx},${cy})`);
    }
  }
}
console.log('通过 · 沙盘 0°~22° 透视逆投影命中精度');

// 题字按真实帧时间收束，倍速和精简模式不缩短时长。连营与首次觉醒同帧用一枚合印。
for (const quiet of [false, true])
  for (const rate of [1, 2, 3]) {
    const game = new C.Game(9),
      s = game.s;
    s.slots.fill(null);
    s.ground.fill('');
    const put = (i, k, lv = 1) => (s.slots[i] = C.token(k, ++s.id, lv));
    for (const [i, k, lv] of [
      [13, '张'],
      [23, '飞'],
      [22, '岳', 3],
      [32, '云'],
      [31, '赵'],
    ])
      put(i, k, lv);
    game.rebuild();
    const scene = new C.Scene(game, quiet);
    scene.tempo = rate;
    const check = (title, seal) => {
      const before = JSON.stringify(s);
      const tags = () => scene.fx.filter((f) => f.type === 'inscription');
      assert.equal(tags().length, 1);
      assert.equal(tags()[0].text, title);
      assert.equal(tags()[0].seal, seal);
      assert.equal(tags()[0].d, 0.5);
      scene.draw(0.2);
      scene.draw(0.29);
      assert.equal(tags().length, 1);
      scene.draw(0.011);
      assert.equal(tags().length, 0);
      scene.draw(0.6);
      assert.equal(JSON.stringify(s), before);
      assert.ok(ctxs.every((c) => c.depth() === 0));
      if (quiet) assert.equal(scene.particles.length, 0);
    };
    const group = game.groups[0],
      awakened = game.towers.filter((t) => t.awake);
    scene.event('formation', { group: group.slice(0, 3), awakened: [], newBonds: [] });
    check('三将连营', '合');
    scene.event('formation', { group, awakened, newBonds: [], firstAwakening: true });
    check('四将连营', '觉醒');
    scene.event('formation', { awakened, newBonds: [], firstAwakening: true });
    check('觉醒', '初');
    scene.event('formation', { awakened, newBonds: [], firstAwakening: false });
    assert.ok(!scene.fx.some((f) => f.type === 'inscription'));
    scene.draw(1);
    game.emit = (ev, p) => scene.event(ev, p, true);
    const m = game.spawn(false, '卒', 2);
    game.damageMob(m, 0, null, true, 1, true);
    assert.ok(!scene.fx.some((f) => f.type === 'inscription'));
    const boss = game.spawn(true);
    game.damageMob(boss, 0, null, true, 1, true);
    check('斩将', '捷');
  }
console.log('通过 · 三将、四将、觉醒与斩将题字，正常及精简特效在 1/2/3 倍速下均显示半秒');
