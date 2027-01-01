import { validRoyal } from './royal.js';
/* 开局规则与战场加成。分开抽牌、出兵、会心三套随机数；纯净局沿用基础局的每一次抽取。 */
import {
  unique,
  level,
  markTotal,
  archiveWrits,
  activePicks,
  trialKeys,
  archiveVolumes,
  critAt,
  emptyLog,
  mastery,
  noteCards,
} from './progress.js';
import {
  firstBattle,
  FIELD,
  has,
  stepRandom,
  LIFE,
  PACK,
  SHADOW,
  STASH,
  TOOL,
  interior,
  mapStats,
  near,
  pick,
} from './field.js';
import { battlefields, HUB_STAR, legacyBonds } from './camps.js';
import { frontline, legacyGlyphs } from './units.js';
import { pathFor, validPath } from './policies.js';
import { startFood, talents } from './court.js';

function planFor(p, field, pure = p.plan.pure) {
  const a = p.plan,
    ruler = pure ? 'han' : a.ruler;
  return {
    pure,
    ruler,
    fixed: !pure && !!a.field,
    rank: pure ? 1 : p.rulers[ruler],
    ...(!pure && { policy: pathFor(p, ruler) }),
    fieldLevel: pure ? 1 : p.fields[field] || 1,
    picks: pure ? [] : activePicks(a.picks),
    trials: pure ? [] : [...a.trials],
    points: pure ? 0 : mastery(p).points,
  };
}
const tactics = Object.fromEntries(
  Object.entries(battlefields).map(([key, source]) => [
    key,
    Array.from({ length: 5 }, (_, i) => ({ ...source, cd: source.cd - 1.5 * i })),
  ])
);
function tacticFor(field, level, edict = false) {
  const base = tactics[field][level - 1];
  return edict ? { ...base, cd: base.cd * 0.75 } : base;
}
function termsFor(s) {
  const r = s.run,
    ids = r?.trials || [],
    lord = s.court?.ruler || 'han';
  const powers = talents(r);
  const life = LIFE + (powers.wallLife ? 2 : 0) - Number(lord === 'wei') - Number(ids.includes('frail'));
  return {
    ...powers,
    stages: stagesFor(powers),
    hubStar: powers.coupletStar2 || powers.rhyme ? 2 : HUB_STAR,
    openingFood: startFood(1) + (powers.bloodSupply ? 33 : 0),
    lifeDependent: !!(powers.bloodFury || powers.lastStand || powers.revival),
    life,
    openingLife: life - (powers.bloodSupply ? 1 : 0),
    guard: !ids.includes('exile'),
    bossRate: ids.includes('haste') ? 0.85 : 1,
    cut: lord === 'wuhou' ? 15 : 0,
    crit: r && !r.pure ? critAt(r.points) : { rate: 0, mult: 1, points: 0 },
    get tactic() {
      const base = tacticFor(s.field, r?.fieldLevel || 1, powers.edict);
      return powers.edictCut ? { ...base, cd: +(base.cd * 0.8).toFixed(2) } : base;
    },
  };
}
// 地形使用独立随机流，在战场专属地形之外加格。险道避开黄金格和开局枢纽。
function extraTerrain(s) {
  const { land, gold, edge } = mapStats(s.path);
  const rng = { v: s.seed ^ 0x62f15538 },
    random = () => stepRandom(rng, 'v');
  const free = (i) => !s.open[i] && !s.ground[i];
  if (s.run.trials.includes('rock')) {
    const center = s.field === '八卦阵' ? interior(new Set(s.path)) : [];
    const safe = land.filter(
      (i) =>
        free(i) &&
        !gold.includes(i) &&
        !center.includes(i) &&
        !near[i].some(
          (j) =>
            s.slots[j]?.stele ||
            ['camp', 'inkwell'].includes(s.ground[j]) ||
            (s.open[j] && near[j].some((k) => s.open[k]))
        )
    );
    const away = safe.filter((i) => !near[i].some((j) => s.open[j]));
    const pool = away.length ? away : safe;
    const far = pool.filter((i) => !edge.includes(i));
    const i = pick(far.length ? far : pool, random);
    if (i !== undefined) s.ground[i] = 'rock';
  }
  if (s.court.ruler === 'wu') {
    const i = pick(edge.filter(free), random);
    if (i !== undefined) s.ground[i] = random() < 0.5 ? 'focus' : 'high';
  }
}
// 只能对刚生成的空白状态执行一次。旧存档补记字谱时不重发牌、不替换国君或战场。
function embark(s, p, legacy = false) {
  if (s.run) return s;
  const pure = legacy || p.plan.pure;
  if (!pure && p.plan.field) s.field = p.plan.field;
  const config = planFor(p, s.field, pure);
  s.run = { ...config, log: emptyLog(), critRng: (s.seed ^ 0xa511e9b3) >>> 0, crits: 0 };
  noteCards(s.run, s.slots);
  if (pure) return s;
  s.court.ruler = config.ruler;
  const terms = termsFor(s);
  s.food = terms.openingFood;
  s.life = terms.openingLife;
  if (terms.edictTwin) s.court.deputy = s.field === '官渡' ? '虎牢关' : '官渡';
  if (config.ruler === 'wu' || config.trials.includes('rock')) extraTerrain(s);
  const gift = config.ruler === 'wu' ? TOOL : config.ruler === 'shu' ? SHADOW : '';
  if (gift) s.slots[STASH] = { k: gift, lv: 1, id: ++s.id };
  if (terms.cut) s.tactic = 0;
  if (
    s.seed !== firstBattle.seed &&
    (terms.skipTier || terms.machineStart || terms.highOdds || terms.heroDraw)
  ) {
    const stage = barracksStage(0, terms);
    const random = () => stepRandom(s, 'drawRng');
    for (const card of s.slots.slice(FIELD, STASH)) {
      if (!card || card.k === TOOL) continue;
      if ((terms.skipTier || terms.machineStart) && frontline.includes(card.k)) {
        if (random() < shadowChance(0, config.picks, stage)) card.k = SHADOW;
        else card.k = drawSoldier(config.picks, random, 0, stage);
      }
      if ((terms.skipTier || terms.highOdds) && card.k !== SHADOW) card.lv = drawLevel(0, random, stage);
      if (terms.heroDraw && legacyGlyphs.includes(card.k)) card.freshInk = true;
    }
  }
  return s;
}
function validRun(s) {
  const r = s.run;
  if (!r) return r === undefined && (!s.court || s.court.ruler === 'han');
  if (
    !s.court ||
    !r.log ||
    typeof r.pure !== 'boolean' ||
    r.ruler !== s.court.ruler ||
    !level(r.rank) ||
    (r.policy !== undefined && (r.pure || !validPath(r.policy, r.rank))) ||
    !level(r.fieldLevel) ||
    !unique(r.trials, trialKeys) ||
    !unique(r.picks, archiveWrits, 2) ||
    !Number.isInteger(r.points) ||
    r.points < 0 ||
    r.points > markTotal ||
    !Number.isInteger(r.critRng) ||
    r.critRng < 0 ||
    r.critRng > 0xffffffff ||
    !Number.isSafeInteger(r.crits) ||
    r.crits < 0
  )
    return false;
  if (r.seen !== undefined && !unique(r.seen, legacyGlyphs)) return false;
  if (
    r.hits !== undefined &&
    (!Number.isSafeInteger(r.hits) || r.hits < 0 || r.hits > s.draws * PACK || (!r.picks.length && r.hits))
  )
    return false;
  const terms = termsFor(s);
  const builds = terms.buildTerrain ? 3 : terms.build ? 2 : 0;
  if (
    r.built !== undefined &&
    (!builds || !Number.isInteger(r.built) || r.built < 0 || r.built > Math.min(builds, s.dug))
  )
    return false;
  if (r.fixed !== undefined && typeof r.fixed !== 'boolean') return false;
  if (
    r.pure &&
    (r.fixed ||
      r.rank !== 1 ||
      r.ruler !== 'han' ||
      r.fieldLevel !== 1 ||
      r.points ||
      r.trials.length ||
      r.picks.length ||
      r.crits)
  )
    return false;
  if (!validRoyal(s, terms)) return false;
  if (s.life > terms.life || (!terms.guard && s.court.used)) return false;
  let kills = 0;
  for (const [k, allowed] of Object.entries(archiveVolumes)) {
    const log = r.log[k];
    if (!log || typeof log !== 'object' || Array.isArray(log)) return false;
    for (const [name, v] of Object.entries(log)) {
      if (!allowed.includes(name)) return false;
      if (k === 'heroes') {
        if (!Number.isSafeInteger(v) || v < 0) return false;
        kills += v;
      } else if (v !== 1) return false;
    }
  }
  if (kills > s.kills || Object.keys(r.log.bosses).length > s.defeated) return false;
  if (legacyBonds.some((b) => r.log.bonds[b.name] && (!has(r.log.heroes, b.a) || !has(r.log.heroes, b.b))))
    return false;
  return Object.keys(r.log.awake).every((n) => has(r.log.heroes, n));
}
function planChanged(s, p) {
  const intended = planFor(p, s.field);
  if (intended.fixed && s.field !== p.plan.field) return true;
  return Object.keys(intended).some((k) =>
    k === 'fixed'
      ? !!s.run.fixed !== intended.fixed
      : JSON.stringify(intended[k]) !== JSON.stringify(s.run[k])
  );
}
const weight = 3;
const barracksStages = [
  { seal: '一阶', name: '募勇', support: 0, shadow: 0, odds: [0.94, 0.055, 0.005, 0] },
  { seal: '二阶', name: '练锐', support: 0.12, shadow: 0.01, odds: [0.7, 0.26, 0.038, 0.002] },
  { seal: '三阶', name: '精兵', support: 0.17, shadow: 0.025, odds: [0.42, 0.42, 0.14, 0.02] },
  { seal: '四阶', name: '虎贲', support: 0.17, shadow: 0.04, odds: [0.18, 0.42, 0.31, 0.09] },
  { seal: '五阶', name: '镇国', support: 0.17, shadow: 0.055, odds: [0.05, 0.28, 0.45, 0.22] },
];
// 阶位、出星和界面共用同一份权重。汉鼎必须在镇国之后，提前升阶不能越过镇国。
const sixth = { seal: '六阶', name: '汉鼎', support: 0.17, shadow: 0.055, odds: [0, 0.22, 0.46, 0.3, 0.02] };
function stagesFor(powers) {
  if (!powers.machineStart && !powers.highOdds && !powers.sixthPool) return barracksStages;
  const stages = powers.sixthPool ? [...barracksStages, sixth] : barracksStages;
  return stages.map((stage, i) => {
    const weights = stage.odds.map((v, j) => (powers.highOdds && (j === 2 || j === 3) ? 1.85 * v : v));
    const total = weights.reduce((sum, v) => sum + v, 0);
    return {
      ...stage,
      support: i === 0 && powers.machineStart ? 0.14 : stage.support,
      odds: weights.map((v) => v / total),
    };
  });
}
const barracksTier = (defeated = 0, powers = {}) =>
  Math.min(powers.sixthPool ? 5 : 4, Math.max(0, Math.floor(defeated)) + (powers.skipTier ? 1 : 0));
