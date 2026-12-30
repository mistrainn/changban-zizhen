'use strict';
const assert = require('node:assert/strict');
const C = require('../src/rules.js');
module.exports = (test) => {
  test('固定战场按指定地貌保持可复现，连续养成只能消费已结算的军功', () => {
    const { fixedProfile } = require('./matrix.cjs'),
      { invest } = require('./growth.cjs');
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
      p.earned += 220;
      p.merit += 220;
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
    const { summary } = require('./summary.cjs');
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
    const { summary, compact } = require('./summary.cjs');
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
};
