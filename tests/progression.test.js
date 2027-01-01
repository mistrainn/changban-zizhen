import { test } from 'node:test';
// 每组都通过实际规则结算。
import assert from 'node:assert/strict';
import * as C from '../src/rules.js';
import { clearBoard } from './fixtures.js';
import { Archive, archiveKey, encode, unpack } from '../src/archive.js';
const { clone, Game, FIELD, STASH, token } = C;
function funded(n = 9000) {
  const p = C.newProfile();
  p.merit = p.earned = n;
  return p;
}
function buy(p, key, id, level = 1) {
  while (p[key][id] < level) assert.equal(C.purchase(p, key, id), '');
  assert.equal(C.equip(p, key === 'fields' ? 'field' : 'ruler', id), '');
}
function grid(seed = 77, p = C.newProfile(), emit = () => {}, wave = 1) {
  const s = C.fresh(seed, p);
  for (let n = 2; n <= wave; n++) C.prepareWave(s, n);
  clearBoard(s);
  s.phase = 'fight';
  assert.ok(C.validate(s));
  return new Game(1, emit, s);
}
function row(g, text, at = 11, level = 1) {
  const s = g.s;
  for (const [i, ch] of [...text].entries()) s.slots[at + i] = token(ch, ++s.id, level);
  g.rebuild();
}
function finish(g) {
  const s = g.s;
  s.court.used = g.terms.guard;
  s.life = 1;
  s.mobs = [];
  g.spawn(false, '卒').d = s.path.length - 1;
  g.tick();
  assert.equal(s.phase, 'ended');
  assert.ok(C.validate(s));
}
function strip(x) {
  const s = clone(x);
  delete s.run;
  for (const m of s.mobs) delete m.burnOwner;
  for (const z of s.zones) delete z.owner;
  return s;
}

