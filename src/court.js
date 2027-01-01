import { policyFlags } from './policies.js';
/* 字镇山河 · 国君、虎符与战法提示。所有距离都沿路线计，不按直线距离判断危机。 */
import { has, dist2, FIELD, MAX_STAR } from './field.js';
import { foes, bosses, attackSlowSources, soldiers } from './units.js';
import { atRisk, landforms, landformAt } from './camps.js';

export const oldSupply = { batches: 10, price: 20, step: 4 };
const weiSupply = { batches: 4, price: 20, step: 6 };
// 五个内部键沿用旧档的购买、出战与价格记录。显示名称和能力以此处为准。
const rulers = {
  han: {
    name: '阿斗',
    title: '蜀后主',
    crest: '蜀',
    price: 0,
    style: '守城',
    icon: 'guard',
    desc: '濒危时常山卫队清敌，失去体力会得到更多桃子驰援。',
    third: ['缓兵', '靠近王城的青色路段，兵将直接伤害 +45%。受伤存活时，余敌停步 3 秒。'],
    fifth: ['护驾', '每缺 1 点体力，刀、枪、弓、骑攻速提高 25%。体力恢复时同步回落。'],
  },
  shu: {
    name: '李煜',
    title: '南唐后主',
    crest: '词',
    price: 90,
    style: '连营',
    icon: 'knot',
    desc: '开局留牌位赠一张「影」，擅长连营与双将羁绊。',
    third: ['对句', '连营武将攻速 +25%，射程 +0.4 格。断开即失效。'],
    fifth: ['叠韵', '两位不同武将共用一个 2 星字，就能一起觉醒。'],
  },
  wei: {
    name: '刘恒',
    title: '汉文帝',
    crest: '汉',
    price: 130,
    style: '征兵',
    icon: 'camp',
    desc: `基础体力 4 点，前 ${weiSupply.batches} 批换牌价格平稳，之后逐步恢复常价。`,
    third: ['轻徭', '每换 3 批，返还当批一半桃子，向下取整。'],
    fifth: ['精练', '返桃时最多两张牌额外升 1 星。优先钦点牌，跳过铲与影。'],
  },
  wu: {
    name: '朱由校',
    title: '明熹宗',
    crest: '工',
    price: 150,
    style: '营造',
    icon: 'shovel',
    desc: '开局留牌位赠一把铲，道路旁额外出现一处营造格。',
    third: ['筑台', '亲手挖开的前两块普通地变成高台。特殊地形不占次数。'],
    fifth: ['榫卯', '高台和聚灵格同时提供两种增益。同一武将的同类效果不叠加。'],
  },
  wuhou: {
    name: '武曌',
    title: '武周女皇',
    crest: '诏',
    price: 180,
    style: '战法',
    icon: 'fan',
    desc: '开战战法即满能，击退敌将会缩短当前战法冷却。',
    third: ['急诏', '战法冷却再缩短 25%。施法后场上余敌受到的兵将伤害提高 40%，持续 6 秒。'],
    fifth: ['敕令', '施法后，出战武将技能立刻就绪，下次出招免冷却。每将最多存一道令。'],
  },
};
const startFood = (level) => (level >= 4 ? 18 : level >= 3 ? 14 : level >= 2 ? 12 : 10);
function promotion(id, level) {
  const r = rulers[id];
  const supplies = (rank) => `开局桃子从 ${startFood(rank - 1)} 增至 ${startFood(rank)} 枚。`;
  return [
    null,
    [r.style, r.desc],
    ['备粮', supplies(2)],
    r.third,
    ['增援', supplies(4) + '每失去 1 点体力，驰援额外给 2 桃。'],
    r.fifth,
  ][level];
}
// 只依据这局锁定的国君与等级。纯净局和无军府的旧战局无高阶效果，改编成不会即时换能力。
function talents(run) {
  // 没有路线的在途旧局只执行当时的固定天赋。新局按本局唯一的路线还原。
  if (run?.policy !== undefined) return policyFlags(run);
  const level = run && !run.pure ? run.rank : 1,
    id = run?.ruler;
  const third = level >= 3,
    fifth = level >= 5;
  return {
    hold: third && id === 'han',
    escort: fifth && id === 'han',
    couplet: third && id === 'shu',
    rhyme: fifth && id === 'shu',
    rebate: third && id === 'wei',
    drill: fifth && id === 'wei',
    build: third && id === 'wu',
    join: fifth && id === 'wu',
    edict: third && id === 'wuhou',
    order: fifth && id === 'wuhou',
  };
}
const GUARD_TIME = 3.6;
function newCourt() {
  return { ruler: 'han', aid: 0, used: false, line: null, routed: 0 };
}
function validCourt(c, last) {
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  return (
    !!c &&
    typeof c.ruler === 'string' &&
    has(rulers, c.ruler) &&
    count(c.aid) &&
    count(c.routed) &&
    typeof c.used === 'boolean' &&
    (c.used || c.routed === 0) &&
    (c.line === null || (c.used && Number.isFinite(c.line) && c.line > 0 && c.line <= last))
  );
}
const reliefPerLife = (price, ruler = 'han', rank = 1) =>
  Math.ceil(price / (ruler === 'han' ? 3 : 4)) + (rank >= 4 ? 2 : 0);
