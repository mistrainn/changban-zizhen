import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../../src/rules.js';
import * as B from './balance.js';
import { fixedProfile } from './matrix.js';
import { invest } from './growth.js';
import { summary, compact } from './summary.js';
const { Game, clone } = C;

test('固定战场按指定地貌保持可复现，连续养成只能消费已结算的军功', () => {
  const starts = C.fields.map((field) => {
    const a = C.fresh(3407961899, fixedProfile('single', field));
    const b = C.fresh(3407961899, fixedProfile('single', field));
    for (const key of ['path', 'open', 'ground', 'landform', 'slots', 'drawRng', 'enemyRng'])
      assert.deepEqual(a[key], b[key], field + ' ' + key);
    return a;
  });
  assert.equal(
    new Set(starts.map((s) => s.path.join(','))).size,
    C.fields.length,
    '该种子在各战场应使用各自路线'
  );
  for (const s of starts) {
    assert.deepEqual(s.slots.slice(C.FIELD, C.STASH), starts[0].slots.slice(C.FIELD, C.STASH));
    for (const key of ['drawRng', 'enemyRng']) assert.equal(s[key], starts[0][key]);
  }
  for (const [i, s] of starts.entries()) {
    assert.equal(s.field, C.fields[i]);
    assert.equal(s.run.fieldLevel, 1);
    const p = fixedProfile('single', C.fields[i]);
    invest(p, 'picks');
    assert.equal(p.slots, 1);
    const budget = C.priceFor(p, 'slots') + C.priceFor(p, 'rulers', 'han');
    p.earned += budget;
    p.merit += budget;
    invest(p, 'picks');
    assert.equal(p.slots, 2);
    assert.equal(p.rulers.han, 2);
    assert.equal(p.merit, 0);
    assert.ok(C.validProfile(p));
    assert.deepEqual(p.plan.picks, ['李', '白']);
    assert.deepEqual(s.run.picks, ['李']);
  }
});
test('同种子可以跨战场换路线，同场换档案须匹配路线，连续养成同轮须匹配种子', () => {
  const a = {
    seed: 51,
    series: 4,
    game: 1,
    plan: 'camp',
    profile: 'save',
    field: '官渡',
    pathLength: 42,
    turns: 19,
    frames: 6000,
    withRest: 6000,
    totalFrames: 6000,
    totalWithRest: 6000,
    cleared: 0,
    merit: 0,
  };
  const b = { ...a, field: '虎牢关', pathLength: 36, turns: 12 };
  assert.equal(summary([a, b, { ...a, profile: 'ruler' }, { ...b, profile: 'ruler' }]).length, 4);
  assert.throws(() => summary([a, b, { ...a, profile: 'ruler', turns: 20 }]), /同战场路线/);
  assert.throws(() => summary([a, { ...b, seed: 52 }]), /同组种子/);
});
test('中位数逐局叠加呼吸，发现重复、缺少配对、时限截尾时拒绝输出', () => {
  const sample = (seed, frames, n) =>
    compact({
      seed,
      frames,
      merit: 10,
      plan: 'camp',
      profile: 'mid',
      field: '官渡',
      pathLength: 39,
      turns: 15,
      waves: Array.from({ length: n }, (_, i) => ({ wave: i + 1 })),
      rest: n * 4 + 2 * Math.floor(n / 3),
    });
  const rows = [sample(1, 6000, 3), sample(2, 6300, 2), sample(3, 6660, 1)];
  const r = summary(rows)[0];
  assert.equal(r.seconds, 105);
  assert.equal(r.elapsed, 114);
  assert.equal(r.waves, 2);
  assert.equal(summary(rows.slice(0, 2))[0].seconds, 102.5);
  assert.throws(() => summary([...rows, rows[0]]), /重复/);
  assert.throws(() => summary([...rows, { ...rows[0], field: '八卦阵' }]), /缺少/);
  assert.throws(() => summary([{ ...rows[0], capped: true }]), /上限/);
});
test('balance 的满字谱、双点档仅改变指定变量，首手、地图和首波一致', () => {
  const seed = 769;
  const [fresh, book, picks] = ['fresh', 'book', 'picks'].map(
    (key) => new Game(seed, () => {}, null, B.makeProfile(key))
  );
  for (const g of [fresh, book, picks]) g.spawn(false);
  for (const g of [book, picks]) {
    const { run, ...state } = g.s,
      { run: base, ...initial } = fresh.s;
    assert.deepEqual(state, initial);
    assert.equal(run.fieldLevel, base.fieldLevel);
    assert.equal(run.rank, base.rank);
    assert.deepEqual(run.trials, []);
    assert.equal(run.critRng, base.critRng);
  }
  assert.deepEqual(book.terms.crit, C.critAt(C.markTotal));
  assert.deepEqual(book.s.run.picks, []);
  assert.deepEqual(picks.terms.crit, fresh.terms.crit);
  assert.deepEqual(picks.s.run.picks, ['李', '白']);
  const mid = B.makeProfile('mid');
  assert.equal(C.mastery(mid).points, 30);
  assert.ok(C.fields.every((k) => mid.fields[k] === 2));
  assert.deepEqual(mid.plan.picks, ['李']);
  assert.equal(mid.rulers[mid.plan.ruler], 3);
  assert.throws(() => B.makeProfile('max:all'));
  assert.throws(() => B.makeProfile('max4:shu:0'));
  assert.throws(() => B.makeProfile({ ...mid, merit: mid.merit + 1 }));
});
test('balance 在同种子上切换国君、等级、四天命和纯净，档案隔离，时间上限不发军功', () => {
  assert.throws(() => B.makeProfile('max4:han:6'));
  assert.throws(() => B.makeProfile('pure:wu'));
  const specs = B.expandProfiles('max4:all:3');
  assert.equal(specs.length, C.lords.length);
  for (const spec of specs) {
    const p = B.makeProfile(spec),
      original = clone(p);
    assert.ok(C.validProfile(p));
    const r = B.run(345, 'camp', 20, null, p);
    assert.deepEqual(p, original);
    assert.equal(r.rank, 3);
    assert.equal(r.trials.length, 4);
    assert.ok(r.capped);
    assert.equal(r.merit, null);
    assert.equal(r.opening.guard, false);
    assert.equal(r.drawn, r.draws * C.PACK);
    assert.ok(r.pickHits <= r.drawn);
    assert.equal(r.opening.crit, C.critAt(C.markTotal).rate);
    assert.equal(r.opening.critDamage, C.critAt(C.markTotal).mult);
    const b = B.run(345, 'camp', 20, spec);
    assert.deepEqual({ ...r, profile: spec }, b);
  }
  const a = B.run(801, 'camp', 70, 'base'),
    b = B.run(801, 'camp', 70, 'pure');
  assert.deepEqual(a.samples, b.samples);
  assert.deepEqual(a.first, b.first);
  assert.equal(b.crits, 0);
  assert.equal(b.pickHits, 0);
});