test('军府只提醒可解锁的新内容，同页同价只报一次，新增价位和别页不受影响', () => {
  const p = funded(0),
    s = C.fresh(81, p);
  const fieldPrice = C.priceFor(p, 'fields', C.fields[0]);
  const fieldKey = 'fields/' + fieldPrice;
  const slotPrice = C.priceFor(p, 'slots');
  const hints = (tab) =>
    C.pendingUnlocks(p, s)
      .filter((u) => u.tab === tab)
      .map((u) => u.key);
  const earn = (amount) => {
    p.merit += amount;
    p.earned += amount;
  };
  earn(fieldPrice - 1);
  assert.deepEqual(hints('fields'), []);
  earn(1);
  assert.deepEqual(
    hints('fields'),
    C.fields.map(() => fieldKey)
  );
  assert.equal(C.viewUnlocks(p, s, 'fields'), true);
  assert.deepEqual(p.viewedUnlocks, [fieldKey]);
  assert.equal(C.viewUnlocks(p, s, 'fields'), false);
  assert.equal(C.purchase(p, 'fields', C.fields[0]), '');
  earn(Math.max(fieldPrice, slotPrice));
  assert.deepEqual(hints('fields'), []);
  assert.deepEqual(hints('picks'), ['picks/' + slotPrice]);
  assert.ok(C.validProfile(p));
  assert.deepEqual(unpack(JSON.parse(encode(p, s))).profile.viewedUnlocks, p.viewedUnlocks);
  for (const values of [[fieldKey, fieldKey], ['unknown'], null]) {
    assert.equal(C.validProfile({ ...p, viewedUnlocks: values }), false);
  }
});
test('战斗、纯净和仅可升阶时不报解锁，结算仍可查看新内容', () => {
  const p = funded(),
    s = C.fresh(82, p);
  s.phase = 'fight';
  assert.deepEqual(C.pendingUnlocks(p, s), []);
  assert.equal(C.viewUnlocks(p, s, 'rulers'), false);
  s.phase = 'ended';
  assert.ok(C.pendingUnlocks(p, s).length > 0);
  p.plan.pure = true;
  assert.deepEqual(C.pendingUnlocks(p, s), []);
  p.plan.pure = false;
  for (const k of C.lords) if (!p.rulers[k]) assert.equal(C.purchase(p, 'rulers', k), '');
  for (const k of C.fields) assert.equal(C.purchase(p, 'fields', k), '');
  assert.equal(C.purchase(p, 'slots', ''), '');
  assert.ok(C.validProfile(p));
  assert.deepEqual(C.pendingUnlocks(p, s), []);
});
test('字谱只采集实战，预览、暂停时撤牌、封冻与同名复数不会多记出战', () => {
  const p = C.newProfile(),
    g = grid(),
    s = g.s;
  row(g, '赵云');
  row(g, '赵云', 21);
  g.probe(11, 31);
  assert.deepEqual(s.run.log, C.emptyLog());
  g.put(11, 31);
  s.hexes[21] = { skill: 'sima', left: 2 };
  g.rebuild();
  g.tick();
  assert.deepEqual(s.run.log, C.emptyLog());
  s.hexes.fill(null);
  g.put(31, 11);
  g.tick();
  g.put(11, 31);
  g.tick();
  g.put(31, 11);
  g.tick();
  assert.deepEqual(s.run.log.heroes, { 赵云: 0 });
  assert.equal(C.settle(p, s), null);
  finish(g);
  const bill = C.settle(p, s);
  assert.deepEqual(p.book.heroes.赵云, { games: 1, kills: 0, first: 1 });
  assert.deepEqual(bill.finds.heroes, ['赵云']);
  assert.equal(bill.first, 8);
  assert.equal(C.mastery(p).points, 1);
  assert.ok(C.validProfile(p));
});
test('全部名将、觉醒、羁绊及敌将都能通过战斗点亮，重复发现不再领首获', () => {
  const p = C.newProfile();
  for (let j = 1; j <= 2; j++) {
    const g = grid(180 + j, p),
      s = g.s;
    for (const name of C.names) {
      s.slots.fill(null);
      row(g, name, 21, 7);
      g.tick();
    }
    for (const pair of C.bonds) {
      s.slots.fill(null);
      row(g, pair.a, 21);
      row(g, pair.b, 31);
      if (pair.name === '霸王武圣') {
        assert.ok(!g.buffs.some(({ bond }) => bond === pair));
        // 再添一个项字，从上面与关羽共用羽，旁边一队项羽仍是独立的。
        row(g, '项', 12);
        const { from, to } = g.buffs.find(({ bond }) => bond === pair);
        assert.equal(from.right, to.right);
        assert.equal(from.camp, 2);
        assert.equal(from.mult, 1.28);
        assert.equal(g.towers.find((t) => t.left === 31).mult, 1);
      }
      g.tick();
    }
    s.slots.fill(null);
    g.rebuild();
    for (const i of C.bosses.keys()) {
      s.bossId = i;
      const m = g.spawn(true);
      g.damageMob(m, m.max * 10, null, true);
    }
    finish(g);
    const bill = C.settle(p, s);
    const heroCount = C.names.length,
      bondCount = C.bonds.length,
      bossCount = C.bosses.length;
    assert.equal(bill.first, j === 1 ? heroCount * 8 + heroCount * 15 + bondCount * 12 + bossCount * 6 : 0);
    assert.equal(bill.parts.awake, heroCount * 8);
    assert.equal(C.totalFinds(bill.finds), j === 1 ? heroCount * 2 + bondCount + bossCount : 0);
    assert.equal(s.defeated, bossCount);
    assert.ok(C.validProfile(p));
  }
  assert.deepEqual(
    Object.keys(C.volumes).map((k) => Object.keys(p.book[k]).length),
    [C.names.length, C.bonds.length, C.names.length, C.bosses.length]
  );
  const seals = Object.values(p.book.heroes).reduce((n, a) => n + C.rank(a), 0);
  assert.equal(C.mastery(p).points, seals + C.names.length * 2 + C.bonds.length);
  assert.equal(p.book.heroes.杜牧.games, 2);
  assert.equal(p.book.awake.吴起, 1);
  assert.equal(p.book.awake.李靖, undefined);
  for (const hero of Object.values(p.book.heroes)) hero.kills = 1500;
  const q = C.mastery(p);
  assert.equal(q.points, C.markTotal);
  assert.equal(q.rate, 0.25);
  assert.equal(q.mult, 2.75);
  assert.equal(C.mastery(C.newProfile()).rate, 0.05);
  assert.equal(C.mastery(C.newProfile()).mult, 1.5);
});
test('共享字觉醒在拆阵后仍存入字谱，军功按不同觉醒名将与最长连营结算', () => {
  const p = C.newProfile(),
    g = grid(),
    s = g.s;
  row(g, '李白起');
  s.slots[12].lv = 3;
  g.rebuild();
  g.tick();
  assert.equal(g.awakeCount, 2);
  assert.equal(g.longest, 2);
  g.put(12, 33);
  g.tick();
  assert.equal(g.awakeCount, 0);
  g.put(33, 12);
  g.tick();
  g.put(12, 33);
  g.tick();
  finish(g);
  const b = C.settle(p, s);
  assert.equal(b.parts.camp, 4);
  assert.equal(b.parts.awake, 16);
  assert.equal(b.first, 2 * 8 + 12 + 2 * 15);
  assert.deepEqual(p.book.bonds, { 诗剑杀神: 1 });
  assert.deepEqual(p.book.awake, { 李白: 1, 白起: 1 });
  assert.equal(g.longest, 0);
});
test('击破归属覆盖直接攻击、灼烧、箭雨、埋伏和觉醒比例伤害，移走原将或读档不会漏算', () => {
  for (const name of ['杜牧', '李牧', '韩信', '赵云', '岳飞']) {
    let g = grid();
    row(g, name, 11, name === '岳飞' ? 7 : 1);
    g.tick();
    const boss = name === '岳飞',
      m = g.spawn(boss, boss ? null : '卒', 1.5);
    if (boss) m.hp = m.max * 0.08;
    else if (name === '杜牧') m.hp = 0.1;
    else if (['李牧', '韩信'].includes(name)) m.hp = name === '李牧' ? 24 : 15;
    else m.hp = 1;
    const t = g.towers[0];
    if (name === '赵云') g.attack(t, [m]);
    else g.castSkill(t, [m]);
    if (['杜牧', '李牧', '韩信'].includes(name)) {
      assert.ok(m.hp > 0, name);
      g.put(11, 42);
      assert.equal(g.towers.length, 0);
      assert.ok(C.validate(g.s));
      g = new Game(1, () => {}, clone(g.s));
      for (let i = 0; i < 125; i++) g.tick();
    }
    assert.equal(g.s.kills, 1, name);
    assert.equal(g.s.run.log.heroes[name], 1, name);
    assert.equal(g.s.defeated, Number(boss));
  }
});
test('会心对兵将命中生效，斩杀与按比例伤害不触发，抽牌与出兵序列独立', () => {
  for (const name of ['弓', '李白']) {
    const hits = [],
      g = grid(123, C.newProfile(), (k, v) => {
        if (k === 'critical') hits.push(v.damage);
      });
    row(g, name);
    const s = g.s,
      t = g.towers[0],
      m = g.spawn(false, '卒', 2);
    const card = s.drawRng,
      enemy = s.enemyRng;
    s.run.critRng = 1;
    g.damageMob(m, 10, t, true);
    assert.equal(m.hp, m.max - 15);
    assert.deepEqual(hits, [15]);
    assert.equal(s.run.crits, 1);
    const next = s.run.critRng;
    g.damageByLife(m, 1);
    g.damageMob(m, 0, t, true, 1, true);
    assert.equal(s.run.critRng, next);
    assert.equal(s.run.crits, 1);
    assert.equal(s.drawRng, card);
    assert.equal(s.enemyRng, enemy);
    assert.equal(s.run.log.heroes[name] || 0, name === '弓' ? 0 : 1);
  }
});
test('印绶累加出战与击破，跨过多阶后仅影响下局，会心随机数中途读档不重掷', () => {
  const p = C.newProfile(),
    g = grid(99, p),
    s = g.s;
  row(g, '张角');
  g.tick();
  for (let i = 0; i < 350; i++) {
    const m = g.spawn(false, '卒', 2);
    g.damageMob(m, 1000, g.towers[0]);
    s.mobs = [];
  }
  const resumed = new Game(1, () => {}, clone(s));
  for (const x of [g, resumed]) {
    for (let i = 0; i < 40; i++) x.damageMob(x.spawn(false, '卒'), 15, x.towers[0]);
  }
  assert.deepEqual(resumed.s, s);
  finish(g);
  const bill = C.settle(p, s);
  assert.equal(C.xp(p.book.heroes.张角), 370);
  assert.equal(C.rank(p.book.heroes.张角), 3);
  assert.deepEqual(bill.up, [{ name: '张角', before: 0, now: 3 }]);
  assert.equal(g.terms.crit.points, 0);
  assert.equal(new Game(88, () => {}, null, p).terms.crit.points, 4);
});

