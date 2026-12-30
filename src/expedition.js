/* 开局规则与战场加成。分开抽牌、出兵、会心三套随机数；纯净局沿用基础局的每一次抽取。 */
(function (root) {
  'use strict';
  const common = typeof module !== 'undefined' && module.exports;
  const C = common
    ? {
        ...require('./field.js'),
        ...require('./units.js'),
        ...require('./camps.js'),
        ...require('./court.js'),
        ...require('./progress.js'),
      }
    : root.Changban;
  const { unique, level, has, markTotal, writs, trialKeys, volumes, stepRandom, battlefields, LIFE } = C;

  function planFor(p, field, pure = p.plan.pure) {
    const a = p.plan,
      ruler = pure ? 'han' : a.ruler;
    return {
      pure,
      ruler,
      fixed: !pure && !!a.field,
      rank: pure ? 1 : p.rulers[ruler],
      fieldLevel: pure ? 1 : p.fields[field] || 1,
      picks: pure ? [] : [...a.picks],
      trials: pure ? [] : [...a.trials],
      points: pure ? 0 : C.mastery(p).points,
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
    const powers = C.talents(r);
    return {
      ...powers,
      hubStar: powers.rhyme ? 2 : C.HUB_STAR,
      life: LIFE - Number(lord === 'wei') - Number(ids.includes('frail')),
      guard: !ids.includes('exile'),
      bossRate: ids.includes('haste') ? 0.85 : 1,
      cut: lord === 'wuhou' ? 15 : 0,
      crit: r && !r.pure ? C.critAt(r.points) : { rate: 0, mult: 1, points: 0 },
      get tactic() {
        return tacticFor(s.field, r?.fieldLevel || 1, powers.edict);
      },
    };
  }
  // 地形使用独立随机流，在战场专属地形之外加格。险道避开黄金格和开局枢纽。
  function extraTerrain(s) {
    const { land, gold, edge } = C.mapStats(s.path);
    const rng = { v: s.seed ^ 0x62f15538 },
      random = () => stepRandom(rng, 'v');
    const free = (i) => !s.open[i] && !s.ground[i];
    if (s.run.trials.includes('rock')) {
      const center = s.field === '八卦阵' ? C.interior(new Set(s.path)) : [];
      const safe = land.filter(
        (i) =>
          free(i) &&
          !gold.includes(i) &&
          !center.includes(i) &&
          !C.near[i].some(
            (j) =>
              s.slots[j]?.stele ||
              ['camp', 'inkwell'].includes(s.ground[j]) ||
              (s.open[j] && C.near[j].some((k) => s.open[k]))
          )
      );
      const away = safe.filter((i) => !C.near[i].some((j) => s.open[j]));
      const pool = away.length ? away : safe;
      const far = pool.filter((i) => !edge.includes(i));
      const i = C.pick(far.length ? far : pool, random);
      if (i !== undefined) s.ground[i] = 'rock';
    }
    if (s.court.ruler === 'wu') {
      const i = C.pick(edge.filter(free), random);
      if (i !== undefined) s.ground[i] = random() < 0.5 ? 'focus' : 'high';
    }
  }
  // 只能对刚生成的空白状态执行一次。旧存档补记字谱时不重发牌、不替换国君或战场。
  function embark(s, p, legacy = false) {
    if (s.run) return s;
    const pure = legacy || p.plan.pure;
    if (!pure && p.plan.field) s.field = p.plan.field;
    const config = planFor(p, s.field, pure);
    s.run = { ...config, log: C.emptyLog(), critRng: (s.seed ^ 0xa511e9b3) >>> 0, crits: 0 };
    C.noteCards(s.run, s.slots);
    if (pure) return s;
    s.court.ruler = config.ruler;
    const terms = termsFor(s);
    s.food = C.startFood(config.rank);
    s.life = terms.life;
    if (config.ruler === 'wu' || config.trials.includes('rock')) extraTerrain(s);
    const gift = config.ruler === 'wu' ? C.TOOL : config.ruler === 'shu' ? C.SHADOW : '';
    if (gift) s.slots[C.STASH] = { k: gift, lv: 1, id: ++s.id };
    if (terms.cut) s.tactic = 0;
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
      !level(r.fieldLevel) ||
      !unique(r.trials, trialKeys) ||
      !unique(r.picks, writs, 2) ||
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
    if (r.seen !== undefined && !unique(r.seen, C.glyphs)) return false;
    if (
      r.hits !== undefined &&
      (!Number.isSafeInteger(r.hits) ||
        r.hits < 0 ||
        r.hits > s.draws * C.PACK ||
        (!r.picks.length && r.hits))
    )
      return false;
    if (
      r.built !== undefined &&
      (!C.talents(r).build || !Number.isInteger(r.built) || r.built < 0 || r.built > Math.min(2, s.dug))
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
    const terms = termsFor(s);
    if (s.life > terms.life || (!terms.guard && s.court.used)) return false;
    let kills = 0;
    for (const [k, allowed] of Object.entries(volumes)) {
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
    if (C.bonds.some((b) => r.log.bonds[b.name] && (!has(r.log.heroes, b.a) || !has(r.log.heroes, b.b))))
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
  function pickLetter(pool, picks, random) {
    if (!picks?.length) return C.pick(pool, random);
    let total = 0;
    for (const k of pool) total += picks.includes(k) ? weight : 1;
    let roll = random() * total;
    for (const k of pool) if ((roll -= picks.includes(k) ? weight : 1) < 0) return k;
    return pool.at(-1);
  }
  function drawSoldier(picks, random) {
    if (!picks?.includes('谋') && !picks?.includes('索'))
      return C.pick(random() < 0.17 ? ['谋', '索'] : C.frontline, random);
    const a = picks.includes('谋') ? weight : 1,
      b = picks.includes('索') ? weight : 1;
    const support = 0.085 * (a + b);
    if (random() < support / (0.83 + support)) return random() < a / (a + b) ? '谋' : '索';
    return C.pick(C.frontline, random);
  }
  const shadowChance = (picks) =>
    picks?.includes('影') ? (0.013 * weight) / (0.987 + 0.013 * weight) : 0.013;
  const data = {
    planFor,
    planChanged,
    tacticFor,
    termsFor,
    embark,
    validRun,
    pickLetter,
    drawSoldier,
    shadowChance,
    weight,
  };
  if (common) module.exports = data;
  else Object.assign(root.Changban, data);
})(globalThis);
