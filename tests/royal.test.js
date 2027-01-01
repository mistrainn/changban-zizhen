import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/rules.js';
import { clearBoard } from './fixtures.js';
import * as A from '../src/archive.js';
import { makeProfile } from '../scripts/shared/profiles.js';
const { Game, clone, token, STASH, FIELD } = C;
const body = (profile, state) => A.unpack(JSON.parse(A.encode(profile, state)), true);
function arena(id, lv, field = '虎牢关', path = 'LLLL') {
  const profile = makeProfile('max4:' + id + ':' + lv);
  assert.equal(C.equip(profile, 'field', field), '');
  for (let i = 0; i < lv - 1; i++) {
    assert.equal(
      C.equip(profile, 'policy', id + ':' + (i + 2) + ':' + (path[i] === 'R' ? 'right' : 'left')),
      ''
    );
  }
  const s = C.fresh(907565, profile);
  clearBoard(s);
  s.phase = 'fight';
  assert.ok(C.validate(s));
  const g = new Game(1, () => {}, s);
  const place = (i, text, lv = 1) => {
    for (const [n, k] of [...text].entries()) s.slots[i + n] = token(k, ++s.id, lv);
    g.rebuild();
  };
  return { s, g, profile, place };
}
function close(x, y) {
  assert.ok(Math.abs(x - y) < 1e-9, x + ' ≠ ' + y);
}

