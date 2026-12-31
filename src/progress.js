/* 山河字谱、军功与备战。永久进度只在结算和军府操作时写入，战斗读一份开局快照。 */
import { pathFor, validPath } from './policies.js';
import { rulers } from './court.js';
import { battlefields, bonds, legacyBonds } from './camps.js';
import { names, legacyNames, bosses, glyphs, legacyGlyphs } from './units.js';
import { has } from './field.js';
import { clearedWaves } from './waves.js';
import { tally } from './war.js';

const fields = Object.keys(battlefields),
  lords = Object.keys(rulers);
const volumes = {
  heroes: names,
  bonds: bonds.map((b) => b.name),
  awake: names,
  bosses: bosses.map((b) => b.name),
};
const titles = { heroes: '名将', bonds: '羁绊', awake: '觉醒', bosses: '敌将' };
const firstMerit = { heroes: 8, bonds: 12, awake: 15, bosses: 6 };
const ranks = [40, 150, 360, 750, 1350];
const markTotal = names.length * (2 + ranks.length) + bonds.length;
const writs = [...glyphs, '影', '谋', '索'];
// 旧局仍能读出已出战的李靖和行军破袭。新局点将、字谱进度只统计当前可获得的条目。
const archiveWrits = [...legacyGlyphs, '影', '谋', '索'];
const archiveVolumes = {
  ...volumes,
  heroes: legacyNames,
  awake: legacyNames,
  bonds: legacyBonds.map((b) => b.name),
};
const activePicks = (picks) => picks.filter((k) => writs.includes(k));
const collectedCount = (book, section) => volumes[section].filter((n) => has(book[section], n)).length;
const trials = {
  haste: {
    name: '急鼓',
    unlock: 900,
    icon: 'clock',
    desc: '敌将技能冷却缩短 15%，预警时长不变。',
    bonus: 15,
  },
  rock: { name: '险道', unlock: 450, icon: 'rock', desc: '多一块无法开挖的山石。', bonus: 10 },
  frail: { name: '孤城', unlock: 1350, icon: 'guard', desc: '国君体力上限减少 1 点。', bonus: 20 },
  exile: { name: '背水', unlock: 1800, icon: 'sword', desc: '禁用虎符，最后一道防线只能靠自己。', bonus: 25 },
};
// 位序固定，与按累计军功排列的解锁次序分离，历史组合记录可跨版本读取。
const trialKeys = ['haste', 'rock', 'frail', 'exile'],
  markTime = 180,
  markWaves = 6;
const stages = [...trialKeys].sort((a, b) => trials[a].unlock - trials[b].unlock);
const trialUnlock = trials[stages[0]].unlock;
// 战场是养成路线的第一项实战投资。前两级降低门槛，后两级仍保留长期目标。
const prices = { rulers: [0, 60, 120, 210, 330], fields: [55, 30, 70, 130, 210], slots: 160 };
const count = (x) => Number.isSafeInteger(x) && x >= 0;
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const empty = () => ({ heroes: {}, bonds: {}, awake: {}, bosses: {} });
const entries = Object.entries;
const range = (n, lo, hi) => count(n) && lo <= n && n <= hi;
const level = (n) => range(n, 1, 5);
const unique = (xs, pool, limit = pool.length) =>
  Array.isArray(xs) &&
  xs.length <= limit &&
  new Set(xs).size === xs.length &&
  xs.every((x) => pool.includes(x));
