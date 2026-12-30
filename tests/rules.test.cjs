'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const C = require('../src/rules.js');
const { Game, FIELD, SIZE, PACK, TOOL, STEP, point, dist2, token, clone, formation, validate } = C;
function rowOf(...entries) {
  const slots = Array(SIZE).fill(null);
  for (const [i, k, lv] of entries) slots[i] = token(k, i + 1, lv);
  return formation(slots, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
}
function advance(g, seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) g.tick();
}
// 清空开局手牌，找到一对能覆盖道路中段的合法格子。用游戏本身的出兵和时钟结算伤害。
function arena(name = '张飞', onEvent = () => {}) {
  const g = new Game(572291, onEvent),
    s = g.s;
  s.slots.fill(null);
  const lane = s.path.findIndex(
    (r, d) =>
      d >= 6 &&
      d < s.path.length - 6 &&
      C.near[r].some((i) => g.onLand(i) && C.forward(i).some((j) => g.onLand(j)))
  );
  const i = C.near[s.path[lane]].find((i) => g.onLand(i) && C.forward(i).some((j) => g.onLand(j)));
  const j = C.forward(i).find((j) => g.onLand(j));
  [i, j].forEach((n, k) => {
    s.open[n] = true;
    if (name[k]) s.slots[n] = token(name[k], ++s.id);
  });
  g.rebuild();
  s.phase = 'fight';
  g.release = () => {}; // 靶场只让本用例布置的敌人入场。
  const t = g.towers[0];
  const target = (k = '卒', offset = 0) => {
    const m = g.spawn(false, k, lane + offset);
    m.hp = m.max = 3000;
    m.speed = 0.04;
    return m;
  };
  return { g, s, i, j, t, target, lane };
}
test('可复现的随机路线无岔路，黄金格有上下界，开局有且只有一处连位', () => {
  const paths = new Set(),
    arrangements = new Set(),
    directions = new Set();
  // 这些地图曾出现双格只有一侧能延伸，或山石落在黄金格。
  const regressions = [3213607896, 3206807347, 2488167930, 2549901537, 3604058741, 712896200];
  for (const seed of [...regressions, ...Array.from({ length: 90 }, (_, i) => (i + 1) * 123311)]) {
    const g = new Game(seed),
      s = g.s;
    assert.ok(validate(s));
    assert.ok(s.path.length >= 35 && s.path.length <= 43);
    assert.equal(new Set(s.path).size, s.path.length);
    assert.ok(
      s.path.filter((p, k, a) => k && k < a.length - 1 && p - a[k - 1] !== a[k + 1] - p).length >= 10
    );
    const degree = (i) => C.near[i].filter((j) => g.road.has(j)).length;
    for (const [k, p] of s.path.entries()) {
      if (k) assert.ok(C.near[p].includes(s.path[k - 1]));
      assert.equal(degree(p), !k || k === s.path.length - 1 ? 1 : 2);
      assert.equal(s.open[p], false);
    }
    const gold = C.near.filter(
      (_, i) =>
        !g.road.has(i) && degree(i) > 0 && s.path.filter((j) => dist2(point(i), point(j)) <= 2).length >= 4
    );
    assert.ok(gold.length >= 12 && gold.length <= 24);
    assert.ok(!gold.includes(s.ground.indexOf('rock')));
    const pairs = s.open.flatMap((open, i) =>
      open
        ? C.forward(i)
            .filter((j) => s.open[j])
            .map((j) => j - i)
        : []
    );
    assert.equal(pairs.length, 1);
    directions.add(pairs[0]);
    const left = s.open.findIndex((v, i) => v && C.forward(i).some((j) => s.open[j]));
    const right = left + pairs[0],
      a = point(left),
      b = point(right);
    assert.ok(
      s.path.filter((n) => dist2(point(n), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) <= 1.9 ** 2).length >=
        3
    );
    assert.ok(
      C.forward(left).some((j) => j !== right && g.onLand(j) && !s.open[j]),
      '首字的另一出口可挖'
    );
    assert.ok(
      C.near[right].some((j) => j < right && j !== left && g.onLand(j) && !s.open[j]),
      '末字的另一入口可挖'
    );
    assert.ok(g.towers.length === 2 && g.towers.every((t) => t.coverage.length > 0));
    paths.add(s.path.join(','));
    arrangements.add(s.open.map(Number).join(''));
  }
  assert.deepEqual(directions, new Set([1, C.COLS]));
  assert.ok(paths.size > 80 && arrangements.size > 80);
  for (const fixed of [0, 0.3, 0.7, 0.999]) assert.ok(C.validConstraints(C.route(() => fixed)));
});
test('五张同时替换，不返还余牌，价格逐批增长，余额不足不消耗随机序列', () => {
  const g = new Game(14),
    s = g.s,
    field = clone(s.slots.slice(0, FIELD));
  s.food = 500;
  for (let n = 0; n < 9; n++) {
    const prev = s.id,
      price = g.cost,
      before = s.food;
    assert.equal(g.recruit(), '');
    const cards = s.slots.slice(FIELD, FIELD + PACK);
    assert.equal(cards.length, 5);
    assert.ok(cards.every((u) => u.id > prev));
    assert.equal(s.food, before - price);
    assert.ok(g.cost > price);
    assert.deepEqual(s.slots.slice(0, FIELD), field);
  }
  s.food = g.cost - 1;
  const before = clone(s);
  assert.match(g.recruit(), /不足/);
  assert.deepEqual(s, before);
});
test('以实际整批购买统计普通字牌比例。铲子不重复开地也不挖路', () => {
  const g = new Game(39981),
    s = g.s;
  s.food = 2e7;
  let letters = 0,
    normal = 0,
    dry = 0;
  for (let n = 0; n < 600; n++) {
    assert.equal(g.recruit(), '');
    for (const u of s.slots.slice(FIELD, FIELD + PACK)) {
      if (u.k === TOOL) {
        dry = 0;
        continue;
      }
      assert.ok(++dry <= 11);
      if (C.kind(u.k) === 'glyph') letters++;
      if (['soldier', 'glyph'].includes(C.kind(u.k))) normal++;
    }
  }
  assert.ok(letters / normal > 0.15 && letters / normal < 0.22);
  const locked = s.open.findIndex((v, i) => !v && g.onLand(i));
  s.slots[FIELD] = token(TOOL, ++s.id);
  const original = g.locked;
  assert.ok(g.put(FIELD, s.path[0]).error);
  assert.ok(g.put(FIELD, s.open.indexOf(true)).error);
  assert.equal(g.put(FIELD, locked).type, 'dig');
  assert.equal(s.slots[FIELD], null);
  assert.equal(g.locked, original - 1);
  assert.equal(s.open[locked], true);
});
test('横竖可共字，逆序、斜角、跨行、间隔、兵营均不出战', () => {
  for (const name of C.names) {
    const [a, b] = name;
    for (const delta of [1, 10]) {
      const f = rowOf([12, a], [12 + delta, b]);
      assert.equal(f.towers[0].k, name);
      assert.equal(f.towers[0].x, delta === 1 ? 3 : 2.5);
      assert.equal(f.towers[0].y, delta === 1 ? 1.5 : 2);
      assert.equal(rowOf([12, b], [12 + delta, a]).towers.length, 0);
    }
    for (const [i, j] of [
      [9, 10],
      [13, 24],
      [20, 22],
      [FIELD, FIELD + 1],
    ])
      assert.equal(rowOf([i, a], [j, b]).towers.length, 0);
  }
  assert.deepEqual(
    rowOf([10, '李'], [11, '白'], [12, '起']).towers.map((t) => t.k),
    ['李白', '白起']
  );
  const grid = rowOf([1, '张'], [10, '岳'], [11, '飞'], [20, '云']);
  assert.deepEqual(
    grid.byCell[11].map((t) => t.k),
    ['张飞', '岳飞']
  );
  assert.equal(grid.byCell[10].length, 2);
});
test('共享枢纽的两个技能独立结算，移走枢纽同时停攻，叠牌只提升对应字', () => {
  const { g, s, i, j, lane } = arena('李白');
  const chain = C.near[j].find((n) => n > j && g.onLand(n));
  assert.ok(chain !== undefined);
  s.open[chain] = true;
  s.slots[chain] = token('起', ++s.id);
  g.rebuild();
  assert.equal(g.byCell[j].length, 2);
  const a = g.byCell[j][0],
    b = g.byCell[j][1];
  const victim = g.spawn(false, '卒', lane);
  victim.hp = victim.max = 4000;
  a.clock.skill = 0;
  b.clock.skill = 3;
  g.tick();
  assert.ok(a.clock.skill > 6 && b.clock.skill > 2.9 && b.clock.skill < 3);
  const before = b.damage;
  s.slots[FIELD] = token('白', ++s.id);
  assert.equal(g.put(FIELD, j).type, 'merge');
  assert.equal(s.slots[j].lv, 2);
  assert.equal(s.slots[i].lv, 1);
  assert.ok(g.byCell[j][1].damage > before);
  assert.equal(g.put(j, FIELD).lost.length, 2);
  const hp = victim.hp;
  advance(g, 1);
  assert.equal(victim.hp, hp);
});
test('枪兵为后续攻击破甲，骑兵拦截疾兵，弓兵收割，刀兵第三刀流血', () => {
  for (const key of ['枪', '骑', '弓', '刀']) {
    const { g, t, target } = arena(key);
    const a = target('盾'),
      b = target('疾', -0.33);
    const initial = a.hp,
      dist = b.d;
    a.shield = 0;
    if (key === '弓') a.hp = a.max * 0.3;
    g.tick();
    if (key === '枪') {
      assert.equal(initial - a.hp, t.damage);
      assert.ok(a.armorBreak > 2);
      assert.ok(b.hp < b.max);
    }
    if (key === '骑') {
      assert.ok(b.d < dist && b.slow > 1);
    }
    if (key === '弓') assert.ok(Math.abs(initial * 0.3 - a.hp - (t.damage * 2.4) / 1.65) < 0.001);
    if (key === '刀') {
      advance(g, 1.83);
      assert.ok(a.burn > 2 && b.burn > 2);
    }
  }
});
test('同帧受击退后，弓兵跟随真实前锋，不会继续标记已落后的目标', () => {
  const { g, t, target } = arena('弓');
  const old = target(),
    lead = target('卒', -0.1);
  g.displace(old, 0.24);
  assert.ok(old.d < lead.d);
  g.attack(t, g.targets(t));
  assert.equal(old.hp, old.max);
  assert.equal(old.mark, 0);
  assert.ok(lead.hp < lead.max);
  assert.equal(lead.mark, 2);
});
test('每个技能都由独立倒计时触发。检查蓄力、异能和真实伤害或增益', () => {
  for (const name of C.names) {
    const events = [];
    const { g, t, target, s } = arena(name, (e, p) => {
      if (e === 'skill') events.push(p);
    });
    const m = target(),
      n = target('盾');
    t.clock.wait = 30;
    t.clock.skill = 0.1;
    if (name === '杜甫') s.hexes[0] = { skill: 'sima', left: 4 };
    if (name === '岳飞') {
      m.hp = m.max * 0.2;
      n.hp = m.hp - 1;
    }
    if (name === '白起') m.hp = m.max * 0.32;
    const total = m.hp + n.hp + n.shield;
    advance(g, 0.05);
    assert.equal(events.length, 0);
    advance(g, 0.1);
    assert.equal(events.length, 1, name);
    assert.ok(t.clock.skill > t.skillCd - 0.1);
    if (name === '张良') assert.ok(t.clock.rapid > 3);
    else if (name === '杜牧') assert.ok(m.flame.left > 4 && m.hp < m.max);
    else if (name === '李白') assert.ok(t.clock.drunk > 3.4 && C.attackRate(t) === 2);
    else if (name === '杜甫') assert.equal(s.hexes[0], null);
    else if (name === '韩信') assert.ok(s.zones.some((z) => z.style === 'mine') || s.war.韩信.feat === 1);
    else assert.ok(n.hp + m.hp + n.shield < total, name);
    if (name === '白起') assert.equal(m.hp, 0);
    if (name === '岳飞') assert.equal(m.hp, 600 - t.damage * 6 - 2400 * 0.12);
    if (name === '赵云') assert.equal(events[0].points.length, 7);
    if (name === '岳云') assert.ok(!n.shield && n.stun > 0);
    if (name === '张飞') assert.ok(m.armorBreak && m.stun);
    if (name === '李牧') assert.equal(s.zones[0].style, 'rain');
    advance(g, 0.27);
    assert.equal(events.length, 1);
  }
});
test('战斗型敌将先预警再结算，冲锋、护盾、增援、封冻与吸收部下分别改变战局', () => {
  for (const [idx, def] of C.bosses.entries()) {
    if (['blaze', 'howl', 'riot'].includes(def.skill)) continue;
    const { g, s } = arena();
    s.bossId = idx;
    const m = g.spawn(true, null, 2);
    m.bossCd = 0;
    if (def.skill === 'qin') {
      m.hp *= 0.4;
      g.spawn(false, '卒', 2.2);
    }
    const speed = m.speed;
    g.tick();
    assert.ok(m.prep > 0);
    const cells = m.cells.slice();
    advance(g, def.wind - 0.1);
    assert.equal(m.d, 2);
    assert.ok(!m.shield && !s.hexes.some(Boolean));
    advance(g, 0.17);
    if (def.skill === 'lubu') assert.ok(m.d > 5 && m.rage);
    if (def.skill === 'dongzhuo') assert.ok(m.shield > 0.2 * m.max);
    if (def.skill === 'caocao') assert.equal(s.mobs.filter((u) => u.haste).length, 4);
    if (def.skill === 'sima') assert.ok(cells.length === 2 && cells.every((i) => s.hexes[i]?.left > 4));
    if (def.skill === 'qin') assert.ok(m.hp > 0.45 * m.max && m.speed > speed);
  }
});
test('中途保存保留整批抽牌随机序列、战斗计时和攻击结果，拒绝路上放牌的存档', () => {
  const g = new Game(821);
  assert.ok(g.start());
  advance(g, 6);
  g.s.food = g.cost;
  const save = clone(g.s);
  assert.ok(validate(save));
  const h = new Game(1, () => {}, save);
  assert.equal(g.recruit(), '');
  assert.equal(h.recruit(), '');
  advance(g, 5);
  advance(h, 5);
  assert.deepEqual(g.s, h.s);
  const invalid = clone(g.s);
  invalid.open[invalid.path[3]] = true;
  assert.equal(validate(invalid), false);
  g.s.life = 1;
  g.s.court.used = true;
  g.s.slots.fill(null);
  g.rebuild();
  g.s.mobs[0].d = g.s.path.length - 1.001;
  g.tick();
  assert.equal(g.s.phase, 'ended');
  const stop = clone(g.s);
  advance(g, 1);
  assert.deepEqual(g.s, stop);
});

