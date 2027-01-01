import { bondPower } from './policies.js';
/* 跨招式的联动。这里只做命中和接力，不重置搭档的出招计时，也不消耗诗韵或敕令。 */
import { dist2, pathAt } from './field.js';
import { bonds, partner, maxQuakes } from './bonds.js';
import { feat } from './war.js';
import { attackRange } from './camps.js';

const alive = (m) => m.hp > 0;
const around = (g, at, r) => g.s.mobs.filter((m) => alive(m) && dist2(m, at) <= r * r);
const pos = ({ x, y }) => ({ x, y });
const lead = (a, b) => (a.d >= b.d ? a : b);
const smallMineDelay = 0.45;

// 动画只收到已发生的联动。用命中瞬间的落点，后续击退不会把金线印记带走。
function signal(g, from, to, at, effect, props) {
  const bond = bonds.find((b) => (b.a === from.k && b.b === to.k) || (b.b === from.k && b.a === to.k));
  g.emit('bond', { bond, from, to, at: pos(at), effect, ...props });
}

function bounty(m, guan) {
  m.bounty = 3;
  m.bountyOwner = guan.key;
}
function payBounty(g, guan, m) {
  const xiang = partner(g, guan, '项羽');
  if (!xiang || (xiang.clock.quakes || 0) >= maxQuakes) return;
  xiang.clock.quakes = (xiang.clock.quakes || 0) + 1;
  signal(g, guan, xiang, m, 'charge');
}

// 普通杀阵、觉醒普攻和醉剑接力共用斩杀线，吴起的溃乱优先生效。
function canExecute(g, bai, m, basic = false) {
  const boss = m.k === '将';
  const routed = m.chaos && partner(g, bai, '吴起');
  const limit = routed ? (boss ? 0.22 : 0.5) : basic ? (boss ? 0.12 : 0.25) : boss ? 0.15 : 0.35;
  return alive(m) && m.hp <= m.max * limit;
}
function execute(g, bai, m) {
  if (!g.damageMob(m, 0, bai, true, 1, true)) return;
  const wu = partner(g, bai, '吴起');
  if (!wu) return;
  const behind = g.s.mobs.filter((v) => alive(v) && v.d <= m.d && m.d - v.d <= 2);
  for (const v of behind) {
    v.chaos = Math.max(v.chaos || 0, g.terms.bondAmp ? 4.5 : 3);
    v.aura = '';
    v.haste = 0;
  }
  if (behind.length) {
    g.wards();
    signal(g, bai, wu, m, 'rout', { targets: behind.map(pos) });
  } else if (m.chaos) signal(g, wu, bai, m, 'execute');
}
function finishWave(g, li, targets) {
  const bai = partner(g, li, '白起');
  if (!bai) return;
  const cuts = [];
  for (const m of targets) {
    if (!canExecute(g, bai, m)) continue;
    execute(g, bai, m);
    li.clock.wine = Math.min(5, (li.clock.wine || 0) + 1);
    cuts.push(pos(m));
  }
  if (cuts.length) signal(g, li, bai, cuts[0], 'execute', { targets: cuts });
}

function toast(g, du) {
  const li = partner(g, du, '李白');
  if (!li) return;
  const c = li.clock;
  if (!c.drunk) {
    c.extra = 0;
    c.toasts = 0;
    c.versePower = 0;
  }
  c.wine = 5;
  c.versePower = Math.max(c.versePower, 1.15);
  c.drunk = Math.max(c.drunk || 0, g.terms.bondAmp ? 3 : 2);
  signal(g, du, li, li, 'wine');
}
function shower(g, li, m) {
  const du = partner(g, li, '杜甫');
  if (!du) return;
  const c = li.clock;
  c.rainKills = ((c.rainKills || 0) + 1) % 3;
  if (c.rainKills) return;
  const allies = g.towers.filter((a) => a.hero && !a.disabled && dist2(a, m) <= 2.1 ** 2);
  for (const a of allies) {
    if (!a.clock.verse) feat(g.s, du);
    a.clock.verse = true;
  }
  signal(g, li, du, m, 'shower', { targets: allies.map(pos) });
}

