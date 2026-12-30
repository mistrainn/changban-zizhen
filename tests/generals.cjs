'use strict';
const assert = require('node:assert/strict');
const C = require('../src/rules.js');
const A = require('../src/archive.js');
const B = require('./balance.cjs');
const { Game, FIELD, STEP, clone, token, point, pathAt } = C;
const close = (n, want) => assert.ok(Math.abs(n - want) < 1e-6, `${n} ≠ ${want}`);
const pose = (s, m, d) => Object.assign(m, { d }, pathAt(s.path, d));
const repeat = (count, fn) => {
  for (let i = 0; i < count; i++) fn(i);
};

// 使用同一条三面环场的真实道路，首排中心距直线路段一格，便于精确计算几何命中。
// 不改兵将的属性或技能函数。敌人默认无护甲、无韧性，排除无关的减伤。
function field(name, awake = false, profile = null, nearLane = 0) {
  const events = [],
    s = C.fresh(2907, profile);
  s.field = '官渡';
  s.slots.fill(null);
  s.ground.fill('');
  s.landform.fill('');
  s.path = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 19, 29, 39, 49, 59, 69, 79, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80];
  if (nearLane === 2)
    s.path = [
      20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 39, 49, 59, 69, 79, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80,
    ];
  s.open = Array.from({ length: FIELD }, (_, i) => !s.path.includes(i));
  s.phase = 'fight';
  const card = (i, k, lv = 1) => (s.slots[i] = token(k, ++s.id, lv));
  function place(k, i = 12, lv = 1) {
    for (let j = 0; j < k.length; j++) card(i + j, k[j], lv);
  }
  place(name, 12, awake ? 7 : 1);
  assert.ok(C.validate(s));
  const g = new Game(1, (e, p) => events.push({ e, p }), s);
  function mob(d = 2.5, k = '卒', hp = 1e6, armor = 0) {
    if (k === '将') s.bossId = C.bosses.findIndex((b) => b.skill === 'qin');
    const m = g.spawn(k === '将', k, d);
    return Object.assign(m, { hp, max: hp, shield: 0, armor, tenacity: 0, speed: 0.01, bossCd: 99 });
  }
  const get = (k) => g.towers.find((t) => t.k === k);
  const unit = () => get(name);
  const cast = (list = g.targets(unit())) => g.castSkill(unit(), list);
  const strike = (list = g.targets(unit())) => g.attack(unit(), list);
  const last = () => events.filter((x) => x.e === 'skill').at(-1)?.p;
  return { s, g, events, card, place, get, unit, cast, strike, last, mob, t: unit() };
}

