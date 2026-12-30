'use strict';
// 每个种子在全部战场、全部档案上各跑一次。逐局输出 JSONL，可按偏移分片。
// npm run --silent matrix -- 32 6000 fresh,mid,max,max4 camp > /tmp/matrix.jsonl
const path = require('node:path');
const assert = require('node:assert/strict');
const C = require(path.resolve(process.env.GAME_ROOT || path.join(__dirname, '..'), 'src/rules.js'));
const { makeProfile, expandProfiles, run } = require('./balance.cjs');
const { breathSeconds } = require('../src/waves.js'); // 对比旧规则时沿用相同的 Web 休整口径。
const isolates = ['field2', 'field5', 'single'];
const expand = (spec) => (isolates.includes(spec) ? [spec] : expandProfiles(spec));

function fixedProfile(spec, field) {
  const p = makeProfile(isolates.includes(spec) ? 'fresh' : spec);
  assert.ok(p && !p.plan.pure, '固定战场需要养成档案');
  // 未解锁时只补首次购买成本，1 级和随机战场同数值。field2/5 仅升战场。
  const level = spec.startsWith('field') ? Number(spec.at(-1)) : 1;
  while (p.fields[field] < level) {
    const credit = Math.max(0, C.priceFor(p, 'fields', field) - p.merit);
    p.earned += credit;
    p.merit += credit;
    assert.equal(C.purchase(p, 'fields', field), '');
  }
  assert.equal(C.equip(p, 'field', field), '');
  if (spec === 'single') assert.equal(C.equip(p, 'picks', '李'), '');
  assert.ok(C.validProfile(p));
  return p;
}
function trial(seed, plan, spec, field, account = fixedProfile(spec, field)) {
  let state;
  const r = run(
    seed,
    plan,
    5400,
    (g) => {
      state = g.s;
    },
    account
  );
  assert.equal(r.field, field);
  assert.equal(r.waves.length, C.clearedWaves(state));
  const frames = Math.round(state.time / C.STEP);
  const rest = r.waves.reduce((sum, w) => sum + breathSeconds(w.wave), 0);
  const result = {
    ...r,
    profile: spec,
    fieldLevel: state.run.fieldLevel,
    pathLength: state.path.length,
    turns: C.mapStats(state.path).turns,
    frames,
    rest,
    peakAwake: state.peakAwake,
    peakCamp: state.peakCamp,
  };
  return { result, state };
}

if (require.main === module) {
  const [
    count = '8',
    offset = '6000',
    specs = 'fresh,mid,max,max4',
    plans = 'camp',
    maps = C.fields.join(','),
  ] = process.argv.slice(2);
  assert.ok(Number.isSafeInteger(+count) && +count > 0 && Number.isSafeInteger(+offset) && +offset >= 0);
  const profiles = specs.split(',').flatMap(expand),
    fields = maps.split(',');
  assert.ok(
    fields.every((f) => C.fields.includes(f)),
    '未知战场'
  );
  for (const list of [profiles, fields, plans.split(',')])
    assert.equal(new Set(list).size, list.length, '重复参数');
  for (let i = 1; i <= +count; i++) {
    const seed = Math.imul(i + Number(offset), 567899) >>> 0;
    for (const plan of plans.split(',')) {
      assert.ok(['troops', 'normal', 'camp'].includes(plan));
      for (const spec of profiles)
        for (const field of fields) {
          try {
            console.log(JSON.stringify(trial(seed, plan, spec, field).result));
          } catch (e) {
            console.error({ seed, plan, spec, field });
            throw e;
          }
        }
    }
  }
}
module.exports = { C, fixedProfile, trial };