test('保留格跨批不变，影复制等级一致的字并保留原件，不能复制异星牌', () => {
  const g = new Game(133),
    s = g.s;
  const held = s.slots[FIELD].id;
  assert.equal(g.put(FIELD, C.STASH).type, 'move');
  s.food = g.cost;
  assert.equal(g.recruit(), '');
  assert.equal(s.slots[C.STASH].id, held);
  s.slots[FIELD] = token('影', ++s.id);
  s.slots[FIELD + 1] = token('云', ++s.id, 2);
  const before = clone(s);
  assert.ok(g.put(FIELD, FIELD + 1).error);
  assert.deepEqual(s, before);
  s.slots[FIELD + 2] = token('影', ++s.id);
  assert.equal(g.put(FIELD + 2, FIELD).type, 'merge');
  assert.equal(g.put(FIELD, FIELD + 1).type, 'copy');
  const [copy, src] = s.slots.slice(FIELD, FIELD + 2);
  assert.equal(copy.k, '云');
  assert.equal(copy.lv, 2);
  assert.notEqual(copy.id, src.id);
  assert.ok(validate(s));
});
test('基础地块与战场专属节点不占道路或初始阵位，宝藏只能开一次，山石不能铲', () => {
  for (let n = 0; n < 32; n++) {
    const g = new Game(75213 * n + 1),
      s = g.s;
    const nOf = (k) => s.ground.filter((v) => v === k).length;
    assert.equal(nOf('chest'), s.field === '官渡' ? 2 : 1);
    assert.equal(nOf('focus'), s.field === '八卦阵' ? 2 : 1);
    assert.equal(nOf('camp'), Number(s.field === '官渡'));
    assert.equal(nOf('inkwell'), Number(s.field === '八卦阵'));
    for (const k of ['high', 'rock'])
      assert.ok(s.field === '虎牢关' ? [2, 3].includes(nOf(k)) : nOf(k) === 1);
    assert.ok([6, 7].includes(s.ground.filter(Boolean).length));
    assert.ok(
      s.ground.filter(Boolean).every((v) => ['chest', 'focus', 'high', 'rock', 'camp', 'inkwell'].includes(v))
    );
    s.ground.forEach((type, i) => {
      if (type) assert.ok(!s.open[i] && !g.road.has(i));
    });
    const dig = (type) => {
      const i = s.ground.indexOf(type);
      s.slots[FIELD] = token('铲', ++s.id);
      return [i, g.put(FIELD, i)];
    };
    assert.ok(dig('rock')[1].error);
    assert.equal(s.slots[FIELD].k, '铲');
    const cash = s.food,
      cd = s.tactic;
    const [chest] = dig('chest');
    assert.equal(s.food, cash + Math.floor(g.cost / 2));
    assert.equal(s.tactic, cd - 8);
    s.slots[FIELD] = token('铲', ++s.id);
    assert.ok(g.put(FIELD, chest).error);
    for (const type of ['high', 'focus']) {
      const [i] = dig(type);
      s.slots[FIELD] = token('弓', ++s.id);
      g.put(FIELD, i);
      const t = g.byCell[i][0],
        d = C.soldiers.弓;
      if (type === 'high') assert.equal(t.range, d.range + 0.65);
      else assert.equal(t.cd, d.cd / (s.field === '八卦阵' ? 2 : 1.35));
    }
    assert.ok(validate(s));
  }
});
test('四将共字连成一营，羁绊独立生效，掐断中间枢纽后两翼失去连营和觉醒', () => {
  const pieces = [
    [2, '张'],
    [12, '飞', 4],
    [11, '岳', 4],
    [21, '云', 4],
    [20, '赵'],
  ];
  const team = rowOf(...pieces);
  assert.equal(team.longest, 4);
  assert.ok(team.towers.every((t) => t.awake && t.camp === 4 && t.mult === 1.28 ** 3));
  const zhao = team.towers.find((t) => t.k === '赵云');
  assert.equal(zhao.awake[2], 'path');
  assert.equal(zhao.cd, C.heroes.赵云.cd / (1 + 0.053 * 1.5) / 1.25);
  const halves = rowOf(...pieces.filter((p) => p[0] !== 11));
  assert.equal(halves.longest, 1);
  assert.equal(halves.towers.length, 2);
  assert.ok(halves.towers.every((t) => t.mult === 1 && !t.awake));
  assert.equal(halves.buffs[0].bond.name, '蜀汉双雄');
  assert.equal(halves.towers.find((t) => t.k === '赵云').damage * 1.28 ** 3, zhao.damage);
});
test('谋士光环取最高星，绊马索在穿越道路时减速，撤去对岸的兵立即断索', () => {
  const base = rowOf([10, '弓'], [11, '谋', 2], [20, '谋', 3]);
  const bow = base.byCell[10][0];
  assert.equal(bow.advice, 3);
  assert.ok(Math.abs(bow.damage - C.soldiers.弓.atk * 1.32) < 1e-9);
  assert.equal(bow.cd, C.soldiers.弓.cd / (1.15 + 0.08));
  const g = new Game(241),
    s = g.s;
  s.slots.fill(null);
  s.phase = 'fight';
  const [at, delta] = s.path
    .flatMap((n, j) => [1, C.COLS].map((d) => [n, d, j]))
    .find(
      ([n, d, j]) =>
        j > 1 && C.near[n].includes(n - d) && C.near[n].includes(n + d) && g.onLand(n - d) && g.onLand(n + d)
    );
  const a = at - delta,
    b = at + delta;
  s.open[a] = s.open[b] = true;
  s.slots[a] = token('索', ++s.id);
  s.slots[b] = token('谋', ++s.id);
  g.rebuild();
  assert.equal(g.ready, false);
  assert.equal(g.ropes.length, 1);
  const m = g.spawn(false, '卒', s.path.indexOf(at)),
    start = m.d;
  g.tick();
  assert.ok(m.snare > 2 && m.d - start < m.speed * STEP * 0.5);
  g.put(b, C.STASH);
  assert.equal(g.ropes.length, 0);
  const second = g.spawn(false, '卒', start);
  g.tick();
  assert.equal(second.snare, 0);
});
test('拆阵预警按地格索敌，移走可躲过火攻。失联与压星不会改变实体牌', () => {
  function warning(skill) {
    const g = new Game(254),
      s = g.s;
    const mid = s.open.findIndex(
      (v, i) =>
        g.onLand(i) && C.near[i].some((j) => j < i && g.onLand(j)) && C.forward(i).some((j) => g.onLand(j))
    );
    const left = C.near[mid].find((i) => i < mid && g.onLand(i)),
      right = C.forward(mid).find((i) => g.onLand(i));
    s.slots.fill(null);
    for (const [i, k] of [
      [mid, '白'],
      [left, '李'],
      [right, '起'],
    ]) {
      s.open[i] = true;
      s.slots[i] = token(k, ++s.id, 4);
    }
    s.phase = 'fight';
    g.rebuild();
    s.bossId = C.bosses.findIndex((b) => b.skill === skill);
    const boss = g.spawn(true);
    boss.hp = boss.max = 1000000;
    boss.bossCd = 0;
    g.tick();
    assert.ok(g.telegraph && g.telegraph.prep >= 2);
    return { g, s, boss, mid, targets: boss.cells.slice() };
  }
  for (const evacuate of [false, true]) {
    const { g, s, boss, mid, targets } = warning('blaze');
    assert.deepEqual(targets, [mid]);
    assert.equal(g.longest, 2);
    const original = s.slots[mid].id;
    advance(g, 1.9);
    assert.equal(s.slots[mid].id, original);
    if (evacuate) g.put(mid, C.STASH);
    advance(g, 0.6);
    assert.equal(boss.prep, 0);
    assert.equal(g.towers.filter((t) => !t.disabled).length, 0);
    assert.ok(s.slots.some((v) => v?.id === original));
    assert.equal(s.hexes[mid]?.skill, evacuate ? undefined : 'blaze');
  }
  for (const skill of ['riot', 'howl']) {
    const { g, s, targets } = warning(skill),
      before = clone(s.slots);
    advance(g, 2.8);
    for (const [i, u] of s.slots.entries()) {
      if (!targets.includes(i)) {
        assert.deepEqual(u, before[i]);
        continue;
      }
      assert.deepEqual(u, before[i]);
      assert.equal(s.hexes[i].skill, skill);
      if (skill === 'howl') assert.equal(C.effectiveLevel(u, s.hexes[i]), 3);
    }
    if (skill === 'riot')
      assert.deepEqual(targets.map((i) => s.slots[i].id).sort(), targets.map((i) => before[i].id).sort());
  }
});
test('三种古战场战法真实改变战局，冷却内不能重复施放', () => {
  for (const field of Object.keys(C.battlefields)) {
    const { g, s, target } = arena();
    s.slots.fill(null);
    s.field = field;
    s.tactic = 0;
    g.rebuild();
    const m = target(),
      hp = m.hp,
      d = m.d;
    assert.equal(g.useTactic(), true);
    assert.equal(g.useTactic(), false);
    advance(g, 1);
    if (field === '官渡') assert.ok(m.hp < hp * 0.82 && m.hp > hp * 0.8);
    if (field === '八卦阵') assert.ok(m.stun > 1.9 && m.d === d);
    if (field === '虎牢关') assert.equal(s.mobs.length, 0);
    assert.ok(s.tactic > 0 && s.tactic < C.battlefields[field].cd);
  }
});
test('双七星赵云能攻击原射程之外的敌军，单边未满星时不会全图触发', () => {
  for (const level of [6, 7]) {
    const { g, s, i, j } = arena('赵云');
    s.slots[i].lv = level;
    s.slots[j].lv = 7;
    g.rebuild();
    const t = g.towers[0];
    t.clock.skill = 0;
    const d = s.path.findIndex((n) => dist2(point(n), t) > (t.range + 1) ** 2);
    assert.ok(d >= 0);
    const m = g.spawn(false, '卒', d);
    m.hp = m.max = 10000;
    g.tick();
    assert.equal(m.hp < m.max, level === 7);
    assert.equal(!!t.awake, level === 7);
  }
});
test('敌军按波次增长，整备、缓时或持久战不抬高同波血量，换牌价格逐次上涨', () => {
  const g = new Game(39),
    s = g.s,
    hp = [];
  for (let n = 0; n <= 25; n++) {
    s.wave = n + 1;
    hp.push(g.spawn(false, '卒').max);
    if (n) assert.ok(hp[n] > hp[n - 1]);
    s.bossId = C.bosses.findIndex((b) => b.skill === 'lubu');
    const m = g.spawn(true);
    assert.equal(m.max, Math.round(C.foes.将.hp * C.waveScale(s.wave, true)));
    assert.ok(m.tenacity >= C.foes.将.tenacity && m.tenacity < 0.8);
  }
  s.time = 1200;
  assert.equal(g.spawn(false, '卒').max, hp.at(-1));
  let previous = 0;
  for (let draws = 0; draws <= 150; draws++) {
    const cost = C.levelCost(draws);
    assert.ok(Number.isSafeInteger(cost) && cost > previous, `第 ${draws + 1} 批换牌价格`);
    previous = cost;
  }
  assert.ok(C.levelCost(30) - C.levelCost(20) < C.levelCost(10) - C.levelCost(0));
});
test('中后期只提高字牌品质，保持初期单星和兵牌、铲子供给，读档复现同一批牌', () => {
  for (const wave of [3, 16]) {
    const { g, s } = arena('李白');
    for (let n = 2; n <= wave; n++) C.prepareWave(s, n);
    s.food = 3000000;
    const h = new Game(1, () => {}, clone(s));
    h.s.time = 1500;
    let glyphs = 0,
      stars = 0,
      tools = 0;
    for (let n = 0; n < 380; n++) {
      assert.equal(g.recruit(), '');
      assert.equal(h.recruit(), '');
      const batch = s.slots.slice(FIELD, FIELD + PACK);
      assert.deepEqual(batch, h.s.slots.slice(FIELD, FIELD + PACK));
      for (const u of batch) {
        if (C.kind(u.k) === 'glyph') {
          glyphs++;
          if (u.lv === 2) stars++;
        } else {
          assert.equal(u.lv, 1);
          if (u.k === TOOL) tools++;
        }
      }
    }
    assert.ok(tools >= 190 && tools <= 360);
    assert.ok(glyphs >= 230 && glyphs <= 390);
    if (wave === 3) assert.equal(stars, 0);
    else assert.ok(stars / glyphs > 0.19 && stars / glyphs < 0.36);
  }
});
test('三星共享字只觉醒不同的同时在场武将，拆开、降星和封格即时撤销', () => {
  const same = rowOf([10, '张', 3], [11, '飞'], [20, '飞']);
  assert.equal(same.longest, 2);
  assert.ok(same.towers.every((t) => !t.awake));
  const g = new Game(922),
    s = g.s;
  const i = s.open.findIndex((v, i) => v && C.forward(i).some((j) => s.open[j]));
  const [a, b] = C.forward(i);
  s.slots.fill(null);
  s.open[b] = s.open[a] = true;
  for (const [j, k, lv] of [
    [i, '岳', 2],
    [a, '飞', 1],
    [b, '云', 1],
    [FIELD, '岳', 2],
  ])
    s.slots[j] = token(k, ++s.id, lv);
  g.rebuild();
  assert.equal(g.longest, 2);
  assert.ok(g.towers.every((t) => !t.awake));
  assert.equal(g.put(FIELD, i).type, 'merge');
  assert.equal(s.slots[i].lv, 3);
  assert.ok(g.towers.every((t) => t.awake));
  C.disrupt(g, 'sima', [b]);
  assert.ok(g.towers.every((t) => !t.awake));
  s.hexes[b] = null;
  g.rebuild();
  assert.ok(g.towers.every((t) => t.awake));
  g.put(b, C.STASH);
  assert.equal(g.longest, 1);
  assert.equal(g.towers[0].awake, undefined);
  g.put(C.STASH, b);
  C.disrupt(g, 'howl', [i]);
  assert.ok(g.towers.every((t) => !t.awake));
});
test('第二支连营也能获得正确反馈，战报只记录真正参战过的阵势并随存档恢复', () => {
  const events = [],
    g = new Game(424242, (event, p) => {
      if (event === 'formation') events.push(p);
    });
  const s = g.s;
  const corners = C.mapStats(s.path).land.filter(
    (i) => g.onLand(i) && C.forward(i).filter((j) => g.onLand(j)).length === 2
  );
  const a = corners[0],
    b = corners.find((i) => dist2(point(a), point(i)) > 16);
  const [p, q] = C.forward(a),
    [x, y] = C.forward(b);
  s.slots.fill(null);
  for (const [i, k] of [
    [a, '岳'],
    [p, '云'],
    [q, '飞'],
    [b, '李'],
    [x, '靖'],
    [FIELD, '白'],
  ]) {
    if (i < FIELD) s.open[i] = true;
    s.slots[i] = token(k, ++s.id, i === b ? 3 : 1);
  }
  s.open[y] = true;
  g.rebuild();
  assert.equal(g.put(FIELD, y).type, 'move');
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].group.map((t) => t.k).sort(), ['李白', '李靖'].sort());
  assert.equal(s.peakCamp, 0);
  assert.equal(s.peakAwake, 0);
  g.put(y, FIELD);
  assert.ok(g.start());
  g.tick();
  assert.equal(s.peakCamp, 2);
  assert.equal(s.peakAwake, 0);
  g.put(FIELD, y);
  g.tick();
  assert.equal(s.peakAwake, 2);
  g.put(y, FIELD);
  g.tick();
  const restored = new Game(1, () => {}, clone(s));
  assert.equal(restored.s.peakAwake, 2);
  assert.equal(restored.awakeCount, 0);
  assert.ok(!validate({ ...s, peakAwake: '2' }));
});
test('红圈空位、一星压星目标安全，单个失联目标仍受影响，换入其他牌也会中招', () => {
  const g = new Game(14),
    s = g.s;
  const [a, b] = s.open.flatMap((v, i) => (v ? [i] : [])).slice(0, 2);
  s.slots[a] = token('弓', ++s.id);
  s.slots[b] = null;
  assert.deepEqual(C.atRisk(s.slots, 'riot', [a, b]), [a]);
  assert.deepEqual(C.atRisk(s.slots, 'howl', [a]), []);
  assert.deepEqual(C.atRisk(s.slots, 'blaze', [b]), []);
  s.slots[b] = token('刀', ++s.id, 3);
  assert.deepEqual(C.atRisk(s.slots, 'riot', [a, b]), [a, b]);
  assert.deepEqual(C.atRisk(s.slots, 'howl', [a, b]), [b]);
  C.disrupt(g, 'howl', [a, b]);
  assert.equal(C.effectiveLevel(s.slots[b], s.hexes[b]), 2);
  C.disrupt(g, 'blaze', [b]);
  assert.equal(s.slots[b].lv, 3);
  assert.equal(s.hexes[b].skill, 'blaze');
});
test('春雨会推进异名将领的技能，不会通过多个杜甫互相刷新', () => {
  const { g, s, target } = arena('杜甫');
  const pairs = [];
  for (let i = 0; i < FIELD && pairs.length < 2; i++)
    if (g.onLand(i) && !s.slots[i]) {
      const j = C.forward(i).find((v) => g.onLand(v) && !s.slots[v]);
      if (j === undefined) continue;
      const name = pairs.length ? '赵云' : '杜甫';
      s.open[i] = s.open[j] = true;
      s.slots[i] = token(name[0], ++s.id);
      s.slots[j] = token(name[1], ++s.id);
      pairs.push(i);
    }
  g.rebuild();
  const poets = g.towers.filter((t) => t.k === '杜甫'),
    zhao = g.towers.find((t) => t.k === '赵云');
  assert.equal(poets.length, 2);
  for (const t of g.towers) t.clock.skill = 5;
  g.castSkill(poets[0], [target()]);
  assert.equal(poets[1].clock.skill, 5);
  assert.equal(zhao.clock.skill, 2.5);
});
test('伏击和易伤无法把火攻叠成秒杀，后段比例伤害递减，常规技能不受牵连', () => {
  for (const wave of [6, 43]) {
    const { g, s, target } = arena();
    s.wave = wave;
    s.slots.fill(null);
    g.rebuild();
    s.tactic = 0;
    s.field = '官渡';
    const m = target(),
      hp = m.hp;
    m.weaken = 6;
    s.zones.push({ x: m.x, y: m.y, r: 2, style: 'ambush', tick: 0.5, ttl: 5, dps: 0 });
    assert.ok(g.useTactic());
    advance(g, 4.1);
    assert.ok(Math.abs(m.hp - hp * (wave === 6 ? 0.25 : 0.625)) < 0.01);
    const before = m.hp;
    g.damageMob(m, 100, null, true);
    assert.ok(Math.abs(before - m.hp - 175) < 0.01);
  }
});

