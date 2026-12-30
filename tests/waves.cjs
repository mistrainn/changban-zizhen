'use strict';
const assert = require('node:assert/strict');
const C = require('../src/rules.js'),
  A = require('../src/archive.js');

function atWave(n, p = C.newProfile(), seed = 392508) {
  const s = C.fresh(seed, p);
  for (let i = 2; i <= n; i++) C.prepareWave(s, i);
  s.time = (n - 1) * 27;
  assert.ok(C.validate(s));
  return new C.Game(seed, () => {}, s, p);
}

module.exports = (test) => {
  test('合星动作显式区分来源与目标，场上主力由兵营牌吸入，古碑同样可快捷合星', () => {
    const g = atWave(1),
      s = g.s;
    s.slots.fill(null);
    s.hexes.fill(null);
    s.open.fill(true);
    s.phase = 'prep';
    const field = Array.from({ length: C.FIELD }, (_, i) => i).find((i) => !s.path.includes(i));
    s.slots[field] = C.token('赵', ++s.id, 2);
    s.slots[90] = C.token('赵', ++s.id, 2);
    g.rebuild();
    assert.deepEqual(g.mergeActions(field), [{ from: 90, to: field, type: 'merge' }]);
    assert.deepEqual(g.mergeActions(90), [{ from: 90, to: field, type: 'merge' }]);
    s.slots[field].stele = true;
    g.rebuild();
    assert.deepEqual(g.mergeActions(field), [{ from: 90, to: field, type: 'merge' }]);
    const r = g.put(90, field);
    assert.equal(r.type, 'merge');
    assert.equal(s.slots[field].lv, 3);
    assert.equal(s.slots[90], null);
  });
  test('快捷合星保留已成将的字和留位，同星闲牌与受干扰的牌不会互相误报', () => {
    const g = atWave(9),
      s = g.s;
    s.slots.fill(null);
    for (const [i, k] of [
      [15, '李'],
      [16, '白'],
      [44, '李'],
      [90, '李'],
      [95, '李'],
    ])
      s.slots[i] = C.token(k, ++s.id, 2);
    g.rebuild();
    const check = (i, from, to) => {
      const action = g.mergeActions(i)[0];
      assert.deepEqual(action, { from, to, type: 'merge' });
      const other = action.from === i ? action.to : action.from;
      assert.deepEqual(g.cardAction(i, other), action);
      assert.deepEqual(g.probe(from, to).lost, []);
    };
    check(15, 90, 15);
    check(44, 90, 44);
    check(90, 90, 15);
    s.slots[90] = s.slots[95] = null;
    check(44, 44, 15);
    check(15, 44, 15);
    s.phase = 'fight';
    s.hexes[44] = { skill: 'blaze', left: 2 };
    assert.deepEqual(g.mergeActions(44), []);
    assert.deepEqual(g.mergeActions(15), []);
    s.slots[90] = C.token('弓', ++s.id);
    s.slots[C.STASH] = C.token('弓', ++s.id);
    check(90, 90, C.STASH);
    check(C.STASH, 90, C.STASH);
    assert.ok(C.validate(s));
  });

  test('合星按出战、古碑、闲牌、兵营、留位排序，过滤锁格、干扰格和满星牌', () => {
    const g = atWave(9),
      s = g.s;
    s.slots.fill(null);
    s.ground.fill('');
    const stone = C.mapStats(s.path).gold.find((i) => ![15, 16, 44].includes(i));
    for (const i of [stone, 15, 44, 90, 91, 95]) {
      s.slots[i] = C.token('李', ++s.id, 2);
      if (i < C.FIELD) s.open[i] = true;
    }
    s.slots[stone].stele = true;
    s.slots[16] = C.token('白', ++s.id, 2);
    g.rebuild();
    assert.ok(C.validate(s));
    assert.deepEqual(g.mergeTargets(90), [15, stone, 44, 91, 95]);
    assert.deepEqual(g.mergeTargets(stone), []);
    s.phase = 'fight';
    s.hexes[15] = { skill: 'howl', left: 1 };
    const boss = g.spawn(true);
    boss.prep = 1.5;
    boss.cells = [stone];
    assert.deepEqual(g.mergeTargets(90), [44, 91, 95]);
    assert.equal(g.probe(90, 15).type, 'merge');
    s.slots[90].lv = s.slots[91].lv = C.MAX_STAR;
    assert.deepEqual(g.mergeTargets(90), []);
    assert.equal(g.probe(90, 91).type, 'swap');
  });
  test('锁格逃生不会选另一处红圈、受干扰空格、铲子或复制动作，震慑跳过一星', () => {
    const g = atWave(9),
      s = g.s;
    s.bossId = C.bosses.findIndex((b) => b.skill === 'howl');
    s.phase = 'fight';
    const boss = g.spawn(true);
    boss.prep = 2;
    boss.cells = [44, 16];
    assert.equal(g.dodgeTarget(44), -1);
    assert.deepEqual(g.escapeTargets(44), []);
    s.slots[44].lv = 2;
    s.hexes[65] = { skill: 'sima', left: 1 };
    assert.equal(g.dodgeTarget(44), 81);
    s.slots[81] = C.token('刀', ++s.id, 2);
    s.slots[44].k = '影';
    g.rebuild();
    assert.equal(g.dodgeTarget(44), -1);
    assert.equal(g.probe(44, 81).type, 'copy');
    assert.deepEqual(g.escapeTargets(44), [C.STASH]);
    s.slots[44].k = '弓';
    const allowed = g.escapeTargets(44);
    for (const i of [16, 44, 65, 90]) assert.ok(!allowed.includes(i));
    for (const i of [81, 52, C.STASH]) assert.ok(allowed.includes(i));
    assert.equal(g.probe(44, allowed[0]).type, 'swap');
    assert.equal(s.slots[allowed[0]].lv, 1);
    assert.equal(g.put(44, allowed[0]).type, 'swap');
    assert.equal(g.threatened(44), false);
  });
  test('开地推荐与落铲判定相同，藏宝优先，预览时不改存档或随机数', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = atWave(1, C.newProfile(), seed),
        s = g.s;
      s.slots[90] = C.token(C.TOOL, ++s.id);
      const before = C.clone(s),
        choices = g.digTargets(90);
      assert.equal(choices.length, g.locked);
      if (s.ground.includes('chest')) assert.equal(s.ground[choices[0]], 'chest');
      for (const i of choices) assert.equal(g.probe(90, i).type, 'dig');
      assert.deepEqual(s, before);
      g.put(90, choices[0]);
      assert.deepEqual(g.digTargets(90), []);
      assert.ok(C.validate(s));
    }
  });
  test('一键上阵只推荐可攻击道路的安全空位，不自动摆放字牌和辅助兵', () => {
    const g = atWave(9),
      s = g.s;
    s.phase = 'fight';
    const boss = g.spawn(true);
    boss.prep = 2;
    boss.cells = [16];
    s.hexes[65] = { skill: 'blaze', left: 1 };
    const before = C.clone(s);
    assert.equal(g.deployTarget(91), 81);
    assert.deepEqual(s, before);
    s.slots[81] = C.token('骑', ++s.id);
    g.rebuild();
    assert.equal(g.deployTarget(91), -1);
    boss.prep = 0;
    for (const k of ['李', '谋', '索', '影', '铲']) {
      s.slots[90] = C.token(k, ++s.id);
      assert.equal(g.deployTarget(90), -1);
    }
    assert.equal(g.deployTarget(44), -1);
  });
  test('军情不会重抽敌将，常规波无敌将，第三波只从首战池选将', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = C.fresh(seed);
      for (let n = 1; n <= 24; n++) {
        if (n > 1) C.prepareWave(s, n);
        const rng = s.enemyRng,
          plan = C.wavePlan(s);
        assert.ok(C.validWave(s));
        assert.ok(plan.hint);
        assert.equal(!!plan.boss, n % 3 === 0);
        assert.equal(plan.events.filter((e) => e.k === '将').length, Number(!!plan.boss));
        if (n === 3) assert.ok(['吕布', '董卓', '曹操'].includes(plan.boss.name));
        assert.deepEqual(C.wavePlan(C.clone(s)), plan);
        assert.equal(s.enemyRng, rng);
      }
    }
  });

  test('斩将收束未登场护卫，半队入场时读档不补兵，当前护卫与击破奖励独立结算', () => {
    for (const n of [3, 6, 9, 12, 27]) {
      const p = C.newProfile(),
        g = atWave(n, p),
        s = g.s;
      assert.ok(g.start());
      const plan = g.wave;
      s.waveTime = plan.squads[2][0] + 0.4;
      s.time += s.waveTime;
      g.release();
      const boss = g.boss,
        count = s.mobs.length,
        food = s.food;
      assert.ok(count < plan.events.length);
      g.damageMob(boss, 0, null, true, 1, true);
      g.tick();
      assert.equal(s.mobs.length, count - 1);
      assert.equal(g.remaining, count - 1);
      assert.equal(s.kills, 1);
      assert.equal(s.defeated, 1);
      assert.equal(s.food, food + C.foes.将.drop);
      assert.equal(g.wave.squads.at(-1)[1].length, 1);
      const copy = A.unpack(JSON.parse(A.encode(p, s)));
      const loaded = new C.Game(1, () => {}, copy.state, copy.profile);
      for (const run of [g, loaded]) {
        const t = run.s;
        t.time += 90;
        t.waveTime += 90;
        run.release();
        assert.equal(t.mobs.length, count - 1);
        for (const m of t.mobs) run.damageMob(m, 0, null, true, 1, true);
        const before = t.food;
        run.tick();
        assert.equal(t.wave, n + 1);
        assert.equal(t.phase, 'prep');
        assert.equal(t.food, before + plan.reward);
        assert.equal(t.kills, count);
        assert.equal(t.dispersedAt, undefined);
        assert.ok(C.validate(t));
      }
      assert.deepEqual(loaded.s, g.s);
    }
  });

  test('敌将漏城或被虎贲驱退均不算击破，后续护卫照常入场', () => {
    for (const life of [1, 5]) {
      const g = atWave(3),
        s = g.s;
      g.start();
      s.waveTime = 12;
      s.time += 12;
      g.release();
      s.life = life;
      g.boss.d = s.path.length - 1;
      g.tick();
      assert.equal(s.defeated, 0);
      assert.equal(s.dispersedAt, undefined);
      assert.equal(s.court.used, life === 1);
      const count = s.nextId;
      s.time += 3;
      s.waveTime += 3;
      g.release();
      assert.ok(s.nextId > count);
      assert.ok(C.validate(s));
    }
  });

  test('后段控制抗性从第 47 波才渐进，前 46 波保持逐帧规则', () => {
    const tenacity = (n) => {
      const g = atWave(n, C.newProfile(), 9000 + n);
      g.s.phase = 'fight';
      return g.spawn(false, '卒').tenacity;
    };
    const t46 = tenacity(46),
      t47 = tenacity(47),
      t60 = tenacity(60);
    assert.equal(t46, 0.4);
    assert.ok(t47 > t46 && t47 < t60);
    assert.equal(t60, 0.65);
  });

  test('虎牢关 3411369293 第 22 波，落石消灭带小数护盾的敌人，击破和战功只计一次', () => {
    const g = atWave(22, C.newProfile(), 3411369293),
      s = g.s;
    s.field = '虎牢关';
    s.phase = 'fight';
    s.tactic = 0;
    const shields = [523.4639090909053, 614.628227272728];
    const victims = shields.map((shield, i) => Object.assign(g.spawn(false, '盾', 7 - i), { shield }));
    const total = victims.reduce((n, m) => n + m.hp + m.shield, 0),
      food = s.food;
    assert.ok(g.canCast && g.useTactic());
    assert.ok(victims.every((m) => m.hp === 0 && m.shield === 0));
    assert.equal(s.mobs.length, 0);
    assert.equal(s.kills, 2);
    assert.equal(s.war.战法.kills, 2);
    assert.equal(s.food, food + 2 * C.foes.盾.drop);
    assert.ok(Math.abs(s.war.战法.damage - total) < 1e-8);
    assert.ok(!g.canCast && !g.useTactic());
    assert.ok(C.validate(s));
    assert.equal(s.kills, 2);
  });
  test('虎牢关 3418751980 第 33 波，击退改变队列顺序后落石命中实时最靠前的七人', () => {
    const g = atWave(33, C.newProfile(), 3418751980),
      s = g.s;
    s.field = '虎牢关';
    s.phase = 'fight';
    s.tactic = 0;
    const enemy = [29.04, 27.07, 16.62, 16.6, 16.64, 16.76, 16.75, 16.73, 16.71, 15.69].map((d) =>
      g.spawn(false, '卒', d)
    );
    const expected = enemy
      .slice()
      .sort((a, b) => b.d - a.d)
      .slice(7)
      .map((m) => m.id)
      .sort();
    assert.ok(g.useTactic());
    assert.deepEqual(s.mobs.map((m) => m.id).sort(), expected);
    assert.equal(s.kills, 7);
    assert.ok(C.validate(s));
  });

  test('破波即时清干扰，战法清场后不多结桃，整备和续局不推进战斗', () => {
    const p = C.newProfile(),
      g = atWave(1, p),
      s = g.s;
    g.start();
    s.waveTime = s.time = g.wave.events.at(-1).at;
    g.release();
    const i = s.slots.findIndex(Boolean);
    for (const skill of Object.keys(C.hexDefs)) {
      s.hexes[i] = { skill, left: 0.1 };
      g.rebuild();
      for (let n = 0; n < 6; n++) g.tick();
      assert.equal(s.hexes[i], null);
    }
    C.disrupt(g, 'blaze', [i]);
    s.tactic = 0;
    const food = s.food,
      reward = g.wave.reward,
      count = s.mobs.length;
    assert.ok(g.useTactic());
    assert.equal(s.wave, 2);
    assert.equal(s.food, food + count * C.foes.卒.drop + reward);
    assert.ok(s.hexes.every((x) => !x));
    assert.equal(s.phase, 'prep');
    const before = C.clone(s);
    g.tick();
    g.checkClear();
    assert.equal(g.useTactic(), false);
    assert.deepEqual(s, before);
    assert.deepEqual(new C.Game(1, () => {}, C.clone(s), p).s, before);
  });

  test('波间收兵保留字谱与预计军功，达标取破 2 波或 60 秒，同种子不能重复领', () => {
    const p = C.newProfile();
    const untouched = atWave(1, p);
    assert.equal(C.estimate(p, untouched.s), null);
    assert.equal(C.settle(p, untouched.s, true), null);
    for (const [wave, seconds] of [
      [2, 60],
      [3, 45],
      [7, 165],
    ]) {
      const g = atWave(wave, p, 2700 + wave),
        s = g.s;
      s.time = seconds;
      s.run.log.heroes.赵云 = 0;
      assert.ok(C.inProgress(s));
      assert.ok(C.canRetire(s));
      const bill = C.estimate(p, s),
        balance = p.merit;
      assert.equal(bill.parts.waves, 3 * (wave - 1));
      assert.equal(bill.first, wave === 2 ? 8 : 0);
      const restore = A.unpack(JSON.parse(A.encode(p, s)));
      assert.equal(C.settle(p, restore.state, true).total, bill.total);
      assert.equal(p.merit, balance + bill.total);
      assert.ok(p.book.heroes.赵云);
      assert.equal(C.settle(p, s, true), null);
      assert.equal(C.bestWaves(p, 'normal'), wave - 1);
      assert.equal(C.bestWaves(p, 'pure'), 0);
      assert.ok(C.validProfile(p));
    }
    const short = atWave(2, p).s;
    short.time = 59;
    assert.equal(C.canRetire(short), false);
    assert.equal(C.settle(p, short, true), null);
  });

  test('旧时长档不猜破波数，天命六波获印，纯净和养成分开记录', () => {
    const p = C.newProfile();
    delete p.records.waves;
    p.records.normal = 320;
    p.records.marks[1] = 180;
    p.earned = p.merit = 500;
    assert.ok(C.validProfile(p));
    assert.equal(C.bestWaves(p, 'normal'), 0);
    assert.ok(C.hasMark(p, 'haste'));
    assert.equal(C.equip(p, 'trials', 'rock'), '');
    const s = atWave(7, p).s;
    assert.ok(s.time < C.markTime);
    assert.deepEqual(C.settle(p, s, true).unlocked, ['rock']);
    assert.equal(C.bestWaves(p, 'normal'), 6);
    assert.equal(p.records.normal, 320);
    assert.ok(C.hasMark(p, 'haste'));
    assert.ok(C.hasMark(p, 'rock'));
    assert.equal(C.equip(p, 'pure', true), '');
    const pure = atWave(4, p, 700).s;
    C.recordProgress(p, pure);
    assert.equal(p.records.waves.pure, 3);
    assert.equal(p.records.waves.normal, 6);
    assert.ok(C.validProfile(p));
    p.records.waves.normal = -1;
    assert.ok(!C.validProfile(p));
  });
};
