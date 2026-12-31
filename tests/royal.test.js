import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/rules.js';
import { clearBoard } from './fixtures.js';
import * as A from '../src/archive.js';
import { makeProfile } from '../scripts/shared/profiles.js';
const { Game, clone, token, STASH, FIELD } = C;
const body = (profile, state) => A.unpack(JSON.parse(A.encode(profile, state)), true);
function arena(id, lv, field = '虎牢关') {
  const profile = makeProfile('max4:' + id + ':' + lv);
  assert.equal(C.equip(profile, 'field', field), '');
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
test('国君升阶增加开局补给，战斗中升级不改本局，旧档不重发开局奖励', () => {
  assert.deepEqual(
    C.lords.map((k) => C.rulers[k].name),
    ['阿斗', '李煜', '刘恒', '朱由校', '武曌']
  );
  for (const id of C.lords) {
    for (const lv of [1, 2, 3, 4, 5]) {
      const p = makeProfile('max4:' + id + ':' + lv),
        g = new Game(132, () => {}, null, p),
        s = g.s;
      assert.equal(s.food, C.startFood(lv));
      assert.ok(s.food > 0 && Number.isSafeInteger(s.food));
      if (lv > 1) assert.ok(s.food >= C.startFood(lv - 1));
      if (lv === 2 || lv === 4) assert.ok(s.food > C.startFood(lv - 1));
      assert.equal(s.life, id === 'wei' ? 3 : 4);
      assert.equal(g.terms.guard, false);
      assert.equal(C.reliefPerLife(20, id, lv), (id === 'han' ? 7 : 5) + (lv >= 4 ? 2 : 0));
      assert.equal(C.planChanged(s, p), false);
      const before = clone(s);
      delete before.run.seen;
      if (lv < 5) assert.equal(C.purchase(p, 'rulers', id), '');
      const old = body(p, before);
      assert.ok(old);
      const replay = new Game(2, () => {}, old.state, old.profile);
      assert.deepEqual(replay.s, before);
      assert.deepEqual(C.talents(replay.s.run), C.talents(s.run));
      assert.equal(C.planChanged(s, p), lv < 5);
    }
  }
});
test('阿斗在背水下靠真实损血触发缓兵与护驾，击退敌将回血会撤回攻速', () => {
  for (const lv of [2, 3, 4, 5]) {
    const { g, s, place } = arena('han', lv);
    place(11, '弓李白');
    const archer = g.towers[0],
      hero = g.towers[1];
    s.tactic = 28;
    for (let i = 0; i < 2; i++) g.spawn(false, '卒').d = s.path.length - 1;
    const tail = g.spawn(false, '卒', 0);
    const food = s.food,
      life = s.life,
      aid = C.reliefPerLife(g.cost, 'han', lv);
    C.defend(g, C.STEP);
    assert.equal(s.life, 2);
    assert.equal(s.court.used, false);
    assert.equal(s.food - food, aid * (life - s.life));
    assert.equal(s.tactic, 28);
    assert.equal(tail.stun, lv >= 3 ? 3 : 0);
    close(g.towers[0].cd, archer.cd / (lv === 5 ? 1.5 : 1));
    close(g.towers[1].cd, hero.cd);
    const saved = new Game(1, () => {}, clone(s));
    close(saved.towers[0].cd, g.towers[0].cd);
    const boss = g.spawn(true);
    g.damageMob(boss, boss.hp * 5, null, true);
    g.tick();
    assert.equal(s.life, 3);
    close(g.towers[0].cd, archer.cd / (lv === 5 ? 1.25 : 1));
  }
});
test('李煜的对句与叠韵要求有效连营，断开、冻结、重复同名和读档都按盘面重算', () => {
  for (const lv of [2, 3, 4, 5]) {
    const { g, s, place } = arena('shu', lv);
    place(11, '李白起');
    s.slots[12].lv = 2;
    g.rebuild();
    assert.equal(g.awakeCount, lv === 5 ? 2 : 0);
    for (const t of g.towers) {
      close(t.base.cd / t.cd, lv >= 3 ? 1.25 : 1);
      close(t.range, t.base.range + (lv >= 3 ? 0.4 : 0));
    }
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
test('刘恒每三批按实付返桃，精练优先钦点且不升级铲、影，不改变发牌顺序', () => {
  const accounts = [2, 3, 5].map((lv) => makeProfile('max4:wei:' + lv));
  const games = accounts.map((p) => new Game(144, () => {}, null, p));
  let found = false;
  for (let batch = 1; batch <= 42; batch++) {
    const cards = [];
    for (const g of games) {
      const { s, cost } = g,
        due = s.run.rank >= 3 && batch % 3 === 0;
      s.food = cost;
      assert.equal(g.rebateDue, due);
      assert.equal(g.recruit(), '');
      assert.equal(s.food, due ? Math.floor(cost / 2) : 0);
      cards.push(s.slots.slice(FIELD, STASH));
      assert.ok(C.validate(s));
    }
    assert.deepEqual(cards[0], cards[1]);
    assert.deepEqual(
      cards[0].map((u) => u.k),
      cards[2].map((u) => u.k)
    );
    assert.equal(games[0].s.drawRng, games[2].s.drawRng);
    const allowed = cards[0].filter((u) => !['铲', '影'].includes(u.k));
    const order = [...allowed.filter((u) => u.writ), ...allowed.filter((u) => !u.writ)];
    const baseLevels = new Map(cards[0].map((u) => [u.id, u.lv]));
    for (const u of cards[2]) {
      const improved = batch % 3 === 0 && order.slice(0, 2).some((x) => x.id === u.id);
      assert.equal(u.lv, improved ? baseLevels.get(u.id) + 1 : baseLevels.get(u.id));
      if (improved && u.writ) found = true;
    }
  }
  assert.ok(found);
});
test('阿斗的城防区按路径计算，只有越过标记的兵将直伤享受加成', () => {
  const { g, s, place } = arena('han', 3);
  place(11, '弓');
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
test('朱由校只在前两块普通地筑台，高台和聚灵在八卦阵内补齐效果但不叠乘', () => {
  for (const lv of [2, 3, 4, 5]) {
    const { g, s, place, profile } = arena('wu', lv, '八卦阵');
    const dig = (i) => {
      s.open[i] = false;
      place(STASH, '铲');
      const before = clone(s);
      const willBuild = lv >= 3 && !s.ground[i] && (s.run.built || 0) < 2;
      for (let n = 0; n < 2; n++) assert.equal(!!g.probe(STASH, i).built, willBuild);
      assert.deepEqual(s, before);
      const result = g.put(STASH, i);
      assert.equal(result.type, 'dig');
      assert.equal(!!result.built, willBuild);
      assert.equal(g.buildsLeft, lv >= 3 ? 2 - (s.run.built || 0) : 0);
    };
    s.ground[24] = 'chest';
    dig(24);
    s.ground[11] = 'focus';
    dig(11);
    dig(12);
    const resumed = body(profile, s);
    assert.equal(resumed.state.run.built || 0, lv >= 3 ? 1 : 0);
    const copy = new Game(1, () => {}, resumed.state, resumed.profile);
    for (const h of [g, copy]) {
      for (const i of [13, 14]) {
        h.s.open[i] = false;
        h.s.slots[STASH] = token('铲', ++h.s.id);
        assert.equal(h.put(STASH, i).type, 'dig');
      }
    }
    assert.deepEqual(copy.s, s);
    assert.deepEqual(s.ground.slice(11, 15), lv >= 3 ? ['focus', 'high', 'high', ''] : ['focus', '', '', '']);
    place(11, '弓刀');
    const [bow, sword] = g.towers;
    close(bow.cd, bow.base.cd / 2);
    close(bow.range, bow.base.range + (lv === 5 ? 0.65 : 0));
    close(sword.cd, sword.base.cd / (lv === 5 ? 2 : 1));
    place(11, '李白');
    const h = g.towers[0];
    close(h.cd, h.base.cd / 2);
    close(h.skillCd, h.base.skillCd / 1.2);
    close(h.range, h.base.range + (lv >= 3 ? 0.65 : 0));
    assert.ok(C.validate(s));
  }
});
test('武曌的急诏按战场等级折算，敕令不送给封冻将，存档后遇敌才消费且同一将最多存一次', () => {
  for (const lv of [2, 3, 4, 5]) {
    const { g, s, place, profile } = arena('wuhou', lv);
    place(11, '李白');
    place(15, '赵云');
    s.hexes[15] = { skill: 'sima', left: 4 };
    g.rebuild();
    const boss = g.spawn(true, null, 3);
    assert.equal(g.useTactic(), true);
    const base = C.tacticFor(s.field, s.run.fieldLevel).cd;
    assert.equal(s.tactic, base * (lv >= 3 ? 0.75 : 1));
    assert.equal(boss.weaken, lv >= 3 ? 6 : 0);
    const [ready, frozen] = g.towers;
    assert.equal(!!ready.clock.order, lv === 5);
    assert.ok(!frozen.clock.order);
    if (lv !== 5) continue;
    assert.equal(ready.clock.skill, 0);
    s.tactic = 0;
    assert.ok(g.useTactic());
    s.mobs = [];
    g.tick();
    const saved = body(profile, s);
    assert.ok(saved);
    const copy = new Game(1, () => {}, saved.state, saved.profile),
      t = copy.towers[0];
    assert.ok(t.clock.order);
    const target = copy.spawn(true, null, 1);
    target.max = target.hp = 1000000;
    copy.tick();
    assert.equal(t.clock.skill, 0);
    assert.ok(!t.clock.order);
    copy.tick();
    assert.equal(t.clock.skill, t.skillCd);
    assert.ok(C.validate(copy.s));
  }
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
