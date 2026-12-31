import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/rules.js';
import * as T from '../src/tutorial.js';
import { Archive, encode, unpack } from '../src/archive.js';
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
test('首局教学按新牌序完成成将、开格和连营，恢复后仍能继续', () => {
  const { game, profile } = fresh();
  assert.ok(C.validConstraints(game.s.path));
  assert.deepEqual(
    game.s.slots.slice(C.FIELD, C.STASH).map((u) => u?.k),
    ['铲', '弓', '刀', '枪', '白']
  );
  assert.equal(T.task(game.s).title, '左右拼出李白');

  let task = T.task(game.s);
  assert.equal(game.put(task.from, task.to).type, 'move');
  task = T.task(game.s);
  assert.equal(game.put(task.from, task.to).type, 'merge');
  assert.deepEqual(
    game.towers.filter((t) => t.hero).map((t) => t.k),
    ['李白']
  );

  assert.ok(game.start());
  while (game.s.phase === 'fight' && game.s.tactic > 0) game.tick();
  assert.equal(T.task(game.s).button, 'primary');
  assert.ok(game.canCast);
  assert.ok(game.useTactic());
  while (game.s.phase === 'fight') game.tick();
  assert.equal(game.s.wave, 2);
  assert.equal(game.s.phase, 'prep');

  task = T.task(game.s);
  assert.equal(task.button, 'recruit');
  assert.equal(game.recruit(), '');
  task = T.task(game.s);
  assert.equal(task.card, '铲');
  assert.equal(game.put(task.from, task.to).type, 'dig');
  task = T.task(game.s);
  assert.equal(task.card, '起');
  assert.equal(game.put(task.from, task.to).type, 'move');

  const heroes = game.towers.filter((t) => t.hero);
  assert.deepEqual(
    heroes.map((t) => [t.k, t.vertical]),
    [
      ['李白', false],
      ['白起', true],
    ]
  );
  assert.equal(heroes[0].right, heroes[1].left);
  assert.ok(heroes.every((t) => t.coverage.length > 0 && t.camp === 2));
  assert.equal(game.buffs[0].bond.name, '诗剑杀神');
  assert.equal(game.bondLinks.get(heroes[0]).白起, heroes[1]);
  assert.equal(T.task(game.s), null);
  assert.deepEqual(C.firstFinds(profile, game.s.run.log).heroes, ['李白']);
  assert.deepEqual(C.firstFinds(profile, game.s.run.log).bonds, []);

  const encoded = encode(profile, game.s, 'board');
  assert.equal(T.initial(read(encoded, true)), 'first');
  assert.ok(C.validate(game.s));
});
test('教学战法保留真实冷却和击破，跨存档不会多放一次，真实收兵只结算一次', () => {
  const { game, profile } = fresh();
  while (game.s.phase === 'prep') perform(game);
  assert.equal(T.task(game.s).button, 'primary');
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
  assert.deepEqual(a.receipt.finds.bonds, ['诗剑杀神']);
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