// 冰雕与普通眩晕分开计时，碎冰不能清掉其他控制。
function encase(g, m, seconds) {
  if (m.rage) return;
  m.statue = Math.max(m.statue || 0, g.duration(m, seconds) * (1 - m.tenacity));
}
function winterRain(g, du) {
  const lu = partner(g, du, '陆游');
  if (!lu) return;
  const frozen = g.s.mobs.filter((m) => alive(m) && m.freeze && !m.rage);
  if (!frozen.length) return;
  for (const m of frozen) encase(g, m, g.terms.bondAmp ? 2.7 : 1.8);
  signal(g, du, lu, frozen[0], 'frost', { targets: frozen.map(pos) });
}
function shatterIce(g, lu, targets) {
  const du = partner(g, lu, '杜甫');
  if (!du) return;
  const chips = new Set(),
    centers = [];
  for (const m of targets) {
    if (!m.statue) continue;
    m.statue = 0;
    centers.push(pos(m));
    for (const other of around(g, m, 1.25)) chips.add(other);
  }
  if (!centers.length) return;
  // 一道冰河里相交的爆区只命中一次。
  for (const m of chips) g.damageMob(m, lu.skillPower, lu, true, 1.85 * bondPower(g));
  signal(g, lu, du, centers[0], 'shards', { targets: centers });
}

function crackShield(g, yun, targets) {
  const zhao = partner(g, yun, '赵云');
  if (!zhao) return;
  const cracked = targets.filter((m) => alive(m) && m.fracture);
  for (const m of cracked) {
    m.fracture = 0;
    g.damageByLife(m, m.max * 0.12 * bondPower(g), yun.k);
  }
  if (cracked.length) signal(g, zhao, yun, cracked[0], 'fracture', { targets: cracked.map(pos) });
}
function fatherHammer(g, yue, boss, dealt) {
  const yun = partner(g, yue, '岳云');
  if (!yun || !dealt) return;
  const targets = around(g, boss, 1.6).filter((m) => m.k !== '将');
  crackShield(g, yun, targets);
  for (const m of targets) {
    if (!alive(m)) continue;
    g.stun(m, 1.4);
    // 传递的是敌将实际损失的血盾，不再掷会心、重复乘易伤或计入过量伤害。
    g.applyDamage(m, dealt * 0.45 * bondPower(g), yun);
  }
  signal(g, yue, yun, boss, 'hammer');
}

function dragonSpear(g, zhao) {
  const ma = partner(g, zhao, '马超');
  if (!ma) return;
  const army = g.s.mobs.filter(alive);
  if (!army.length) return;
  const m = army.reduce(lead);
  g.stun(m, 1.2);
  g.damageMob(m, zhao.damage, zhao, true, 1.5 * bondPower(g));
  signal(g, zhao, ma, m, 'spear');
  // 寒枪定住马超射程内的敌军时，他能当场接一枪。此时龙胆已满，不会再触发寒枪。
  if (alive(m) && m.stun && dist2(ma, m) <= attackRange(ma) ** 2) {
    g.damageMob(m, ma.damage, ma, !!ma.awake, 1.25 * bondPower(g));
    feat(g.s, ma);
    reinforce(g, ma, 1, m);
  }
}
function reinforce(g, ma, count, follow) {
  const zhao = partner(g, ma, '赵云');
  if (!zhao || !count) return;
  const c = zhao.clock;
  const full = c.dragon === 10;
  c.dragon = 10;
  c.idle = 0;
  c.skill = Math.max(0, c.skill - count * 1.5);
  feat(g.s, zhao, 10, true);
  signal(g, ma, zhao, follow || zhao, 'charge', { follow: !!follow });
  if (!full) dragonSpear(g, zhao);
}

// 必须从圈外重新进入。每次逍遥津只给每名敌人一次回拉机会，不能原地无限弹。
function intercept(g, m) {
  if (!m.dread) {
    delete m.raider;
    delete m.outside;
    return;
  }
  const liao = g.towers.find((t) => t.key === m.raider);
  const fei = partner(g, liao, '张飞');
  if (!fei) return;
  if (dist2(fei, m) > attackRange(fei) ** 2) {
    m.outside = true;
    return;
  }
  if (!m.outside || m.rage) return;
  delete m.raider;
  delete m.outside;
  const start = pos(m);
  const struck = around(g, start, 1.1);
  g.displace(m, 1.1);
  m.dread += 1.8;
  for (const v of struck) {
    g.stun(v, 0.65);
    g.damageMob(v, fei.skillPower, fei, false, 1.65 * bondPower(g));
  }
  signal(g, liao, fei, start, 'pull', { end: pos(m) });
}