const emptyRecords = () => ({ normal: 0, pure: 0, marks: {} });
function newProfile() {
  return {
    version: 1,
    merit: 0,
    earned: 0,
    book: empty(),
    history: [],
    rulers: Object.fromEntries(lords.map((id) => [id, Number(id === 'han')])),
    fields: Object.fromEntries(fields.map((id) => [id, 0])),
    slots: 1,
    plan: { pure: false, ruler: 'han', field: '', picks: [], trials: [], policies: {} },
    records: { ...emptyRecords(), waves: emptyRecords() },
  };
}
const xp = (a) => (a ? a.games * 20 + a.kills : 0);
const rank = (a) => ranks.filter((need) => xp(a) >= need).length;
function critAt(points) {
  // 开篇的少量收集就能看见成长，后半程平滑收束，满谱使可会心伤害的均值提高 43.75%。
  const x = points / markTotal,
    progress = 0.7 * Math.sqrt(x) + 0.3 * x;
  return { points, rate: (5 + 20 * progress) / 100, mult: 1.5 + 1.25 * progress };
}
function mastery(p) {
  const b = p.book;
  const seals = names.reduce((n, name) => n + rank(b.heroes[name]), 0);
  const collected = (k) => collectedCount(b, k);
  return { ...critAt(seals + collected('heroes') + collected('bonds') + collected('awake')), seals };
}
const difficulty = (ids) => ids.reduce((n, k) => n + trials[k].bonus, 100);
const mask = (ids) => trialKeys.reduce((n, id, i) => (ids.includes(id) ? n | (1 << i) : n), 0);
const recordKey = (s) => (s.run?.pure === false ? 'normal' : 'pure');
// 旧档的 normal、pure 和 marks 始终以秒为单位，不能从旧时长猜测实际破波数。
const bestWaves = (p, key) => p.records.waves?.[key] ?? 0;
function recordProgress(p, s) {
  const key = recordKey(s),
    waves = (p.records.waves ??= emptyRecords());
  waves[key] = Math.max(waves[key], clearedWaves(s));
  p.records[key] = Math.max(p.records[key], Math.floor(s.time + 1e-7));
}
function priceFor(p, kind, id) {
  if (kind === 'slots') return p.slots === 1 ? prices.slots : null;
  if (!['rulers', 'fields'].includes(kind) || !has(p[kind], id)) return null;
  const n = p[kind][id];
  if (n === 5) return null;
  return !n && kind === 'rulers' ? rulers[id].price : prices[kind][n];
}
// 只提醒首次解锁。一个标签下同价的选项共用已读状态，消费后再攒到同一价位也不重报。
const unlocks = [
  ...lords
    .filter((id) => rulers[id].price)
    .map((id) => ({ tab: 'rulers', kind: 'rulers', id, cost: rulers[id].price })),
  ...fields.map((id) => ({ tab: 'fields', kind: 'fields', id, cost: prices.fields[0] })),
  { tab: 'picks', kind: 'slots', id: '', cost: prices.slots },
].map((u) => ({ ...u, key: u.tab + '/' + u.cost }));
const unlockKeys = [...new Set(unlocks.map((u) => u.key))];
function pendingUnlocks(p, s) {
  if (s.phase === 'fight' || p.plan.pure) return [];
  return unlocks.filter(
    (u) =>
      u.cost <= p.merit &&
      !p.viewedUnlocks?.includes(u.key) &&
      (u.kind === 'slots' ? p.slots === 1 : !p[u.kind][u.id])
  );
}
function viewUnlocks(p, s, tab) {
  const seen = pendingUnlocks(p, s).filter((u) => u.tab === tab);
  if (!seen.length) return false;
  p.viewedUnlocks = [...new Set([...(p.viewedUnlocks || []), ...seen.map((u) => u.key)])];
  return true;
}
function purchase(p, kind, id) {
  const price = priceFor(p, kind, id);
  if (price === null) return '已满级';
  if (p.merit < price) return '还差 ' + (price - p.merit) + ' 军功';
  if (kind === 'slots') p.slots++;
  else p[kind][id]++;
  if (kind === 'rulers' && p.plan.policies?.[id] !== undefined) p.plan.policies[id] = pathFor(p, id);
  p.merit -= price;
  return '';
}
function equip(p, type, id) {
  const plan = p.plan;
  if (type === 'pure' && typeof id === 'boolean') {
    plan.pure = id;
    return '';
  }
  if (plan.pure) return '请先切回养成无尽';
  if (type === 'policy') {
    const [ruler, tier, side, ...extra] = String(id).split(':');
    if (!lords.includes(ruler) || !/^[2-5]$/.test(tier) || !['left', 'right'].includes(side) || extra.length)
      return '策论不存在';
    if (+tier > p.rulers[ruler]) return '请先升至' + tier + '阶';
    const path = Array.from(pathFor(p, ruler));
    path[+tier - 2] = side === 'left' ? 'L' : 'R';
    (plan.policies ??= {})[ruler] = path.join('');
    return '';
  }
  if (type === 'ruler' && lords.includes(id) && p.rulers[id]) plan.ruler = id;
  else if (type === 'field' && (id === '' || (fields.includes(id) && p.fields[id]))) plan.field = id;
  else if (type === 'picks' && writs.includes(id)) {
    if (plan.picks.includes(id)) plan.picks = plan.picks.filter((k) => k !== id);
    else if (plan.picks.length < p.slots) plan.picks.push(id);
    else return '请先点选已钦点的字撤下';
  } else if (type === 'trials' && trialKeys.includes(id)) {
    if (p.earned < trials[id].unlock)
      return '再获 ' + (trials[id].unlock - p.earned) + ' 军功开启' + trials[id].name;
    plan.trials = trialKeys.filter((k) => plan.trials.includes(k) !== (k === id));
  } else return '尚未解锁';
  return '';
}
// 线索只源自实际拿到的字和已经入谱的姓名。即使两个字都见过，也只展示一个。
function noteCards(run, cards) {
  if (!run) return;
  const seen = (run.seen ??= []);
  for (const u of cards) if (u && glyphs.includes(u.k) && !seen.includes(u.k)) seen.push(u.k);
}
function seenGlyphs(p, s) {
  const known = new Set([...(p.seen || []), ...Object.keys(p.book.heroes).join(''), ...(s?.run?.seen || [])]);
  for (const u of s?.slots || []) if (u && glyphs.includes(u.k)) known.add(u.k);
  return known;
}
function clue(name, seen) {
  if (seen.has(name[0])) return name[0] + '·□';
  if (seen.has(name[1])) return '□·' + name[1];
  return '';
}
function validProfile(p) {
  if (!obj(p) || p.version !== 1 || !obj(p.plan) || !obj(p.book) || !obj(p.records) || !obj(p.records.marks))
    return false;
  if (p.seen !== undefined && !unique(p.seen, legacyGlyphs)) return false;
  if (p.viewedUnlocks !== undefined && !unique(p.viewedUnlocks, unlockKeys)) return false;
  if (
    !count(p.merit) ||
    !count(p.earned) ||
    !range(p.slots, 1, 2) ||
    !Array.isArray(p.history) ||
    !p.history.every((n) => range(n, 1, 0xffffffff)) ||
    new Set(p.history).size !== p.history.length
  )
    return false;
  const a = p.plan,
    r = p.records;
  const recordsOk = (v) =>
    obj(v) &&
    count(v.normal) &&
    count(v.pure) &&
    obj(v.marks) &&
    entries(v.marks).every(([k, n]) => String(+k) === k && range(+k, 1, 15) && count(n));
  if (!recordsOk(r) || (r.waves !== undefined && !recordsOk(r.waves))) return false;
  let spent = p.slots === 2 ? prices.slots : 0;
  for (const [kind, allowed] of [
    ['rulers', lords],
    ['fields', fields],
  ]) {
    const table = p[kind];
    if (!obj(table) || Object.keys(table).length !== allowed.length) return false;
    for (const key of allowed) {
      const n = table[key];
      if (!range(n, 0, 5)) return false;
      if (n && kind === 'rulers') spent += rulers[key].price;
      for (let i = 0; i < n; i++) spent += prices[kind][i];
    }
  }
  if (
    p.earned - p.merit !== spent ||
    !p.rulers.han ||
    typeof a.pure !== 'boolean' ||
    !lords.includes(a.ruler) ||
    !p.rulers[a.ruler] ||
    (a.field !== '' && (!fields.includes(a.field) || !p.fields[a.field])) ||
    !unique(a.picks, archiveWrits, p.slots) ||
    !unique(a.trials, trialKeys) ||
    a.trials.some((id) => p.earned < trials[id].unlock)
  )
    return false;
  if (
    a.policies !== undefined &&
    (!obj(a.policies) ||
      !entries(a.policies).every(([id, path]) => lords.includes(id) && validPath(path, p.rulers[id])))
  )
    return false;
  const first = (n) => range(n, 1, p.history.length);
  for (const [section, allowed] of entries(archiveVolumes)) {
    const list = p.book[section];
    if (
      !obj(list) ||
      !entries(list).every(
        ([k, v]) =>
          allowed.includes(k) &&
          (section === 'heroes'
            ? obj(v) && first(v.first) && range(v.games, 1, p.history.length) && count(v.kills)
            : first(v))
      )
    )
      return false;
  }
  for (const b of legacyBonds)
    if (p.book.bonds[b.name] && (!p.book.heroes[b.a] || !p.book.heroes[b.b])) return false;
  return Object.keys(p.book.awake).every((n) => p.book.heroes[n]);
}