function defend(game, dt) {
  const { s } = game,
    c = s.court,
    last = s.path.length - 1;
  // 用路程位置保存卫队前锋。高速、转角、读档或同帧多敌抵达都只触发一次。
  if (c.line !== null) c.line = Math.max(0, c.line - (last * dt) / GUARD_TIME);
  const routed = [],
    before = s.life;
  s.mobs = s.mobs.filter((m) => {
    if (m.hp <= 0) return false;
    if (c.line !== null && m.d >= c.line) {
      routed.push(m);
      return false;
    }
    if (m.d < last) return true;
    if (!s.life) return false;
    const harm = Math.min(s.life, foes[m.k].harm);
    if (c.shield) {
      c.shield = 0;
      game.emit('perk', { key: 'shieldBlock', m });
      return false;
    }
    if (harm === s.life && !c.used && game.terms.guard) {
      c.used = true;
      c.line = last;
      routed.push(m);
      if (game.terms.orphan) {
        c.guardWave = s.wave;
        const units = s.slots
          .slice(0, FIELD)
          .filter((u) => u && has(soldiers, u.k) && u.lv < MAX_STAR)
          .sort((a, b) => a.lv - b.lv || a.id - b.id)
          .slice(0, 2);
        for (const u of units) u.lv++;
        if (units.length) game.emit('perk', { key: 'orphan', units });
      }
      game.emit('guard', {});
      return false;
    }
    const aid = harm * reliefPerLife(game.price, c.ruler, s.run?.policy === undefined ? s.run?.rank : 1);
    s.life -= harm;
    s.food += aid;
    c.aid += aid;
    game.emit('leak', { m, harm, aid });
    return false;
  });
  // 先结算同帧到城的所有敌人。「缓兵」不能拦住已进城的敌军，背水也不会触发虎符。
  if (s.life && s.life < before && game.terms.hold) {
    for (const m of s.mobs) m.stun = Math.max(game.duration(m, 3), m.stun);
    if (game.terms.escort) game.refreshField();
    game.emit('perk', { key: 'hold' });
  }
  if (s.life && s.life < before && game.terms.lastStand && s.life === 1) {
    s.hexes.fill(null);
    game.emit('perk', { key: 'lastStand' });
  }
  if ((s.life && s.life < before && game.terms.lifeDependent) || (c.line === last && game.terms.orphan))
    game.refreshField();
  if (routed.length) {
    c.routed += routed.length;
    game.emit('rout', { targets: routed });
  }
  if (c.line === 0) {
    c.line = null;
    game.emit('guardEnd', { count: c.routed });
  }
}

// 最强减速全额生效，其余每 10% 减速增加 4% 行军耗时。合并后结算韧性，地形独立。
const secondarySlow = 0.4;
const unimpeded = { slow: 0, repeatPush: 1 };
function controlEffects(s, m) {
  if (m.rage) return unimpeded;
  const rope = m.ropeSlow || 0;
  const trap = s.zones.some((z) => (z.style === 'ambush' || z.style === 'rubble') && dist2(m, z) <= z.r * z.r)
    ? 0.6
    : 0;
  const mine = m.exposed ? 0.65 : 0;
  const chill = m.chill ? 0.2 : 0;
  const freeze = m.freeze ? 0.5 : 0;
  const dread = m.dread ? 0.45 : 0;
  let strongest = Math.max(rope, trap, mine, freeze, chill, dread);
  let total = rope + trap + mine + freeze + chill + dread;
  for (const { timer, strength } of attackSlowSources) {
    if (!m[timer]) continue;
    strongest = Math.max(strongest, strength);
    total += strength;
  }
  if (!strongest) return unimpeded;
  const rest = total - strongest;
  // 连续冲击按相同比例缩短击退，避免额外减速让每次击退超过敌人刚走过的距离。
  const repeatPush = 1 / (1 + secondarySlow * rest);
  const slow = rest > 0 ? 1 - (1 - strongest) * repeatPush : strongest;
  return { slow: slow * (1 - m.tenacity), repeatPush };
}