test('会心曲线前段回报更明显，首局不变、各点单调且满谱有界', () => {
  const score = (q) => 1 + q.rate * (q.mult - 1);
  close(score(C.critAt(0)), 1.025);
  close(score(C.critAt(C.markTotal)), 1.4375);
  assert.ok(C.critAt(30).rate > C.critAt(0).rate);
  assert.ok(C.critAt(5).rate - 0.05 > C.critAt(137).rate - C.critAt(132).rate);
  for (let i = 1; i <= C.markTotal; i++) {
    const a = C.critAt(i - 1),
      b = C.critAt(i);
    assert.ok(b.rate > a.rate && b.mult > a.mult && b.mult <= 2.75 && b.rate <= 0.25);
  }
});
test('升阶解锁左右两策，换策免费且不改在途存档', () => {
  for (const id of C.lords) {
    const p = makeProfile('max:' + id + ':1');
    for (let lv = 2; lv <= 5; lv++) {
      const side = id === 'han' ? 'left' : 'right';
      const key = id + ':' + lv + ':' + side;
      assert.ok(C.equip(p, 'policy', key));
      const merit = p.merit,
        price = C.priceFor(p, 'rulers', id);
      assert.equal(C.purchase(p, 'rulers', id), '');
      const s = C.fresh(132, p);
      assert.equal(C.planChanged(s, p), false);
      const before = clone(s);
      assert.equal(C.equip(p, 'policy', key), '');
      assert.equal(p.merit, merit - price);
      assert.equal(C.planChanged(s, p), true);
      const old = body(p, s);
      assert.deepEqual(old.state, before);
      const next = C.fresh(132, old.profile);
      assert.equal(next.run.policy, (side === 'left' ? 'L' : 'R').repeat(lv - 1));
      assert.ok(C.validate(next));
    }
  }
});
test('阿斗失守至一血清除干扰，士兵攻速随缺血而增，破将回血后回落', () => {
  for (const lv of [2, 3, 4, 5]) {
    const { g, s, place } = arena('han', lv);
    place(11, '弓李白');
    const base = g.towers[0].base;
    assert.equal(s.life, g.terms.life - 1);
    const food = s.food;
    for (let i = 1; i < s.life; i++) g.spawn(false, '卒').d = s.path.length - 1;
    s.hexes[13] = { skill: 'sima', left: 4 };
    const harm = s.life - 1;
    C.defend(g, C.STEP);
    assert.equal(s.life, 1);
    assert.equal(s.food - food, harm * C.reliefPerLife(g.price, 'han'));
    assert.equal(!!s.hexes[13], lv < 4);
    const low = g.towers[0];
    if (lv >= 3) assert.ok(low.cd < base.cd && low.critBonus > 0);
    else close(low.cd, base.cd);
    if (lv >= 4) assert.ok(low.damage > base.damage);
    const boss = g.spawn(true);
    g.damageMob(boss, boss.hp * 5, null, true);
    g.tick();
    assert.equal(s.life, 2);
    if (lv >= 3) assert.ok(g.towers[0].cd > low.cd);
    close(g.towers[0].damage, base.damage);
  }
});
test('李煜的浅斟叠韵要求有效连营，断开、冻结、重复同名和读档都按盘面重算', () => {
  for (const lv of [2, 3, 4, 5]) {
    const { g, s, place } = arena('shu', lv);
    place(11, '李白起');
    s.slots[12].lv = 2;
    g.rebuild();
    assert.equal(g.awakeCount, lv >= 3 ? 2 : 0);
    assert.equal(g.hubThreshold(12), lv >= 3 ? 2 : 3);
    const saved = new Game(2, () => {}, clone(s));
    assert.equal(saved.awakeCount, g.awakeCount);
    s.hexes[13] = { skill: 'sima', left: 3 };
    g.rebuild();
    assert.equal(g.longest, 1);
    assert.equal(g.awakeCount, 0);
    close(g.towers[0].cd, g.towers[0].base.cd);
    s.hexes[13] = null;
    g.rebuild();
    g.put(13, 18);
    assert.equal(g.longest, 1);
    assert.equal(g.awakeCount, 0);
    place(2, '李');
    assert.equal(g.longest, 2);
    assert.equal(g.awakeCount, 0);
  }
});
test('刘恒按实付批次返桃和大阅，赠抽不涨价、不升级铲和影', () => {
  const { s, g, place, profile } = arena('wei', 5);
  place(11, '枪');
  for (let paid = 1; paid <= 12; paid++) {
    const price = g.cost;
    assert.ok(price > 0);
    s.food = price;
    assert.equal(g.recruit(), '');
    assert.equal(s.food, paid % 3 === 0 ? Math.floor(price / 2) : 0);
    for (const u of s.slots.slice(FIELD, STASH)) if (['铲', '影'].includes(u.k)) assert.equal(u.lv, 1);
    if (paid % 6) continue;
    const copy = body(profile, s);
    const ready = new Game(1, () => {}, copy.state);
    assert.equal(ready.cost, 0);
    const next = g.price;
    assert.equal(g.recruit(), '');
    assert.equal(g.cost, next);
    assert.equal(g.paidDraws, paid);
    const cards = s.slots.slice(FIELD, STASH);
    assert.ok(cards.every((u) => u.lv >= 2 && !['铲', '影'].includes(u.k)));
    assert.ok(cards.some((u) => u.k === '枪'));
  }
});
test('旧档没有策论时保留阿斗缓兵，只有城防区兵将直伤享受加成', () => {
  const { s, place, profile } = arena('han', 3);
  place(11, '弓');
  delete s.run.policy;
  delete profile.plan.policies;
  const old = body(profile, s);
  const g = new Game(1, () => {}, old.state, old.profile);
  assert.ok(g.terms.hold && !g.terms.rollingLogs);
  const t = g.towers[0],
    m = g.spawn(false, '卒', 0);
  assert.ok(g.guardStart > 0 && g.guardStart < s.path.length - 1);
  const dealt = (owner, d) => {
    m.d = d;
    m.hp = m.max;
    g.s.run.critRng = 0xdeadbeef;
    g.damageMob(m, 10, owner, true);
    return m.max - m.hp;
  };
  const outside = dealt(t, g.guardStart - 0.01);
  close(dealt(t, g.guardStart), outside * 1.45);
  close(dealt(null, g.guardStart + 1), 10);
});
test('朱由校只在前三块普通地造景，高台和聚灵在八卦阵内补齐效果但不叠乘', () => {
  for (const lv of [2, 3, 4, 5]) {
    const { g, s, place, profile } = arena('wu', lv, '八卦阵');
    const dig = (i) => {
      s.open[i] = false;
      place(STASH, '铲');
      const before = clone(s);
      const willBuild = !s.ground[i] && (s.run.built || 0) < 3;
      for (let n = 0; n < 2; n++) assert.equal(!!g.probe(STASH, i).built, willBuild);
      assert.deepEqual(s, before);
      const result = g.put(STASH, i);
      assert.equal(result.type, 'dig');
      assert.equal(!!result.built, willBuild);
      assert.equal(g.buildsLeft, 3 - (s.run.built || 0));
    };
    s.ground[24] = 'chest';
    dig(24);
    s.ground[11] = 'focus';
    dig(11);
    dig(12);
    const resumed = body(profile, s);
    assert.equal(resumed.state.run.built, 1);
    const copy = new Game(1, () => {}, resumed.state, resumed.profile);
    for (const h of [g, copy]) {
      for (const i of [13, 14, 15]) {
        h.s.open[i] = false;
        h.s.slots[STASH] = token('铲', ++h.s.id);
        assert.equal(h.put(STASH, i, i === 14 ? 'inkwell' : 'high').type, 'dig');
      }
    }
    assert.deepEqual(copy.s, s);
    assert.deepEqual(s.ground.slice(11, 16), ['focus', 'high', 'high', 'inkwell', '']);
    place(11, '弓刀');
    const [bow, sword] = g.towers;
    close(bow.cd, bow.base.cd / 2);
    close(bow.range, bow.base.range + (lv >= 3 ? 0.65 : 0));
    close(sword.cd, sword.base.cd / (lv >= 3 ? 2 : 1));
    place(11, '李白');
    const h = g.towers[0];
    close(h.cd, h.base.cd / 2);
    close(h.skillCd, h.base.skillCd / 1.2);
    close(h.range, h.base.range + 0.65);
    assert.ok(C.validate(s));
  }
});
test('武曌施法只加封未封禁将，读档后回响不消耗冷却也不递归', () => {
  const { s, g, place, profile } = arena('wuhou', 5, '官渡', 'RRRR');
  place(11, '李白');
  place(15, '赵云');
  s.hexes[15] = { skill: 'sima', left: 4 };
  g.rebuild();
  const [ready, frozen] = g.towers;
  ready.clock.skill = frozen.clock.skill = 4;
  const target = g.spawn(true, null, 1);
  target.max = target.hp = 1000000;
  assert.equal(g.useTactic(), true);
  assert.equal(ready.clock.skill, 2);
  assert.equal(frozen.clock.skill, 4);
  assert.equal(s.court.blessing.key, ready.key);
  const t = g.towers[0];
  assert.ok(t.temporary && t.awake);
  g.castSkill(t, [target]);
  const saved = body(profile, s);
  const casts = [];
  const copy = new Game(
    1,
    (event, p) => {
      if (event === 'skill') casts.push(p);
    },
    saved.state
  );
  const prior = copy.s.tactic;
  for (let i = 0; i < 30; i++) copy.tick();
  assert.deepEqual(
    casts.map((p) => p.echo),
    [true]
  );
  close(copy.s.tactic, prior - 30 * C.STEP);
  close(copy.towers[0].clock.skill, t.clock.skill - 30 * C.STEP);
  assert.ok(C.validate(copy.s));
});
test('点将只统计付费兵营的真实命中，留牌、搬动、消耗和读档均不增记', () => {
  const p = makeProfile('picks'),
    g = new Game(266, () => {}, null, p),
    s = g.s;
  s.food = g.cost;
  assert.equal(s.run.hits || 0, 0);
  assert.equal(g.recruit(), '');
  assert.deepEqual(
    s.slots.slice(FIELD, STASH).map((u) => u.writ || ''),
    ['李', '白', '', '', '']
  );
  assert.equal(s.run.hits, 2);
  assert.equal(g.put(93, STASH).type, 'move');
  const saved = body(p, s);
  assert.deepEqual(saved.state, s);
  const copy = new Game(1, () => {}, saved.state, saved.profile);
  assert.equal(copy.s.run.hits, 2);
  assert.ok(copy.recruit());
  assert.equal(copy.s.run.hits, 2);
  copy.s.food = copy.cost;
  const old = copy.s.slots[STASH];
  assert.equal(copy.recruit(), '');
  assert.deepEqual(copy.s.slots[STASH], old);
  assert.equal(copy.s.run.hits, 2 + copy.s.slots.slice(FIELD, STASH).filter((u) => u.writ).length);
  const altered = clone(s);
  altered.run.hits = 6;
  assert.ok(!C.validate(altered));
  const wrong = clone(s);
  wrong.slots[STASH].writ = '兵';
  assert.ok(!C.validate(wrong));
});
test('线索在换牌后保留，结算前不写入军府，跨局只露半个姓名且不加会心', () => {
  const p = makeProfile('picks'),
    g = new Game(266, () => {}, null, p),
    s = g.s;
  s.food = g.cost;
  assert.equal(g.recruit(), '');
  assert.ok(s.slots.slice(FIELD, STASH).some((u) => u.k === '李'));
  s.food = g.cost;
  assert.equal(g.recruit(), '');
  assert.ok(!s.slots.slice(FIELD, STASH).some((u) => u.k === '李'));
  const known = C.seenGlyphs(p, s);
  assert.equal(C.clue('李白', known), '李·□');
  assert.equal(C.clue('白起', new Set(['起'])), '□·起');
  assert.equal(C.clue('杜甫', new Set()), '');
  assert.equal(C.seenGlyphs(p).size, 0);
  assert.equal(C.mastery(p).points, 0);
  g.start();
  s.time = 60;
  const bill = C.settle(p, s, true);
  assert.equal(bill.first, 0);
  assert.equal(C.mastery(p).points, 0);
  assert.deepEqual(C.seenGlyphs(p), known);
  assert.ok(C.validProfile(p));
  const bad = clone(p);
  bad.seen = ['李', '李'];
  assert.ok(!C.validProfile(bad));
  bad.seen = ['曹'];
  assert.ok(!C.validProfile(bad));
  const legacy = clone(p);
  delete legacy.seen;
  legacy.book.heroes.赵云 = { first: 1, games: 1, kills: 0 };
  assert.equal(C.clue('岳云', C.seenGlyphs(legacy)), '□·云');
});
