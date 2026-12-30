// 同一序号在三个战场、四条成长路线下使用相同的一串种子。军功、熟练与首获均真实结算。
// npm run --silent growth -- 8 8200 8 > /tmp/growth.jsonl
import { isMain } from '../shared/entry.js';
import assert from 'node:assert/strict';
import { C, fixedProfile, trial } from './matrix.js';

// 开局均免费钦点「李」。同一优先级下攒够再买，不预支后续军功。
const routes = {
  save: [],
  ruler: ['r5', 'slot', 'f5'],
  field: ['f5', 'r3', 'slot', 'r5'],
  picks: ['slot', 'r3', 'f2', 'r5', 'f5'],
};
function invest(p, route) {
  for (const goal of routes[route]) {
    const [kind, id, level] =
      goal === 'slot'
        ? ['slots', '', 2]
        : goal[0] === 'r'
          ? ['rulers', 'han', Number(goal[1])]
          : ['fields', p.plan.field, Number(goal[1])];
    while ((id ? p[kind][id] : p.slots) < level) {
      if (p.merit < C.priceFor(p, kind, id)) return;
      assert.equal(C.purchase(p, kind, id), '');
      if (kind === 'slots') assert.equal(C.equip(p, 'picks', '白'), '');
    }
  }
}
function* career(series, games, field, route) {
  const p = fixedProfile('single', field);
  let totalFrames = 0,
    totalRest = 0;
  for (let n = 1; n <= games; n++) {
    invest(p, route);
    const seed = Math.imul(series * games + n, 567899) >>> 0;
    const { result, state } = trial(seed, 'camp', route, field, p);
    assert.ok(!result.capped, '战局达到上限 ' + seed);
    const bill = C.settle(p, state);
    assert.equal(bill.total, result.merit);
    assert.ok(C.validProfile(p));
    totalFrames += result.frames;
    totalRest += result.rest;
    yield {
      ...result,
      series,
      game: n,
      totalFrames,
      totalRest,
      firstMerit: bill.first,
      earned: p.earned,
      unspent: p.merit,
      points: state.run.points,
    };
  }
}
if (isMain(import.meta)) {
  const [count = '4', offset = '8200', games = '8', paths = Object.keys(routes).join(',')] =
    process.argv.slice(2);
  assert.ok(
    [count, games].every((k) => Number.isSafeInteger(+k) && +k > 0) &&
      Number.isSafeInteger(+offset) &&
      +offset >= 0
  );
  for (let i = 0; i < +count; i++)
    for (const field of C.fields)
      for (const route of paths.split(',')) {
        assert.ok(Object.hasOwn(routes, route));
        for (const result of career(i + Number(offset), Number(games), field, route))
          console.log(JSON.stringify(result));
      }
}
export { career, invest };