test('战场升级前两级回本更快，后段仍保留长期投入', () => {
  const p = funded();
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((level) => {
      const q = C.clone(p);
      q.fields.官渡 = level;
      return C.priceFor(q, 'fields', '官渡');
    }),
    [55, 30, 70, 130, 210]
  );
});

test('国君、战场与钦点位的消费守恒，未解锁、军功不足和满级都不扣款', () => {
  const p = funded(C.priceFor(C.newProfile(), 'fields', '虎牢关') - 1),
    orig = clone(p);
  assert.ok(C.equip(p, 'field', '虎牢关'));
  assert.ok(C.equip(p, 'ruler', 'wei'));
  assert.ok(C.purchase(p, 'fields', '虎牢关'));
  assert.deepEqual(p, orig);
  const full = funded();
  let spent = 0;
  for (const [key, ids] of [
    ['rulers', C.lords],
    ['fields', C.fields],
  ]) {
    for (const id of ids) {
      while (full[key][id] < 5) {
        const price = C.priceFor(full, key, id);
        assert.equal(C.purchase(full, key, id), '');
        spent += price;
      }
      assert.equal(C.equip(full, key === 'fields' ? 'field' : 'ruler', id), '');
      const balance = full.merit;
      assert.ok(C.purchase(full, key, id));
      assert.equal(full.merit, balance);
    }
  }
  const slotPrice = C.priceFor(full, 'slots', '');
  assert.equal(C.purchase(full, 'slots', ''), '');
  spent += slotPrice;
  assert.ok(C.purchase(full, 'slots', ''));
  assert.equal(full.earned - full.merit, spent);
  assert.ok(C.validProfile(full));
  assert.equal(C.equip(full, 'trials', 'rock'), '');
  assert.ok(C.validProfile(full));
});
test('刘恒前期锁价，随后逐步追平常价，击破敌将不能把体力加到五点', () => {
  const p = funded();
  buy(p, 'rulers', 'wei', 5);
  // 单看连续付费的标价，关掉六批赠抽。
  assert.equal(C.equip(p, 'policy', 'wei:5:right'), '');
  const g = new Game(543, () => {}, null, p),
    s = g.s;
  assert.equal(s.life, 4);
  const first = g.cost;
  let previous = first,
    matched = false;
  for (let n = 0; n < 100; n++) {
    const cost = g.cost,
      standard = C.levelCost(n);
    if (n < C.weiSupply.batches) assert.equal(cost, first);
    else assert.ok(cost > previous);
    if (matched) assert.equal(cost, standard);
    else if (n >= C.weiSupply.batches) matched = cost === standard;
    assert.ok(cost <= standard);
    s.food = cost;
    assert.equal(g.recruit(), '');
    assert.equal(s.food, (n + 1) % 3 === 0 ? Math.floor(cost / 2) : 0);
    previous = cost;
  }
  assert.ok(matched, '锁价结束后应能追平常价');
  for (const life of [3, 4]) {
    s.life = life;
    const m = g.spawn(true);
    g.damageMob(m, m.max * 5, null, true);
    assert.equal(s.life, 4);
  }
  assert.equal(C.reliefPerLife(24, 'wei'), 6);
  assert.equal(C.reliefPerLife(24, 'han'), 8);
});
test('李煜的影和朱由校的铲占用留位，跨批保留，读档与耗尽后均不重复赠送', () => {
  for (const [id, k] of [
    ['shu', '影'],
    ['wu', '铲'],
  ]) {
    const p = funded();
    buy(p, 'rulers', id);
    const g = new Game(544, () => {}, null, p),
      s = g.s;
    const item = clone(s.slots[STASH]);
    s.food = g.cost;
    assert.equal(item.k, k);
    assert.equal(g.recruit(), '');
    assert.deepEqual(s.slots[STASH], item);
    const dest =
      k === '影'
        ? s.slots.findIndex((u, i) => i < FIELD && u?.k === '弓')
        : s.open.findIndex((open, i) => !open && g.onLand(i));
    assert.equal(g.put(STASH, dest).type, k === '影' ? 'copy' : 'dig');
    const next = new Game(s.seed, () => {}, clone(s), p);
    assert.ok(C.validate(s));
    assert.deepEqual(next.s.slots[STASH], s.slots[STASH]);
    assert.notEqual(next.s.slots[STASH]?.k, k);
  }
});
test('朱由校与险道叠加只多一处贴路增益和一块山石，不占黄金格、开局格或道路', () => {
  const p = funded();
  buy(p, 'rulers', 'wu');
  C.equip(p, 'trials', 'rock');
  for (let n = 1; n <= 180; n++) {
    const s = C.fresh(472919 * n, p),
      original = C.fresh(s.seed),
      stats = C.mapStats(s.path);
    assert.deepEqual(s.path, original.path);
    assert.deepEqual(s.open, original.open);
    assert.equal(s.drawRng, original.drawRng);
    assert.equal(s.enemyRng, original.enemyRng);
    assert.equal(
      s.ground.filter((k) => k === 'rock').length,
      original.ground.filter((k) => k === 'rock').length + 1
    );
    const extra = s.ground.flatMap((k, i) => (k !== original.ground[i] ? [i] : []));
    assert.equal(extra.length, 2);
    for (const i of extra) {
      assert.ok(!s.open[i] && !s.path.includes(i));
      if (s.ground[i] === 'rock') assert.ok(!stats.gold.includes(i));
      else assert.ok(stats.edge.includes(i) && ['high', 'focus'].includes(s.ground[i]));
    }
    assert.ok(C.validate(s));
  }
});
test('三种自选战场都用实际等级结算冷却，一级武曌只在击退敌将时减当前冷却', () => {
  for (const field of C.fields) {
    const p = funded();
    buy(p, 'fields', field, 5);
    buy(p, 'rulers', 'wuhou');
    const g = grid(106, p),
      s = g.s;
    assert.equal(s.field, field);
    assert.equal(s.tactic, 0);
    g.spawn(false, '卒', 3);
    assert.ok(g.useTactic());
    const cd = C.battlefields[field].cd - 6;
    assert.equal(s.tactic, cd);
    g.damageMob(g.spawn(false, '卒'), 1000, null, true);
    assert.equal(s.tactic, cd);
    g.damageMob(g.spawn(true), 5000, null, true);
    assert.equal(s.tactic, cd - 15);
    s.tactic = 8;
    g.damageMob(g.spawn(true), 5000, null, true);
    assert.equal(s.tactic, 0);
    const first = C.fresh(888, p),
      second = C.fresh(776, p);
    assert.equal(first.field, second.field);
    assert.notDeepEqual(first.path, second.path);
  }
});
test('点将最多两个不同的字，对应牌池权重乘三，兵、影和铲子保底保持独立', () => {
  const p = funded();
  assert.ok(C.equip(p, 'picks', '铲'));
  assert.equal(C.equip(p, 'picks', '李'), '');
  assert.ok(C.equip(p, 'picks', '影'));
  C.purchase(p, 'slots');
  C.equip(p, 'picks', '影');
  assert.ok(C.equip(p, 'picks', '谋'));
  const g = new Game(6485, () => {}, null, p);
  g.s.dry = 11;
  assert.equal(g.drawType(), C.TOOL);
  assert.equal(g.s.dry, 0);
  const n = 110000;
  let li = 0,
    mou = 0,
    suo = 0;
  for (let i = 0; i < n; i++) {
    const v = () => (i + 0.5) / n;
    if (C.pickLetter(['李', '杜'], p.plan.picks, v) === '李') li++;
    // 两次独立取样分别决定是否抽到辅兵和具体辅兵。穷举各条件，避免统计波动。
    const series = [v(), 0];
    if (C.drawSoldier(['谋'], () => series.shift()) === '谋') mou++;
    const ratio = [0, v()];
    if (C.drawSoldier(['索'], () => ratio.shift()) === '索') suo++;
  }
  assert.equal(li, 82500);
  assert.ok(Math.abs(mou / n - (0.085 * 4) / (1 + 0.085 * 2)) < 1 / n);
  assert.equal(suo, 82500);
  assert.ok(Math.abs(C.shadowChance(['影']) / (1 - C.shadowChance(['影'])) / (0.013 / 0.987) - 3) < 1e-10);
  assert.equal(C.shadowChance([]), 0.013);
  assert.equal(C.equip(p, 'picks', '李'), '');
  assert.deepEqual(p.plan.picks, ['影']);
  assert.deepEqual(g.s.run.picks, ['李', '影']);
});
test('天命急鼓缩短初次、施放与中断后的敌将冷却，红圈反制窗口保持原时长', () => {
  const p = funded();
  buy(p, 'fields', '八卦阵');
  assert.equal(C.equip(p, 'trials', 'haste'), '');
  const g = grid(18, p),
    s = g.s;
  s.bossId = C.bosses.findIndex((b) => b.skill === 'blaze');
  const m = g.spawn(true),
    def = g.bossDef(m);
  assert.equal(m.bossCd, def.cd * 0.85 * 0.64);
  g.windUp(m, def);
  assert.equal(m.prep, def.wind);
  s.tactic = 0;
  assert.equal(g.useTactic(), true);
  assert.equal(m.bossCd, def.cd * 0.85 * 0.5);
  g.windUp(m, def);
  g.triggerBossSkill(m, def.wind);
  assert.equal(m.bossCd, def.cd * 0.85);
  m.alert = 0;
  row(g, '张角');
  g.windUp(m, def);
  g.castSkill(g.towers[0], [m]);
  assert.equal(m.bossCd, def.cd * 0.85 * 0.5);
  assert.equal(m.prep, 0);
});
test('背水彻底禁用虎符，孤城可与刘恒叠加，达标后获得各自印记与组合纪录', () => {
  const p = funded();
  buy(p, 'rulers', 'wei');
  for (const id of ['frail', 'exile']) C.equip(p, 'trials', id);
  const multiplier = C.difficulty(p.plan.trials) / 100;
  assert.ok(multiplier > 1);
  for (const [seed, seconds] of [
    [11, C.markTime - 1],
    [12, C.markTime],
    [13, C.markTime + 1],
  ]) {
    const g = grid(seed, p, undefined, 5),
      s = g.s;
    assert.equal(s.life, 3);
    s.time = seconds;
    g.spawn(true).d = s.path.length - 1;
    g.tick();
    assert.equal(s.phase, 'ended');
    assert.equal(s.court.used, false);
    assert.equal(s.court.routed, 0);
    const bill = C.settle(p, s);
    assert.equal(bill.total, Math.floor(C.clearedWaves(s) * C.waveMerit * multiplier));
    assert.equal(bill.unlocked.length, seconds === C.markTime ? 2 : 0);
    assert.equal(C.hasMark(p, 'exile'), seconds >= C.markTime);
    assert.equal(C.hasMark(p, 'frail'), seconds >= C.markTime);
    assert.equal(p.records.marks[C.mask(['frail', 'exile'])], seconds);
    assert.ok(!C.hasMark(p, 'haste'));
    assert.ok(C.validProfile(p));
  }
});

