/* 武将只描述出招。伤害归属、持续效果和各自的计时器由战斗层统一处理。 */
import { point, dist2, pathAt, near } from './field.js';
import { feat, tally } from './war.js';
import { thaw } from './camps.js';
import { attackSlows, isControlled } from './units.js';

const alive = (m) => m.hp > 0;
const inside = (a, b, r) => dist2(a, b) <= r * r;
const ahead = (a, b) => b.d - a.d || a.id - b.id;
const blood = (a, b) => a.hp / a.max - b.hp / b.max || ahead(a, b);
const around = (g, p, r) => g.s.mobs.filter((m) => alive(m) && inside(p, m, r));
const line = (g, first, n, r) =>
  [first, ...g.s.mobs.filter((m) => m !== first && alive(m) && Math.abs(m.d - first.d) < r)].slice(0, n);
const crowd = (g, list, r) =>
  list.reduce((a, b) => (around(g, a, r).length >= around(g, b, r).length ? a : b));
const closest = (center, targets) =>
  targets.reduce((a, b) => (!a || dist2(center, b) < dist2(center, a) ? b : a), null);
const neighbors = (a, b) =>
  [a.left, a.right].some((i) => [b.left, b.right].some((j) => i === j || near[i].includes(j)));
const front = (xs) => xs.reduce((a, b) => (a.d >= b.d ? a : b));
const heroOf = (xs) => xs.find((m) => m.k === '将') || xs[0];
function sweepBack(army, leader, length, p) {
  // 在击退前记住来路的里程，画面与判定共用同一段弯道。
  const start = leader.d,
    end = start - length;
  p.sweep = { start, end: Math.max(0, end) };
  return army.filter((m) => alive(m) && m.d <= start + 0.2 && m.d >= end).sort(ahead);
}
function freeze(g, t, m) {
  const duration = g.duration(m, 2.5 * (1 + (t.chillBonus || 0)));
  m.freeze = Math.max(m.freeze || 0, duration);
  feat(g.s, t);
}
function slowAttack(g, t, m) {
  const timer = attackSlows[t.k];
  if (!timer) return;
  const seconds = t.k === '吴广' || t.k === '马良' ? 1.5 : 1.3;
  m[timer] = Math.max(m[timer] || 0, g.duration(m, seconds));
}
// 霜封、火笼会把武将暂时移出有效连营。茶经按实际共享的字寻找被断开的原营成员。
function teaTargets(g, t) {
  if (t.awake) return g.towers.slice();
  const team = new Set([t]);
  for (const ally of team) {
    for (const i of [ally.left, ally.right]) {
      for (const other of g.byCell[i]) if (other.hero) team.add(other);
    }
  }
  return g.towers.filter((a) => team.has(a) || inside(t, a, 2.6));
}
// 施法条件和实际受益者使用同一份名单。被封锁的兵将不接敌，但仍可接受驱散。
function supportTargets(g, t, enemies) {
  const tea = t.k === '陆羽';
  const ink = t.k === '马良';
  if (!enemies.length && !g.s.mobs.length && !(tea && g.s.hexes.some(Boolean))) return [];
  const allies = tea
    ? teaTargets(g, t)
    : g.towers.filter(
        (a) =>
          !a.disabled &&
          !a.def.support &&
          (t.awake || inside(t, a, ink ? t.range : 2.6) || (ink && t.campId && a.campId === t.campId))
      );
  if (enemies.length) return allies;
  if (tea && allies.some((a) => g.s.hexes[a.left] || g.s.hexes[a.right])) return allies;
  if (t.awake || !g.s.mobs.length) return [];
  const engaged = (a) => a !== t && !a.disabled && !a.def.support && g.targets(a).length > 0;
  // 马良在后排借友军接敌时，墨龙优先给真正能出手的兵将。
  if (ink) return allies.filter(engaged);
  return allies.some(engaged) ? allies : [];
}
// 引爆只消耗施法前已有的东风、炬火和流血。先按原位置合并重叠爆区，再伤害、击退、点新火。
function detonate(g, t, targets) {
  const blasts = new Map();
  const centers = [];
  for (const m of targets) {
    const flame = m.flame;
    const residual = 0.6 * ((flame ? flame.left * flame.dps : 0) + m.burn * m.burnDps);
    if (!residual) continue;
    centers.push({ x: m.x, y: m.y });
    delete m.flame;
    delete m.burnOwner;
    m.burn = m.burnDps = 0;
    feat(g.s, t);
    for (const other of around(g, m, 1.2)) blasts.set(other, Math.max(blasts.get(other) || 0, residual));
  }
  for (const [m, damage] of blasts) g.damageMob(m, damage, null, true, 1, false, t.k);
  return centers;
}