// 仅在战斗帧采样；预览、整备试摆、撤销和冻结中的名字都不会增加出战。
function noteFormation(game) {
  const log = game.s.run?.log;
  const s = game.s;
  for (const t of game.towers) if (!t.disabled && !s.war[t.k]) tally(s, t.k);
  if (!log) return;
  let found = false;
  for (const t of game.towers)
    if (t.hero && !t.disabled) {
      if (!has(log.heroes, t.k)) {
        log.heroes[t.k] = 0;
        found = true;
      }
      if (t.awake && !t.temporary && !log.awake[t.k]) {
        log.awake[t.k] = 1;
        found = true;
      }
    }
  for (const { bond } of game.buffs)
    if (!log.bonds[bond.name]) {
      log.bonds[bond.name] = 1;
      found = true;
    }
  if (found) game.emit('discovery', {});
}
function noteKill(s, m, name) {
  const log = s.run?.log;
  if (!log) return;
  if (name && legacyNames.includes(name)) log.heroes[name] = (log.heroes[name] || 0) + 1;
  if (m.k === '将') log.bosses[bosses[m.boss].name] = 1;
}
function firstFinds(p, log) {
  return Object.fromEntries(
    Object.keys(volumes).map((k) => [
      k,
      Object.keys(log[k]).filter((n) => volumes[k].includes(n) && !has(p.book[k], n)),
    ])
  );
}
const totalFinds = (finds) => Object.values(finds).reduce((n, a) => n + a.length, 0);
const baseLabels = { waves: '破波', boss: '击退敌将', camp: '最长连营', awake: '觉醒名将' };
const retireAt = 60,
  retireWaves = 2,
  waveMerit = 3;
