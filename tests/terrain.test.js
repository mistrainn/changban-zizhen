import { test } from 'node:test';
// 新局取真实战场，靶场固定相邻关系，便于逐条核对地形、快捷落位和存档。
import assert from 'node:assert/strict';
import * as C from '../src/rules.js';
import { clearBoard } from './fixtures.js';
import * as A from '../src/archive.js';
const { Game, FIELD, STASH, token, clone, near } = C;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b);
function profile(field) {
  const p = C.newProfile();
  p.earned = p.merit = C.priceFor(p, 'fields', field);
  assert.equal(C.purchase(p, 'fields', field), '');
  assert.equal(C.equip(p, 'field', field), '');
  return p;
}
function grid(events = []) {
  const g = new Game(86, (ev, p) => {
      if (ev === 'formation') events.push(p);
    }),
    s = g.s;
  clearBoard(s);
  s.field = '官渡';
  g.road = new Set(s.path);
  g.rebuild();
  const place = (i, k, lv) => (s.slots[i] = token(k, ++s.id, lv));
  return { g, s, place };
}

test('同种子跨战场抽牌与战斗随机数独立，三种路线各自满足地貌约束，兜底图也合法', () => {
  const fields = C.fields.map(profile);
  for (let n = 1; n <= 150; n++) {
    const seed = Math.imul(n, 0x9e3779b1) >>> 0;
    const maps = fields.map((p) => C.fresh(seed, p));
    for (const s of maps) {
      assert.ok(C.validConstraints(s.path) && C.validate(s));
      assert.deepEqual(s.slots.slice(FIELD, STASH), maps[0].slots.slice(FIELD, STASH));
      assert.equal(s.drawRng, maps[0].drawRng);
      assert.equal(s.enemyRng, maps[0].enemyRng);
      const { turns, b23, gold, road } = C.mapStats(s.path);
      const nodes = [];
      for (const [k, i] of s.path.entries()) {
        const type = s.landform[i];
        if (!type) continue;
        assert.ok(k >= 3 && k < s.path.length - 3 && k !== Math.ceil((s.path.length - 1) * 0.75));
        if (type !== s.landform[s.path[k - 1]]) {
          assert.ok(!nodes.length || k - nodes.at(-1).end >= 3);
          nodes.push({ type, start: k, end: k });
        }
        nodes.at(-1).end = k;
      }
      assert.ok(nodes.length === 2 || nodes.length === 3);
      for (const { type, start, end } of nodes) {
        const len = end - start + 1;
        if (type === 'slope') assert.ok(start >= s.path.length * 0.5 && len <= 2);
        if (type === 'shoal') assert.ok(len === 2 || len === 3);
        if (type === 'gate') assert.equal(len, 1);
        if (type === 'oil')
          assert.ok(
            s.field === '官渡' && len === 2 && start >= s.path.length * 0.25 && end < s.path.length * 0.72
          );
      }
      const cells = (k) => s.ground.flatMap((v, i) => (v === k ? [i] : []));
      assert.ok(cells('rock').every((i) => !gold.includes(i)));
      if (s.field === '官渡') {
        assert.ok(s.path.length >= 40 && turns >= 15);
        assert.equal(nodes.filter((n) => n.type === 'oil').length, 2);
        assert.equal(C.campNeighbors(s, cells('camp')[0]).length, 2);
      } else if (s.field === '八卦阵') {
        const center = C.interior(road),
          i = cells('inkwell')[0];
        assert.ok(center.length === 9 && center.includes(i) && b23 >= 19);
        assert.ok(center.every((n) => s.ground[n] !== 'rock'));
        assert.ok(near[i].filter((n) => !road.has(n) && s.ground[n] !== 'rock').length >= 2);
        assert.equal(C.roadTitle(s, s.landform.indexOf('shoal')), '迷雾浅滩');
      } else {
        const i = s.landform.indexOf('gate');
        assert.ok(s.path.length <= 38 && turns <= 14 && s.path.indexOf(i) > s.path.length / 2);
        assert.equal(C.roadTitle(s, i), '虎牢雄关');
        assert.ok(cells('high').every((j) => C.dist2(C.point(i), C.point(j)) <= 5));
      }
    }
  }
  for (const field of C.fields)
    for (const value of [0, 0.3, 0.6, 0.999]) {
      const path = C.route(() => value, field);
      assert.ok(C.validConstraints(path));
      if (field === '八卦阵') assert.equal(C.interior(new Set(path)).length, 9);
    }
});
test('涉水、急坡按格界即时生效，控制与路段叠加，出段恢复原速', () => {
  const { g, s } = grid(),
    m = g.spawn(false, '卒', 1.49);
  m.speed = 1;
  m.tenacity = 0;
  s.landform[2] = s.landform[3] = 'shoal';
  s.landform[4] = 'slope';
  close(C.marchSpeed(s, m), 1);
  g.march(0.01);
  close(m.d, 1.5);
  close(C.marchSpeed(s, m), 0.7);
  m.slow = 1;
  close(C.marchSpeed(s, m), 0.7 * 0.55);
  m.slow = 0;
  m.d = 3.5;
  g.march(0.2);
  close(m.d, 3.75);
  m.d = 4.5;
  close(C.marchSpeed(s, m), 1);
  g.displace(m, 0.4);
  close(C.marchSpeed(s, m), 1.25);
  m.stun = 1;
  g.march(0.2);
  close(m.d, 4.1);
  delete s.landform;
  close(C.marchSpeed(s, m), 1);
});
test('逼城预估沿剩余行程逐段折算，不会把脚下的一格加速或减速算到终点', () => {
  const { g, s } = grid();
  s.phase = 'fight';
  s.field = '虎牢关';
  s.tactic = 0;
  const last = s.path.length - 1,
    m = g.spawn(false, '卒', last - 4);
  m.speed = 1;
  assert.equal(C.tacticHint(g), '');
  s.landform[s.path[last - 3]] = s.landform[s.path[last - 2]] = 'slope';
  assert.equal(C.tacticHint(g), 'approach');
  s.landform.fill('');
  s.landform[s.path[last - 4]] = 'slope';
  assert.equal(C.tacticHint(g), '');
  m.d = last - 3.5;
  s.landform[s.path[last - 3]] = 'shoal';
  assert.equal(C.tacticHint(g), '');
  m.d = last - 3.1;
  assert.equal(C.tacticHint(g), 'approach');
});
test('关津在扣盾前放大伤害，按生命伤害也只放大一次，斩杀不虚记', () => {
  const { g, s } = grid(),
    m = g.spawn(false, '卒', 3);
  s.landform[3] = 'gate';
  m.hp = m.max = 500;
  m.shield = 110;
  m.armor = 0;
  g.damageMob(m, 100, null);
  close(m.hp, 485);
  close(m.shield, 0);
  g.damageByLife(m, 100, '岳飞');
  close(m.hp, 360);
  m.d = 4;
  g.damageMob(m, 100, null);
  close(m.hp, 260);
  m.d = 3;
  g.damageMob(m, 0, null, true, 1, true);
  assert.equal(s.kills, 1);
  close(s.war.战法.damage + s.war.岳飞.damage, 610);
});
test('火油只增强灼烧、流血与火攻。离段不残留，殉爆看受击者所在路格', () => {
  const { g, s } = grid();
  s.landform[3] = 'oil';
  const m = g.spawn(false, '卒', 3);
  m.hp = m.max = 1000;
  m.armor = 0;
  m.stun = 5;
  g.damageMob(m, 100, null);
  close(m.hp, 900);
  g.damageByLife(m, 100, '岳飞');
  close(m.hp, 800);
  g.ignite(m, 2, 100, true);
  g.burn(m, 2, 100);
  g.burn(m, 2, 100, true);
  g.march(0.5);
  close(m.hp, 620);
  close(s.war.杜牧.damage, 60);
  close(s.war.刀.damage, 60);
  close(s.war.战法.damage, 160);
  m.d = 4;
  Object.assign(m, C.pathAt(s.path, 4));
  g.march(0.5);
  close(m.hp, 470);
  const v = g.spawn(false, '卒', 3);
  v.hp = v.max = 500;
  v.armor = 0;
  g.damageMob(m, 0, null, true, 1, true);
  close(v.hp, 260);
  assert.equal(v.flame.dps, 100);
  assert.equal(s.kills, 1);
});
test('残营一次只开相邻两格，预览不扣铲，避开藏宝、山石与道路，少于两格按实结算', () => {
  for (const count of [0, 1, 2, 4]) {
    const { g, s, place } = grid();
    place(FIELD, '铲');
    s.open[24] = false;
    s.ground[24] = 'camp';
    for (const [n, i] of near[24].entries()) {
      s.open[i] = false;
      if (n >= count) s.ground[i] = n % 2 ? 'chest' : 'rock';
    }
    g.rebuild();
    const before = clone(s),
      available = g.locked,
      preview = g.probe(FIELD, 24);
    assert.deepEqual(s, before);
    const result = g.put(FIELD, 24),
      extra = Math.min(count, 2);
    assert.deepEqual(result.extra, preview.extra);
    assert.equal(result.extra.length, extra);
    assert.equal(s.dug, 1 + extra);
    assert.equal(g.locked, available - 1 - extra);
    assert.equal(s.food, before.food);
    assert.equal(s.tactic, before.tactic);
    assert.equal(s.slots[FIELD], null);
    assert.equal(s.ground[24], '');
    assert.ok(result.extra.every((i) => near[24].includes(i) && s.open[i] && !s.ground[i]));
    assert.ok(C.validate(s));
    place(FIELD, '铲');
    assert.ok(g.put(FIELD, 24).error);
  }
});
test('墨池只降低本格共享字门槛。倍率整营一次，拆阵、压星及李煜五阶都按有效星级重算', () => {
  const { g, s, place } = grid();
  place(13, '张');
  place(23, '飞');
  place(22, '岳', 2);
  place(32, '云');
  place(31, '赵');
  g.rebuild();
  assert.equal(g.awakeCount, 0);
  assert.equal(g.longest, 4);
  const base = g.towers.map((t) => t.damage);
  s.ground[22] = 'inkwell';
  g.rebuild();
  assert.equal(g.hubThreshold(22), 2);
  assert.equal(g.hubThreshold(23), 3);
  assert.equal(g.awakeCount, 2);
  g.towers.forEach((t, i) => {
    close(t.mult, 1.28 ** 3 * 1.08);
    close(t.damage, base[i] * 1.08);
  });
  C.disrupt(g, 'howl', [22]);
  assert.equal(g.awakeCount, 0);
  close(g.towers[0].mult, 1.28 ** 3);
  s.hexes[22] = null;
  C.disrupt(g, 'sima', [23]);
  assert.equal(g.awakeCount, 0);
  s.hexes[23] = null;
  s.slots[22].lv = 1;
  s.court.ruler = 'shu';
  s.run = { ruler: 'shu', rank: 5 };
  g.terms = C.termsFor(s);
  g.rebuild();
  assert.equal(g.hubThreshold(22), 1);
  assert.equal(g.awakeCount, 2);
  s.slots[23] = null;
  g.rebuild();
  assert.equal(g.awakeCount, 0);
  close(g.towers.find((t) => t.k === '岳云').mult, 1.28);
  place(23, '云');
  g.rebuild();
  assert.equal(g.awakeCount, 0, '两次同名不构成觉醒枢纽');
});
test('拖牌试摆不解锁姓名，入谱、当前在场和本局出战零击破的武将都能预览', () => {
  const { g, s, place } = grid();
  place(22, '李');
  place(24, '起');
  place(FIELD, '白');
  g.rebuild();
  const before = clone(s);
  const preview = g.probe(FIELD, 23);
  const names = (book) => g.previewTowers(preview, book).map((t) => t.k);
  assert.deepEqual(names({}), []);
  assert.deepEqual(names({ 李白: { games: 1 } }), ['李白']);
  assert.deepEqual(s, before);
  assert.equal(g.put(FIELD, 23).type, 'move');
  assert.deepEqual(names({}), ['李白', '白起']);
  assert.equal(g.put(23, STASH).type, 'move');
  s.run = { log: { heroes: { 白起: 0 } } };
  assert.deepEqual(names({}), ['白起']);
});
test('同一局首次觉醒只通知一次，读档后拆装不重发。整备试摆不改战报峰值', () => {
  const events = [],
    { g, s, place } = grid(events);
  place(22, '岳', 2);
  place(23, '飞');
  place(FIELD, '云');
  place(91, '岳', 2);
  g.rebuild();
  g.put(FIELD, 32);
  g.put(91, 22);
  assert.deepEqual(
    events.map((p) => p.firstAwakening),
    [false, true]
  );
  assert.equal(s.peakAwake, 0);
  const resumed = new Game(
    1,
    (k, p) => {
      if (k === 'formation') events.push(p);
    },
    clone(s)
  );
  resumed.put(32, FIELD);
  resumed.put(FIELD, 32);
  assert.equal(events.length, 3);
  assert.equal(events[2].firstAwakening, false);
  assert.equal(events[2].awakened.length, 2);
  assert.ok(C.validate(resumed.s));
});
test('v6 旧档的整备与迎敌可原地续玩，缺失路段为普通路。畸形路段、已开残营和非法觉醒记录被拒绝', () => {
  const p = C.newProfile(),
    g = new Game(392508, () => {}, null, p),
    s = g.s;
  delete s.landform;
  for (const fight of [false, true]) {
    if (fight) {
      g.start();
      for (let n = 0; n < 191; n++) g.tick();
      assert.ok(s.mobs.length);
      // v1.8.15 同样是 v6，但在途敌军还没有这四个状态。
      for (const key of ['freeze', 'bounty', 'alert', 'skillShield']) {
        for (const mob of s.mobs) delete mob[key];
        const damaged = clone(s);
        damaged.mobs[0][key] = null;
        assert.equal(C.loadSave(damaged), null);
      }
    }
    const restored = A.unpack(JSON.parse(A.encode(p, s)), true);
    assert.deepEqual(restored.state, s);
    assert.deepEqual(new Game(2, () => {}, restored.state, p).s, s);
  }
  const current = C.fresh(14),
    open = current.open.indexOf(true);
  for (const change of [
    (v) => v.landform.pop(),
    (v) => (v.landform[open] = 'gate'),
    (v) => (v.landform[v.path[0]] = 'slope'),
    (v) => (v.landform[v.path[4]] = 'bad'),
    (v) => (v.ground[open] = 'camp'),
    (v) => (v.awoke = 1),
  ]) {
    const bad = clone(current);
    change(bad);
    assert.equal(C.loadSave(bad), null);
  }
});
