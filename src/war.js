/* 单局战功及新存档字段。局内按兵种、武将姓名和战法归并，不改变军功与字谱规则。 */
(function (root) {
  'use strict';
  const common = typeof module !== 'undefined' && module.exports;
  const C = common ? { ...require('./field.js'), ...require('./units.js') } : root.Changban;
  const { glyphs, FIELD, near, mapStats, pick, stepRandom } = C;
  const sources = [...C.names, ...C.basics, '战法'];
  const featLabels = {
    白起: '杀意峰值',
    项羽: '撞击命中',
    赵云: '龙胆峰值',
    李广: '贯日命中',
    岳飞: '引爆破敌',
    李白: '醉剑击破',
    李信: '最长连追',
    韩信: '伏兵引爆',
    李牧: '箭创叠层',
    杜牧: '传火次数',
    岳云: '震碎盾值',
    张飞: '聚拢人次',
    张辽: '胆寒人次',
    张角: '打断蓄力',
    李靖: '溃乱人次',
    关羽: '额外获桃',
    杜甫: '诗韵授予',
    张良: '受令人次',
  };
  function tally(s, key) {
    if (!sources.includes(key)) return;
    const war = (s.war ??= {});
    return (war[key] ??= { damage: 0, kills: 0, crits: 0, casts: 0, feat: 0 });
  }
  function feat(s, t, n = 1, peak = false) {
    const a = tally(s, t.k);
    a.feat = peak ? Math.max(a.feat, n) : a.feat + n;
  }
  function ranking(s) {
    const list = Object.entries(s.war || {}).map(([name, a]) => ({ name, ...a }));
    return list.sort((a, b) => b.damage - a.damage || b.kills - a.kills || b.casts - a.casts);
  }

  // 古碑不消耗抽牌、敌军、地形随机数。不占开局连位，至少留两条可挖的成将方向。
  const steleChance = 0.4;
  function placeStele(s) {
    // 独立的种子流。首战的固定地图专注教学，不额外出现古碑。
    const rng = { v: Math.imul(s.seed ^ 0x91a22adc, 0x9e3779b1) >>> 0 },
      random = () => stepRandom(rng, 'v');
    if (s.seed === C.firstBattle.seed || random() >= steleChance) return;
    const { gold, road } = mapStats(s.path);
    const options = [];
    for (const i of gold) {
      if (s.open[i] || s.ground[i] || near[i].some((j) => s.open[j] || s.ground[j] === 'camp')) continue;
      const land = near[i].filter((j) => !road.has(j) && s.ground[j] !== 'rock');
      const before = land.filter((j) => j < i).length,
        after = land.length - before;
      const letters = [];
      if (after === 2) letters.push('李', '张', '岳', '杜');
      if (before === 2) letters.push('飞', '云', '信', '羽', '牧');
      if (before && after) letters.push('白');
      if (letters.length) options.push({ i, letters });
    }
    if (!options.length) return;
    const { i, letters } = pick(options, random);
    s.open[i] = true;
    s.slots[i] = { k: pick(letters, random), lv: 2, id: ++s.id, stele: true };
  }

  const number = (x) => Number.isFinite(x) && x >= 0 && x < 1e90;
  const count = (x) => Number.isSafeInteger(x) && x >= 0;
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const fields = (o, names) => names.every((k) => o[k] === undefined || number(o[k]));
  const clockNums = [
    'fury',
    'dragon',
    'idle',
    'prey',
    'breaks',
    'wine',
    'drunk',
    'toasts',
    'extra',
    'rapidMax',
    'refunds',
    'crowd',
    'versePower',
  ];
  const mobNums = [
    'chill',
    'wound',
    'wounds',
    'blocked',
    'dread',
    'chaos',
    'noHeal',
    'exposed',
    'inspire',
    'returnLane',
  ];
  function validCombat(s) {
    if (s.war !== undefined) {
      if (
        !obj(s.war) ||
        !Object.entries(s.war).every(
          ([k, a]) =>
            sources.includes(k) &&
            obj(a) &&
            number(a.damage) &&
            number(a.feat) &&
            count(a.crits) &&
            count(a.casts) &&
            count(a.kills) &&
            a.kills <= s.kills
        )
      )
        return false;
      if (Object.values(s.war).reduce((n, a) => n + a.kills, 0) > s.kills) return false;
    }
    if (s.trackedFrom !== undefined && (!number(s.trackedFrom) || s.trackedFrom > s.time)) return false;
    if (s.run && s.war && Object.values(s.war).reduce((n, a) => n + a.crits, 0) > s.run.crits) return false;
    let monuments = 0;
    for (const [i, u] of s.slots.entries())
      if (u && u.stele !== undefined) {
        if (
          ++monuments > 1 ||
          u.stele !== true ||
          i >= FIELD ||
          u.lv < 2 ||
          !glyphs.includes(u.k) ||
          s.ground[i] ||
          !mapStats(s.path).gold.includes(i)
        )
          return false;
      }
    if (
      !obj(s.clocks) ||
      !Object.values(s.clocks).every(
        (a) =>
          obj(a) &&
          fields(a, clockNums) &&
          ['fury', 'dragon', 'prey', 'breaks', 'wine', 'toasts', 'refunds', 'crowd'].every(
            (k) => a[k] === undefined || count(a[k])
          ) &&
          (a.extra ?? 0) <= 2 &&
          (a.drunk ?? 0) <= 5.5 &&
          (a.rapidMax ?? 0) <= 3 &&
          (!a.drunk || (number(a.toasts) && number(a.extra) && number(a.versePower))) &&
          (a.dragon ?? 0) <= 10 &&
          (a.breaks ?? 0) <= 10 &&
          (a.refunds ?? 0) <= 3 &&
          (a.wine ?? 0) <= 5 &&
          (a.verse === undefined || typeof a.verse === 'boolean')
      )
    )
      return false;
    if (
      !s.mobs.every(
        (m) =>
          m &&
          fields(m, mobNums) &&
          (m.returnLane === undefined || m.returnLane < s.path.length - 1) &&
          count(m.wounds ?? 0) &&
          (m.wounds ?? 0) <= 6 &&
          (!m.burnOwner || sources.includes(m.burnOwner)) &&
          (m.flame === undefined ||
            (obj(m.flame) &&
              ['left', 'tick', 'dps'].every((k) => number(m.flame[k])) &&
              typeof m.flame.trueFire === 'boolean' &&
              m.flame.left <= 5 &&
              m.flame.tick <= 1 + 1e-8))
      )
    )
      return false;
    return true;
  }
  function validZone(z, path) {
    if (!obj(z) || !['x', 'y', 'r', 'dps'].every((k) => number(z[k]))) return false;
    if (z.owner !== undefined && !C.names.includes(z.owner)) return false;
    if (z.style === 'mine') {
      if (z.owner !== '韩信' || !count(z.lane) || z.lane >= path.length || typeof z.awake !== 'boolean')
        return false;
      const at = C.point(path[z.lane]);
      return z.x === at.x && z.y === at.y && z.r > 0;
    }
    return (
      ['rain', 'ambush'].includes(z.style) &&
      number(z.ttl) &&
      number(z.tick) &&
      (z.awake === undefined || typeof z.awake === 'boolean') &&
      (z.fallen === undefined || count(z.fallen))
    );
  }
  const war = { tally, feat, ranking, featLabels, placeStele, steleChance, validCombat, validZone };
  if (common) module.exports = war;
  else Object.assign(root.Changban, war);
})(globalThis);