module.exports = (test) => {
  test('白起逐敌积杀意，每十击破加成一阶。换位、拆装、双向合星和续局都不清零', () => {
    const { s, g, t, mob, strike, card, unit } = field('白起');
    const half = mob();
    half.hp = 4e5;
    strike([half]);
    close(4e5 - half.hp, t.damage * 1.4);
    repeat(9, () => strike([mob(2, '卒', 1)]));
    assert.equal(C.furyBonus(t), 0);
    strike([mob(2, '卒', 1)]);
    close(C.furyBonus(t), 0.06);
    const high = mob();
    strike([high]);
    close(high.max - high.hp, t.damage * 1.06);
    s.mobs = s.mobs.filter((m) => m.hp > 0);
    assert.equal(g.put(13, 26).type, 'move');
    assert.equal(unit(), undefined);
    assert.equal(g.put(26, 13).type, 'move');
    assert.equal(unit().clock.fury, 10);
    card(22, '白');
    assert.equal(g.put(22, 12).type, 'merge');
    card(14, '起');
    assert.equal(g.put(13, 14).type, 'merge');
    g.put(14, 13);
    assert.equal(unit().clock.fury, 10);
    const copy = new Game(10, () => {}, clone(s));
    assert.equal(copy.towers[0].clock.fury, 10);
    card(15, '白');
    card(16, '起');
    g.rebuild();
    assert.equal(g.towers[1].clock.fury, undefined);
    repeat(201, () => strike([mob(2, '卒', 1)]));
    close(C.furyBonus(unit()), 1.2);
    assert.equal(s.war.白起.feat, 211);
  });
  test('杀神每次命中检查普通四成、敌将两成斩杀线，杀意收益翻倍，且不记录溢出伤害', () => {
    const { t, s, strike, cast, mob } = field('白起', true);
    t.clock.fury = 200;
    close(C.furyBonus(t), 2.4);
    const a = mob(),
      b = mob(2, '将'),
      c = mob(3, '将');
    a.hp = 4e5;
    b.hp = 2e5;
    c.hp = 22e4;
    strike([a]);
    strike([b]);
    strike([c]);
    assert.equal(a.hp, 0);
    assert.equal(b.hp, 0);
    assert.ok(c.hp > 2e5);
    c.hp = 201000;
    const before = s.war.白起.damage;
    cast([c]);
    assert.equal(c.hp, 0);
    close(s.war.白起.damage - before, 201000);
    assert.equal(s.war.白起.kills, 3);
  });
  test('项羽按王城实际缺口增伤，孤城开局即可触发，掀飞落点有邻敌才二次溅射', () => {
    const { s, g, mob, t, strike, cast } = field('项羽');
    s.life = 3;
    const m = mob(3);
    strike();
    close(m.max - m.hp, t.damage * 1.5);
    const n = mob(0.1),
      before = m.hp;
    cast();
    close(m.d, 0.5);
    close(before - m.hp, t.damage * 1.5 * 5.65);
    close(n.max - n.hp, t.damage * 1.5 * 1.65);
    const iso = field('项羽', false, B.makeProfile('max4:han'));
    iso.g.terms.crit.rate = 0;
    const enemy = iso.mob();
    iso.strike();
    close(enemy.max - enemy.hp, iso.t.damage * 1.25);
    assert.equal(g.s.war.项羽.feat, 2);
  });
  test('西楚霸王半途后狂怒增伤四成，掀飞只计一半韧性', () => {
    const { s, g, t, mob, cast } = field('项羽', true);
    const a = mob(15);
    g.damageMob(a, t.damage, t);
    close(a.max - a.hp, 1.4 * t.damage);
    pose(s, a, 3);
    a.tenacity = 0.6;
    cast();
    close(a.d, 3 - 2.5 * 0.7);
  });
  test('赵云二人贯穿、龙胆加速、脱战衰减，七进七出集中七枪并回满龙胆', () => {
    const { s, g, t, strike, cast, mob, last } = field('赵云');
    const a = mob(3),
      b = mob(2.5),
      c = mob(2);
    strike();
    close(a.max - a.hp, t.damage);
    close(b.max - b.hp, t.damage);
    close(c.hp, c.max);
    close(C.attackRate(t), 1.05);
    const hp = a.hp;
    cast();
    close(hp - a.hp, t.damage * 7 * 1.45);
    assert.equal(last().targets.length, 7);
    close(C.attackRate(t), 1.5);
    // 隔离出兵时钟，保证 2.55 秒内没有下一队进入射程重置龙胆。
    s.mobs = [];
    repeat(153, () => g.fight(STEP));
    assert.equal(t.clock.dragon, 8);
  });
  test('常胜将军的七枪覆盖整条路，敌军离场后也保留十层龙胆', () => {
    const { s, g, t, mob } = field('赵云', true);
    const m = mob(24);
    t.clock.skill = 0;
    g.fight(STEP);
    close(m.max - m.hp, t.damage * 0.96 * 7);
    s.mobs = [];
    repeat(302, () => g.fight(STEP));
    assert.equal(t.clock.dragon, 10);
  });
  test('李广按直线距离增伤，贯日箭能命中射程以外的延长线，不能命中偏离直线的敌人', () => {
    const { g, t, mob, strike, cast, last } = field('李广', false, null, 2);
    const closeUp = mob(2.5),
      far = mob(2.5 + Math.sqrt(4.1 ** 2 - 1));
    strike([closeUp]);
    strike([far]);
    close(closeUp.max - closeUp.hp, t.damage * (1 + 0.8 / 4.1));
    close(far.max - far.hp, t.damage * 1.8);
    // 同一列的两段路相距六格，靠近城门的一段在普攻射程之外。
    const remote = mob(21.5),
      miss = mob(6);
    const before = closeUp.hp;
    cast([closeUp]);
    assert.deepEqual(last().targets, [closeUp, remote]);
    close(before - closeUp.hp, 5 * t.damage * (1 + 0.8 / 4.1));
    close(remote.max - remote.hp, 9 * t.damage);
    assert.equal(miss.hp, miss.max);
    assert.ok(!g.targets(t).includes(remote));
  });
  test('飞将军平射半穿甲，大招完全穿甲，首个交点沿敌军来路折射', () => {
    const { mob, t, strike, cast, last } = field('李广', true);
    const a = mob(3.5, '盾', 1e6, 100),
      behind = mob(1, '盾', 1e6, 100);
    const base = t.damage * (1 + (0.8 * Math.SQRT2) / 4.1);
    strike([a]);
    close(a.max - a.hp, base / 1.5);
    const before = a.hp;
    cast();
    close(before - a.hp, base * 5);
    assert.deepEqual(last().targets, [a]);
    assert.ok(last().turn.length > 1);
    close(behind.max - behind.hp, t.damage * 2.4 * (1 + (0.8 * Math.hypot(1.5, 1)) / 4.1));
  });
  test('岳飞先打敌将，只叠同一人，换目标清层。武穆跨图锁将并引爆十层破敌', () => {
    for (const awake of [false, true]) {
      const { s, g, t, mob, strike, cast } = field('岳飞', awake);
      const a = mob(3),
        b = mob(awake ? 24 : 2, '将', 1e6, 0);
      strike();
      assert.equal(a.hp, a.max);
      close(b.max - b.hp, t.damage);
      strike();
      close(b.max - b.hp, t.damage * 2.12);
      strike([a]);
      assert.equal(t.clock.breaks, 1);
      repeat(12, () => strike());
      assert.equal(t.clock.breaks, 10);
      s.time = 1400;
      b.armor = 500;
      const hp = b.hp;
      cast();
      close(hp - b.hp, 6 * 2.2 * t.damage + (b.max - hp) * 0.12 + (awake ? b.max * 0.12 : 0));
      assert.equal(t.clock.breaks, awake ? 0 : 10);
      assert.equal(g.s.war.岳飞.feat, awake ? 10 : 0);
    }
  });
  test('李白五次横扫蓄满酒意，醉剑持续 3.5 秒，剑气穿甲且不重复蓄酒', () => {
    const { t, g, mob, strike, cast } = field('李白');
    const a = mob(2.5, '盾', 1e6, 100),
      b = mob(17);
    repeat(6, () => strike());
    assert.equal(t.clock.wine, 5);
    cast();
    close(t.clock.drunk, 3.5);
    close(C.attackRate(t), 2);
    const before = a.hp;
    strike();
    close(before - a.hp, t.damage * (0.5 + 1.15));
    close(b.hp, b.max);
    assert.equal(t.clock.wine, 0);
    t.clock.wait = 100;
    repeat(211, () => g.fight(STEP));
    close(C.attackRate(t), 1);
  });
  test('谪仙远处只命中剑气，每三杀续杯半秒，额外时长封顶两秒', () => {
    const { s, t, g, mob, strike } = field('李白', true);
    const far = mob(23, '盾', 1e6, 100);
    t.clock.wait = t.clock.skill = 0;
    g.fight(STEP);
    close(far.max - far.hp, t.damage * 0.65);
    repeat(5, (i) => {
      repeat(3, (j) => mob(19 + j, '卒', 1));
      strike();
      close(t.clock.drunk, 3.5 + Math.min(4, i + 1) * 0.5);
    });
    assert.equal(s.war.李白.feat, 15);
  });
  test('李信先补刀最低血的两人。破袭每轮必须亲自击破才能追击，不回刺幸存者', () => {
    const { g, mob, t, cast, strike, last } = field('李信');
    const army = Array.from({ length: 16 }, (_, i) => mob(3.9 - i * 0.2));
    army[4].hp = 1;
    army[5].hp = 50;
    strike();
    assert.equal(army[4].hp, 0);
    assert.ok(army[5].hp < 50);
    assert.equal(army[0].hp, army[0].max);
    cast();
    assert.equal(last().rounds, 2);
    close(army[0].max - army[0].hp, t.damage * 3.4);
    close(army[10].max - army[10].hp, t.damage * 3.4);
    close(army[11].max, army[11].hp);
    assert.equal(g.s.war.李信.kills, 2);
  });
  test('轻骑破袭最多三轮，锐士奔袭最多六轮。觉醒后每轮倍率递增两成', () => {
    for (const awake of [false, true]) {
      const { mob, t, cast, last } = field('李信', awake);
      const army = Array.from({ length: 35 }, (_, i) => mob(4 - i * 0.1, '卒', i % 5 ? 1e6 : 1));
      cast();
      const n = awake ? 6 : 3;
      assert.equal(last().rounds, n);
      repeat(n, (i) => {
        const m = army[i * 5 + 1];
        close(m.max - m.hp, t.damage * 3.4 * (awake ? 1 + i * 0.2 : 1));
      });
      assert.equal(army[n * 5].hp, 1);
    }
  });
  test('韩信空场可储备四阵，兵仙每次埋两阵至六阵。踩中只炸一次，重缓、易伤与击退各自生效', () => {
    for (const awake of [false, true]) {
      const { s, g, t, mob, cast } = field('韩信', awake);
      t.clock.skill = 0;
      g.fight(STEP);
      assert.equal(s.zones.length, awake ? 2 : 1);
      repeat(6, () => cast());
      assert.equal(s.zones.length, awake ? 6 : 4);
      const z = clone(s.zones.find((a) => a.lane >= 1));
      assert.ok(t.coverage.includes(s.path[z.lane]));
      repeat(600, () => g.zones(STEP));
      assert.deepEqual(
        s.zones.find((a) => a.lane === z.lane),
        z
      );
      assert.ok(C.validate(s));
      s.zones = [z];
      const a = mob(z.lane),
        b = mob(z.lane + 0.75);
      g.zones(STEP);
      assert.equal(s.zones.length, 0);
      close(a.max - a.hp, t.damage * 5);
      close(b.max - b.hp, t.damage * 5);
      close(C.marchSpeed(s, a), a.speed * 0.35);
      close(a.d, z.lane - (awake ? 1 : 0));
      close(a.exposed, 3);
      const hp = a.hp;
      g.zones(STEP);
      g.damageMob(a, 100, null);
      close(hp - a.hp, 130);
      assert.equal(s.war.韩信.feat, 1);
    }
  });
  test('李牧箭雨锁定密集处，箭创六层后增伤 36%，任意友军在阵中每两杀续 0.6 秒', () => {
    const { s, g, mob, cast } = field('李牧');
    const a = mob(4.4),
      b = mob(0.8),
      c = mob(0.85),
      d = mob(0.9);
    cast();
    const z = s.zones[0];
    assert.ok(z.x < 2);
    close(z.ttl, 4);
    assert.equal(a.hp, a.max);
    repeat(165, () => g.zones(STEP));
    assert.equal(b.wounds, 6);
    const hp = b.hp;
    g.damageMob(b, 100, null);
    close(hp - b.hp, 136);
    const before = z.ttl;
    g.damageMob(c, 1e8, null);
    close(z.ttl, before);
    g.damageMob(d, 1e8, null);
    close(z.ttl, before + 0.6);
    repeat(150, () => g.zones(STEP));
    assert.equal(s.zones.length, 0);
    repeat(183, () => g.march(STEP));
    assert.equal(b.wounds, 0);
  });
  test('镇北良将扩大箭阵，阵内控制时长增加 35%，阵外不受影响', () => {
    const { s, g, mob, cast } = field('李牧', true);
    const a = mob(3),
      b = mob(5.2),
      c = mob(6);
    cast([a]);
    close(s.zones[0].r, 2.4);
    assert.equal(b.wounds, 1);
    g.stun(b, 2);
    g.stun(c, 2);
    close(b.stun, 2.7);
    close(c.stun, 2);
  });
  test('杜牧每秒传火 1.2 格，按剩余时长传播，编队先后顺序不改变火势寿命', () => {
    for (const reverse of [true, false]) {
      const { s, g, t, mob, cast } = field('杜牧');
      const a = mob(4.6),
        b = mob(5.7),
        c = mob(6.8);
      if (reverse) s.mobs.reverse();
      cast();
      assert.ok(a.flame);
      assert.ok(!b.flame);
      repeat(59, () => g.march(STEP));
      assert.ok(!b.flame);
      g.march(STEP);
      close(b.flame.left, 4);
      assert.ok(!c.flame);
      repeat(60, () => g.march(STEP));
      close(c.flame.left, 3);
      repeat(181, () => g.march(STEP));
      for (const [i, m] of [a, b, c].entries()) {
        assert.ok(!m.flame);
        close(m.max - m.hp, t.damage * 1.25 * (5 - i));
      }
      assert.equal(s.war.杜牧.feat, 2);
    }
  });
  test('杜牧殉爆将余火传两格，东风破无视护甲且爆炸翻倍，连爆击破和军功不重算', () => {
    for (const awake of [false, true]) {
      const { g, s, t, mob, cast } = field('杜牧', awake);
      const a = mob(4.6),
        b = mob(6.5, '盾', 1e6, 100),
        c = mob(8.25, '卒', 2);
      cast();
      g.damageMob(a, 1e8, null);
      close(b.max - b.hp, t.damage * 1.25 * (awake ? 2 : 0.5));
      assert.equal(b.flame.trueFire, awake);
      assert.ok(!c.flame);
      g.damageMob(b, 1e8, null);
      assert.equal(c.hp, 0);
      assert.equal(s.war.杜牧.kills, 1);
      assert.equal(s.kills, 3);
      close(s.war.杜牧.damage, t.damage * 1.25 * (awake ? 2 : 0.5) + 2);
    }
  });
  test('岳云三倍重锤只放大打盾部分，碎盾总量逐人震爆。双锤镇岳还能震碎护甲', () => {
    for (const awake of [false, true]) {
      const { g, t, mob, cast, strike, last, s } = field('岳云', awake);
      const a = mob(2),
        b = mob(3.2),
        d = t.damage;
      a.shield = 2 * d;
      strike([a]);
      assert.equal(a.shield, 0);
      close(a.max - a.hp, d / 3);
      a.shield = 50;
      b.shield = 100;
      const hp = a.hp;
      cast();
      close(hp - a.hp, 3 * d + 150);
      close(b.max - b.hp, 3 * d + 150);
      assert.equal(a.shield + b.shield, 0);
      close(b.stun, 1.4);
      assert.equal(s.war.岳云.feat, 150);
      repeat(301, () => g.march(STEP));
      b.armor = 70;
      const before = b.hp;
      cast();
      close(last().shock, awake ? 70 : 0);
      close(before - b.hp, awake ? 3 * d + 70 : (3 * d) / 1.7);
      assert.equal(!!b.armorBreak, awake);
      if (awake) {
        cast();
        assert.equal(last().shock, 0);
      }
      assert.equal(g.s.kills, 0);
    }
  });
  test('张飞扇面僵直只覆盖朝向一侧，断桥将敌军聚到一点，觉醒后扩大范围并禁疾驰', () => {
    for (const awake of [false, true]) {
      const { s, g, mob, t, cast, strike, last } = field('张飞', awake);
      const a = mob(3.8, '疾'),
        b = mob(1.2),
        far = mob(5.4);
      strike();
      close(a.stun, 0.16);
      assert.equal(b.stun, 0);
      a.pulse = 2.6;
      a.haste = 5;
      cast();
      close(a.d, b.d);
      close(b.stun, 2.4);
      close(b.armorBreak, 4);
      close(last().r, (t.range + 0.35) * (awake ? 1.5 : 1));
      assert.equal(far.stun > 0, awake);
      repeat(164, () => g.march(STEP));
      assert.equal(a.stun, 0);
      assert.equal(!!a.haste, !awake);
      if (awake) {
        assert.ok(a.blocked > 2.6);
        close(C.marchSpeed(s, a), a.speed);
      }
    }
  });
  test('折返路段跨越半张图时，张飞只暂时聚拢。读档与眩晕结束不会把新兵送进城', () => {
    const { s, place } = field('张飞', true);
    s.path = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 19, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20];
    s.open = Array.from({ length: FIELD }, (_, i) => !s.path.includes(i));
    s.slots.fill(null);
    place('张飞', 12, 7);
    const g = new Game(1, () => {}, s),
      t = g.towers[0];
    const far = g.spawn(false, '卒', 18),
      a = g.spawn(false, '卒', 17.9),
      b = g.spawn(false, '卒', 3);
    for (const m of [far, a, b]) Object.assign(m, { speed: 0.01, hp: 1e6, max: 1e6 });
    b.tenacity = 0.4;
    g.castSkill(t, [far, a, b]);
    close(b.d, 18);
    close(b.returnLane, 3);
    close(b.stun, 2.4 * 0.6);
    g.displace(b, 1);
    close(b.returnLane, 2.4);
    const restored = new Game(2, () => {}, clone(s));
    for (const battle of [g, restored]) {
      repeat(151, () => battle.march(STEP));
      const newcomer = battle.s.mobs.find((m) => m.id === b.id);
      assert.ok(newcomer.d >= 2.4 && newcomer.d < 2.5);
      assert.equal(newcomer.returnLane, undefined);
    }
    assert.deepEqual(restored.s, s);
  });
  test('张辽按射程内人数加速，优先拦截疾兵，全路突袭前四或六人。胆寒暂停冷却，结束后恢复', () => {
    for (const awake of [false, true]) {
      const { s, g, t, mob, cast, strike, last } = field('张辽', awake);
      const local = mob(2),
        fast = mob(2.5, '疾');
      fast.haste = 2;
      t.clock.wait = t.clock.skill = 100;
      g.fight(STEP);
      close(C.attackRate(t), 1.24);
      strike();
      close(fast.haste, 0);
      repeat(9, () => mob(2.5));
      g.fight(STEP);
      close(C.attackRate(t), 2);
      const line = Array.from({ length: 7 }, (_, i) => mob(23 - i, i ? '卒' : '将'));
      cast();
      const n = awake ? 6 : 4;
      assert.deepEqual(last().targets, line.slice(0, n));
      assert.equal(line[n].dread, undefined);
      const boss = line[0];
      close(boss.d, 20.6);
      close(boss.dread, 4);
      close(C.marchSpeed(s, boss), boss.speed * 0.55);
      assert.ok(!local.dread);
      s.mobs = line;
      g.fight(STEP);
      close(C.attackRate(t), awake ? 2 : 1);
      const cd = boss.bossCd;
      repeat(235, () => g.march(STEP));
      close(boss.bossCd, cd);
      repeat(12, () => g.march(STEP));
      assert.ok(boss.bossCd < cd);
    }
  });
  test('天公雷法链式递增，未觉醒至多七个不同目标，觉醒后可单挑十二弹并打断一次天罚', () => {
    for (const awake of [false, true]) {
      const { g, s, t, mob, cast, last } = field('张角', awake);
      const m = mob(3, '将', 1e7);
      g.windUp(m, g.bossDef(m));
      s.time = 1600;
      m.cells = [12];
      const others = awake ? [] : Array.from({ length: 7 }, (_, i) => mob(2.8 - i * 0.14));
      cast([...others, m]);
      assert.equal(last().targets[0], m);
      assert.equal(m.prep, 0);
      assert.deepEqual(m.cells, []);
      close(m.bossCd, g.bossDelay(g.bossDef(m)));
      const n = awake ? 12 : 7;
      assert.equal(last().targets.length, n);
      assert.equal(s.war.张角.feat, 1);
      close(m.max - m.hp, m.max * 0.1 + t.damage * 2.1 * (awake ? 12 + 0.15 * 66 : 1));
      if (!awake) {
        close(others[5].max - others[5].hp, t.damage * 2.1 * 1.9);
        assert.equal(others[6].hp, others[6].max);
      }
      if (awake) {
        const weak = mob(2.7, '卒', 1);
        cast([weak, m]);
        assert.equal(last().targets.length, 12);
        assert.equal(weak.hp, 0);
        assert.equal(last().targets.filter((x) => x === m).length, 11);
      }
    }
  });
  test('李靖短暂禁疗，溃乱并行封锁军医、疾驰和嬴政护卫，五秒后解除', () => {
    const { g, t, mob, cast, strike } = field('李靖');
    const weak = mob(3, '盾', 1e5, 70),
      healer = mob(2, '医'),
      horse = mob(4, '疾'),
      boss = mob(4.5, '将');
    g.wards();
    assert.equal(weak.aura, 'ward');
    strike();
    const hp = weak.hp;
    healer.pulse = 0;
    g.march(STEP);
    close(weak.hp, hp);
    assert.ok(weak.noHeal);
    close(weak.armorBreak, 2.4 - STEP);
    horse.haste = 3;
    weak.shield = 70;
    cast();
    assert.equal(weak.shield, 0);
    close(weak.chaos, 5);
    close(hp - weak.hp, 2.5 * t.damage * 1.4);
    assert.equal(weak.aura, '');
    assert.ok(boss.chaos);
    const hurt = weak.hp;
    healer.pulse = horse.pulse = 0;
    g.march(STEP);
    close(weak.hp, hurt);
    assert.equal(horse.haste, 0);
    repeat(302, () => g.march(STEP));
    healer.pulse = horse.pulse = 0;
    g.march(STEP);
    assert.equal(weak.aura, 'ward');
    assert.ok(weak.hp > hurt);
    assert.ok(horse.haste);
  });
  test('卫公兵法至少扩散到一半敌军，溃乱敌人阵亡只鼓舞周围兵将', () => {
    const { g, t, mob, cast, place, get } = field('李靖', true);
    place('弓', 22);
    place('枪', 66);
    g.rebuild();
    const a = mob(2);
    const far = Array.from({ length: 6 }, (_, i) => mob(10 + i));
    cast();
    assert.equal(far.filter((m) => m.chaos).length, 3);
    g.damageMob(a, 1e8, null);
    close(get('弓').clock.rapid, 2);
    close(t.clock.rapid, 2);
    close(get('枪').clock.rapid, 0);
  });
  test('关羽只为实际击破返桃，四连斩只返三次冷却，武圣斩将有额外奖励并立即刷新', () => {
    const { t, s, mob, cast, last } = field('关羽');
    const initial = s.food;
    mob();
    cast();
    assert.equal(s.food, initial);
    close(t.clock.skill, t.skillCd);
    let earned = 0;
    for (let i = 0; i < 4; i++) {
      const before = s.food;
      mob(2, '卒', 1);
      mob(3, '卒', 1);
      cast();
      const bonus = last().bonus;
      assert.ok(bonus > 0);
      earned += bonus;
      assert.equal(s.food - before, 2 * C.foes.卒.drop + bonus);
      if (i < 3) assert.ok(t.clock.skill > 0 && t.clock.skill < t.skillCd);
      else close(t.clock.skill, t.skillCd);
    }
    assert.equal(s.war.关羽.feat, earned);
    const x = field('关羽', true);
    x.mob(2, '卒', 1);
    x.mob(3, '卒', 1);
    x.cast();
    const regular = x.last().bonus,
      before = x.s.food;
    assert.ok(regular > last().bonus);
    x.mob(2, '将', 1);
    x.mob(2.5, '卒', 1);
    x.cast();
    const boss = x.last().bonus;
    assert.ok(boss > regular);
    assert.equal(x.s.food - before, C.foes.将.drop + C.foes.卒.drop + boss);
    assert.equal(x.s.war.关羽.feat, regular + boss);
    close(x.t.clock.skill, 0);
  });
  test('杜甫普攻减速减疗，解冻全场、催招与诗韵生效范围独立，诗圣额外加速全军并减战法', () => {
    for (const awake of [false, true]) {
      const { g, s, t, place, get, mob, strike, cast } = field('杜甫', awake);
      place('赵云', 14);
      place('白起', 62);
      place('弓', 76);
      g.rebuild();
      const a = get('赵云'),
        b = get('白起');
      const m = mob(3),
        h = mob(2, '医');
      m.hp = 3e5;
      strike([m]);
      const hp = m.hp;
      h.pulse = 0;
      g.march(STEP);
      close(m.hp - hp, m.max * 0.08 * 0.65);
      close(C.marchSpeed(s, m), m.speed * 0.8);
      s.hexes[62] = { skill: 'sima', left: 4 };
      a.clock.skill = b.clock.skill = 5;
      s.tactic = 7;
      g.rebuild();
      cast();
      close(a.clock.skill, 2.5);
      close(b.clock.skill, 2.5);
      assert.ok(!s.hexes.some(Boolean));
      assert.equal(a.clock.verse, true);
      assert.equal(!!b.clock.verse, awake);
      close(s.tactic, awake ? 4 : 7);
      close(get('弓').clock.rapid, awake ? 3 : 0);
      for (const power of [1.25, 1]) {
        const before = m.hp;
        g.castSkill(a, [m]);
        close(before - m.hp, 7 * 1.45 * a.damage * power);
      }
      assert.equal(t.clock.verse, undefined);
    }
  });
  test('张良双目标牵制与标记，号令催招 1.5 秒。留侯全军额外齐射，不消耗原普攻进度', () => {
    for (const awake of [false, true]) {
      const { g, place, get, mob, cast, strike } = field('张良', awake);
      place('岳飞', 14);
      place('李广', 65);
      place('弓', 22);
      g.rebuild();
      const local = get('岳飞'),
        far = get('李广');
      const a = mob(3),
        b = mob(2.4),
        c = mob(21);
      strike();
      assert.ok(a.mark && a.slow && b.mark && b.slow);
      local.clock.wait = far.clock.wait = 0.72;
      local.clock.skill = far.clock.skill = 6;
      cast();
      close(local.clock.rapid, 4);
      close(local.clock.skill, 4.5);
      close(far.clock.skill, awake ? 4.5 : 6);
      close(far.clock.rapid, awake ? 4 : 0);
      close(local.clock.wait, 0.72);
      close(far.clock.wait, 0.72);
      assert.equal(c.hp < c.max, awake);
      assert.equal(get('弓').clock.strikes, Number(awake));
      assert.equal(
        g.towers.every((v) => v.clock.rapid === 4),
        awake
      );
    }
  });
  test('后排辅助不必等到自己射程内出现敌人。杜甫能催远将，张良可指挥身旁远射兵', () => {
    for (const name of ['张良', '杜甫']) {
      const { g, place, get, mob, unit } = field(name);
      place('李广', 14);
      g.rebuild();
      const a = unit(),
        b = get('李广');
      mob(7.6);
      assert.equal(g.targets(a).length, 0);
      assert.equal(g.targets(b).length, 1);
      a.clock.skill = 0;
      b.clock.skill = 5;
      g.fight(STEP);
      close(b.clock.skill, 5 - STEP - (name === '张良' ? 1.5 : 2.5));
      assert.ok(a.clock.skill > 0);
      if (name === '张良') assert.ok(b.clock.rapid > 3);
      else assert.ok(b.clock.verse);
    }
  });
  test('古碑在黄金格自带二星，开局连位与地形不挤占。险道和筑台下至少能向两面成将', () => {
    const p = B.makeProfile('max4:wu');
    let marked = 0,
      blank = 0;
    const letters = new Set();
    for (let seed = 1; seed <= 520; seed++) {
      const s = C.fresh(seed, p),
        stones = s.slots.filter((u) => u?.stele);
      if (!stones.length) {
        blank++;
        continue;
      }
      marked++;
      assert.equal(stones.length, 1);
      const u = stones[0],
        i = s.slots.indexOf(u);
      letters.add(u.k);
      assert.ok(s.open[i] && u.lv === 2 && !s.ground[i]);
      assert.ok(C.mapStats(s.path).gold.includes(i));
      assert.ok(!C.near[i].some((j) => s.open[j]));
      const available = C.near[i].filter(
        (j) => !s.path.includes(j) && s.ground[j] !== 'rock' && C.names.some((n) => n[i < j ? 0 : 1] === u.k)
      );
      assert.ok(available.length >= 2, seed);
      const clean = C.fresh(seed);
      assert.deepEqual(clean.slots[i], u);
      assert.deepEqual(clean.path, s.path);
      assert.equal(clean.drawRng, s.drawRng);
      assert.equal(clean.enemyRng, s.enemyRng);
      assert.ok(C.validate(s));
    }
    assert.ok(marked > 155 && marked < 255 && blank > 250);
    assert.ok(letters.has('白') && letters.has('李') && letters.size >= 8);
    assert.ok(!C.fresh(392508).slots.some((u) => u?.stele));
  });
  test('古碑可连营、合星、拓印与冻结。换位、火笼、失联和压星均不能带走古碑', () => {
    const g = new Game(46),
      s = g.s,
      i = s.slots.findIndex((u) => u?.stele);
    assert.ok(i >= 0);
    const { id, k } = s.slots[i];
    const give = (key, lv = 1) => (s.slots[FIELD] = token(key, ++s.id, lv));
    const spots = C.near[i]
      .filter((j) => !s.path.includes(j) && !s.open[j] && s.ground[j] !== 'rock')
      .slice(0, 2);
    assert.equal(spots.length, 2);
    const used = new Set();
    for (const j of spots) {
      const name = C.partners[k].find((n) => !used.has(n) && (j > i ? n[0] === k : n.at(-1) === k));
      assert.ok(name);
      used.add(name);
      give('铲');
      assert.equal(g.put(FIELD, j).type, 'dig');
      give(name.replace(k, ''));
      assert.equal(g.put(FIELD, j).type, 'move');
    }
    assert.equal(g.longest, 2);
    assert.equal(g.awakeCount, 0);
    assert.ok(g.probe(i, FIELD).error);
    for (const key of [k, '弓', '铲', '影']) {
      give(key);
      assert.ok(g.put(FIELD, i).error);
    }
    give('影', 2);
    assert.equal(g.put(FIELD, i).type, 'copy');
    assert.equal(s.slots[FIELD].k, k);
    assert.equal(s.slots[FIELD].stele, undefined);
    assert.equal(g.put(FIELD, i).type, 'merge');
    assert.equal(s.slots[i].lv, 3);
    assert.equal(g.awakeCount, 2);
    assert.ok(g.start());
    for (const skill of ['blaze', 'riot', 'howl']) {
      assert.ok(!C.targetCells(g, skill).includes(i));
      C.disrupt(g, skill, [i, i + 1]);
      assert.deepEqual(s.slots[i], { id, k, lv: 3, stele: true });
    }
    C.disrupt(g, 'sima', [i]);
    assert.equal(g.longest, 0);
    assert.equal(s.hexes[i].left, 4.5);
    const copy = clone(s);
    assert.ok(C.validate(copy));
    const again = new Game(123, () => {}, copy);
    assert.equal(again.s.slots[i].id, id);
    assert.ok(again.probe(i, FIELD).error);
    copy.slots[i].lv = 1;
    assert.ok(!C.validate(copy));
  });
  test('战功按姓名累计真实伤害，含碎盾、斩杀和战法。退阵保留，过量击破、虎符驱退都不虚增', () => {
    const { s, g, place, mob, get } = field('白起');
    place('白起', 15);
    place('枪', 22);
    g.rebuild();
    const [first, second] = g.towers;
    assert.equal(first.k, second.k);
    const m = mob(2, '盾', 18);
    m.shield = 5;
    g.attack(first, [m]);
    g.attack(second, [m]);
    g.damageMob(m, 1000, second);
    g.attack(second, [mob(3, '卒', 4)]);
    const gun = get('枪'),
      shield = mob(3, '盾', 2);
    shield.shield = 10;
    g.attack(gun, [shield]);
    s.field = '虎牢关';
    s.tactic = 0;
    mob(2, '卒', 101);
    g.useTactic();
    s.slots.fill(null);
    g.rebuild();
    const before = clone(s.war);
    s.life = 1;
    const leak = mob(25);
    pose(s, leak, 26);
    C.defend(g, STEP);
    assert.equal(s.court.routed, 1);
    assert.deepEqual(s.war, before);
    const leaderboard = C.ranking(s);
    assert.deepEqual(
      leaderboard.map((x) => x.name),
      ['战法', '白起', '枪']
    );
    assert.deepEqual(
      leaderboard.map((x) => Math.round(x.damage)),
      [101, 27, 12]
    );
    assert.deepEqual(
      leaderboard.map((x) => x.kills),
      [1, 2, 1]
    );
    assert.equal(s.kills, 4);
  });
  test('会心次数和战功来源逐项对齐，持续伤害、野外伏兵和箭雨在离阵后仍归原将', () => {
    const p = B.makeProfile('max:han');
    const { s, g, place, get, mob } = field('韩信', false, p);
    place('李牧', 22);
    place('杜牧', 14);
    g.rebuild();
    C.noteFormation(g);
    const trap = get('韩信'),
      fire = get('杜牧'),
      rain = get('李牧');
    g.castSkill(trap, []);
    const d = s.zones[0].lane,
      b = mob(3, '卒', 100000),
      c = mob(6, '卒', 100000);
    g.castSkill(rain, [b]);
    g.castSkill(fire, [c]);
    const a = mob(d, '卒', 1);
    s.slots.fill(null);
    g.rebuild();
    repeat(230, () => g.tick());
    assert.equal(a.hp, 0);
    assert.ok(s.war.李牧.damage > 0 && s.war.杜牧.damage > 0 && s.war.韩信.damage > 0);
    assert.ok(s.war.韩信.kills >= 1);
    assert.equal(s.war.韩信.kills, s.run.log.heroes.韩信);
    assert.equal(
      s.run.crits,
      C.ranking(s).reduce((sum, row) => sum + row.crits, 0)
    );
    assert.ok(s.run.crits > 0);
    assert.ok(C.validate(s));
  });
  test('整局存档保留战斗时钟、伏兵、传火和箭创，读档后继续推演与未中断逐项相同', () => {
    const p = B.makeProfile('mid');
    const { s, g, place, get, mob } = field('李白', true, p);
    place('白起', 15);
    place('韩信', 22);
    place('杜牧', 24);
    place('李牧', 26);
    g.rebuild();
    const a = mob(3),
      b = mob(5);
    C.noteFormation(g);
    for (const k of ['李白', '白起', '韩信', '杜牧', '李牧']) g.castSkill(get(k), [a, b]);
    assert.ok(a.flame && s.zones.some((z) => z.style === 'mine') && s.zones.some((z) => z.style === 'rain'));
    const stored = A.unpack(JSON.parse(A.encode(p, s)), true);
    assert.ok(stored);
    const copy = new Game(1, () => {}, stored.state, p);
    repeat(480, () => {
      copy.tick();
      g.tick();
    });
    assert.deepEqual(copy.s, g.s);
    assert.ok(C.validate(copy.s));
  });
  test('旧版在途战局从恢复时开始统计，兼容未到期的旧伏击区。损坏的层数、战功和伏兵坐标被拒绝', () => {
    const { s, g, mob, t } = field('韩信');
    s.time = 132;
    delete s.war;
    const m = mob(2);
    s.zones.push({ ...point(2), r: 1.7, ttl: 2, tick: 0.5, dps: 3, style: 'ambush', owner: '韩信' });
    const h = new Game(67, () => {}, clone(s));
    h.tick();
    assert.equal(h.s.trackedFrom, 132);
    assert.equal(h.s.seed, s.seed);
    assert.ok(C.validate(h.s));
    g.castSkill(t, [m]);
    assert.ok(C.validate(s));
    for (const mutate of [
      (a) => (a.war.韩信.damage = -5),
      (a) => (a.war.韩信.kills = 1),
      (a) => (a.war.刺客 = a.war.韩信),
      (a) => (a.clocks[t.key].dragon = 11),
      (a) => (a.clocks[t.key].fury = 0.5),
      (a) => (a.zones[1].x += 1),
      (a) => (a.zones[1].lane = a.path.length),
      (a) => (a.mobs[0].wounds = 7),
      (a) => (a.mobs[0].flame = { dps: 200, tick: 1, left: 6, trueFire: true }),
    ]) {
      const invalid = clone(s);
      mutate(invalid);
      assert.equal(C.loadSave(invalid), null);
    }
  });
};
