import { onDecree } from './royal.js';
/* 只依赖当前阵位，不把临时加成累乘进存档。改变任一字、破阵与恢复都重新计算。 */
import {
  FIELD,
  COLS,
  MAX_STAR,
  point,
  near,
  row,
  pick,
  shuffle,
  mapStats,
  dist2,
  has,
  interior,
} from './field.js';
import { bonds, legacyBonds, pairHeroes } from './bonds.js';

const HUB_STAR = 3;
const CAMP_FACTOR = 1.28;
const campMultiplier = (size, ink) => CAMP_FACTOR ** (size - 1) * (ink ? 1.08 : 1);
const terrain = {
  jade: { mark: '璧', title: '灵墨台', desc: '金铲合成，兼有聚灵与墨池的增益。' },
  high: { mark: '高', title: '高台', desc: '在这里的兵将射程增加 0.65 格。武将有一字落在这里即可。' },
  focus: {
    mark: '灵',
    title: '聚灵',
    desc: '攻击速度提高 35%，技能充能速度提高 20%。八卦阵中攻击速度改为翻倍。',
  },
  rock: { mark: '山', title: '山石', desc: '无法开挖或布阵，也会挡住绊马索。' },
  chest: {
    mark: '宝',
    title: '藏宝格',
    desc: '开挖后获得当前换牌价格一半的桃子，并减少 8 秒战法冷却。此后可正常布阵。',
  },
  inkwell: {
    mark: '墨',
    title: '墨池',
    desc: '两名不同武将共用此字时，觉醒少需 1 星。达标后整支连营的攻击再提高 8%。',
  },
  camp: { mark: '营', title: '残营', desc: '一铲开营，再免费打开至多两个相邻阵位。避开山石、藏宝和道路。' },
};
const landforms = {
  fence: { title: '木栅', speed: 0.55, desc: '木栅拦路，经过时减速 45%。' },
  shoal: { title: '浅滩', speed: 0.7, desc: '连续水纹路段，敌军涉水减速 30%。范围伤害更容易覆盖这里。' },
  gate: { title: '关津', damage: 1.25, desc: '石阶隘口，经过此格的敌军受到 25% 额外伤害。' },
  slope: { title: '急坡', speed: 1.25, desc: '斜石栈道，敌军顺坡加速 25%，适合用骑兵、绊马索或伏兵截停。' },
  oil: { title: '火油段', fire: 1.2, desc: '粮道草料遇火即燃。此处的灼烧、流血与火攻伤害提高 20%。' },
};
const battlefields = {
  官渡: {
    name: '火攻',
    hint: '双段火油，宜借火攻',
    terrain: '粮道两段火油，双藏宝与残营助开局。',
    cd: 42,
    passive: '每击破 10 名敌军，再得 2 个桃子。',
    effect: '点燃整条路线，在 4 秒内烧掉普通敌人最大生命的 75%，敌将为 14%。',
  },
  八卦阵: {
    name: '定军',
    hint: '墨池易觉醒，宜连营',
    terrain: '腹地开阔，双聚灵、墨池与雾滩宜连营。',
    cd: 36,
    passive: '聚灵格上的兵将攻速翻倍。',
    effect: '解除封冻、打断所有敌将读条，并使全体敌人停步 3.5 秒。',
  },
  虎牢关: {
    name: '落石',
    hint: '雄关易伤，宜高台集火',
    terrain: '山石夹道，关前高台宜集火斩将。',
    cd: 45,
    passive: '兵将对敌将造成的伤害提高 15%。',
    effect: '击溃最靠前的 7 名普通敌人，另对场上每位敌将造成 18% 最大生命的伤害。',
  },
};
const awakenings = {
  赵云: ['常胜将军', '沿全路往返贯穿七枪。龙胆保留至本将离阵。', 'path'],
  岳云: ['双锤镇岳', '同时破甲 5 秒，震碎的护甲值也计入震爆伤害。', 'shatter'],
  岳飞: ['武穆', '跨全图追击敌将。直捣黄龙引爆破敌，每层另扣 1.2% 最大生命。', 'falcon'],
  张飞: ['万人敌', '断桥聚拢半径扩大 50%，定身结束后 3 秒内敌人无法加速或疾驰。', 'bridge'],
  张辽: ['古之召虎', '突袭增至 6 人。技能后 3 秒保持满层攻速。', 'vanguard'],
  张良: ['留侯', '号令覆盖全场。所有能攻击且有目标的受令兵将立即齐射一次，不消耗普攻进度。', 'guide'],
  张角: ['苍天已死', '天雷增至 12 弹，允许折返。单个目标最多承受 5 弹，重复命中伤害逐次衰减。', 'storm'],
  李白: ['谪仙', '醉剑剑气覆盖全图。醉剑每击破 3 敌延长 0.5 秒，最多延长 2 秒。', 'poet'],
  白起: [
    '杀神',
    '每 10 层杀意攻击 +7.5%，上限 +150%。普攻命中后，斩杀余血不超过 25% 的普通敌人和 12% 的敌将。',
    'execute',
  ],
  李广: ['飞将军', '普攻忽略一半护甲。贯日箭增强穿甲，命中首敌后折向来路，沿路再贯穿一次。', 'sun'],
  李牧: ['镇北良将', '箭阵半径从 1.8 扩至 2.4 格，阵内敌军受到的控制时长增加 35%。', 'frontier'],
  李信: ['锐士奔袭', '破袭至多连追 6 轮，击杀或打入 35% 残血即可继续追击，每多一轮伤害再加 20%。', 'pursuit'],
  李靖: ['卫公兵法', '溃乱至少覆盖半场敌军。溃乱者阵亡时，周围 2.6 格兵将加速 2 秒。', 'stratagem'],
  吴起: ['武卒破阵', '溃乱至少覆盖半场敌军。溃乱者阵亡时，周围 2.6 格兵将加速 2 秒。', 'stratagem'],
  韩信: ['兵仙', '每轮埋两阵，每个韩信独立储备 4 阵，引爆时额外击退 1 格。', 'mines'],
  杜牧: ['东风破', '传染的真火无视护甲，阵亡时的火爆伤害翻倍。', 'blaze'],
  杜甫: ['诗圣', '春雨覆盖全图，全军加速 3 秒，战场战法冷却减少 3 秒。', 'spring'],
  关羽: ['武圣', '每斩一敌多得 2 桃。斩杀敌将再得 15 桃，立即刷新过关斩将。', 'saint'],
  项羽: ['西楚霸王', '对路线后半程的敌人狂怒增伤 40%。掀飞忽略一半韧性。', 'overlord'],
  吴广: [
    '王侯将相',
    '炬火化为真火，冲过时引爆目标身上的灼烧、流血与东风，造成剩余总伤的 60% 范围爆破。重叠爆破只取最高伤害，不消耗官渡火攻。',
    'torch',
  ],
  陆羽: [
    '陆羽烹泉',
    '清茗和驱散覆盖全场。被驱散的其他武将剩余技能冷却缩短 40%，同次施法每将只生效一次。',
    'tea',
  ],
  陆游: ['北定中原', '化作双道冲击波贯穿前段。场上每位诗系名将或连营成员使技能伤害提高 18%。', 'ice'],
  马良: [
    '神笔生辉',
    '赋能全场攻击最高的两名兵将，在最前敌军脚下绘出 5 秒的水墨浅滩，过路减速 40%、易伤 20%。',
    'inkDragon',
  ],
  马超: ['锦马神威', '冲锋击退并压制 4 秒，对受控敌军追击伤害提高，命中敌将打断加速并附加胆寒。', 'charge'],
};
const awakening = (t) => awakenings[t.k];
function roadTitle(s, i) {
  const k = s.landform?.[i];
  if (k === 'gate' && s.field === '虎牢关') return '虎牢雄关';
  if (k === 'shoal' && s.field === '八卦阵') return '迷雾浅滩';
  return landforms[k]?.title || '';
}
// 每段在自己的行程区间内选址。避开入口、城门、城防印和其他节点，保留可读的间隔。
function roadSegments({ path, open }, field, edge, random) {
  const landform = Array(FIELD).fill(''),
    last = path.length - 1,
    guard = Math.ceil(last * 0.75);
  const heights = (i) => edge.filter((j) => !open[j] && dist2(point(i), point(j)) <= 5);
  const bend = (k) => path[k] - path[k - 1] !== path[k + 1] - path[k];
  function segment(type, from, to, len = 1) {
    let best = -1,
      score = -1;
    for (let k = Math.ceil(last * from); k <= Math.floor(last * to) && k + len <= last - 2; k++) {
      if ((k <= guard && guard < k + len) || path.slice(k - 2, k + len + 2).some((i) => landform[i]))
        continue;
      // 关前留足高台。水面偏好回弯，栈纹尽量顺着直道。
      let value = random() * 2;
      if (type === 'gate') value += heights(path[k]).length + (bend(k) ? 0 : 1);
      if (type === 'shoal' && bend(k + 1)) value += 1;
      if (type === 'slope' && !bend(k) && !bend(k + len - 1)) value += 3;
      if (value > score) {
        best = k;
        score = value;
      }
    }
    if (best >= 0) for (let j = 0; j < len; j++) landform[path[best + j]] = type;
    return path[best];
  }
  let gate;
  if (field === '官渡') {
    segment('oil', 0.28, 0.38, 2);
    segment('oil', 0.54, 0.65, 2);
    const extra = random();
    if (extra < 0.32) segment('shoal', 0.09, 0.18, random() < 0.5 ? 2 : 3);
    else if (extra < 0.54) gate = segment('gate', 0.11, 0.22);
    else if (extra < 0.78) segment('slope', 0.79, 0.9, random() < 0.5 ? 1 : 2);
  } else {
    gate = segment('gate', 0.54, 0.71);
    segment('shoal', 0.16, 0.38, field === '八卦阵' || random() < 0.5 ? 3 : 2);
    if (random() < 0.38) segment('slope', 0.79, 0.9, random() < 0.5 ? 1 : 2);
  }
  return { landform, gate };
}
function generate(map, random, field = map.field || pick(Object.keys(battlefields), random), legacy = false) {
  const { open, path, starts = [] } = map,
    { land, gold, edge, road } = mapStats(path);
  const ground = Array(FIELD).fill(''),
    free = (i) => i >= 0 && !open[i] && !ground[i];
  const safe = new Set(starts.slice(0, 2).flatMap((i) => near[i]));
  const center = field === '八卦阵' ? interior(road) : [];
  const { landform, gate } = legacy ? {} : roadSegments(map, field, edge, random);
  function place(type, ...pools) {
    for (const pool of pools) {
      const options = pool.filter(free);
      if (!options.length) continue;
      const i = pick(options, random);
      ground[i] = type;
      return i;
    }
  }
  if (!legacy && field === '八卦阵') {
    // 用短射程武将的攻击圆估算各个拼字方向。兼顾接敌、横竖延伸和阵心留白。
    let best = -1,
      score = -1;
    for (const i of center.filter(free)) {
      const exits = near[i].filter((j) => !road.has(j)),
        a = point(i);
      const useful = exits.filter((j) => {
        const b = point(j),
          mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return path.some((k) => dist2(mid, point(k)) <= 1.9 ** 2);
      });
      const value = useful.length * 4 + exits.length + random();
      if (value > score) {
        best = i;
        score = value;
      }
    }
    place(
      'inkwell',
      [best],
      land.filter((i) => near[i].filter((n) => !road.has(n)).length >= 3)
    );
  }
  const ordinary = edge.filter((i) => !gold.includes(i));
  // 关前高台先占位，避免被聚灵或山石挤走。第三座高台与第三块山石二选一。
  const fort = field === '虎牢关' && !legacy,
    extra = fort ? random() : 1;
  if (fort) {
    const close = edge.filter((i) => dist2(point(gate), point(i)) <= 5);
    for (let n = 0; n < (extra < 0.35 ? 3 : 2); n++) place('high', close, edge);
  } else
    place(
      'high',
      ordinary.filter((i) => near[i].some((j) => !road.has(j))),
      edge,
      land
    );
  place('focus', gold, edge, land);
  if (!legacy && field === '八卦阵') place('focus', gold, edge);
  // 不让山石封住开局字对的另一出口，也不吃掉黄金格和阵心。
  const rocks = land.filter(
    (i) =>
      !gold.includes(i) &&
      !safe.has(i) &&
      !center.includes(i) &&
      !near[i].some((n) => ground[n] === 'inkwell')
  );
  const away = rocks.filter((i) => !near[i].some((j) => open[j]));
  const rockCount = fort ? 2 + Number(extra >= 0.7) : 1;
  for (let n = 0; n < rockCount; n++)
    place(
      'rock',
      away.filter((i) => !edge.includes(i)),
      away,
      rocks
    );
  place('chest', ordinary, edge, land);
  if (!legacy && field === '官渡') {
    place('chest', ordinary, edge);
    const camps = land.filter((i) => campNeighbors({ ground, open, path }, i).length === 2);
    place(
      'camp',
      camps.filter((i) => edge.includes(i)),
      camps
    );
  }
  // v4 升级只补当时的四种陆地，已挖开的格子和在途敌军不变化。
  return legacy
    ? { ground, field: pick(Object.keys(battlefields), random), tactic: 16 }
    : { ground, landform, field, tactic: 16 };
}
function campNeighbors({ open, ground, path }, i) {
  return near[i]
    .filter((j) => !open[j] && !path.includes(j) && !['rock', 'chest', 'camp'].includes(ground[j]))
    .sort((a, b) => Number(!!ground[b]) - Number(!!ground[a]) || a - b)
    .slice(0, 2);
}
function landformAt(s, m) {
  return s.landform?.[s.path[Math.round(m.d)]] || '';
}
const isInk = (kind) => kind === 'inkwell' || kind === 'jade';
function hubThreshold(state, terms, i) {
  return Math.max(1, (terms.hubStar || HUB_STAR) - Number(isInk(state.ground?.[i])));
}
function components(towers, byCell, slots, state, terms) {
  let longest = 0;
  const seen = new Set(),
    groups = [];
  // 先按有效星级判定共享与觉醒。失联只切断连营和羁绊，不停用原来的技能。
  for (const t of towers)
    if (t.hero && !t.disabled) {
      const ends = [t.left, t.right];
      t.hubs = ends.filter(
        (i) => new Set(byCell[i].filter((u) => u.hero && !u.disabled).map((u) => u.k)).size >= 2
      );
      t.litHubs = t.hubs.filter((i) => slots[i].lv >= hubThreshold(state, terms, i));
      const natural = !!t.litHubs.length || ends.every((i) => slots[i].lv === MAX_STAR);
      t.temporary = !natural && state.court?.blessing?.key === t.key;
      if (natural || t.temporary) {
        t.awake = awakening(t);
        t.skillCd *= 0.8;
      }
    }
  for (const t of towers) {
    if (!t.hero || t.disabled || t.isolated || seen.has(t)) continue;
    const team = [t];
    seen.add(t);
    for (let q = 0; q < team.length; q++) {
      const h = team[q];
      for (const i of [h.left, h.right])
        for (const u of byCell[i]) {
          if (u.hero && !u.disabled && !u.isolated && !seen.has(u)) {
            seen.add(u);
            team.push(u);
          }
        }
    }
    const ink = team.some((t) =>
      t.litHubs.some(
        (i) =>
          isInk(state.ground?.[i]) &&
          byCell[i].some((u) => u.hero && !u.disabled && !u.isolated && u.k !== t.k)
      )
    );
    const extra = terms.chainCamp && team.length >= 3 ? Math.min(0.83, 0.5 + (team.length - 3) * 0.11) : 0;
    const mult = campMultiplier(team.length, ink) * (1 + extra);
    const campId = groups.length + 1;
    groups.push(team);
    longest = Math.max(longest, team.length);
    for (const v of team) {
      v.camp = team.length;
      v.campId = campId;
      v.inkwellBonus = ink;
      v.mult = mult;
      v.damage *= mult;
    }
  }
  return { groups, longest };
}
export const ropeSlow = (level) => Math.min(0.8, 0.55 + 0.05 * (level - 1));
export const supportEffects = { 张良: '迅攻', 杜甫: '觉醒迅攻', 陆羽: '清茗', 马良: '墨龙' };
export const supportDuration = (t) => (t.k === '杜甫' ? 3 : 4) * (t.supportPower || 1);
export const advisorAura = (level) => ({
  damage: 1.2 + 0.06 * (level - 1),
  rate: 1.15 + 0.04 * (level - 1),
});
function tethers(towers, byCell, path, ground, slots) {
  const edges = new Map(),
    road = new Set(path);
  for (const t of towers.filter((v) => v.def.style === 'rope' && !v.disabled)) {
    const start = t.left;
    for (const delta of [-COLS, COLS, -1, 1]) {
      const crossing = [];
      for (let d = 1; d <= t.range; d++) {
        const end = start + d * delta;
        if (
          end < 0 ||
          end >= FIELD ||
          (Math.abs(delta) === 1 && row(end) !== row(start)) ||
          ground[end] === 'rock'
        )
          break;
        if (road.has(end)) {
          crossing.push(path.indexOf(end));
          continue;
        }
        if (!slots[end]) continue;
        const anchor = byCell[end].find((v) => !v.hero && !v.disabled);
        if (crossing.length && anchor) {
          const key = [Math.min(start, end), Math.max(start, end)].join('.');
          const slow = ropeSlow(slots[start].lv);
          if (!edges.has(key) || edges.get(key).slow < slow) edges.set(key, { start, end, crossing, slow });
        }
        break;
      }
    }
  }
  return [...edges.values()];
}
function evaluate(towers, byCell, slots, path, state = {}, terms = {}) {
  const { ground = [], hexes = [], field } = state;
  const advisors = [];
  for (const t of towers) {
    const a = hexes[t.left]?.skill,
      b = hexes[t.right]?.skill;
    t.disabled = a === 'sima' || b === 'sima' || a === 'blaze' || b === 'blaze';
    t.isolated = a === 'riot' || b === 'riot';
    t.bonds = [];
    t.hubs = [];
    t.camp = 1;
    t.campId = 0;
    t.mult = 1;
    t.vsBoss = field === '虎牢关' ? 1.15 : 1;
    t.ground = [...new Set([ground[t.left], ground[t.right]].filter(Boolean))];
    if (t.ground.includes('jade')) t.ground.push('focus', 'inkwell');
    if ((terms.terrainLink || terms.join) && t.ground.some((k) => k === 'high' || k === 'focus')) {
      t.ground = [...new Set([...t.ground, 'high', 'focus'])];
      t.royal = terms.terrainLink ? '严丝合缝' : '榫卯';
    }
    const linked =
      terms.terrainLink &&
      t.hero &&
      [t.left, t.right].some((i) =>
        near[i].some((j) => state.open[j] && ['high', 'focus', 'jade'].includes(ground[j]))
      );
    const high = t.ground.includes('high') ? 1 : linked ? 0.5 : 0;
    const focus = t.ground.includes('focus') ? 1 : linked ? 0.5 : 0;
    if (linked) t.royal = '严丝合缝';
    t.range += 0.65 * high;
    t.cd /= 1 + (field === '八卦阵' ? 1 : 0.35) * focus;
    t.skillCd /= 1 + 0.2 * focus;
    if (t.disabled) continue;
    if (t.def.style === 'advisor') advisors.push(t);
  }
  const camps = components(towers, byCell, slots, state, terms);
  const pairs = pairHeroes(towers, camps.groups);
  const solo = terms.soloPower && towers.filter((t) => t.hero).length <= 3;
  const throne = terms.revival && state.life === terms.life && point(path.at(-1));
  if (terms.poetSeal && pairs.bondLinks.size) {
    let best = -1,
      chosen;
    for (const [from, links] of pairs.bondLinks)
      for (const to of Object.values(links)) {
        const total = slots[from.left].lv + slots[from.right].lv + slots[to.left].lv + slots[to.right].lv;
        if (total > best) {
          best = total;
          chosen = [from, to];
        }
      }
    for (const t of chosen) {
      t.poetSeal = true;
      t.royal = '词圣印';
    }
  }
  for (const t of towers) {
    if (!t.disabled && !t.def.support) {
      if (solo && t.hero) {
        t.damage *= 1.5;
        t.skillCd /= 1.5;
        t.royal ??= '独吟清绝';
      }
      if (terms.chainCamp && t.camp >= 3) t.royal = '连珠妙句';
      if (terms.bloodFury && !t.hero && state.life < terms.life) {
        const missing = terms.life - state.life;
        t.cd /= 1 + 0.24 * missing;
        t.critBonus = 0.055 * missing;
        t.royal = '孤注护驾';
      }
      if (terms.lastStand && state.life === 1) {
        t.damage *= 1.5;
        t.royal = '常山血战';
      }
      if (throne && dist2(t, throne) <= 9) {
        t.throne = true;
        t.damage *= CAMP_FACTOR;
        t.mult *= CAMP_FACTOR;
        t.royal = '汉室中兴';
      }
      if (terms.couplet && t.camp > 1) {
        t.cd /= 1.25;
        t.range += 0.4;
        t.royal = '对句';
      }
      if (terms.escort && !t.hero && state.life < terms.life) {
        t.cd /= 1 + 0.25 * (terms.life - state.life);
        t.royal = '护驾';
      }
      const levels = advisors.filter((a) => dist2(a, t) <= a.range ** 2).map((a) => slots[a.left].lv);
      t.advice = Math.max(0, ...levels);
      if (t.advice) {
        const aura = advisorAura(t.advice);
        t.damage *= aura.damage;
        t.cd /= aura.rate;
      }
    }
    t.coverage = roadCoverage(path, t, t.range);
  }
  const ropes = tethers(towers, byCell, path, ground, slots);
  if (terms.ropeNet)
    for (const rope of ropes) {
      const source = byCell[rope.start][0],
        anchor = byCell[rope.end][0];
      const star = Math.max(slots[rope.start].lv, slots[rope.end].lv);
      for (const end of [source, anchor]) {
        end.sharedStar = Math.max(end.sharedStar || 0, star);
        end.royal = '天罗地网';
      }
    }
  return { towers, byCell, ...camps, ...pairs, ropes };
}
function furyBonus(t) {
  return t.k === '白起' ? Math.min(20, Math.floor((t.clock?.fury || 0) / 10)) * (t.awake ? 0.075 : 0.06) : 0;
}
function roadCoverage(path, t, range) {
  return path.filter((i) => dist2(t, point(i)) <= range * range);
}
function attackRange(t) {
  return t.range + (t.clock?.inkDragon ? 0.5 : 0);
}
// 墨龙只扩大临时射程，韩信布阵等仍用常驻覆盖格。
function attackCoverage(t, path) {
  return t.clock?.inkDragon ? roadCoverage(path, t, attackRange(t)) : t.coverage;
}
function attackRate(t) {
  const c = t.clock;
  if (!c) return 1 + (t.starRate || 0);
  const personal =
    t.k === '赵云'
      ? 1 + 0.05 * (c.dragon || 0)
      : t.k === '张辽'
        ? 1 + (c.rapidMax ? 1 : Math.min(1, 0.12 * (c.crowd || 0)))
        : c.drunk
          ? 2
          : 1;
  return personal * (t.starRate ? 1 + t.starRate : 1) * (c.tea ? 1.3 : 1) * (c.rapid ? 1 / 0.65 : 1);
}
// 只比较同星、无加成的面板数值。出招时结算的联动由羁绊说明展示。
function bonuses(t) {
  if (t.disabled) return [];
  const b = t.base,
    items = [];
  function gain(icon, label, ratio) {
    if (ratio > 1.001) items.push({ icon, label, value: '+' + Math.round(100 * (ratio - 1)) + '%' });
  }
  if (!t.def.support) {
    gain('power', '攻击', (t.damage * (1 + furyBonus(t))) / b.damage);
    if (t.hero && !supportEffects[t.k]) gain('seal', '绝技', t.skillPower / b.skillPower);
    gain('swift', '攻速', ((b.cd / t.cd) * attackRate(t)) / (1 + (t.starRate || 0)));
    if (t.skillCd < b.skillCd)
      items.push({
        icon: 'clock',
        label: '技能冷却',
        value: '−' + Math.round(100 * (1 - t.skillCd / b.skillCd)) + '%',
      });
    gain('flag', '对敌将', t.vsBoss);
  }
  const range = attackRange(t);
  if (range > b.range)
    items.push({
      icon: 'sight',
      label: t.def.support ? '范围' : '射程',
      value: '+' + +(range - b.range).toFixed(2) + ' 格',
    });
  return items;
}