test('旧局升级保留阵位、随机序列和敌将身份，已全部开地的战局不丢牌', () => {
  const g = new Game(716);
  g.start();
  g.s.bossId = C.bosses.findIndex((b) => b.skill === 'qin');
  g.spawn(true);
  const old = clone(g.s);
  Object.assign(old, { bossAt: 60, freeIn: 5, spawnIn: 1.2, frozen: Array(FIELD).fill(0) });
  for (const k of ['wave', 'waveTime', 'theme', 'lastRegular', 'hexes']) delete old[k];
  old.ver = 4;
  old.slots.pop();
  old.bossId = 0;
  delete old.field;
  delete old.ground;
  delete old.tactic;
  for (const m of old.mobs) {
    if (m.k === '将') m.boss = 4;
    for (const k of ['snare', 'ropeSlow', 'mark', 'fireLeft', 'fireRate']) delete m[k];
  }
  const before = clone(old),
    s = C.loadSave(old);
  assert.ok(validate(s));
  assert.deepEqual(old, before);
  assert.equal(C.bosses[s.bossId].skill, 'lubu');
  assert.equal(C.bosses[s.mobs.find((m) => m.k === '将').boss].skill, 'qin');
  assert.deepEqual(s.slots, [...old.slots, null]);
  for (const k of ['open', 'path', 'drawRng', 'enemyRng', 'time', 'food']) assert.deepEqual(s[k], old[k]);
  assert.equal(s.ground.filter(Boolean).length, 4);
  assert.ok(s.ground.every((v, i) => !v || !s.open[i]));
  assert.deepEqual(C.loadSave(old), s);
  assert.equal(C.loadSave(s), s);
  const full = C.loadSave({ ...old, open: old.open.map((_, i) => !old.path.includes(i)) });
  assert.deepEqual(full.ground, Array(FIELD).fill(''));
  assert.ok(validate(full));
  assert.equal(C.loadSave({ ...old, bossId: 7 }), null);
  assert.equal(C.loadSave({ ...old, path: [] }), null);
});