function deployMine(g, han, d, small = false) {
  const s = g.s;
  const lane = Math.max(0, Math.min(s.path.length - 2, Math.round(d)));
  const mine = {
    style: 'mine',
    lane,
    ...pathAt(s.path, lane),
    r: small ? 1.1 : 1.55,
    dps: han.skillPower * (small ? 2 : 5),
    owner: '韩信',
    ownerKey: han.key,
    awake: !!han.awake,
    bonus: small ? 'pursuit' : 'order',
    arm: small ? smallMineDelay : 0.25,
  };
  // 额外伏兵不挤占韩信的四个常规储备，两个来源各自只留一枚。
  const index = s.zones.findIndex(
    (z) => z.style === 'mine' && z.bonus === mine.bonus && z.ownerKey === han.key
  );
  if (index >= 0) s.zones.splice(index, 1);
  if (s.zones.filter((z) => z.style === 'mine').length < 24) g.addZone(mine);
}
function pursue(g, z, targets) {
  const han = g.towers.find((t) => t.key === z.ownerKey && t.k === '韩信');
  const li = partner(g, han, '李信');
  if (!li) return;
  const low = targets
    .filter((m) => alive(m) && m.hp / m.max <= 0.4)
    .sort((a, b) => a.hp / a.max - b.hp / b.max)
    .slice(0, 5);
  if (!low.length) return;
  let at;
  for (const m of low) {
    if (g.damageMob(m, li.skillPower, li, 0.5, 3.4 * bondPower(g))) at ??= m.d;
  }
  if (at != null) deployMine(g, han, at, true);
  feat(g.s, li, 1, true);
  signal(g, han, li, z, 'pursuit', { targets: low.map(pos) });
}
function nearestMine(mines, m, range, behind = false) {
  let target;
  for (const z of mines) {
    if (z.arm || (behind && z.lane > m.d)) continue;
    const distance = Math.abs(z.lane - m.d);
    if (distance <= range && (!target || distance < Math.abs(target.lane - m.d))) target = z;
  }
  return target;
}
function orderMines(g, zhang) {
  const han = partner(g, zhang, '韩信');
  if (!han) return;
  const mines = g.s.zones.filter((z) => z.style === 'mine');
  const army = g.s.mobs.filter(alive);
  const target = army.length ? army.reduce(lead) : null;
  // 号令只向城外驱赶，决不把一个原本安全的敌人推过城门。
  for (const m of army) {
    const mine = nearestMine(mines, m, 2.8, true);
    if (mine) g.displace(m, Math.min(1.45, m.d - mine.lane));
  }
  for (const z of mines) g.explodeMine(z, false);
  if (target) deployMine(g, han, target.d);
  if (mines.length || target) signal(g, zhang, han, target || mines[0], 'order');
}

function throwArmy(g, xiang, targets) {
  const han = partner(g, xiang, '韩信');
  const mines = han ? g.s.zones.filter((z) => z.style === 'mine') : [];
  const triggered = new Set(),
    rubble = [];
  for (const m of targets) {
    if (!alive(m) || m.rage) continue;
    const mine = nearestMine(mines, m, 4.5);
    if (mine && mine.lane < g.s.path.length - 1) {
      // 向前掷出的敌军落雷后仍按原本的击退里程回到来路。
      const displaced = g.retreat(m.d, 2.5 * (1 - m.tenacity * (xiang.awake ? 0.5 : 1)));
      const landing = Math.min(displaced, g.retreat(m.d, Math.max(0, m.d - mine.lane)));
      if (mine.lane !== landing) m.returnLane = Math.min(m.returnLane ?? Infinity, landing);
      m.d = mine.lane;
      Object.assign(m, pathAt(g.s.path, m.d));
      g.stun(m, 1.2);
      triggered.add(mine);
    } else {
      g.displace(m, 2.5, xiang.awake ? 0.5 : 1);
      if (han) {
        g.stun(m, 0.65);
        if (!rubble.some((z) => dist2(z, m) <= 1)) rubble.push(pos(m));
      }
    }
  }
  for (const at of rubble)
    g.addZone({ style: 'rubble', ...at, owner: '项羽', r: 1.15, ttl: 2, dps: 0, tick: 0 });
  if (triggered.size || rubble.length)
    signal(g, xiang, han, triggered.values().next().value || rubble[0], 'throw');
  return triggered;
}

export {
  signal,
  bounty,
  payBounty,
  canExecute,
  execute,
  finishWave,
  toast,
  shower,
  encase,
  winterRain,
  shatterIce,
  crackShield,
  fatherHammer,
  dragonSpear,
  reinforce,
  intercept,
  pursue,
  orderMines,
  throwArmy,
};