// 干扰跟随地格；实体牌的身份、位置和真实星级只由玩家操作改变。
const hexDefs = {
  blaze: { name: '火笼', seconds: 6, desc: '暂停出战与连营' },
  howl: { name: '震慑', seconds: 7, desc: '暂时压星，合星仍按原星级' },
  riot: { name: '失联', seconds: 6, desc: '连营倍率与羁绊暂失，仍可攻击' },
  sima: { name: '霜封', seconds: 4.5, desc: '暂停出战，清茗、春雨或定军可提前解除' },
};
function effectiveLevel(u, hex) {
  return hex?.skill === 'howl' ? Math.max(1, u.lv - (u.lv >= 6 ? 2 : 1)) : u.lv;
}
function isFrost(h) {
  return h?.skill === 'sima';
}
function thaw(s) {
  let changed = false;
  for (let i = 0; i < FIELD; i++)
    if (isFrost(s.hexes[i])) {
      s.hexes[i] = null;
      changed = true;
    }
  return changed;
}
function targetCells(game, skill) {
  if (!has(hexDefs, skill) || (game.terms.lastStand && game.s.life === 1)) return [];
  const s = game.s;
  const active = game.byCell.flatMap((ts, i) =>
    ts.some((t) => !t.disabled) && (skill === 'sima' || !s.slots[i]?.stele) ? [i] : []
  );
  const cells = shuffle(active, () => game.traffic());
  if (skill === 'blaze') {
    const rank = (i) => game.byCell[i].filter((t) => t.hero && !t.disabled).length * 10 + s.slots[i].lv;
    return cells.sort((a, b) => rank(b) - rank(a)).slice(0, 1);
  }
  if (skill === 'howl')
    return cells
      .filter((i) => s.slots[i].lv > 1)
      .sort((a, b) => s.slots[b].lv - s.slots[a].lv)
      .slice(0, 4);
  if (skill === 'riot')
    return cells.sort((a, b) => game.byCell[b].length - game.byCell[a].length).slice(0, 4);
  return cells.slice(0, 2);
}
function atRisk(slots, skill, targets) {
  return targets.filter(
    (i) => slots[i] && (skill === 'sima' || !slots[i].stele) && (skill !== 'howl' || slots[i].lv > 1)
  );
}
function disrupt(game, skill, targets) {
  const def = hexDefs[skill],
    s = game.s;
  if (!def || (game.terms.lastStand && s.life === 1)) return;
  const cells = atRisk(s.slots, skill, targets);
  for (const i of cells) s.hexes[i] = { skill, left: def.seconds };
  if (cells.length) game.refreshField();
}
function issueTactic(game, field, repeats) {
  const s = game.s,
    targets = s.mobs.filter((m) => m.hp > 0);
  if (field === '官渡') {
    for (const m of targets) game.burn(m, 4, (m.max * (m.k === '将' ? 0.14 : 0.75) * repeats) / 4, true);
  } else if (field === '八卦阵') {
    thaw(s);
    for (const m of targets) {
      if (m.k === '将' && m.prep && !m.alert) game.interruptBoss(m);
      m.rage = 0;
      m.stun = Math.max(game.duration(m, 3.5 * repeats), m.stun);
    }
    game.refreshField();
  } else {
    targets.sort((a, b) => b.d - a.d);
    let left = 7 * repeats;
    for (const m of targets) {
      if (m.k === '将') game.damageByLife(m, m.max * 0.18 * repeats);
      else if (left > 0) {
        left--;
        game.damageMob(m, 0, null, true, 1, true);
      }
    }
    s.mobs = s.mobs.filter((m) => m.hp > 0);
  }
  return targets;
}
function useTactic(game) {
  if (!game.canCast) return false;
  const { s, terms } = game,
    c = s.court,
    def = terms.tactic;
  if (terms.edictDouble) c.tacticCasts = (c.tacticCasts || 0) + 1;
  const echo = terms.edictDouble && c.tacticCasts % 3 === 0;
  s.tactic = def.cd;
  onDecree(game);
  const targets = issueTactic(game, s.field, echo ? 2 : 1);
  if (terms.edictTwin) {
    const field = c.deputy;
    const others = issueTactic(game, field, 1);
    game.emit('deputy', { field, targets: others, name: battlefields[field].name });
  }
  // 仅供尚未结算的旧版战局，旧敕令不会与新策叠加。
  if (game.terms.edict) {
    for (const m of targets) if (m.hp > 0) m.weaken = Math.max(m.weaken, 6);
    let ready = 0,
      orders = 0;
    if (game.terms.order)
      for (const t of game.towers)
        if (t.hero && !t.disabled) {
          if (t.clock.skill > 0) ready++;
          if (!t.clock.order) orders++;
          t.clock.skill = 0;
          t.clock.order = true;
        }
    game.emit('perk', { key: 'edict', ready, orders });
  }
  game.emit('tactic', { targets, name: def.name, field: s.field, echo, deputy: c.deputy });
  return true;
}

export {
  HUB_STAR,
  campMultiplier,
  terrain,
  landforms,
  battlefields,
  generate,
  landformAt,
  roadTitle,
  campNeighbors,
  hubThreshold,
  evaluate,
  attackRange,
  attackCoverage,
  attackRate,
  furyBonus,
  bonuses,
  hexDefs,
  effectiveLevel,
  isFrost,
  thaw,
  targetCells,
  atRisk,
  disrupt,
  useTactic,
  bonds,
  legacyBonds,
  awakening,
};