test('王城按实际损失的体力发桃，随换牌价增长，挡住或已击倒的敌人不发放', () => {
  const logs = [],
    { g, s } = arena('', (ev, p) => {
      if (ev === 'leak') logs.push(p);
    });
  assert.equal(g.ruler.name, '阿斗');
  s.draws = 14;
  const each = Math.ceil(g.cost / 3),
    before = s.food;
  assert.ok(each > Math.ceil(C.levelCost(0) / 3));
  const put = (k) => {
    const m = g.spawn(k === '将', k);
    m.d = s.path.length - 1.001;
    return m;
  };
  put('卒').hp = 0;
  put('疾');
  g.tick();
  assert.deepEqual([s.life, s.food, s.court.aid], [4, before + each, each]);
  put('将');
  g.tick();
  assert.deepEqual([s.life, s.food, s.court.aid], [1, before + 4 * each, 4 * each]);
  assert.deepEqual(
    logs.map((p) => [p.harm, p.aid]),
    [
      [1, each],
      [3, 3 * each],
    ]
  );
  assert.ok(!s.court.used);
  put('将');
  g.tick();
  assert.equal(s.life, 1);
  assert.equal(s.court.aid, each * 4);
  assert.equal(logs.length, 2);
});

test('虎符只挡一次致命突破，同时拦住同帧敌军。卫队沿路逆行且不发掉落、不回血', () => {
  const events = [],
    { g, s } = arena('', (ev) => events.push(ev));
  s.life = 2;
  s.field = '官渡';
  s.kills = 9;
  const last = s.path.length - 1,
    food = s.food;
  const arrive = (k) => {
    const m = g.spawn(k === '将', k);
    m.d = last - 0.001;
    m.speed = 1;
  };
  arrive('将');
  arrive('疾');
  arrive('盾');
  const close = g.spawn(false, '盾', last * 0.77),
    far = g.spawn(false, '卒', 2);
  const boss = g.spawn(true, undefined, last * 0.42);
  for (const m of [close, far, boss]) m.stun = 10;

  g.tick();
  assert.equal(events.filter((e) => e === 'guard').length, 1);
  assert.deepEqual([s.life, s.court.used, s.court.line, s.court.routed], [2, true, last, 3]);
  assert.equal(s.mobs.length, 3);
  advance(g, C.GUARD_TIME * 0.37);
  assert.deepEqual(
    s.mobs.map((m) => m.id),
    [boss.id, far.id]
  );
  assert.equal(s.court.routed, 4);
  advance(g, C.GUARD_TIME * 0.73);
  assert.equal(s.court.line, null);
  assert.equal(s.court.routed, 6);
  assert.deepEqual([s.mobs.length, s.food, s.life, s.defeated, s.kills], [0, food, 2, 0, 9]);
  assert.equal(events.filter((e) => e === 'guardEnd').length, 1);
  assert.ok(!events.includes('leak') && !events.includes('kill'));
  arrive('将');
  g.tick();
  assert.deepEqual([s.life, s.phase, s.court.aid], [0, 'ended', 2 * Math.ceil(g.cost / 3)]);
  assert.equal(events.filter((e) => e === 'guard').length, 1);
  assert.equal(events.filter((e) => e === 'lost').length, 1);
  assert.ok(C.validate(s));
  assert.deepEqual(new Game(s.seed).s.court, C.newCourt());
});