test('按破波结算基础军功，天命只加成战绩，刷新或导回战前存档无法再次领赏', () => {
  const p = funded(C.trialUnlock);
  C.equip(p, 'trials', 'rock');
  const g = grid(882, p, undefined, 5);
  row(g, '杜牧');
  row(g, '吴广', 31);
  g.tick();
  const s = g.s;
  s.time = 120;
  const same = clone(s);
  finish(g);
  const bill = C.settle(p, s);
  assert.equal(bill.parts.waves, C.clearedWaves(s) * C.waveMerit);
  assert.equal(bill.first, 2 * C.firstMerit.heroes + C.firstMerit.bonds);
  assert.equal(bill.bonus, Math.floor((bill.base * (C.difficulty(p.plan.trials) - 100)) / 100));
  assert.equal(bill.total, bill.base + bill.bonus + bill.first);
  assert.equal(p.merit, C.trialUnlock + bill.total);
  const copy = clone(p);
  assert.equal(C.settle(p, s), null);
  assert.equal(C.settle(p, same, true), null);
  assert.deepEqual(p, copy);
  const early = grid(661, p, undefined, 2);
  early.s.time = C.retireAt - 1;
  assert.equal(C.settle(p, early.s, true), null);
  early.s.time = C.retireAt;
  assert.equal(C.settle(p, early.s, true).parts.waves, C.waveMerit);
  const short = grid(83, p, undefined, 3);
  short.s.time = 46;
  finish(short);
  assert.equal(C.settle(p, short.s).parts.waves, 2 * C.waveMerit);
  assert.ok(C.validProfile(p));
});
test('天命分四档开放，消费不倒扣累计进度，未达标的词条不能装备，跨档才通知', () => {
  for (const [i, id] of C.stages.entries()) {
    const cost = C.trials[id].unlock;
    if (i > 0) assert.ok(cost > C.trials[C.stages[i - 1]].unlock);
    const p = funded(cost - C.waveMerit);
    const paid = C.priceFor(p, 'fields', '官渡');
    buy(p, 'fields', '官渡');
    assert.ok(C.equip(p, 'trials', id));
    assert.deepEqual(p.plan.trials, []);
    const invalid = clone(p);
    invalid.plan.trials = [id];
    assert.equal(C.validProfile(invalid), false);
    const a = grid(100 + i, p, undefined, 2);
    a.s.time = 30;
    finish(a);
    assert.deepEqual(C.settle(p, a.s).opened, [id]);
    assert.equal(p.earned, cost);
    assert.equal(p.merit, cost - paid);
    assert.equal(C.equip(p, 'trials', id), '');
    assert.ok(C.validProfile(p));
    const b = grid(400 + i, p, undefined, 2);
    b.s.time = 30;
    finish(b);
    assert.deepEqual(C.settle(p, b.s).opened, []);
  }
});
test('同图切回随机战场会恢复种子原战场，买过或选择过的配置不会写进纯净局', () => {
  const p = funded(),
    seed = 70241,
    initial = C.fresh(seed);
  const other = C.fields.find((v) => v !== initial.field);
  buy(p, 'fields', other, 4);
  const chosen = C.fresh(seed, p);
  assert.equal(chosen.field, other);
  assert.equal(chosen.run.fixed, true);
  assert.ok(!C.planChanged(chosen, p));
  C.equip(p, 'field', '');
  assert.ok(C.planChanged(chosen, p));
  const random = C.fresh(seed, p);
  assert.equal(random.field, initial.field);
  assert.notDeepEqual(random.path, chosen.path);
  assert.deepEqual(random.path, initial.path);
  assert.deepEqual(random.landform, initial.landform);
  assert.deepEqual(random.ground, initial.ground);
  assert.equal(random.run.fieldLevel, 1);
  C.equip(p, 'field', other);
  C.equip(p, 'pure', true);
  const pure = C.fresh(seed, p);
  assert.deepEqual(strip(pure), initial);
  assert.equal(pure.run.fixed, false);
  assert.ok(!C.planChanged(pure, p));
  pure.run.fixed = true;
  assert.equal(C.validate(pure), false);
});
test('纯净无尽禁用整个已装备编成，同种子手牌、行军、伤害和结局与基础局完全一致', () => {
  const p = funded();
  buy(p, 'rulers', 'wei', 5);
  buy(p, 'fields', '八卦阵', 5);
  C.equip(p, 'picks', '李');
  for (const k of C.trialKeys) C.equip(p, 'trials', k);
  C.equip(p, 'pure', true);
  p.book.heroes.李白 = { games: 1, kills: 500, first: 1 };
  p.history = [1];
  const pre = clone(p.plan);
  for (const seed of [2312, 16727, 88524]) {
    const a = new Game(seed),
      b = new Game(seed, () => {}, null, p);
    assert.deepEqual(strip(b.s), a.s);
    assert.equal(b.terms.crit.rate, 0);
    a.start();
    b.start();
    let i = 0;
    while (a.active && i < 60 * 900) {
      if (a.s.phase === 'prep') {
        assert.ok(a.start());
        assert.ok(b.start());
      }
      if (i % 60 === 0) {
        assert.equal(a.recruit(), b.recruit());
        assert.equal(a.useTactic(), b.useTactic());
        assert.deepEqual(strip(b.s), a.s);
      }
      a.tick();
      b.tick();
      i++;
    }
    assert.equal(a.s.phase, 'ended');
    assert.deepEqual(strip(b.s), a.s);
    assert.equal(b.s.run.crits, 0);
    assert.ok(C.settle(p, b.s).total > 0);
  }
  assert.deepEqual(pre, p.plan);
  assert.equal(p.records.normal, 0);
  assert.ok(p.records.pure > 0);
  assert.ok(C.validProfile(p));
});
test('旧档原位续局，新档可恢复军府和出征规则，拒绝越界等级、未知字、非数值奖励及伪造成绩', () => {
  const p = funded();
  buy(p, 'rulers', 'shu');
  C.equip(p, 'trials', 'exile');
  const old = new Game(831);
  old.start();
  for (let i = 0; i < 2400; i++) old.tick();
  const oldSave = unpack({ game: '长坂字阵', state: clone(old.s) });
  const migrated = new Game(1, () => {}, oldSave.state, p);
  assert.deepEqual(strip(migrated.s), old.s);
  assert.equal(migrated.s.run.pure, true);
  assert.equal(migrated.s.court.ruler, 'han');
  const next = new Game(92, () => {}, null, p);
  const original = JSON.parse(encode(p, next.s));
  assert.deepEqual(unpack(original), { state: next.s, profile: p });
  // 已退场的字仍能留在战局、手牌及历史记录里，新的点将位需要腾出来。
  const legacy = clone(original);
  legacy.profile.plan.picks = legacy.state.run.picks = ['靖'];
  legacy.profile.seen = legacy.state.run.seen = ['李', '靖', '信'];
  const log = legacy.state.run.log;
  log.heroes = { 李靖: 0, 李信: 0 };
  log.awake.李靖 = 1;
  log.bonds.行军破袭 = 1;
  legacy.state.slots[FIELD] = { ...token('靖', ++legacy.state.id), writ: '靖' };
  const restored = unpack(legacy);
  assert.deepEqual(restored.state, legacy.state);
  assert.deepEqual(restored.profile.plan.picks, []);
  assert.ok(!C.glyphs.includes('靖') && !C.writs.includes('靖'));
  assert.ok(!C.volumes.bonds.includes('行军破袭'));
  for (const edit of [
    (d) => (d.profile.rulers.han = 6),
    (d) => (d.profile.fields.官渡 = -1),
    (d) => (d.profile.merit = '9'),
    (d) => (d.profile.plan.picks = ['<i>']),
    (d) => (d.state.run.picks = ['影', '影']),
    (d) => (d.profile.book.bonds.天外来客 = 1),
    (d) => (d.profile.records.marks[99] = 2),
    (d) => (d.state.run.log.heroes.李白 = 599),
    (d) => (d.state.run.log.awake.赵云 = 1),
    (d) => (d.state.seed = 0),
    (d) => (d.state.run.points = 999),
    (d) => (d.state.run.trials = ['偷袭']),
    (d) => (d.state.run.critRng = -1),
    (d) => (d.state.run.pure = true),
    (d) => (d.state.court.used = true),
    (d) => (d.state.run.fieldLevel = 6),
  ]) {
    const d = clone(original);
    edit(d);
    assert.equal(unpack(d), null, edit.toString());
  }
});
test('双标签页写入冲突会保留先提交的军功和战局，空间不足不会覆盖上次成功存档', () => {
  const values = new Map(),
    storage = { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
  const p = funded(100),
    s = C.fresh(853, p);
  const a = new Archive(storage),
    b = new Archive(storage);
  assert.equal(a.open(), null);
  assert.equal(a.save(p, s), true);
  const other = b.open();
  assert.deepEqual(other.profile, p);
  buy(p, 'rulers', 'shu');
  assert.ok(a.save(p, s));
  assert.equal(b.save(other.profile, other.state), false);
  assert.equal(b.conflict, true);
  const good = values.get(archiveKey);
  assert.equal(JSON.parse(good).profile.merit, 10);
  storage.setItem = () => {
    throw Error('空间不足');
  };
  assert.equal(a.save(p, C.fresh(321, p)), false);
  assert.equal(values.get(archiveKey), good);
});