function arc(t, first, targets, cos) {
  const vx = first.x - t.x,
    vy = first.y - t.y,
    n = Math.hypot(vx, vy);
  return targets.filter(
    (m) => m === first || (m.x - t.x) * vx + (m.y - t.y) * vy >= cos * n * Math.sqrt(dist2(m, t))
  );
}
function* bounce(g, first, n, repeat = false) {
  const hits = new Set();
  let last = first;
  // 每一弹结算后再找下一人，反复弹射时不浪费在已阵亡的目标上。
  for (let i = 0; last && i < n; i++) {
    hits.add(last);
    yield last;
    const open = g.s.mobs.filter((m) => m !== last && alive(m) && inside(last, m, 3.1));
    const fresh = open.filter((m) => !hits.has(m));
    last = closest(last, fresh) || (repeat && (closest(last, open) || (alive(last) && last)));
  }
}
function pierced(g, t, first) {
  const dx = first.x - t.x,
    dy = first.y - t.y,
    len = Math.hypot(dx, dy) || 1;
  const ux = dx / len,
    uy = dy / len;
  const along = (m) => (m.x - t.x) * ux + (m.y - t.y) * uy;
  return g.s.mobs
    .filter((m) => alive(m) && along(m) > 0 && Math.abs((m.x - t.x) * uy - (m.y - t.y) * ux) <= 0.44)
    .sort((a, b) => along(a) - along(b));
}
const distance = (t, m) => 1 + 0.8 * Math.min(1, Math.sqrt(dist2(t, m)) / 4.1);
function breakHit(c, m) {
  if (c.prey !== m.id) {
    c.prey = m.id;
    c.breaks = 0;
  }
  const power = 1 + 0.12 * c.breaks;
  c.breaks = Math.min(10, c.breaks + 1);
  return power;
}