test('虎符出击中途读档从同一格继续，结束后不能重置。上一版的无虎符存档可继续', () => {
  const { g, s } = arena('');
  s.life = 1;
  for (const d of [0, 1, 7, 17]) g.spawn(false, '卒', d);
  g.spawn(false, '卒').d = s.path.length - 1.001;
  g.tick();
  advance(g, 1.2);
  assert.ok(s.court.used && s.court.line > 0);
  const saved = clone(s);
  const other = new Game(1, () => {}, C.loadSave(saved));
  other.release = () => {};
  assert.deepEqual(other.s.court, s.court);
  advance(g, 3);
  advance(other, 3);
  assert.deepEqual(g.s, other.s);
  assert.equal(other.s.court.line, null);
  assert.ok(other.s.court.used);
  const spent = new Game(1, () => {}, C.loadSave(clone(s)));
  assert.equal(spent.s.court.used, true);
  const old = clone(s);
  delete old.court;
  const restored = new Game(1, () => {}, C.loadSave(old));
  assert.deepEqual(restored.s.court, C.newCourt());
  assert.equal(restored.s.time, s.time);
  assert.equal(restored.s.life, 1);
  for (const patch of [
    { ruler: '不存在' },
    { used: false, line: 4 },
    { line: s.path.length },
    { line: 0 },
    { line: '回城' },
    { routed: -1 },
    { aid: 1.5 },
  ]) {
    assert.equal(C.loadSave({ ...s, court: { ...s.court, ...patch } }), null);
  }
});

