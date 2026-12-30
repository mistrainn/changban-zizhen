'use strict';
// npm run --silent summary -- /tmp/matrix*.jsonl
// --json 输出以秒为单位的汇总。混入重复、漏跑、截尾或跨档案换路的样本时拒绝出表。
const assert = require('node:assert/strict');
const { createReadStream } = require('node:fs');
const { createInterface } = require('node:readline');
const { STEP } = require('../src/field.js');
const { breathSeconds } = require('../src/waves.js');
function quantile(values, q) {
  const a = values.slice().sort((x, y) => x - y);
  const at = (a.length - 1) * q,
    i = Math.floor(at);
  return a[i] + (at - i) * ((a[i + 1] ?? a[i]) - a[i]);
}
function summary(rows) {
  const groups = new Map(),
    pairs = new Map();
  for (const r of rows) {
    const label = [r.plan, r.profile, r.field, r.game || 0],
      key = label.join('/');
    const series = r.series ?? r.seed,
      unit = label[3];
    const byGroup = groups.get(key) || new Map();
    assert.ok(!byGroup.has(series), '重复战报 ' + key + ' ' + series);
    assert.ok(!r.capped, '到达上限，需延长模拟 ' + key + ' ' + r.seed);
    assert.ok(Number.isSafeInteger(r.merit) && r.merit >= 0 && Number.isSafeInteger(r.seed) && r.seed > 0);
    assert.ok(
      Number.isSafeInteger(r.frames) && r.frames > 0 && Number.isSafeInteger(r.cleared) && r.cleared >= 0
    );
    byGroup.set(series, r);
    groups.set(key, byGroup);
    // 战场决定地貌。不同战场配对同一颗种子，同一战场的各打法和档案还要核对路线。
    const paired = pairs.get(unit) || new Map(),
      route = [r.pathLength, r.turns].join('/');
    const entry = paired.get(series) || { seed: r.seed, routes: new Map() };
    assert.equal(entry.seed, r.seed, '同组种子不匹配');
    if (entry.routes.has(r.field)) assert.equal(entry.routes.get(r.field), route, '同战场路线不匹配');
    entry.routes.set(r.field, route);
    paired.set(series, entry);
    pairs.set(unit, paired);
  }
  assert.ok(groups.size, '没有可汇总的战报');
  const result = [];
  for (const [key, g] of groups) {
    const a = [...g.values()],
      { plan, profile, field, game } = a[0];
    assert.equal(g.size, pairs.get(game || 0).size, '缺少配对种子 ' + key);
    const q = (field, p = 0.5) =>
      quantile(
        a.map((r) => r[field]),
        p
      );
    const percent = (f) => +((100 * a.filter(f).length) / a.length).toFixed(1);
    result.push({
      plan,
      profile,
      field,
      game,
      n: g.size,
      seconds: q('frames') * STEP,
      elapsed: q('withRest') * STEP,
      waves: q('cleared'),
      merit: q('merit'),
      p10: q('frames', 0.1) * STEP,
      p90: q('frames', 0.9) * STEP,
      elapsed10: q('withRest', 0.1) * STEP,
      elapsed90: q('withRest', 0.9) * STEP,
      awake: percent((r) => r.peakAwake > 0),
      pass24: percent((r) => r.cleared >= 24),
      pass30: percent((r) => r.cleared >= 30),
      bossWaveLoss: percent((r) => r.cleared % 3 === 2),
      draws: q('draws'),
      spells: q('spells'),
      ...(game
        ? {
            cumulative: q('totalFrames') * STEP,
            cumulativeElapsed: q('totalWithRest') * STEP,
            rank: q('rank'),
            fieldLevel: q('fieldLevel'),
            earned: q('earned'),
            unspent: q('unspent'),
          }
        : {}),
    });
  }
  return result;
}
function compact(r) {
  const {
    plan,
    profile,
    field,
    game,
    series,
    seed,
    pathLength,
    turns,
    frames,
    rest,
    peakAwake,
    merit,
    capped,
    draws,
    spells,
    totalFrames,
    totalRest,
    rank,
    fieldLevel,
    earned,
    unspent,
  } = r;
  const cleared = r.waves.length;
  assert.equal(
    rest,
    r.waves.reduce((sum, w) => sum + breathSeconds(w.wave), 0),
    '呼吸窗时长有误'
  );
  return {
    plan,
    profile,
    field,
    game,
    series,
    seed,
    pathLength,
    turns,
    frames,
    withRest: frames + Math.round(rest / STEP),
    cleared,
    peakAwake,
    merit,
    capped,
    draws,
    spells,
    totalFrames,
    rank,
    fieldLevel,
    earned,
    unspent,
    totalWithRest: game ? totalFrames + Math.round(totalRest / STEP) : undefined,
  };
}
const clock = (seconds) => {
  const t = Math.round(seconds);
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};
async function main(args) {
  const data = [];
  for (const file of args.filter((f) => f !== '--json')) {
    const start = data.length;
    const input = file === '-' ? process.stdin : createReadStream(file);
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      if (line.trim()) data.push(compact(JSON.parse(line)));
    }
    assert.ok(data.length > start, '空分片 ' + file);
  }
  const records = summary(data);
  if (args.includes('--json')) console.log(JSON.stringify(records, null, 2));
  else
    console.table(
      records.map((r) => ({
        打法: r.plan,
        档案: r.profile,
        战场: r.field,
        ...(r.game ? { 第几局: r.game } : {}),
        样本: r.n,
        战斗中位: clock(r.seconds),
        含呼吸中位: clock(r.elapsed),
        已破波: r.waves,
        战斗P10: clock(r.p10),
        战斗P90: clock(r.p90),
        过24波: r.pass24 + '%',
        觉醒: r.awake + '%',
        军功: r.merit,
      }))
    );
}
if (require.main === module)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { compact, summary, quantile };
