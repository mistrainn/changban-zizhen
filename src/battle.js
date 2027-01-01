import { bossTribute, afterSkill } from './royal.js';
import { bondPower } from './policies.js';
import { teaMistBonus } from './bonds.js';
/* 命中、击破、持续伤害和战斗时钟。所有战果只在这里结算一次，不依赖画面帧率。 */
import { point, dist2, pathAt, stepRandom } from './field.js';
import { tally, feat } from './war.js';
import { foes, bosses, eliteTraits } from './units.js';
import { attackRange, attackRate, furyBonus, landformAt, landforms } from './camps.js';
import { cast as castHeroSkill, heroStrike, supportTargets, freeTorch } from './generals.js';
import { payBounty, pursue, shower, signal } from './combos.js';
import { noteKill } from './progress.js';
import { veteran } from './waves.js';
import { controlEffects } from './court.js';

const alive = (m) => m.hp > 0;
const inside = (a, b, r) => dist2(a, b) <= r * r;
const falling = (c, k, dt) => {
  if (c[k]) c[k] = Math.max(0, c[k] - dt);
};
class Battle {
  poiseMob(m) {
    return !!m && (m.k === '将' || m.elite) && m.maxPoise > 0;
  }
  reducePoise(m, amount, source = '') {
    if (!this.poiseMob(m) || m.breakLeft > 0 || amount <= 0) return false;
    m.poise = Math.max(0, m.poise - amount);
    if (m.poise > 0) return false;
    m.breakLeft = 3.5;
    this.emit('poiseBreak', { mob: m, source });
    return true;
  }
  // 普通波次保留完整控制。久战后只降低击退位移，避免浅滩与医兵把两军永久留在入口。
  retreat(d, distance) {
    const fatigue = Math.min(1, Math.max(0, (this.s.waveTime - 90) / 45));
    return Math.max(0, d - distance * (1 - 0.92 * fatigue));
  }
  displace(m, amount, resist = 1, source = null) {
    if (m.rage) return;
    if (this.poiseMob(m) && m.breakLeft <= 0) {
      const scale = source?.controlPower || 1;
      if (!this.reducePoise(m, amount * 28 * scale, source?.k || '控制')) return;
    }
    const push = amount * (1 - m.tenacity * resist);
    if (m.returnLane !== undefined) m.returnLane = this.retreat(m.returnLane, push);
    m.d = this.retreat(m.d, push);
    Object.assign(m, pathAt(this.s.path, m.d));
  }
  duration(m, seconds) {
    return (
      seconds * (this.s.zones.some((z) => z.style === 'rain' && z.awake && inside(m, z, z.r)) ? 1.35 : 1)
    );
  }
  stun(m, seconds, source = null) {
    if (m.rage) return;
    const scale = source?.controlPower || 1;
    if (this.poiseMob(m) && m.breakLeft <= 0) {
      if (!this.reducePoise(m, seconds * 22 * scale, source?.k || '控制')) return;
    }
    m.stun = Math.max(m.stun, this.duration(m, seconds * scale) * (1 - m.tenacity));
    if (m.blocked) m.blocked = Math.max(m.blocked, m.stun + 3);
  }
  rollCrit(t) {
    const rate = this.terms.crit.rate + (t?.critBonus || 0);
    if (!rate) return false;
    const shared = t?.throne && t.clock.throneCrit;
    if (shared) delete t.clock.throneCrit;
    else {
      if (stepRandom(this.s.run, 'critRng') >= rate) return false;
      // 只有自然会心会传给近卫，避免近卫之间互相刷新。
      if (t?.throne)
        for (const ally of this.towers) if (ally !== t && ally.throne) ally.clock.throneCrit = true;
    }
    this.s.run.crits++;
    return true;
  }
  burn(m, seconds, dps, trueFire = false, t = null) {
    if (trueFire) {
      m.fireLeft = seconds;
      m.fireRate = dps;
      return;
    }
    // 刀兵流血与东风、官渡火攻分开保存，以免相互抢走击破。
    m.burn = Math.max(m.burn, seconds);
    if (dps >= m.burnDps) {
      if (t && this.rollCrit(t)) {
        dps *= this.terms.crit.mult;
        tally(this.s, t.k).crits++;
        this.emit('critical', { m, damage: 0 });
      }
      m.burnDps = dps;
      if (t?.hero) m.burnOwner = t.k;
      else delete m.burnOwner;
    }
  }
  ignite(m, left, dps, trueFire, t = null, owner = t?.k || '杜牧') {
    if (!alive(m) || left <= 1e-8) return false;
    const prev = m.flame;
    // 东风与炬火共用一层燃烧伤害。即使东风较弱，命中记录也要保留到该团火熄灭。
    if (prev && owner === '杜牧') prev.wind = true;
    // 只接续原火剩余的时间。同一团火在两个目标之间传播不会重置五秒寿命。
    if (prev && prev.dps >= dps && prev.left >= left - 1e-7) return false;
    if (t && this.rollCrit(t)) {
      dps *= this.terms.crit.mult;
      tally(this.s, t.k).crits++;
      this.emit('critical', { m, damage: 0 });
    }
    const stronger = !prev || dps >= prev.dps;
    m.flame = {
      left: Math.max(left, prev?.left || 0),
      tick: prev?.tick ?? 1,
      dps: stronger ? dps : prev.dps,
      trueFire: stronger ? trueFire : prev.trueFire,
      owner: stronger ? owner : prev.owner || '杜牧',
    };
    if (prev && (!prev.owner || prev.owner === '杜牧' || prev.wind)) m.flame.wind = true;
    return !prev;
  }
  // 每跳以受击者的位置为准，离开火油段或传火时不继承上一格的加成。
  firePower(m) {
    const mult = landforms[landformAt(this.s, m)]?.fire || 1;
    return this.terms.terrainPower ? 1 + 2 * (mult - 1) : mult;
  }
  gatePower(m) {
    const mult = landforms[landformAt(this.s, m)]?.damage || 1;
    return this.terms.terrainPower ? 1 + 2 * (mult - 1) : mult;
  }
  spread(m, death = false) {
    const f = m.flame;
    if (!f) return;
    const east = !f.owner || f.owner === '杜牧' || f.wind;
    const pair = death && east && this.buffs.find(({ bond }) => bond.name === '星火燎原');
    const radius = death ? (pair ? 4 : 2) : 1.2;
    const friends = this.s.mobs.filter((v) => v !== m && alive(v) && inside(m, v, radius));
    const passed = [];
    for (const v of friends) {
      // 东风扩大的是殉爆范围，传火距离仍按原招式计算。
      if (v.flame || (pair && !inside(m, v, 2))) continue;
      if (this.ignite(v, f.left, f.dps, f.trueFire, null, f.owner)) passed.push(v);
    }
    if (passed.length && (!f.owner || f.owner === '杜牧')) tally(this.s, '杜牧').feat += passed.length;
    if (pair) signal(this, pair.to, pair.from, m, 'fire');
    if (death || passed.length) this.emit('spread', { m, death, targets: passed, radius });
    if (death)
      for (const v of friends)
        this.damageMob(
          v,
          f.dps * (f.trueFire ? 2 : 1) * (pair ? bondPower(this) : 1),
          null,
          f.trueFire,
          this.firePower(v),
          false,
          f.owner || '杜牧'
        );
  }
  flames(m, dt) {
    const f = m.flame;
    if (!f) return;
    const step = Math.min(dt, f.left);
    f.left = Math.max(0, f.left - step);
    f.tick -= step;
    this.damageMob(m, f.dps * step, null, f.trueFire, this.firePower(m), false, f.owner || '杜牧');
    if (!alive(m)) return;
    if (f.left < 1e-8) delete m.flame;
    else if (f.tick < 1e-8) {
      f.tick += 1;
      this.spread(m);
    }
  }
  shatter(m, t) {
    if (m.shield > 0) {
      tally(this.s, t.k).damage += m.shield;
      m.shield = 0;
      this.emit('shieldBreak', { m });
      this.reducePoise(m, 24, t?.k || '碎盾');
    }
  }
  damageMob(
    m,
    raw,
    t,
    pierce = false,
    bonus = 1,
    execute = false,
    owner = '',
    periodic = false,
    shieldMult = 1
  ) {
    if (!alive(m)) return false;
    const isBoss = m.k === '将';
    const armorExperts = ['枪', '吴起', '李广', '岳飞'];
    if (t && pierce && !armorExperts.includes(t.k)) pierce = false;
    const crit = !!(!execute && raw > 0 && (t || periodic) && this.rollCrit(t));
    const baseDamage = raw * bonus;
    let amount = baseDamage;
    if (crit) amount *= this.terms.crit.mult;
    if (t) {
      if (t.poetSeal && armorExperts.includes(t.k)) pierce = true;
      if (this.terms.hold && m.d >= this.guardStart) amount *= 1.45;
      if (isBoss) amount *= t.vsBoss;
      if (t.k === '白起') amount *= 1 + furyBonus(t);
      if (t.k === '项羽') {
        amount *= 1 + 0.25 * (this.terms.life - this.s.life);
        if (t.awake && m.d >= (this.s.path.length - 1) * 0.5) amount *= 1.4;
        if (m.d >= (this.s.path.length - 1) * 0.5 || this.s.mobs.some((v) => alive(v) && v.k === '将')) {
          amount *= 1.35;
        }
      }
      if (m.mark || m.teaMist) amount *= 1 + (m.mark ? 0.15 : 0) + (m.teaMist ? teaMistBonus : 0);
    }
    let counter = false;
    if (isBoss && m.prep > 0 && bosses[m.boss]?.skill === 'howl' && m.skillShield > 0 && raw > 0) {
      // 魔威盾是独立的打断进度，计入招式倍率，忽略会心、对敌将增伤、护甲与易伤。
      m.skillShield = Math.max(0, m.skillShield - baseDamage);
      if (!m.skillShield) {
        this.interruptBoss(m);
        this.emit('bossInterrupt', { boss: m, source: t?.k || owner });
        counter = t?.k === '张角';
      }
    }
    if (pierce !== true && !m.armorBreak && !m.chaos)
      amount *= 100 / (100 + m.armor * (pierce === 0.5 ? 0.5 : 1));
    if (m.weaken || m.chaos || (this.s.court.afterglow && this.s.field === '八卦阵')) amount *= 1.4;
    if (m.wounds) amount *= 1 + 0.06 * m.wounds;
    if (m.exposed) amount *= 1.3;
    if (m.aura === 'ward') amount *= 0.7;
    if (this.poiseMob(m)) amount *= m.breakLeft > 0 ? 1.18 : 0.82;
    if (this.s.zones.some((z) => z.style === 'inkShoal' && inside(m, z, z.r))) {
      amount *= 1.2;
    }
    if (this.poiseMob(m) && m.breakLeft <= 0 && (pierce === true || m.armorBreak > 0)) {
      this.reducePoise(m, 8 * (pierce === true ? 1.25 : 1), t?.k || owner || '破甲');
    }
    // 兼容旧档中尚未结束的伏击区域。
    if (this.s.zones.some((z) => z.style === 'ambush' && inside(m, z, z.r))) amount *= 1.25;
    amount *= this.gatePower(m);
    if (shieldMult > 1 && m.shield)
      amount += Math.min(amount * (shieldMult - 1), m.shield * (1 - 1 / shieldMult));
    if (execute) amount = m.hp + m.shield;
    const killed = this.applyDamage(m, amount, t, bonus, t?.k || owner || '战法', crit, execute);
    if (counter) freeTorch(this, t, m);
    return killed;
  }
  damageByLife(m, amount, owner = '战法') {
    if (!alive(m)) return false;
    this.reducePoise(m, 18, owner);
    // 战法在持久战中逐渐衰减。名将的破敌与天罚按各自固定比例扣除。
    if (owner === '战法') amount *= (m.aura === 'ward' ? 0.7 : 1) * (1 - 0.5 * veteran(this.s.wave));
    amount *= this.gatePower(m);
    return this.applyDamage(m, amount, null, 1, owner);
  }
  applyDamage(m, amount, t = null, bonus = 1, owner = '', crit = false, execute = false) {
    if (!alive(m)) return false;
    const s = this.s,
      isBoss = m.k === '将',
      before = m.hp + m.shield,
      hadShield = m.shield > 0;
    const key = t?.k || owner || '战法',
      row = tally(s, key);
    // 先比较总耐久。带小数护盾时先加再减会让足额伤害留下极小的正生命。
    if (amount >= before) {
      m.hp = m.shield = 0;
    } else {
      const absorbed = Math.min(m.shield, amount);
      m.shield -= absorbed;
      m.hp = Math.max(0, m.hp - (amount - absorbed));
    }
    // 护盾由有到无的瞬间只报一次，含直接碎盾、伤害打穿与斩杀，供画面播放碎盾。不参与任何结算。
    if (hadShield && m.shield === 0) this.emit('shieldBreak', { m });
    // 盾和血分别按实际扣除量入账，包括斩杀的余血，不记录过量输出。
    const dealt = Math.max(0, before - (m.hp + m.shield));
    row.damage += dealt;
    if (crit) {
      row.crits++;
      this.emit('critical', { m, damage: dealt });
    } else if (t) this.emit('hit', { t, m, damage: dealt, special: bonus >= 2 });
    if (m.hp > 0) return false;
    s.kills++;
    row.kills++;
    if (t?.k === '白起') {
      const c = t.clock;
      c.fury = (c.fury || 0) + 1;
      feat(s, t, c.fury, true);
      if (c.fury <= 200 && c.fury % 10 === 0) this.emit('charge', { t, text: '杀意 ' + c.fury });
    }
    if (t?.k === '李白' && t.clock.drunk) {
      const c = t.clock;
      feat(s, t);
      c.toasts++;
      shower(this, t, m);
      if (t.awake && c.toasts % 3 === 0 && c.extra <= 1.5) {
        c.extra += 0.5;
        c.drunk += 0.5;
        this.emit('charge', { t, text: '醉剑 +0.5' });
      }
    }
    for (const z of s.zones)
      if (z.style === 'rain' && z.fallen !== undefined && inside(m, z, z.r)) {
        if (++z.fallen % 2 === 0) z.ttl += 0.6;
      }
    if (m.inspire)
      for (const a of this.towers)
        if (!a.disabled && !a.def.support && inside(m, a, 2.6)) a.clock.rapid = Math.max(a.clock.rapid, 2);
    const elite = m.elite && !isBoss ? eliteTraits[m.k] : null;
    let gain = foes[m.k].drop + (elite?.drop ?? 0) + (s.field === '官渡' && s.kills % 10 === 0 ? 2 : 0);
    if (this.terms.warProfit && !isBoss) {
      s.court.troopKills = (s.court.troopKills || 0) + 1;
      gain += Number(!!elite) + Number(s.court.troopKills % 7 === 0);
    }
    if (m.bounty && m.bountyOwner) {
      gain++;
      tally(s, '关羽').feat++;
      const ownerTower = this.towers.find((a) => a.k === '关羽' && a.key === m.bountyOwner);
      if (ownerTower) {
        ownerTower.clock.skill = Math.max(0, ownerTower.clock.skill - 1.2);
        payBounty(this, ownerTower, m);
      }
      m.bounty = 0;
      delete m.bountyOwner;
    }
    s.food += gain;
    const eliteCut = elite
      ? Math.min(s.tactic, elite.cut + (this.terms.edictCut ? this.terms.tactic.cd * 0.35 : 0))
      : 0;
    s.tactic -= eliteCut;
    const recover = isBoss && s.life < this.terms.life;
    if (isBoss) {
      s.defeated++;
      bossTribute(this, recover);
      this.disperseGuards(m);
      if (recover) {
        s.life++;
        if (this.terms.escort || this.terms.lifeDependent) this.pendingRefresh = true;
      }
      if (this.terms.cut) s.tactic = Math.max(0, s.tactic - this.terms.cut);
    }
    noteKill(s, m, key);
    this.emit('kill', { m, gain, recover, cut: !!(crit || execute), eliteCut, source: key });
    // 先记本次击破，再逐个结算殉爆。被多团火覆盖的目标只死亡一次。
    if (m.flame) {
      if (this.detonations) this.detonations.push(m);
      else {
        this.detonations = [m];
        for (const v of this.detonations) this.spread(v, true);
        this.detonations = null;
      }
    }
    return true;
  }