test('战法告急依据路线余程、实际移速与冷却，提前提示火攻并识别吕布冲锋', () => {
  const { g, s } = arena('');
  const last = s.path.length - 1;
  s.field = '虎牢关';
  s.tactic = 0;
  assert.equal(C.tacticHint(g), '');
  const m = g.spawn(false, '疾', last - 5);
  m.speed = 1;
  assert.equal(C.tacticHint(g), '');
  s.field = '官渡';
  assert.equal(C.tacticHint(g), '敌军逼城');
  s.field = '虎牢关';
  m.haste = 1;
  assert.equal(C.tacticHint(g), '');
  m.haste = 4;
  assert.equal(C.tacticHint(g), '敌军逼城');
  m.stun = 3;
  assert.equal(C.tacticHint(g), '');
  m.stun = 0;
  s.tactic = 1;
  assert.equal(C.tacticHint(g), '');
  s.tactic = 0;
  s.court.used = true;
  s.court.line = last;
  assert.equal(C.tacticHint(g), '');
  s.court.line = null;
  assert.ok(g.useTactic());
  assert.equal(C.tacticHint(g), '');
  s.tactic = 0;
  s.bossId = C.bosses.findIndex((b) => b.skill === 'lubu');
  const l = g.spawn(true, null, last - 4.5);
  l.speed = 1;
  assert.equal(C.tacticHint(g), '');
  g.windUp(l, g.bossDef(l));
  assert.equal(C.tacticHint(g), '敌军逼城');
  s.phase = 'ended';
  assert.equal(C.tacticHint(g), '');
});

