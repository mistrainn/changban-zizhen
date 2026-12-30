// node scripts/sim/soak.js [种子数=48] [偏移=820] [基准 JSON 路径]
// 每个种子 13 局，沿用 balance 的连营策略。标准输出每行一份战报，便于分批复跑。
import { isMain } from '../shared/entry.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { offlineRenderer } from '../shared/canvas.js';
import * as C from '../../src/rules.js';
import * as B from './balance.js';
import * as A from '../../src/archive.js';
function verify(s, profile) {
  const sum = (key) => Object.values(s.war).reduce((n, v) => n + v[key], 0);
  assert.equal(s.kills, sum('kills'));
  assert.equal(s.run.crits, sum('crits'));
  for (const [k, v] of Object.entries(s.run.log.heroes)) assert.equal(s.war[k]?.kills || 0, v);
  const loaded = A.unpack(JSON.parse(A.encode(profile, s)), true);
  assert.ok(loaded, '读档失败 ' + s.time);
  assert.deepEqual(loaded.state, s);
  return loaded;
}

function trial(seed, profile, prior = null) {
  const { createScene, assertBalanced } = offlineRenderer();
  const account = B.makeProfile(profile),
    events = {},
    seen = new Set();
  let state,
    scene,
    saves = 0,
    resumes = 0,
    frames = 0;
  const result = B.run(
    seed,
    'camp',
    3000,
    (g, at) => {
      state = g.s;
      const loaded = verify(state, account);
      saves++;
      if (!scene) {
        scene = createScene(g);
        const emit = g.emit;
        // 每局采样每种技能、敌将预警、战法等首次出现的实战事件，另在整分钟检查画面。
        g.emit = (ev, p) => {
          emit(ev, p);
          events[ev] = (events[ev] || 0) + 1;
          if (ev === 'tactic' && p.field === '虎牢关') {
            const front = p.targets
              .filter((m) => m.k !== '将')
              .sort((a, b) => b.d - a.d)
              .slice(0, 7);
            assert.ok(
              front.every((m) => m.hp === 0 && m.shield === 0),
              '落石遗漏前排 ' + seed + ' 波 ' + state.wave
            );
          }
          if (ev === 'attack' && p.t.k === '弓') {
            assert.ok(
              g.targets(p.t).every((m) => m.d <= p.targets[0].d),
              '弓兵遗漏前锋 ' + seed + ' 波 ' + state.wave
            );
          }
          const key = ev + '/' + (p.t?.k ?? p.m?.k ?? p.boss?.boss ?? '') + '/' + !!p.t?.awake;
          if (seen.has(key)) return;
          seen.add(key);
          scene.event(ev, p, true);
          scene.draw(0.08);
          scene.draw(0.09);
          frames += 2;
        };
      }
      scene.tempo = [1, 2, 3][(at / 60) % 3];
      scene.reduced = at % 300 === 240;
      scene.draw(0.1);
      frames++;
      assert.deepEqual(state, loaded.state, '渲染改变战局');
      if (at % 240 === 120) {
        // 检查点在机器人操作之后。跟随未中断的原局，直到下一次操作前或提前结束。
        const resumed = new C.Game(1, () => {}, loaded.state, loaded.profile);
        let left = 30;
        g.tick = function () {
          C.Game.prototype.tick.call(this);
          resumed.tick();
          if (!--left || this.s.phase !== 'fight') {
            assert.deepEqual(resumed.s, state, '续局分叉 ' + at + 's');
            resumes++;
            delete this.tick;
          }
        };
      }
    },
    profile
  );
  assert.ok(!result.capped);
  const bill = C.settle(account, state);
  assert.equal(bill.total, result.merit);
  assert.equal(C.settle(account, state), null);
  assert.ok(C.validProfile(account));
  verify(state, account);
  assertBalanced();
  if (prior) assert.deepEqual(result, prior.get(seed + '/camp/' + profile));
  return { result, saves: saves + 1, resumes, frames, events };
}
function main(args = process.argv.slice(2)) {
  const [count = '48', offset = '820', baseline] = args;
  assert.ok(Number.isSafeInteger(+count) && +count > 0 && Number.isSafeInteger(+offset) && +offset >= 0);
  const prior = baseline
    ? new Map(
        JSON.parse(readFileSync(baseline, 'utf8')).map((r) => [r.seed + '/' + r.plan + '/' + r.profile, r])
      )
    : null;
  const profiles = B.expandProfiles('pure,fresh,mid,max:all,max4:all');
  let failures = 0;
  for (let i = 1; i <= +count; i++) {
    const seed = Math.imul(i + Number(offset), 567899) >>> 0;
    for (const profile of profiles) {
      try {
        console.log(JSON.stringify(trial(seed, profile, prior)));
      } catch (error) {
        failures++;
        console.error(seed, profile, error.stack.slice(0, 1100));
        if (failures >= 4) return 1;
      }
    }
  }
  return failures ? 1 : 0;
}
if (isMain(import.meta)) process.exitCode = main();
export { main, trial, verify };