// 追加齐射沿用真实普攻的索敌和被动。攻速计时由调用方维护。
function heroStrike(g, t, list) {
  const { s } = g,
    c = t.clock,
    d = t.def.style;
  let first = list[0],
    targets = [first],
    factor = 1,
    pierce = false;
  switch (t.k) {
    case '赵云':
      targets = line(g, first, 2, 1.95);
      pierce = 0.5;
      c.dragon = Math.min(10, (c.dragon || 0) + 1);
      c.idle = 0;
      feat(s, t, c.dragon, true);
      break;
    case '张飞':
      targets = arc(t, first, list, 0.2);
      break;
    case '关羽':
      targets = arc(t, first, list, -0.35);
      break;
    case '李白':
      targets = inside(t, first, t.range) ? around(g, first, 1.13) : [];
      if (!c.drunk) c.wine = Math.min(5, (c.wine || 0) + 1);
      break;
    case '李信':
      targets = list.slice().sort(blood).slice(0, 2);
      pierce = 0.5;
      break;
    case '岳飞':
      first = heroOf(list);
      targets = [first];
      factor = breakHit(c, first);
      break;
    case '白起':
      if (first.hp <= first.max * 0.5) factor = 1.4;
      break;
    case '李广':
      factor = distance(t, first);
      pierce = t.awake ? 0.5 : false;
      break;
    case '张辽':
      first = list.find((m) => m.k === '疾') || first;
      targets = line(g, first, 3, 2);
      break;
    case '岳云':
    case '项羽':
      targets = around(g, first, 0.91);
      break;
    case '韩信':
    case '张良':
      targets = list.slice(0, 2);
      break;
    case '李牧':
    case '吴起':
    case '李靖':
      targets = line(g, first, 4, 2.7);
      pierce = true;
      break;
    case '吴广':
      targets = [first, ...around(g, first, 1.1).filter((m) => m !== first)].slice(0, 3);
      break;
    case '陆游':
      targets = line(g, first, 2, 2.5);
      break;
    case '马超':
      targets = line(g, first, 2, 1.95);
      break;
    case '张角':
    case '杜牧':
      targets = [...bounce(g, first, 3)];
      break;
  }
  if (targets.length) g.emit('attack', { t, targets, special: factor > 1.6 });
  for (const m of targets) {
    if (!alive(m)) continue;
    let strikePierce = pierce,
      strikeFactor = factor;
    if (t.clock.tea && strikePierce !== true) strikePierce = 0.5;
    if (d === 'pierce') m.armorBreak = Math.max(m.armorBreak, 2.4 + (t.breachBonus || 0));
    if (t.k === '吴起' || t.k === '李靖') m.noHeal = Math.max(m.noHeal || 0, g.duration(m, 2));
    if (t.k === '杜甫') m.chill = Math.max(m.chill || 0, g.duration(m, 2 * (1 + (t.chillBonus || 0))));
    if (t.k === '张飞') g.stun(m, 0.16);
    if (t.k === '吴广' || t.k === '马良' || t.k === '陆羽')
      m.mark = Math.max(m.mark, t.k === '吴广' || t.k === '马良' ? 2.5 : 2);
    if (t.k === '陆游') {
      freeze(g, t, m);
      strikeFactor *= 1 + 0.45 * (m.d / Math.max(1, g.s.path.length - 1));
    }
    if (t.k === '马超' && isControlled(m)) {
      strikeFactor *= 1.45;
      strikePierce = 0.5;
    }
    slowAttack(g, t, m);
    if (t.k === '张辽' && m.k === '疾') m.haste = 0;
    // 岳云的三倍伤害只计在盾上。破盾后的余力按普通倍率结算。
    g.damageMob(m, t.damage, t, strikePierce, strikeFactor, false, '', false, t.k === '岳云' ? 3 : 1);
    if (t.clock.inkDragon) g.damageMob(m, t.damage, t, true, 0.6);
    if (t.k === '张良') m.mark = Math.max(m.mark, 2);
    if (t.k === '白起' && t.awake && alive(m) && m.hp / m.max <= (m.k === '将' ? 0.12 : 0.25))
      g.damageMob(m, 0, t, true, 1, true);
  }
  if (t.k === '李白' && c.drunk) {
    const wave = t.awake ? s.mobs.filter(alive) : arc(t, first, around(g, t, t.range + 0.5), -0.1);
    g.emit('swordWave', { t, targets: wave, first });
    for (const m of wave) g.damageMob(m, t.damage, t, t.piercing ? true : 0.5, c.versePower || 0.65);
  }
}

// 新局的吴起和旧局的李靖共用破阵结算，战功仍记在实际出招者名下。
function breakFormation({ g, t, list, p, hit }) {
  const army = g.s.mobs.filter(alive);
  p.targets = list.slice();
  if (t.awake) {
    const more = army.filter((m) => !list.includes(m)).sort((a, b) => dist2(t, a) - dist2(t, b));
    p.targets.push(...more.slice(0, Math.max(0, Math.ceil(army.length / 2) - list.length)));
  }
  feat(g.s, t, p.targets.length);
  p.shattered = p.targets.find((m) => m.shield > 0);
  for (const m of p.targets) {
    g.shatter(m, t);
    m.armorBreak = Math.max(5 + (t.breachBonus || 0), m.armorBreak);
    m.chaos = 5;
    m.weaken = Math.max(5, m.weaken);
    if (t.k === '吴起') m.noHeal = Math.max(5, m.noHeal || 0);
    m.aura = '';
    m.haste = 0;
    if (t.awake) m.inspire = 5;
  }
  g.wards();
  for (const m of p.targets) hit(m, 2.5);
}