test('骑兵截停疾驰时避免提示闪灭，主力撤远或被消灭后立即解除', () => {
  const { g, s } = arena('');
  const last = s.path.length - 1;
  s.field = '虎牢关';
  s.tactic = 0;
  const m = g.spawn(false, '疾', last - 9.2);
  m.speed = 1.88;
  m.haste = 3.98;
  assert.equal(C.tacticHint(g), '敌军逼城');
  m.d = last - 8.3;
  m.haste = 0;
  m.slow = 1.8;
  assert.equal(C.tacticHint(g), '');
  assert.equal(C.tacticHint(g, true), '敌军逼城');
  m.d = last - 13;
  assert.equal(C.tacticHint(g, true), '');
  m.d = last - 1;
  m.hp = 0;
  assert.equal(C.tacticHint(g, true), '');
});

test('只有定军会提示打断威胁中的拆阵读条，撤牌、打断后提示消失', () => {
  const { g, s } = arena('张飞');
  s.tactic = 0;
  s.field = '官渡';
  s.bossId = C.bosses.findIndex((b) => b.skill === 'blaze');
  const boss = g.spawn(true);
  g.windUp(boss, g.bossDef(boss));
  const i = boss.cells[0];
  assert.equal(C.tacticHint(g), '');
  s.field = '八卦阵';
  assert.equal(C.tacticHint(g), '打断敌将');
  assert.ok(g.put(i, FIELD).type);
  assert.equal(C.tacticHint(g), '');
  assert.ok(g.put(FIELD, i).type);
  assert.equal(C.tacticHint(g), '打断敌将');
  assert.ok(g.useTactic());
  assert.ok(!boss.prep);
  assert.equal(C.tacticHint(g), '');
});