const barracksStage = (defeated = 0, powers = {}) =>
  (powers.stages || stagesFor(powers))[barracksTier(defeated, powers)];
function drawLevel(tier, random, stage = barracksStage(tier)) {
  let roll = random();
  for (let i = 0; i < stage.odds.length; i++) {
    roll -= stage.odds[i];
    if (roll < 0) return i + 1;
  }
  return stage.odds.length;
}
function pickLetter(pool, picks, random) {
  if (!picks?.length) return pick(pool, random);
  let total = 0;
  for (const k of pool) total += picks.includes(k) ? weight : 1;
  let roll = random() * total;
  for (const k of pool) if ((roll -= picks.includes(k) ? weight : 1) < 0) return k;
  return pool.at(-1);
}
function drawSoldier(picks, random, tier = 0, stage = barracksStage(tier)) {
  const selected = picks || [],
    pickedAdvisor = selected.includes('谋'),
    pickedRope = selected.includes('索');
  if (!pickedAdvisor && !pickedRope && !stage.support) return pick(frontline, random);
  const base = stage.support || (pickedAdvisor || pickedRope ? 0.12 : 0);
  const a = pickedAdvisor ? weight : 1,
    b = pickedRope ? weight : 1;
  // 一阶默认不出谋/索，但军府钦点仍保留明显的定向收益，兼容旧局的点将手感。
  const legacyPick = stage.support === 0 && (pickedAdvisor || pickedRope),
    support = legacyPick ? 0.085 * (a + b) : (base * (a + b)) / 2,
    denominator = 1 - (legacyPick ? 0.17 : base) + support;
  if (random() < support / denominator) return random() < a / (a + b) ? '谋' : '索';
  return pick(frontline, random);
}
function shadowChance(tier = 0, picks, stage) {
  let legacyCall = false;
  if (Array.isArray(tier)) {
    picks = tier;
    tier = 0;
    legacyCall = true;
  }
  const selected = picks?.includes('影'),
    base = (stage || barracksStage(tier)).shadow || (selected || legacyCall ? 0.013 : 0),
    boosted = selected ? base * weight : base;
  return boosted / (1 - base + boosted);
}

export {
  planFor,
  planChanged,
  tacticFor,
  barracksStages,
  barracksTier,
  barracksStage,
  termsFor,
  embark,
  validRun,
  pickLetter,
  drawLevel,
  drawSoldier,
  shadowChance,
  weight,
};