  attack(t, list, extra = false) {
    if (!list.length || t.disabled || t.def.support) return;
    const s = this.s,
      d = t.def,
      c = t.clock;
    if (!extra) c.wait = t.cd;
    c.strikes++;
    if (t.hero) {
      heroStrike(this, t, list);
      return;
    }
    // 同一帧里骑兵可能已将原本的先头敌军击退，弓兵始终瞄准此刻离城最近者。
    const first =
      d.style === 'execute'
        ? list.reduce((a, b) => (a.d >= b.d ? a : b))
        : (d.style === 'charge' && list.find((m) => m.k === '疾')) || list[0];
    const line = (n, r) =>
      [first, ...s.mobs.filter((m) => m !== first && alive(m) && Math.abs(m.d - first.d) < r)].slice(0, n);
    let targets = [first],
      mult = 1;
    if (d.style === 'whirl')
      targets = s.mobs.filter((m) => alive(m) && inside(first, m, c.strikes % 3 ? 1.15 : 1.6));
    if (d.style === 'pierce') targets = line(4, 2.7);
    if (d.style === 'execute' && first.hp / first.max < 0.35) mult = 2.4;
    if (d.style === 'charge') targets = line(3, 2);
    this.emit('attack', { t, targets, special: mult > 1.6 });
    for (const m of targets) {
      if (!alive(m)) continue;
      if (d.style === 'charge') {
        if (m.k === '疾') m.haste = 0;
        const push = m.slow ? controlEffects(s, m).repeatPush : 1;
        m.slow = Math.max(m.slow, this.duration(m, 1.8));
        this.displace(m, 0.24 * push, 1, t);
      }
      if (d.style === 'whirl' && c.strikes % 3 === 0) this.burn(m, 3, t.damage * 0.35, false, t);
      if (d.style === 'pierce') {
        m.armorBreak = Math.max(m.armorBreak, 2.4);
        const broken = Math.min(t.damage, m.shield * 0.5);
        if (broken) {
          m.shield -= broken;
          tally(s, t.k).damage += broken;
        }
      }
      const pierce = d.style === 'pierce' ? true : false;
      this.damageMob(m, t.damage, t, pierce, mult);
      if (c.inkDragon) this.damageMob(m, t.damage, t, true, 0.6);
      if (d.style === 'execute') m.mark = 2;
    }
  }
  castSkill(t, list, echo = false) {
    if (t.disabled || !t.hero) return;
    let allies = [];
    if (t.k === '张良' || t.k === '陆羽' || t.k === '马良') {
      if (t.awake) list = this.s.mobs.filter(alive);
      allies = supportTargets(this, t, list);
      if (!allies.length) return;
    } else if (t.k === '韩信') {
      if (!this.mineSpace(t)) return;
    } else if (!list.length && !(t.k === '杜甫' && this.s.hexes.some(Boolean))) return;
    castHeroSkill(this, t, list, allies, echo);
    if (echo) return;
    afterSkill(this, t);
    if (this.s.court.echo) t.clock.echoIn = 0.32;
  }
  addZone(z) {
    const zones = this.s.zones;
    if (zones.length >= 38)
      zones.splice(
        zones.findIndex((a) => a.style !== 'mine'),
        1
      );
    zones.push(z);
  }
  mineSpace(t) {
    const own = this.s.zones.filter((z) => z.style === 'mine' && !z.bonus && z.ownerKey === t.key).length;
    return t.coverage.length && own < 4 && this.s.zones.filter((z) => z.style === 'mine').length < 24;
  }
  layMines(t, power) {
    const s = this.s,
      added = [];
    const lanes = t.coverage.map((cell) => s.path.indexOf(cell));
    for (let i = 0; i < (t.awake ? 2 : 1) && this.mineSpace(t); i++) {
      const mines = s.zones.filter((z) => z.style === 'mine');
      const free = lanes.filter((d) => !mines.some((z) => z.lane === d));
      // 优先埋在迎面而来的敌军脚下，空场时沿道路错开，极窄弯道允许叠放。
      const lead = s.mobs.find((m) => alive(m) && inside(m, t, t.range));
      const aim = lead ? lead.d + 0.35 : lanes[Math.floor(lanes.length / 2)];
      const pool = free.length ? free : lanes;
      const lane = pool.reduce((a, b) => (Math.abs(a - aim) <= Math.abs(b - aim) ? a : b));
      const z = {
        style: 'mine',
        lane,
        ...point(s.path[lane]),
        r: 1.55,
        dps: (t.skillPower ?? t.damage) * 5 * power,
        owner: t.k,
        ownerKey: t.key,
        awake: !!t.awake,
      };
      this.addZone(z);
      added.push(z);
    }
    return added;
  }
  rain(z, t = null, targets = null) {
    const victims = targets || this.s.mobs.filter((m) => alive(m) && inside(m, z, z.r));
    for (const m of victims)
      if (alive(m)) {
        if (z.fallen !== undefined) {
          if ((m.wounds || 0) < 6) tally(this.s, '李牧').feat++;
          m.wounds = Math.min(6, (m.wounds || 0) + 1);
          m.wound = 3;
        }
        this.damageMob(m, z.dps * 0.5, t, false, 1, false, z.owner, true);
      }
  }
  explodeMine(z, consume = true, linked = false) {
    const s = this.s;
    const i = s.zones.indexOf(z);
    if (i < 0) return;
    if (consume) s.zones.splice(i, 1);
    else z.arm = 0.55;
    tally(s, '韩信').feat++;
    this.emit('mine', { z });
    const targets = s.mobs.filter((m) => alive(m) && inside(m, z, z.r));
    for (const m of targets) {
      this.damageMob(
        m,
        z.dps,
        null,
        false,
        linked || z.bonus || !consume ? bondPower(this) : 1,
        false,
        z.owner,
        true
      );
      if (!alive(m)) continue;
      m.exposed = this.duration(m, 3);
      if (z.awake) this.displace(m, 1);
    }
    if (consume) pursue(this, z, targets);
  }
  zones(dt) {
    const s = this.s;
    if (!s.zones.length) return;
    // 踩雷会移除原阵、追击会新埋一阵。只结算本帧开始时就在场的阵。
    for (const z of s.zones.slice()) {
      if (z.style === 'mine') {
        falling(z, 'arm', dt);
        if (z.arm) continue;
        if (!s.mobs.some((m) => alive(m) && Math.abs(m.d - z.lane) <= 0.55)) continue;
        this.explodeMine(z);
        continue;
      }
      if (z.style === 'inkShoal' || z.style === 'rubble') {
        z.ttl = Math.max(0, z.ttl - dt);
        continue;
      }
      z.ttl = Math.max(0, z.ttl - dt);
      z.tick = Math.max(0, z.tick - dt);
      if (z.tick < 1e-8 && z.ttl > 1e-8) {
        z.tick = 0.5;
        if (z.style === 'rain') this.rain(z);
        else if (z.style === 'fireWall') {
          for (const m of s.mobs) {
            if (!alive(m) || m.d < z.end - 0.35 || m.d > z.start + 0.35) continue;
            this.damageMob(m, z.dps * 0.5, null, false, this.firePower(m), false, z.owner, true);
            if (alive(m)) this.displace(m, 0.16);
          }
        } else
          for (const m of s.mobs)
            if (alive(m) && inside(m, z, z.r))
              this.damageMob(m, z.dps * 0.5, null, false, 1, false, z.owner, true);
      }
    }
    s.zones = s.zones.filter((z) => z.style === 'mine' || z.ttl > 1e-8);
  }
  wards() {
    const army = this.s.mobs;
    const wards = army.filter((m) => alive(m) && !m.chaos && bosses[m.boss]?.skill === 'qin');
    for (const m of army)
      if (alive(m)) {
        m.aura =
          m.k !== '将' && !m.chaos && wards.some((q) => inside(q, m, 2.6))
            ? 'ward'
            : m.haste && !m.blocked && !m.chaos
              ? 'haste'
              : '';
      }
  }
  targets(t) {
    const chase = t.k === '岳飞' && t.awake,
      poet = t.k === '李白' && t.awake && t.clock.drunk;
    const range = attackRange(t);
    const list = this.s.mobs.filter((m) => alive(m) && (inside(t, m, range) || (chase && m.k === '将')));
    if (!list.length && poet) {
      const first = this.s.mobs.find(alive);
      if (first) list.push(first);
    }
    return list;
  }
  fight(dt) {
    const s = this.s;
    for (const t of this.towers) {
      if (t.disabled || t.def.support) continue;
      const c = t.clock;
      if (t.k === '张辽') {
        c.crowd = 0;
        for (const m of s.mobs) if (alive(m) && inside(m, t, t.range)) c.crowd++;
        falling(c, 'rapidMax', dt);
      }
      if (t.k === '赵云' && c.dragon && !t.awake) {
        c.idle = (c.idle || 0) + dt;
        if (c.idle >= 2) {
          c.dragon--;
          c.idle -= 0.5;
        }
      }
      const rate = attackRate(t);
      falling(c, 'drunk', dt);
      falling(c, 'rapid', dt);
      falling(c, 'tea', dt);
      falling(c, 'inkDragon', dt);
      falling(c, 'wait', dt * rate);
      falling(c, 'skill', dt);
      const echo = c.echoIn && (c.echoIn -= dt) <= 1e-8;
      if (echo) delete c.echoIn;
      if (!echo && c.wait > 0 && (!t.hero || c.skill > 0)) continue;
      const cast = t.hero && !c.skill;
      const list = this.targets(t);
      if (cast || echo) {
        const global = t.k === '张辽' || t.k === '杜甫' || (t.awake && ['赵云', '李白'].includes(t.k));
        let scope = global ? s.mobs.filter(alive) : list;
        if (t.k === '张飞' && !list.length) {
          const radius = (t.range + 0.35) * (t.awake ? 1.5 : 1);
          scope = s.mobs.filter((m) => alive(m) && inside(m, t, radius));
        }
        this.castSkill(t, scope, !!echo);
      }
      if (!c.wait) this.attack(t, cast || echo ? this.targets(t) : list);
    }
  }
}

export { Battle };
