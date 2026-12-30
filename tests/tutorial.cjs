'use strict';
const assert = require('node:assert/strict');
const C = require('../src/rules.js'),
  T = require('../src/tutorial.js');
const { Archive, encode, unpack } = require('../src/archive.js');
const read = (data, local = false) => unpack(JSON.parse(data), local);

function fresh() {
  const profile = C.newProfile();
  return { game: new C.Game(T.seed, () => {}, null, profile), profile };
}
function perform(game) {
  const step = T.task(game.s);
  assert.ok(step, '教学中断');
  if (step.card) {
    assert.equal(game.s.slots[step.from].k, step.card);
    const result = game.put(step.from, step.to);
    assert.equal(result.error, undefined);
    return result.type;
  }
  if (step.button === 'recruit') {
    assert.equal(game.recruit(), '');
    return 'draw';
  }
  assert.equal(step.button, 'primary');
  assert.ok(game.start());
  return 'start';
}
function archive() {
  const records = new Map(),
    storage = { getItem: (k) => records.get(k) ?? null, setItem: (k, v) => records.set(k, v) };
  return () => new Archive(storage);
}
module.exports = (test) => {
  test('只有第一次进入触发教学，现有档案、旧战局和同种子的导入档都不会被接管', () => {
    const { game, profile } = fresh();
    assert.equal(T.initial(null, false), 'welcome');
    assert.equal(T.initial(null, true), '');
    assert.equal(T.initial(read(encode(profile, game.s), true)), '');
    const mid = encode(profile, game.s, 'board');
    assert.equal(T.initial(read(mid, true)), 'board');
    assert.equal(T.initial(read(mid)), '');
    assert.equal(T.initial(read(encode(profile, C.fresh(T.seed + 1, profile), 'board'), true)), '');
    assert.equal(T.initial(read(encode(profile, game.s, 'hall/obsolete'), true)), '');
  });
  test('首局依靠自然发牌完成布兵、合星、开格、留牌和横竖共享字，恢复后每步都能继续', () => {
    const { game, profile } = fresh(),
      mk = archive();
    const kinds = ['move', 'merge', 'move', 'dig', 'move', 'start', 'draw', 'move'];
    assert.ok(C.validConstraints(game.s.path));
    assert.ok(!game.towers.some((t) => t.hero));
    const original = C.clone(game.s),
      purchase = game.cost;
    const hand = original.slots.slice(C.FIELD, C.STASH);
    let restored = game,
      held;
    for (const [i, kind] of kinds.entries()) {
      const t = T.task(restored.s);
      assert.equal(T.accepts(t, 'recruit'), kind === 'draw');
      assert.equal(T.accepts(t, 'primary'), kind === 'start');
      assert.ok(!T.accepts(t, 'swapmap') && !T.accepts(t, 'tactic'));
      const prev = C.clone(restored.s);
      assert.equal(perform(restored), kind);
      if (kind === 'start') {
        while (restored.s.phase === 'fight' && restored.s.time < 60) restored.tick();
      }
      assert.ok(C.validate(restored.s));
      if (i === 0) assert.ok(restored.byCell[t.to][0].coverage.length >= 3);
      if (i === 1) assert.equal(restored.s.slots[t.to].lv, 2);
      if (i === 2)
        assert.deepEqual(
          restored.towers.filter((a) => a.hero).map((a) => a.k),
          ['李白']
        );
      if (i === 3) {
        assert.ok(!prev.open[t.to] && restored.s.open[t.to]);
        assert.equal(restored.s.dug, 1);
      }
      if (i === 4) {
        held = restored.s.slots[C.STASH];
        assert.ok(hand.some((v) => v.id === held.id));
        assert.ok(restored.s.slots.slice(C.FIELD, C.STASH).every((v) => !v));
      }
      if (i === 5) {
        assert.deepEqual(restored.s.slots[C.STASH], held);
        assert.equal(restored.s.wave, 2);
        assert.equal(restored.s.phase, 'prep');
      }
      const beforeDraw = prev.food;
      if (i === 6) assert.equal(restored.s.food, beforeDraw - purchase);
      const first = mk();
      first.open();
      assert.ok(first.save(profile, restored.s, 'board'));
      const loaded = mk().open();
      assert.equal(T.initial(loaded), i === kinds.length - 1 ? 'first' : 'board');
      assert.deepEqual(T.task(loaded.state), T.task(restored.s));
      restored = new C.Game(1, () => {}, loaded.state, loaded.profile);
    }
    const heroes = restored.towers.filter((t) => t.hero);
    assert.deepEqual(
      heroes.map((t) => [t.k, t.vertical]),
      [
        ['李白', false],
        ['白起', true],
      ]
    );
    assert.equal(heroes[0].right, heroes[1].left);
    assert.ok(heroes.every((t) => t.coverage.length > 0 && t.camp === 2 && t.piercing));
    assert.equal(restored.buffs[0].bond.name, '诗剑双绝');
    assert.equal(T.task(restored.s), null);
    const finds = () => C.firstFinds(profile, restored.s.run.log);
    assert.deepEqual(finds().heroes, ['李白']);
    assert.deepEqual(finds().bonds, []);
    assert.ok(restored.start());
    restored.tick();
    assert.deepEqual(finds().heroes, ['李白', '白起']);
    assert.deepEqual(finds().bonds, ['诗剑双绝']);
  });
  test('教学战法保留真实冷却和击破，跨存档不会多放一次，真实收兵只结算一次', () => {
    const { game, profile } = fresh();
    while (game.s.phase === 'prep') perform(game);
    assert.equal(T.task(game.s).button, 'speed');
    assert.ok(!T.accepts(T.task(game.s), 'tactic'));
    assert.equal(game.useTactic(), false);
    while (game.s.phase === 'fight' && game.s.time < 60 && !game.canCast) game.tick();
    const { state } = read(encode(profile, game.s, 'board'), true);
    const copy = new C.Game(1, () => {}, state, profile);
    assert.equal(T.task(state).button, 'primary');
    assert.ok(T.accepts(T.task(state), 'primary'));
    assert.equal(state.tactic, 0);
    assert.ok(state.run.log.heroes.李白 > 0);
    assert.ok(state.mobs.length > 0);
    const expected = state.kills + state.mobs.length;
    assert.ok(copy.useTactic());
    assert.equal(state.kills, expected);
    assert.equal(state.tactic, C.battlefields.虎牢关.cd);
    assert.equal(copy.useTactic(), false);
    while (state.phase === 'fight' && state.time < 60) copy.tick();
    const after = read(encode(profile, state, 'board'), true);
    assert.equal(T.initial(after), 'board');
    assert.equal(T.task(after.state).button, 'recruit');
    after.state.food = 0;
    assert.equal(T.initial(after), 'first', '余额不足时交还操作权');
    assert.equal(C.settle(profile, state, true), null);
    while (copy.active && state.time < C.retireAt) {
      if (state.phase === 'prep') assert.ok(copy.start());
      copy.tick();
    }
    const receipt = C.settle(profile, state, true);
    assert.ok(receipt.total > 0);
    assert.deepEqual(receipt.finds.heroes, ['李白']);
    assert.deepEqual(receipt.finds.bonds, []);
    assert.equal(C.settle(profile, state, true), null);
    assert.equal(profile.merit, receipt.total);
    assert.ok(C.validProfile(profile));
  });
  test('军府重练的军功来自完整对局，试升国君和点将只改当前演练，正式存档可逐页恢复', () => {
    const a = T.example(),
      b = T.example(),
      s = a.game.s;
    assert.ok(C.validate(s) && s.phase === 'ended' && s.time > C.retireAt);
    assert.ok(C.validProfile(a.profile));
    assert.deepEqual(a.receipt.finds.bonds, ['诗剑双绝']);
    assert.equal(a.profile.earned, C.estimate(C.newProfile(), s).total);
    const before = C.clone(b.profile);
    assert.deepEqual(before, a.profile);
    const price = C.priceFor(a.profile, 'rulers', 'han');
    assert.equal(C.purchase(a.profile, 'rulers', 'han'), '');
    assert.equal(C.equip(a.profile, 'picks', '李'), '');
    assert.equal(a.profile.merit, before.merit - price);
    assert.deepEqual(b.profile, before);
    assert.equal(C.settle(a.profile, s), null);
    for (const tab of T.pages) {
      const local = read(encode(a.profile, s, T.hallStep(tab)), true);
      assert.equal(T.hallPage(T.initial(local)), tab);
      assert.equal(local.profile.rulers.han, 2);
    }
  });
};