test('属性标记按同星基础值显示连营、羁绊、聚灵和临时攻速，冻结与拆阵后及时撤销', () => {
  const { g, s, i, j } = arena('李白');
  const k = C.near[j].find((n) => n > j && g.onLand(n));
  s.field = '八卦阵';
  s.ground.fill('');
  s.ground[i] = 'focus';
  s.open[k] = true;
  s.slots[k] = token('起', ++s.id);
  g.rebuild();
  const hero = () => g.towers.find((t) => t.k === '李白');
  const attrs = () => Object.fromEntries(C.bonuses(hero()).map((x) => [x.label, x.value]));
  assert.deepEqual(attrs(), { 攻击: '+28%', 攻速: '+100%', 技能冷却: '−17%', 无视护甲: '' });
  hero().clock.drunk = 1;
  assert.equal(attrs().攻速, '+300%');
  hero().clock.drunk = 0;
  s.hexes[k] = { skill: 'sima', left: 2 };
  g.rebuild();
  assert.deepEqual(attrs(), { 攻速: '+100%', 技能冷却: '−17%' });
  assert.deepEqual(C.bonuses(g.byCell[k][0]), []);
  s.hexes[k] = null;
  g.rebuild();
  g.put(k, FIELD);
  assert.deepEqual(attrs(), { 攻速: '+100%', 技能冷却: '−17%' });
  s.ground[i] = '';
  g.rebuild();
  assert.deepEqual(attrs(), {});
});

test('部署时首页、脚本、字体和样式的版本号与包和锁文件一致，资源均存在', () => {
  const fs = require('node:fs'),
    path = require('node:path');
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const { version } = require('../package.json'),
    lock = require('../package-lock.json');
  const html = read('index.html');
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  assert.equal(html.match(/name="application-version" content="([^"]+)"/)?.[1], version);
  const refs = [...html.matchAll(/(?:href|src)="([^"?]+\.(?:css|js))([^"]*)"/g), ...refsFromStyles()];
  function refsFromStyles() {
    return [...html.matchAll(/href="([^"?]+\.css)\?/g)].flatMap(([, css]) => [
      ...read(css).matchAll(/url\(['"]?([^?'"]+\.(?:woff2|svg))([^'")]*)['"]?\)/g),
    ]);
  }
  for (const end of ['.js', '.css', '.woff2', '.svg']) assert.ok(refs.some(([, file]) => file.endsWith(end)));
  for (const [, file, query] of refs) {
    assert.equal(query, '?v=' + version, file);
    assert.ok(fs.statSync(path.join(__dirname, '..', file)).size > 0, file);
  }
});

require('./terrain.cjs')(test);
require('./waves.cjs')(test);
require('./simulation.cjs')(test);
require('./progression.cjs')(test);
require('./tutorial.cjs')(test);
require('./royal.cjs')(test);
require('./generals.cjs')(test);