// 每个名将对应一个独立的技能。诗韵只作用于这次技能，持续伤害在布阵时记录倍率。
const moves = {
  赵云({ g, t, c, list, p, hit }) {
    c.dragon = 10;
    c.idle = 0;
    feat(g.s, t, 10, true);
    p.targets = [];
    p.points = [];
    if (t.awake) {
      p.points = g.s.path.map(point);
      p.targets = g.s.mobs.filter(alive);
      for (let i = 0; i < 7; i++) for (const m of p.targets) if (alive(m)) hit(m, 0.96, true);
    } else {
      const leading = list.slice().sort(ahead);
      for (let i = 0; i < 7; i++) {
        const m = leading.find(alive);
        if (!m) break;
        p.targets.push(m);
        p.points.push(pathAt(g.s.path, m.d + (i % 2 ? -0.54 : 0.54)));
        hit(m, 1.45, true);
      }
    }
  },
  岳云({ g, t, list, p, hit }) {
    p.center = crowd(g, list, 1.6);
    p.targets = around(g, p.center, 1.6);
    let shock = 0;
    for (const m of p.targets) {
      shock += m.shield;
      feat(g.s, t, m.shield);
      g.shatter(m, t);
      if (t.awake) {
        if (!m.armorBreak) shock += m.armor * t.damage * 0.025;
        m.armorBreak = Math.max(5, m.armorBreak);
      }
      g.stun(m, 1.4);
    }
    p.shock = shock;
    for (const m of p.targets) {
      hit(m, 3);
      if (shock && alive(m)) g.damageMob(m, shock, t, true, p.power);
    }
  },
  岳飞({ g, t, c, list, p, hit }) {
    const m = list.find((m) => m.k === '将') || list.reduce((a, b) => (a.hp >= b.hp ? a : b));
    const factor = breakHit(c, m);
    const stacks = t.awake ? c.breaks : 0;
    const loss = (m.max - m.hp) * 0.12 + m.max * 0.012 * stacks;
    p.targets = [m];
    if (stacks) {
      feat(g.s, t, stacks);
      c.breaks = 0;
      p.stacks = stacks;
    }
    hit(m, 6 * factor, true);
    if (alive(m) && loss) g.damageByLife(m, loss * p.power, t.k);
  },
  张飞({ g, t, list, p, hit }) {
    const r = (t.range + 0.35) * (t.awake ? 1.5 : 1);
    p.targets = around(g, t, r);
    p.r = r;
    // 以可触及的道路为落点，不让拉拢把敌军带过城门。
    const middle = crowd(g, list, 1.4);
    const dest = Math.min(g.s.path.length - 1.05, Math.round(middle.d));
    p.center = pathAt(g.s.path, dest);
    p.from = p.targets.map((m) => ({ x: m.x, y: m.y }));
    for (const m of p.targets) {
      if (!m.rage) {
        if (Math.abs(m.d - dest) > 0.01) feat(g.s, t);
        // 相邻的折返路段在里程上可能相差大半张地图。跨路拉到前面仅在
        // 眩晕期间生效，避免张飞替刚入场的敌人越过整道防线。
        if (Math.abs(dest - m.d) > 2 * r && m.d < g.s.path.length - 1) m.returnLane ??= m.d;
        // 跨弯时沿里程插值会把有韧性的敌人送到弯道远端。聚拢统一落到
        // 同一格，韧性仍会缩短敌军被定身的时间。
        m.d = dest;
        Object.assign(m, pathAt(g.s.path, m.d));
      }
      g.stun(m, 2.4);
      m.armorBreak = Math.max(4, m.armorBreak);
      if (t.awake) {
        m.blocked = m.stun + 3;
        m.haste = 0;
      }
      hit(m, 2.8);
    }
  },
  张辽({ g, t, c, p, hit }) {
    p.targets = g.s.mobs
      .filter(alive)
      .sort(ahead)
      .slice(0, t.awake ? 6 : 4);
    p.points = p.targets.map((m) => ({ x: m.x, y: m.y }));
    for (const m of p.targets) {
      m.dread = g.duration(m, 4);
      g.displace(m, 2.4);
      hit(m, 3.2);
    }
    feat(g.s, t, p.targets.length);
    if (t.awake) c.rapidMax = 3;
  },
  张良({ g, t, p }) {
    const allies = p.targets;
    feat(g.s, t, allies.length);
    for (const a of allies) {
      a.clock.rapid = Math.max(a.clock.rapid, 4 * (t.inkDurationBonus ? 1.3 : 1));
      if (a.hero && a.k !== t.k && a.clock.skill > 0)
        a.clock.skill = Math.max(0, a.clock.skill - a.clock.skill * 0.2);
    }
    if (t.awake)
      for (const a of allies) {
        const victims = g.targets(a);
        if (victims.length) g.attack(a, victims, true);
      }
  },
  张角({ g, t, list, p, hit }) {
    const start = list.find((m) => m.prep > 0) || list[0];
    const route = bounce(g, start, t.awake ? 12 : 7, !!t.awake);
    p.targets = [];
    const repeats = new Map();
    for (const m of route) {
      const count = repeats.get(m) || 0;
      if (count >= (t.awake ? 5 : 99)) continue;
      repeats.set(m, count + 1);
      const i = p.targets.length;
      p.targets.push(m);
      if (m.k === '将' && m.prep > 0 && !m.alert) {
        g.interruptBoss(m);
        g.damageByLife(m, m.max * 0.1 * p.power, t.k);
        p.punished = m;
        feat(g.s, t);
      }
      hit(m, 2.1 * (1 + 0.15 * i) * (count ? 0.8 ** count : 1), true);
    }
  },
  李白({ t, c, p }) {
    // 敕令可能连续催发两次。续杯不会削弱已蓄满的剑气。
    c.versePower = Math.max(c.drunk ? c.versePower : 0, (0.65 + 0.1 * (c.wine || 0)) * p.power);
    c.drunk = Math.max(c.drunk || 0, 3.5);
    c.extra = c.drunk - 3.5;
    c.toasts = 0;
    c.wine = 0;
    p.targets = [t];
  },
  白起({ g, t, p, hit }) {
    p.targets = around(g, t, t.range + 0.32);
    for (const m of p.targets) {
      hit(m, 3.5);
      if (alive(m) && m.hp / m.max <= (m.k === '将' ? 0.15 : 0.35)) {
        g.damageMob(m, 0, t, true, 1, true);
        p.execute = true;
      }
    }
  },
  李广({ g, t, list, p, hit }) {
    const first = front(list);
    p.targets = pierced(g, t, first);
    p.target = first;
    for (const m of p.targets) hit(m, 5 * distance(t, m), t.awake ? 0.5 : false);
    feat(g.s, t, p.targets.length);
    if (t.awake && p.targets.length) {
      const at = p.targets[0].d;
      p.turn = [pathAt(g.s.path, at), ...g.s.path.slice(0, Math.ceil(at)).reverse().map(point)];
      for (const m of g.s.mobs)
        if (alive(m) && m.d < at) {
          hit(m, 2.4 * distance(t, m), 0.5);
          feat(g.s, t);
        }
    }
  },
  李牧({ g, t, list, p }) {
    const r = t.awake ? 2.4 : 1.8,
      center = crowd(g, list, r);
    const z = {
      style: 'rain',
      x: center.x,
      y: center.y,
      r,
      ttl: 4,
      tick: 0.5,
      dps: t.damage * 1.44 * p.power,
      fallen: 0,
      owner: t.k,
      awake: !!t.awake,
    };
    g.addZone(z);
    p.zone = z;
    p.targets = around(g, z, r);
    g.rain(z, t, p.targets);
  },
  李信({ g, t, list, p, hit }) {
    // 从射程内最靠近城门的敌人切入，沿来路杀向后续批次。
    const start = front(list).d;
    const road = g.s.mobs.filter((m) => alive(m) && m.d <= start).sort(ahead);
    p.targets = [];
    p.rounds = 0;
    for (let i = 0; i < (t.awake ? 6 : 3); i++) {
      const batch = [];
      while (road.length && batch.length < 5) {
        const m = road.shift();
        if (alive(m)) batch.push(m);
      }
      if (!batch.length) break;
      p.targets.push(...batch);
      p.rounds++;
      let progress = false;
      for (const m of batch) {
        const killed = hit(m, 3.4 * (t.awake ? 1 + i * 0.2 : 1), 0.5);
        progress = progress || killed || !alive(m) || m.hp / m.max <= 0.35;
      }
      if (!progress) break;
    }
    feat(g.s, t, p.rounds, true);
    p.points = p.targets;
  },
  吴起: breakFormation,
  李靖: breakFormation,
  韩信({ g, t, p }) {
    p.zones = g.layMines(t, p.power);
    p.zone = p.zones[0];
    p.targets = [];
  },
  杜牧({ g, t, p }) {
    p.targets = around(g, t, t.range + 0.35);
    for (const m of p.targets) g.ignite(m, 5, t.damage * 1.25 * (t.fireAmp || 1) * p.power, !!t.awake, t);
  },
  杜甫({ g, t, p }) {
    const s = g.s;
    let quenched = thaw(s);
    for (const [i, h] of s.hexes.entries())
      if (h?.skill === 'blaze') {
        s.hexes[i] = null;
        quenched = true;
      } else if (h && h.skill === 'riot') {
        h.left = Math.min(h.left, 2.5);
      }
    if (quenched) g.pendingRefresh = true;
    p.targets = [];
    for (const ally of g.towers) {
      if (t.awake && !ally.def.support) ally.clock.rapid = Math.max(ally.clock.rapid, 3);
      if (!ally.hero || ally.k === t.k) continue;
      if (ally.clock.skill > 0)
        ally.clock.skill = Math.max(0, ally.clock.skill - Math.max(1.2, ally.clock.skill * 0.3));
      if (t.awake || neighbors(t, ally)) {
        if (!ally.clock.verse) feat(s, t);
        ally.clock.verse = true;
        p.targets.push(ally);
      }
    }
    if (t.awake) s.tactic = Math.max(0, s.tactic - 3);
  },
  关羽({ g, t, c, p, hit }) {
    p.targets = around(g, t, t.range + 0.45);
    let bonus = 0,
      boss = false;
    for (const m of p.targets) {
      if (!alive(m)) continue;
      if (hit(m, 4.2)) {
        bonus += t.awake ? 2 : 1;
        if (t.awake && m.k === '将') {
          bonus += 15;
          boss = true;
        }
      } else if (alive(m)) {
        m.bounty = 3;
        m.bountyOwner = t.key;
      }
    }
    g.s.food += bonus;
    p.bonus = bonus;
    feat(g.s, t, bonus);
    if (boss) {
      c.skill = 0;
      c.refunds = 0;
    } else if (bonus && (c.refunds || 0) < 3) {
      c.refunds = (c.refunds || 0) + 1;
      c.skill *= 0.6;
    } else c.refunds = 0;
  },
  项羽({ g, t, p, hit }) {
    p.targets = around(g, t, t.range + 0.3);
    p.from = p.targets.map((m) => ({ x: m.x, y: m.y }));
    for (const m of p.targets) {
      hit(m, 4);
      if (alive(m)) g.displace(m, 2.5, t.awake ? 0.5 : 1);
    }
    const splashed = new Set();
    for (const m of p.targets)
      if (alive(m)) {
        const group = around(g, m, 1.1);
        if (group.length > 1) for (const other of group) splashed.add(other);
      }
    for (const m of splashed) hit(m, 1.65);
    feat(g.s, t, splashed.size);
    p.collisions = [...splashed];
  },
  吴广({ g, t, list, p, hit }) {
    p.targets = sweepBack(g.s.mobs, front(list), 3.5, p);
    const power = 1 + 0.2 * Math.max(0, t.camp - 1);
    if (t.awake) p.blasts = detonate(g, t, p.targets);
    for (const m of p.targets) {
      if (!alive(m)) continue;
      hit(m, 2.2);
      if (!alive(m)) continue;
      slowAttack(g, t, m);
      g.displace(m, 0.8);
      g.ignite(m, 5, t.damage * 1.25 * power * (t.fireAmp || 1) * p.power, !!t.awake, t);
    }
  },
  陆羽({ g, t, p }) {
    const s = g.s;
    const cleared = new Set();
    for (const ally of p.targets) {
      if (!ally.def.support) ally.clock.tea = 4;
      if (!s.hexes[ally.left] && !s.hexes[ally.right]) continue;
      // 按将减冷却，按格计战功。共用字的武将各享一次，双格受扰也只算一次。
      if (t.awake && ally.hero && ally.key !== t.key) ally.clock.skill *= 0.6;
      for (const i of [ally.left, ally.right]) if (s.hexes[i]) cleared.add(i);
    }
    if (!cleared.size) return;
    for (const i of cleared) s.hexes[i] = null;
    feat(s, t, cleared.size);
    g.pendingRefresh = true;
  },
  陆游({ g, t, list, p, hit }) {
    const last = g.s.path.length - 1;
    const poetBonus = t.awake
      ? 1 +
        0.18 * g.towers.filter((a) => a.hero && ['李白', '杜甫', '杜牧'].includes(a.k)).length +
        0.18 * (t.camp > 1 ? t.camp - 1 : 0)
      : 1;
    for (const [i, h] of g.s.hexes.entries())
      if (h?.skill === 'blaze' && (t.awake || t.left === i || t.right === i)) {
        g.s.hexes[i] = null;
        g.pendingRefresh = true;
      }
    p.targets = sweepBack(g.s.mobs, front(list), 5, p);
    p.wave = t.awake ? 2 : 1;
    for (let wave = 0; wave < p.wave; wave++)
      for (const m of p.targets) {
        if (!alive(m)) continue;
        freeze(g, t, m);
        hit(m, 3.2 * (1 + 0.45 * (m.d / last)) * poetBonus, true);
        if (alive(m)) g.stun(m, 0.18);
      }
  },
  马良({ g, t, list, p }) {
    p.targets = p.targets
      .sort((a, b) => b.damage - a.damage || a.left - b.left || a.right - b.right)
      .slice(0, t.awake ? 2 : 1);
    for (const target of p.targets) {
      target.clock.inkDragon = Math.max(target.clock.inkDragon || 0, 4 * (t.inkDurationBonus ? 1.3 : 1));
    }
    feat(g.s, t, p.targets.length);
    if (t.awake && list.length) {
      const path = g.s.path;
      const cell = path[Math.min(path.length - 1, Math.max(0, Math.round(front(list).d)))];
      p.zone = { style: 'inkShoal', ...point(cell), r: 1.4, dps: 0, ttl: 5, tick: 0, owner: t.k };
      g.addZone(p.zone);
    }
  },
  马超({ g, t, list, p, hit }) {
    const center = crowd(g, list, 1.6);
    p.center = { x: center.x, y: center.y };
    p.targets = around(g, center, 1.6);
    p.from = p.targets.map((m) => ({ x: m.x, y: m.y }));
    const follow = [];
    for (const m of p.targets) {
      const controlled = isControlled(m);
      if (controlled) follow.push(m);
      hit(m, 3.6 * (controlled ? 1.45 : 1), controlled ? 0.5 : false);
      if (!alive(m)) continue;
      g.displace(m, 1.2);
      if (t.awake) {
        m.armorBreak = Math.max(m.armorBreak, 4);
        if (m.k === '将') {
          m.haste = 0;
          m.dread = Math.max(m.dread || 0, 3);
        }
      }
    }
    p.follow = 0;
    for (const m of follow) {
      if (!alive(m)) continue;
      hit(m, 1.25, !!t.awake);
      p.follow++;
    }
    feat(g.s, t, p.follow);
  },
};

function cast(g, t, list, targets = []) {
  const c = t.clock,
    d = t.def,
    ordered = !!c.order;
  c.skill = ordered ? 0 : t.skillCd;
  if (ordered) delete c.order;
  const power = (c.verse ? 1.25 : 1) * (t.skillPower || 1);
  delete c.verse;
  const p = {
    t,
    targets,
    ordered,
    power,
    skillName: t.awake?.[0] || d.skillName,
    skillStyle: d.skillStyle,
  };
  const hit = (m, n, pierce = false) => g.damageMob(m, t.damage, t, pierce, n * power);
  moves[t.k]({ g, t, c, list, p, hit });
  tally(g.s, t.k).casts++;
  g.emit('skill', p);
}

export { heroStrike, cast, supportTargets };