const inProgress = (s) => s.phase === 'fight' || (s.phase === 'prep' && (s.wave > 1 || s.time > 0));
const canRetire = (s) => inProgress(s) && (clearedWaves(s) >= retireWaves || s.time + 1e-7 >= retireAt);
function estimate(p, s) {
  if (!s.run || (!inProgress(s) && s.phase !== 'ended')) return null;
  const { trials, log } = s.run,
    finds = firstFinds(p, log);
  const parts = {
    waves: clearedWaves(s) * waveMerit,
    boss: 4 * s.defeated,
    camp: 4 * Math.max(0, (s.peakCamp || 0) - 1),
    awake: 8 * Object.keys(log.awake).length,
  };
  const base = Object.values(parts).reduce((n, a) => n + a, 0);
  const first = entries(finds).reduce((n, [k, a]) => n + firstMerit[k] * a.length, 0);
  const percent = difficulty(trials);
  const bonus = Math.floor((base * (percent - 100)) / 100);
  return { finds, parts, first, base, bonus, percent, total: base + bonus + first };
}
// 同一地图种子的战局只可入账一次。导入旧进度、刷新战报和并行打开存档都不应叠加奖励。
function settle(p, s, retreat = false) {
  if (!s.run || (s.phase !== 'ended' && !(retreat && canRetire(s)))) return null;
  if (p.history.includes(s.seed)) return null;
  const bill = estimate(p, s),
    start = mastery(p),
    up = [],
    unlocked = [];
  const { log, trials: ids } = s.run,
    seconds = Math.floor(s.time + 1e-7);
  const number = p.history.push(s.seed);
  p.seen = [...seenGlyphs(p, s)];
  for (const [name, kills] of entries(log.heroes)) {
    const hero = (p.book.heroes[name] ??= { first: number, games: 0, kills: 0 });
    const prev = rank(hero);
    hero.games++;
    hero.kills += kills;
    if (rank(hero) > prev) up.push({ name, before: prev, now: rank(hero) });
  }
  for (const k of ['bonds', 'awake', 'bosses']) for (const name of bill.finds[k]) p.book[k][name] = number;
  const old = p.earned;
  p.merit += bill.total;
  p.earned += bill.total;
  recordProgress(p, s);
  const marks = p.records.marks,
    cleared = clearedWaves(s),
    waves = p.records.waves.marks;
  if (ids.length) {
    const key = mask(ids);
    for (const id of ids)
      if ((cleared >= markWaves || seconds >= markTime) && !hasMark(p, id)) unlocked.push(id);
    marks[key] = Math.max(marks[key] || 0, seconds);
    waves[key] = Math.max(waves[key] || 0, cleared);
  }
  const opened = stages.filter((k) => old < trials[k].unlock && p.earned >= trials[k].unlock);
  return { ...bill, start, after: mastery(p), up, unlocked, opened };
}
function hasMark(p, id) {
  const bit = mask([id]);
  const met = (marks, threshold) => entries(marks).some(([k, n]) => (+k & bit) !== 0 && n >= threshold);
  return met(p.records.marks, markTime) || met(p.records.waves?.marks || {}, markWaves);
}

export {
  volumes,
  archiveVolumes,
  archiveWrits,
  activePicks,
  collectedCount,
  titles,
  ranks,
  markTotal,
  writs,
  trials,
  trialKeys,
  stages,
  fields,
  lords,
  prices,
  firstMerit,
  markTime,
  markWaves,
  trialUnlock,
  baseLabels,
  retireAt,
  retireWaves,
  waveMerit,
  inProgress,
  canRetire,
  bestWaves,
  recordProgress,
  empty as emptyLog,
  newProfile,
  validProfile,
  unique,
  rank,
  xp,
  level,
  mastery,
  critAt,
  mask,
  hasMark,
  difficulty,
  recordKey,
  priceFor,
  pendingUnlocks,
  viewUnlocks,
  purchase,
  equip,
  noteFormation,
  noteKill,
  firstFinds,
  totalFinds,
  estimate,
  settle,
  noteCards,
  seenGlyphs,
  clue,
};