// 预估到城时间与实际行军使用同一套移速，包括绊马索、伏兵和敌将加速。
function roadSpeed(s, kind) {
  if (kind === 'shoal' && s.run?.ruler === 'wu' && s.run.policy?.[1] === 'R') return 0.4;
  return landforms[kind]?.speed || 1;
}
function marchSpeed(s, m, road = true) {
  const skill = bosses[m.boss]?.skill;
  let speed = m.speed;
  if (road) speed *= roadSpeed(s, landformAt(s, m));
  if (s.run?.ruler === 'han' && s.run.policy?.[1] === 'R' && m.d >= Math.ceil((s.path.length - 1) * 0.75))
    speed *= 0.75;
  if (s.court?.afterglow > 0 && s.field === '虎牢关') speed *= 0.65;
  if (!m.blocked && skill === 'lubu' && m.hp <= m.max * 0.5) speed *= 1.35;
  if (!m.blocked && skill === 'dongzhuo' && m.shield) speed *= 1.3;
  if (m.haste && !m.blocked && !m.chaos) speed *= m.k === '疾' ? 1.45 : 1.4;
  if (s.zones?.some((z) => z.style === 'inkShoal' && dist2(m, z) <= z.r * z.r)) speed *= 0.6;
  return speed * (1 - controlEffects(s, m).slow);
}
// 格界在两格中心的中点。只把尚未走过的水面、急坡折算为等效路程。
function remainingRoad(s, start) {
  const last = s.path.length - 1;
  let left = Math.max(0, last - start);
  if (s.landform)
    for (let k = Math.round(start); k < last; k++) {
      const speed = roadSpeed(s, s.landform[s.path[k]]);
      if (speed) left += (k + 0.5 - Math.max(start, k - 0.5)) * (1 / speed - 1);
    }
  return left;
}
function tacticHint(game, approaching = false) {
  const s = game.s;
  if (s.phase !== 'fight' || s.tactic > 0 || s.court.line !== null || !s.mobs.length) return '';
  const hold = s.field === '八卦阵',
    fire = s.field === '官渡',
    last = s.path.length - 1;
  const seconds = (fire ? 6.5 : 3.8) + (s.life <= 2 ? 1 : 0);
  for (const m of s.mobs) {
    if (m.hp <= 0) continue;
    const skill = bosses[m.boss]?.skill;
    // 定军可以直接打断。撤空预警地格后不再为一次空招催促玩家。
    if (hold && m.prep && atRisk(s.slots, skill, m.cells).length) return 'interrupt';
    const lane = Math.min(m.d, m.returnLane ?? m.d);
    if (last - lane > seconds * m.speed * 2.5 + 3.3) continue;
    const jump = skill === 'lubu' && m.prep && !m.blocked ? 3.3 : 0;
    const left = remainingRoad(s, lane + jump),
      wait = Math.max(m.stun, m.statue || 0) + m.prep;
    const speed = marchSpeed(s, m, false);
    // 加速只能持续到增益结束。避免把转瞬即逝的冲刺当作全程疾走。
    const base = m.haste && !m.blocked && !m.chaos ? speed / (m.k === '疾' ? 1.45 : 1.4) : speed;
    const fast = Math.max(0, m.haste - wait),
      sprint = Math.min(fast, left / speed);
    const eta = wait + sprint + Math.max(0, left - sprint * speed) / base;
    // 警报已经出现时，同一波敌军被短时减速也要留出点按时间。
    // 退到安全距离、被击杀或移出拆阵目标后，提示立即解除。
    if (eta <= seconds || (approaching && wait + left / m.speed <= seconds + 1.6)) return 'approach';
  }
  return '';
}

export {
  rulers,
  promotion,
  startFood,
  weiSupply,
  talents,
  newCourt,
  validCourt,
  GUARD_TIME,
  reliefPerLife,
  defend,
  marchSpeed,
  controlEffects,
  tacticHint,
};
