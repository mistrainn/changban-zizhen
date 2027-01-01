/* 军府。编成只写入档案，当前战局的国君、会心和词条在开局时锁定。 */
import * as rules from './rules.js';

import { $, icon } from './ui.js';
const tabs = { home: '备战', book: '字谱', rulers: '国君', fields: '战场', picks: '点将', trials: '天命' };
const fieldIcon = { 官渡: 'fire', 八卦阵: 'hold', 虎牢关: 'stone' };
const seal = (rank) => (rank >= 5 ? '朱砂' : rank >= 3 ? '淡金' : '');
// 查看别的国君或预览下一阶时，使用实战开局配置的副本。
function previewTerms(p, { field = p.plan.field || '官渡', level, ruler } = {}) {
  const run = rules.planFor(p, field, false);
  if (level) run.fieldLevel = level;
  if (ruler && ruler !== run.ruler) {
    run.ruler = ruler;
    run.rank = p.rulers[ruler] || 1;
    run.policy = rules.pathFor(p, ruler);
  }
  return rules.termsFor({ run, field, court: { ruler: run.ruler } });
}
const fieldDef = (p, field, level) => previewTerms(p, { field, level }).tactic;
const tacticText = (d) => d.name + ' · 基础 ' + d.cd + ' 秒';
const sections = Object.keys(rules.volumes);
const int = (n) => String(Math.floor(n)).padStart(2, '0');
const time = (n) => int(n / 60) + ':' + int(n % 60);
const rate = (q) => +(100 * q.rate).toFixed(2) + '%';
const multi = (q) => +(100 * q.mult).toFixed(1) + '%';
const bonus = (ids) => '×' + (rules.difficulty(ids) / 100).toFixed(2);
const stars = (n) =>
  `<span class="pips" aria-label="${n} 级">${Array.from({ length: 5 }, (_, i) => '<i class="' + (i < n ? 'full' : '') + '"></i>').join('')}</span>`;
const bar = (value, total) =>
  `<span class="ink-bar"><i style="width:${Math.min(100, (value / total) * 100)}%"></i></span>`;
const crest = (k) => `<span class="crest-tile ${k}"><b>${rules.rulers[k].crest}</b></span>`;
const price = (n) => icon('medal') + ' ' + n;
const bookCount = (p) => sections.reduce((n, k) => n + rules.collectedCount(p.book, k), 0);
const bookTotal = sections.reduce((n, k) => n + rules.volumes[k].length, 0);
const gridTitle = (name, v = '') => `<div class="subhead"><h3>${name}</h3><small>${v}</small></div>`;
const findList = (items) => sections.flatMap((k) => items[k].map((s) => rules.titles[k] + ' · ' + s));
const stampText = (s) => (s.run.pure ? '纯净' : s.run.trials.length ? '天命' : '无尽');
const nextLabel = (p) =>
  p.plan.pure ? '纯净无尽' : rules.rulers[p.plan.ruler].name + ' · ' + (p.plan.field || '随机战场');
const costName = (kind, id) =>
  kind === 'rulers' ? rules.rulers[id].name : kind === 'fields' ? id : '第二个钦点位';
const rankName = ['未解锁', '一阶', '二阶', '三阶', '四阶', '五阶'];
const stamp = (word, tone = '') => `<i class="hall-stamp ${tone}" aria-hidden="true">${word}</i>`;
const fieldSeals = { '': '奇', 官渡: '火', 八卦阵: '阵', 虎牢关: '关' };
const tacticSummary = {
  官渡: '焚烧全路，持续 4 秒',
  八卦阵: '解封、打断，停敌 3.5 秒',
  虎牢关: '击溃前锋，重创敌将',
};

function startingStats(p, id) {
  const terms = previewTerms(p, { ruler: id });
  return `<span class="opening">体力 <b>${terms.openingLife}</b><i></i>开局 <b>${terms.openingFood}</b> 桃</span>`;
}

function home(p) {
  const a = p.plan,
    id = a.ruler,
    r = rules.rulers[id],
    q = rules.mastery(p);
  const tally = bookCount(p);
  const record = (mode, label) =>
    `<span><em>${label}</em> <b>${rules.bestWaves(p, mode)}</b> 波 <time>${time(p.records[mode])}</time></span>`;
  const title = `<div class="case-title"><h3>出征玉牒</h3>
    <button class="mode-switch" data-h="mode" data-id="${Number(!a.pure)}" aria-pressed="${a.pure}" aria-label="纯净无尽">
    纯净无尽<i aria-hidden="true"></i></button></div>`;
  const library = `<button class="atlas-summary" data-h="tab" data-id="book">
    <span class="atlas-total">山河字谱 <b>${tally} / ${bookTotal}</b></span>
    ${bar(tally, bookTotal)}
    <span>${a.pure ? '仍可入谱，纯净局不触发会心' : '会心率 <b>' + rate(q) + '</b>　会心伤害 <b>' + multi(q) + '</b>'}</span>
    </button>`;
  const history = `<div class="past-waves">${record('normal', '养成最佳') + record('pure', '纯净最佳')}</div>`;
  if (a.pure)
    return (
      title +
      `<div class="dispatch virgin">
    <div class="banner">${crest('han')}<span><h3>阿斗 <small>纯净无尽</small></h3><strong>随机古战场 · 独立纪录</strong></span></div>
    <p>本局不带策论、升阶、会心、点将和天命。可照常点亮字谱、结算军功。</p>
    <p>已保留养成编成，关闭纯净无尽即可恢复。</p></div>` +
      library +
      history
    );

  const row = (key, sign, label, value, sub) => `<button class="dispatch-row" data-h="tab" data-id="${key}">
    ${stamp(sign, fieldIcon[value] || key)}<span>${label}</span><b>${value}</b><small>${sub}</small></button>`;
  const field = a.field && fieldDef(p, a.field);
  const selected = rules.chosenNodes(id, rules.pathFor(p, id));
  const marks = a.trials.map((k) => rules.trials[k].name);
  return (
    title +
    `<div class="dispatch"><button class="banner" data-h="tab" data-id="rulers">
    ${crest(id)}<span><h3>${r.name}<small>${r.title} · ${rankName[p.rulers[id]]}</small></h3>
    ${startingStats(p, id)}</span></button>
    <p class="royal-notes">${selected.length ? selected.map(([name]) => '<span>' + name + '</span>').join('') : r.desc}</p>
    ${row('fields', fieldSeals[a.field], '战场', a.field || '随机', field ? tacticText(field) : '三座古战场')}
    ${row('picks', '钦', '点将', a.picks.join(' · ') || '未钦点', a.picks.length ? '权重 ×' + rules.weight : '可点 ' + p.slots + ' 字')}
    ${row('trials', marks[0]?.[0] || '命', '天命', marks.join(' · ') || (p.earned < rules.trialUnlock ? '待开启' : '未启用'), p.earned < rules.trialUnlock ? '还差 ' + (rules.trialUnlock - p.earned) + ' 军功' : '战绩 ' + bonus(a.trials))}
  </div>` +
    library +
    history
  );
}

function buyBtn(p, kind, id) {
  const cost = rules.priceFor(p, kind, id);
  if (cost === null) return '<span class="maxed">已满阶</span>';
  const label =
    kind === 'slots' || !p[kind][id]
      ? '解锁'
      : kind === 'rulers'
        ? '升至' + rankName[p.rulers[id] + 1] + '（解锁本层双策）'
        : '升阶';
  const poor = cost > p.merit;
  const showShortfall = poor && kind !== 'rulers';
  return `<button class="purchase ${poor ? 'poor' : ''}" data-h="buy" data-kind="${kind}" data-id="${id}" aria-label="${costName(kind, id)}${label}，${cost} 军功${poor ? '，还差 ' + (cost - p.merit) : ''}">
    <span>${label} ${price(cost)}</span>${showShortfall ? '<small>还差 ' + (cost - p.merit) + '</small>' : ''}</button>`;
}
function pickBtn(p, type, id) {
  const active = p.plan[type] === id;
  return `<button class="choose" data-h="equip" data-kind="${type}" data-id="${id}" aria-pressed="${active}">${active ? '已选' : type === 'field' ? '选用' : '出战'}</button>`;
}

const schools = {
  han: ['残血奋战', '满血筑城'],
  shu: ['连字成营', '双将联手'],
  wei: ['存桃生息', '抢先升营'],
  wu: ['开山筑台', '连弩设伏'],
  wuhou: ['双诏齐发', '名将回响'],
};

function rulerPage(p, { lord: id, tier, side }) {
  const rank = p.rulers[id],
    lord = rules.rulers[id],
    tree = rules.policyTrees[id],
    path = rules.pathFor(p, id);
  const [name, desc] = tree.rows[tier - 2][side];
  const selected = path[tier - 2] === (side ? 'R' : 'L');
  const lords = rules.lords
    .map((key) => {
      const inUse = p.plan.ruler === key;
      const result = rules.rulers[key].name;
      return `<button data-h="lord" data-id="${key}" aria-pressed="${key === id}" class="${inUse ? 'deployed' : ''}" aria-label="${result}，${rankName[p.rulers[key]]}${inUse ? '，出战中' : ''}">${crest(key)}<span>${result}</span></button>`;
    })
    .join('');
  const choices = tree.rows
    .map((row, i) => {
      const n = i + 2;
      const node = (j) => {
        const active = path[i] === (j ? 'R' : 'L');
        const inspected = tier === n && j === side;
        return `<button data-h="inspect" data-id="${n}" data-side="${j}" aria-pressed="${active}" aria-label="${rankName[n]}${row[j][0]}${rank < n ? '，未解锁' : active ? '，已选' : ''}" class="decision${active ? ' taken' : ''}${inspected ? ' viewed' : ''}${rank < n ? ' waiting' : ''}">
      <b>${row[j][0]}</b>${active ? stamp('行') : ''}</button>`;
      };
      return `<div class="decision-row" data-route="${path[i] || ''}">${node(0)}<span class="branch"><b>${rankName[n]}</b></span>${node(1)}</div>`;
    })
    .join('');
  const school = (i) => `<div>${tree.paths[i]}<small>${schools[id][i]}</small></div>`;
  const whenSelected = selected
    ? '<strong class="in-force">已选此策</strong>'
    : `<button class="choose" data-h="equip" data-kind="policy" data-id="${id}:${tier}:${side ? 'right' : 'left'}">免费切换</button>`;
  const action = rank >= tier ? whenSelected : `<small>${rankName[tier]}解锁</small>`;
  const next = rank + 1;
  let upgrade = '';
  if (rank && rank < 5) {
    const cost = rules.priceFor(p, 'rulers', id);
    upgrade =
      tier === next
        ? `<div class="promotion">${buyBtn(p, 'rulers', id)}
        <small>${cost > p.merit ? '还差 ' + (cost - p.merit) + ' 军功 · ' : ''}解锁后左右两策可随时免费切换</small></div>`
        : `<button class="next-tier" data-h="inspect" data-id="${next}" data-side="${tree.default?.[next - 2] === 'R' ? 1 : 0}">查看${rankName[next]}双策 ${price(cost)}</button>`;
  }
  return `<div class="policy-page">
    <div class="sovereigns" role="group" aria-label="查看国君">${lords}</div>
    <div class="policy-head">${crest(id)}<h3>${tree.core}<small>${rankName[rank]}</small></h3>
    ${startingStats(p, id)}<p>${lord.desc}</p>${rank ? pickBtn(p, 'ruler', id) : buyBtn(p, 'rulers', id)}</div>
    <div class="policy-title${rank ? ' issued' : ''}">${school(0)}<span>双策</span>${school(1)}</div>
    <div class="policy-tree">${choices}</div>
    <div class="decision-info" aria-live="polite"><h3>${name}</h3>${action}<p>${desc}</p>${upgrade}</div>
  </div>`;
}

function fieldPage(p) {
  const effect = previewTerms(p).edictCut;
  return (
    gridTitle('古战场', effect ? '已计入「急诏如律」 · 基础冷却减 20%' : '每升一阶，基础冷却减 1.5 秒') +
    `<article class="rank-row random ${!p.plan.field ? 'chosen' : ''}">
    ${stamp('奇', 'random')}<div><h3>随机战场</h3><small>保留各战场的升阶效果</small></div>
    ${pickBtn(p, 'field', '')}</article>
    <div class="rank-list">${rules.fields
      .map((id) => {
        const lv = p.fields[id],
          d = fieldDef(p, id),
          style = fieldIcon[id];
        return `<article class="rank-row ${style} ${p.plan.field === id ? 'chosen' : ''}">
      <div class="field-caption">${stamp(fieldSeals[id], style)}<b>${id}</b>${stars(lv)}</div>
      <div class="rank-actions">${lv ? pickBtn(p, 'field', id) : ''}${buyBtn(p, 'fields', id)}</div>
      <button class="battle-leaf" data-h="land" data-id="${id}" aria-label="${id} · ${tacticText(d)}。战中仍可继续缩短。查看战场详情">
        <span><b>地势</b>${d.terrain}</span><span><b>被动</b>${d.passive}</span>
        <span><b>战法</b><strong>${tacticText(d)}</strong><span>${tacticSummary[id]}</span></span>
      </button></article>`;
      })
      .join('')}</div>`
  );
}

function fieldDetails(p, id) {
  const d = fieldDef(p, id);
  return `<h3>${id}</h3><div class="mini-head">${tacticText(d)}</div>
    <p><strong>地势</strong>　${d.terrain}</p><p><strong>被动</strong>　${d.passive}</p>
    <p><strong>${d.name}</strong>　${d.effect}</p>
    <p>${previewTerms(p).edictCut ? '已计入武曌「急诏如律」的基础冷却缩减。' : ''}${p.fields[id] ? '当前' + rankName[p.fields[id]] + '，随机出战同样生效。击破、宝藏和部分武将技能还会继续缩短战中剩余冷却。' : '随机出战按一阶计算。解锁后可自选这座战场。战中仍可能继续缩短剩余冷却。'}</p>`;
}

// 按共字关系分营。先列能拼出最多名将的字，再顺着它能组成的名字向外排。
const glyphTeams = new Map(rules.glyphs.map((k) => [k, rules.names.filter((name) => name.includes(k))]));
function groupGlyphs() {
  const groups = [];
  const unplaced = new Set(
    [...glyphTeams.keys()].sort((a, b) => glyphTeams.get(b).length - glyphTeams.get(a).length)
  );
  for (const first of unplaced) {
    const group = new Set([first]);
    for (const k of group) {
      unplaced.delete(k);
      for (const name of glyphTeams.get(k)) {
        for (const glyph of name) group.add(glyph);
      }
    }
    groups.push([...group]);
  }
  return groups;
}
const writGroups = groupGlyphs();
const helpers = {
  影: '复制一张同星的将字或兵牌',
  谋: '提高周围兵将伤害与攻速',
  索: '与隔路兵牌连索，减缓敌军行进',
};

function writPage(p, preview) {
  const list = p.plan.picks;
  const focus = preview || list.at(-1);
  const matches = glyphTeams.get(focus);
  const info = matches ? '可拼　' + matches.join(' · ') : helpers[focus];
  const letter = (k) =>
    `<span class="piece ${k === '影' ? 'shadow' : 'word'}" data-lv="2"><span class="letter">${k}</span></span>`;
  const choice = (k) =>
    `<button class="${focus !== k && matches?.some((n) => n.includes(k)) ? 'partner' : ''}" data-h="equip" data-kind="picks" data-id="${k}" aria-label="${k}" aria-pressed="${list.includes(k)}">${letter(k)}${list.includes(k) ? stamp('钦') : ''}</button>`;
  const group = (title, keys, extra = '') =>
    `<div class="writ-group ${extra}"><h3>${title}</h3><div class="writ-grid">${keys.map(choice).join('')}</div></div>`;
  const stand = (i) => {
    const k = list[i];
    if (k)
      return `<button data-h="equip" data-kind="picks" data-id="${k}" aria-label="撤下${k}"><span class="stand-piece">${letter(k)}</span>撤下</button>`;
    return i < p.slots ? '<span>待钦点</span>' : buyBtn(p, 'slots', '');
  };
  return (
    gridTitle('点将台', '钦点 ' + list.length + ' / ' + p.slots + '　换牌权重 ×' + rules.weight) +
    `<div class="writ-top">${[0, 1].map((i) => '<div class="writ-slot">' + stand(i) + '</div>').join('')}</div>
    <p class="writ-note" aria-live="polite">${info ? '<b>' + focus + '</b>' + info : '点选将字查看搭配，再点一次撤下'}</p>
    ${writGroups.map((keys) => group(keys[0] + '字营', keys)).join('')}
    ${group('奇门与辅兵', Object.keys(helpers), 'rare')}
    <p class="muted-row">钦点牌更易抽到，牌角会亮起「钦」印。</p>`
  );
}

function trialPage(p) {
  const ids = p.plan.trials,
    locked = p.earned < rules.trialUnlock;
  const next = rules.stages.map((k) => rules.trials[k]).find((t) => p.earned < t.unlock);
  return (
    gridTitle('天命试炼', '累计军功 ' + p.earned) +
    `<div class="destiny">
    <div><h3>${locked ? '再获 ' + (rules.trialUnlock - p.earned) + ' 军功开启' : '战绩军功 ' + bonus(ids)}</h3>
    <p>${locked ? '花掉的军功也算入进度。' : ids.length ? '本组合最佳 ' + (p.records.waves?.marks[rules.mask(ids)] || 0) + ' 波 · ' + time(p.records.marks[rules.mask(ids)] || 0) : '可同时应多道天命，奖励相加。'}</p></div>
    <strong>${locked ? p.earned + ' / ' + rules.trialUnlock : rules.trialKeys.filter((k) => rules.hasMark(p, k)).length + ' / ' + rules.trialKeys.length + ' 印'}</strong>
    ${next ? bar(p.earned, next.unlock) : ''}</div>
    <div class="vow-list">${rules.stages
      .map((id) => {
        const t = rules.trials[id],
          waiting = p.earned < t.unlock,
          active = ids.includes(id),
          marked = rules.hasMark(p, id);
        return `<button data-h="equip" data-kind="trials" data-id="${id}" aria-pressed="${active}" ${waiting ? 'disabled' : ''}>
      ${stamp(t.name[0], marked ? 'gilded' : '')}
      <span><strong>${t.name} <em>+${t.bonus}%</em>${marked ? '<i>已获印</i>' : ''}</strong><small>${t.desc}</small>
      ${waiting ? '<small class="locked-until">累计 ' + t.unlock + ' 军功开启 · 还差 ' + (t.unlock - p.earned) + '</small>' : ''}</span>
      <b>${waiting ? '未启' : active ? '已应' : '应命'}</b></button>`;
      })
      .join('')}</div>
    <p class="muted-row">破 ${rules.markWaves} 波或坚守满 3 分钟，结算时获得所选天命的印记。字谱首获奖励不计入倍率。</p>`
  );
}

function atlas(p, section, s) {
  const q = rules.mastery(p),
    book = p.book,
    view = book[section];
  const extra = rules.inProgress(s) && !p.history.includes(s.seed) ? rules.firstFinds(p, s.run.log) : null;
  const open = (key) =>
    `<button data-h="section" data-id="${key}" aria-pressed="${section === key}">${rules.titles[key]} <small>${rules.collectedCount(book, key)}/${rules.volumes[key].length}</small></button>`;
  const seen = rules.seenGlyphs(p, s);
  const known = (n) => !!book.heroes[n] || extra?.heroes.includes(n);
  const clues = {
    heroes: '见过的字会留下半名线索。按顺序横排或竖排成将，结算后入谱。',
    bonds: '找出另一位有渊源的名将，同时出战点亮羁绊。',
    awake: '双七星或三星共享字可觉醒。李煜选「浅斟叠韵」只需二星，墨池再降一星。',
    bosses: '击破敌将才能入谱，虎贲驱退不计击破。',
  };
  function trace(n, i) {
    if (section === 'heroes') {
      const hint = rules.clue(n, seen);
      if (hint) {
        const styles = {
          spear: '贯穿',
          smash: '重击',
          hunt: '猎将',
          roar: '震慑',
          charge: '冲阵',
          net: '牵制',
          arc: '弹射',
          sweep: '横扫',
          arrow: '远射',
          pierce: '破甲',
        };
        return [hint, '擅长' + styles[rules.heroes[n].style]];
      }
    }
    if (section === 'bonds') {
      const b = rules.bonds[i],
        one = [b.a, b.b].find(known);
      if (one) return [one, '寻一位故人'];
    }
    if (section === 'awake' && known(n)) return [n, '待觉醒'];
  }
  function entry(n, i) {
    const lit = !!view[n],
      pending = extra?.[section].includes(n);
    if (!lit && !pending) {
      const hint = trace(n, i);
      if (hint) return `<div class="unlit trace"><strong>${hint[0]}</strong><small>${hint[1]}</small></div>`;
      return `<div class="unlit" aria-label="未发现"><i aria-hidden="true"></i><small aria-hidden="true">${int(i + 1)}</small></div>`;
    }
    let note = '';
    if (section === 'heroes' && lit) {
      const hero = view[n];
      const lv = rules.rank(hero),
        ink = seal(lv);
      note =
        (ink ? `<i class="seal-sign ${lv === 5 ? 'red' : ''}" aria-label="${ink}印">印</i>` : '') +
        stars(lv) +
        `<small>${hero.games} 战 · ${hero.kills} 破</small>`;
    } else if (section === 'bonds') {
      const b = rules.bonds.find((v) => v.name === n);
      note = '<small>' + b.a + ' · ' + b.b + '</small>';
    } else if (section === 'awake') {
      note = '<small>' + rules.awakening({ k: n, def: rules.heroes[n] })[0] + '</small>';
    } else if (section === 'bosses')
      note = '<small>' + rules.bosses.find((b) => b.name === n).tag + '</small>';
    return `<button class="entry ${section}" data-h="entry" data-id="${n}">
      <strong>${n}</strong>${note}${pending ? '<small class="new-find">待结算</small>' : ''}</button>`;
  }
  return `<div class="mastery"><div><h3>山河字谱</h3><small>印绶 ${q.seals} / ${rules.names.length * rules.ranks.length}</small></div>
    <span><b>${rate(q)}</b>会心率</span><span><b>${multi(q)}</b>会心伤害</span>
    <button data-h="explain" aria-label="会心和印绶规则">详</button>
    ${bar(q.points, rules.markTotal)}</div>
    <div class="volumes">${sections.map(open).join('')}</div>
    <p class="clue">${p.plan.pure ? '会心仅在养成局生效。' : ''}${clues[section]}</p>
    <div class="pages ${section}">${rules.volumes[section]
      .map((n, i) => ({ n, i, order: view[n] ? 0 : extra?.[section].includes(n) ? 1 : trace(n, i) ? 2 : 3 }))
      .sort((a, b) => a.order - b.order)
      .map(({ n, i }) => entry(n, i))
      .join('')}</div>`;
}
function entryDetails(p, k, n, s) {
  const item = p.book[k][n],
    no = k === 'heroes' ? item?.first : item;
  const first = no ? '第 ' + no + ' 局首次收录' : '本局初见 · 结算后入谱';
  let body = '';
  if (k === 'heroes') {
    const h = item || { games: 0, kills: 0 },
      lv = rules.rank(h),
      value = rules.xp(h),
      next = rules.ranks[lv],
      known = rules.heroes[n];
    body = `<div class="insignia">印绶 ${lv} 阶　${stars(lv)}${bar(value, next || value || 1)}
      <small>${h.games} 局出战　${h.kills} 次击破　${next ? value + ' / ' + next + ' 熟练' : '满阶'}</small></div>
      <p><strong>${known.role}</strong></p>
      <p><strong>${known.skillName}</strong>　${known.desc}</p>
      <p>想让普攻更快更强，优先升「${n[0]}」。想更快使出「${known.skillName}」，优先升「${n[1]}」。双字齐星，冷却再缩短。</p>
      <p>每局出战得 20 熟练，每次击破再加 1 点。同名武将合并计算。</p>
      <p class="seal-guide"><b>${seal(lv) ? '已佩' + seal(lv) + '印' : '印绶牌面'}</b>　三阶亮淡金印，五阶换朱砂印。只改变成将后的字环和牌角。</p>`;
    if (rules.inProgress(s) && !p.history.includes(s.seed) && rules.has(s.run.log.heroes, n))
      body += '<p>本局已击破 ' + s.run.log.heroes[n] + ' 人，尚未结算。</p>';
  } else if (k === 'bonds') {
    const b = rules.bonds.find((v) => v.name === n);
    body = `<div class="duo">${b.a} ${stamp('合')} ${b.b}</div><p>${b.desc}。</p>`;
    const shared = [...b.a].find((glyph) => b.b.includes(glyph));
    if (shared) body += `<p class="small">共用「${shared}」字，三格就能摆出这对连营。</p>`;
  } else if (k === 'awake') {
    const [title, text] = rules.awakening({ k: n, def: rules.heroes[n] });
    body = `<p><strong>${title}</strong>　${text}</p><p>觉醒时技能冷却额外缩短 20%。</p>`;
  } else {
    const d = rules.bosses.find((v) => v.name === n);
    body = `<p><strong>${d.tag}</strong>　${d.desc}</p><p>基础冷却 ${d.cd} 秒　预警 ${d.wind} 秒</p>`;
  }
  return `<h3>${n}</h3><div class="mini-head">${first}</div>${body}`;
}
function handbook(p) {
  const q = rules.mastery(p);
  return `<h3>全军会心</h3><div class="mini-head">当前 ${q.points} / ${rules.markTotal} 点</div>
    <p>首次点亮名将、羁绊、觉醒各得 1 点，每升一阶印绶再得 1 点。敌将首胜只奖励军功。</p>
    <p>前期成长更快，下一局生效。集齐并满阶后，会心率从 5% 升至 ${rate(rules.critAt(rules.markTotal))}，伤害从 150% 升至 ${multi(rules.critAt(rules.markTotal))}。</p>
    <p>兵将普攻、技能均可会心。灼烧与流血在施加时判定。战法、按生命比例扣血和斩杀不触发。</p>
    <p>出战一局得 20 熟练，每击破一人再得 1 点。五阶印绶依次需要 ${rules.ranks.join('、')} 熟练。</p>`;
}

function ledger(p, s) {
  let live = '';
  if (rules.inProgress(s) && !p.history.includes(s.seed)) {
    const bill = rules.estimate(p, s);
    const wait = Math.max(0, Math.ceil(rules.retireAt - s.time));
    const parts = Object.entries(bill.parts)
      .map(([k, n]) => `<span>${rules.baseLabels[k]} <b>+${n}</b></span>`)
      .join('');
    live = `<div class="in-flight"><strong>本局预计 +${bill.total}</strong><span>已破 ${rules.clearedWaves(s)} 波 · ${time(s.time)}</span></div>
      <div class="credits">${parts}<span>天命 <b>+${bill.bonus}</b></span><span>字谱首获 <b>+${bill.first}</b></span></div>
      <p>${rules.canRetire(s) ? '现在收兵可结算军功。' : '再破 ' + (rules.retireWaves - rules.clearedWaves(s)) + ' 波或再守 ' + wait + ' 秒可收兵结算。'}失守时自动结算。</p>`;
  }
  return `<h3>军功簿</h3><div class="ledger">
    <span><strong>${p.earned}</strong>累计</span><span><strong>${p.earned - p.merit}</strong>已用</span>
    <span><strong>${p.merit}</strong>结余</span></div>${live}
    <p><strong>${nextGoal(p)}</strong></p>
    <p>每破一波得 ${rules.waveMerit} 军功，击退敌将每位 4。最长连营从第 2 将起每位 4，觉醒每位 8，同名只算一次。</p>
    <p>首获名将 +8、羁绊 +12、觉醒 +15、敌将 +6。天命倍率只提高战绩奖励。</p>`;
}
function nextPurchase(p, kind, id, side) {
  const cost = rules.priceFor(p, kind, id),
    lv = kind === 'slots' ? 0 : p[kind][id],
    name = costName(kind, id);
  let effect;
  if (kind === 'slots') effect = '可同时钦点两个不同的字，互不叠加。';
  else if (!lv) effect = kind === 'fields' ? '可自选此战场，路线和地格仍然随机。' : rules.rulers[id].desc;
  else if (kind === 'rulers') {
    const nodes = rules.policyTrees[id].rows[lv - 1];
    effect =
      nodes.map(([label, text]) => '<strong>' + label + '</strong>　' + text).join('</p><p>') +
      '</p><p>同时解锁本层双策。先启用「' +
      nodes[side][0] +
      '」，之后可随时免费切换。';
  } else
    effect =
      rules.battlefields[id].name +
      '基础冷却从 ' +
      fieldDef(p, id, lv).cd +
      ' 秒缩短至 ' +
      fieldDef(p, id, lv + 1).cd +
      ' 秒。';
  const verb = lv ? name + ' · 升至' + rankName[lv + 1] : '解锁' + name,
    poor = cost > p.merit;
  return `<h3>${verb}</h3><p>${effect}</p>
    <div class="payline">${icon('medal')} ${cost} 军功　${poor ? '还差 ' + (cost - p.merit) : '购买后剩余 ' + (p.merit - cost)}</div>
    ${poor ? '<p>每破一波得 ' + rules.waveMerit + ' 军功。击退敌将、连营、觉醒和字谱首获另有奖励。</p>' : !lv && kind !== 'slots' ? '<p class="will-equip">解锁后会自动选用，可在军府更换。</p>' : ''}`;
}
function nextGoal(p) {
  const candidates = [];
  for (const [k, list] of [
    ['rulers', rules.lords],
    ['fields', rules.fields],
    ['slots', ['']],
  ]) {
    for (const id of list) {
      const cost = rules.priceFor(p, k, id);
      if (cost === null) continue;
      const lv = k === 'slots' ? 0 : p[k][id];
      candidates.push({
        cost,
        label: lv ? costName(k, id) + '升至' + rankName[lv + 1] : '解锁' + costName(k, id),
        lv,
      });
    }
  }
  const now = candidates.filter((c) => c.cost <= p.merit).sort((a, b) => a.lv - b.lv || a.cost - b.cost)[0];
  if (now) return '可' + now.label + ' · ' + now.cost + ' 军功';
  const nearest = candidates.sort((a, b) => a.cost - b.cost)[0];
  if (nearest) return '再得 ' + (nearest.cost - p.merit) + ' 军功可' + nearest.label;
  return '国君与战场均已满阶';
}
function recap(bill, p, s) {
  if (!bill) return '<p class="small">这场战局已结算，不重复发放军功。</p>';
  const finds = findList(bill.finds);
  const gifts = bill.up.map(
    (u) => u.name + ' ' + u.now + ' 阶' + (seal(u.now) !== seal(u.before) ? ' · ' + seal(u.now) + '印' : '')
  );
  const marks = bill.unlocked.map((k) => rules.trials[k].name);
  const tags = (list) => list.map((value) => '<span>' + value + '</span>').join(' ');
  const rows = Object.entries(bill.parts)
    .map(([k, v]) => `<span>${rules.baseLabels[k]} <b>+${v}</b></span>`)
    .join('');
  return `<div class="pay-report">
      <div><strong>${icon('medal')} 军功 +${bill.total}</strong><span>结余 ${p.merit}</span></div>
      </div><div class="credits">${rows}</div>
      <div class="extras">字谱首获 +${bill.first}　${s.run.trials.length ? '天命 ' + bonus(s.run.trials) + ' · +' + bill.bonus : s.run.pure ? '纯净无尽 · 独立纪录' : '会心 ' + s.run.crits + ' 次'}</div>
      ${s.run.picks.length ? `<p class="prize"><b>钦点</b> ${s.run.picks.join('、')} · 换牌命中 ${s.run.hits || 0} 张</p>` : ''}
      ${finds.length ? '<p class="prize"><b>初见</b> ' + tags(finds) + '</p>' : ''}
      ${gifts.length ? '<p class="prize"><b>印绶</b> ' + tags(gifts) + '</p>' : ''}
      ${bill.after.points > bill.start.points ? `<p class="prize"><b>下局</b> 会心 ${rate(bill.start)} → ${rate(bill.after)}　伤害 ${multi(bill.after)}</p>` : ''}
      ${marks.length ? '<p class="prize"><b>获印</b> ' + marks.join(' · ') + '</p>' : ''}
      ${bill.opened.length ? '<p class="prize"><b>天命已开启</b> ' + bill.opened.map((k) => rules.trials[k].name).join(' · ') + '</p>' : ''}`;
}

class Hall {
  constructor(api) {
    this.api = api;
  }
  open(tab = 'home', section = 'heroes') {
    this.inspectLord(this.api.profile().plan.ruler);
    this.tab = tab;
    this.section = section;
    this.writPreview = null;
    this.dialog = null;
    this.message = '';
    this.draw(true);
  }
  inspectLord(id) {
    const p = this.api.profile(),
      rank = p.rulers[id];
    const tier = Math.min(5, Math.max(2, rank + 1));
    const route = rules.pathFor(p, id)[tier - 2] || rules.policyTrees[id].default?.[tier - 2] || 'L';
    this.view = { lord: id, tier, side: Number(route === 'R') };
  }
  draw(top = false) {
    const sheet = $('sheet'),
      p = this.api.profile(),
      s = this.api.state(),
      tab = this.tab;
    const pos = top ? 0 : $('hallBody')?.scrollTop || 0;
    const views = {
      home,
      book: () => atlas(p, this.section, s),
      rulers: () => rulerPage(p, this.view),
      fields: fieldPage,
      picks: () => writPage(p, this.writPreview),
      trials: trialPage,
    };
    const pure = p.plan.pure && !['home', 'book'].includes(tab);
    const hints = rules.pendingUnlocks(p, s);
    const tabsWithUnlock = new Set(hints.map((item) => item.tab));
    const finds =
      rules.inProgress(s) && !p.history.includes(s.seed)
        ? rules.totalFinds(rules.firstFinds(p, s.run.log))
        : 0;
    const tip = this.api.tour(tab),
      f = tip || this.api.footer();
    sheet.className = 'hall-sheet';
    sheet.innerHTML = `<div class="hall-head"><h2 id="dlgTitle">军府</h2>
      <button class="wallet" data-h="ledger" aria-label="军功簿，可用军功 ${p.merit}">${icon('medal')} 军功 <b>${p.merit}</b></button>
      <button class="exit-hall" data-do="back" aria-label="关闭军府"><span aria-hidden="true">×</span></button></div>
      <div class="hall-tabs" role="group" aria-label="军府">
        ${Object.entries(tabs)
          .map(([k, label]) => {
            const unlock = k !== tab && tabsWithUnlock.has(k),
              discovery = k === 'book' && finds > 0;
            const hint = unlock ? '，可解锁新内容' : discovery ? '，' + finds + ' 项待结算' : '';
            return `<button data-h="tab" data-id="${k}" class="${unlock ? 'has-unlock' : discovery ? 'pending-find' : ''}"
            aria-pressed="${tab === k}" aria-label="${label + hint}">${label}</button>`;
          })
          .join('')}
      </div>
      <div id="hallBody" class="hall-scroll" data-page="${tab}">
        ${pure ? '<div class="pure-lock">纯净局不使用养成效果<button data-h="mode" data-id="0">切回养成</button></div>' : ''}
        <div class="hall-view" ${pure ? 'inert' : ''}>${views[tab](p)}</div>
      </div>
      <div class="hall-foot${tip ? ' learning' : ''}">
        <span role="status" class="${this.message ? 'active' : ''}">${tip ? `<b>${tip.step}</b> ` : ''}${this.message || f.tip}</span>
        <button class="btn green" ${tip?.next ? `data-h="advance" data-id="${tip.next}"` : 'data-h="apply"'}>${f.label}</button>
      </div>`;
    // 首次进入仍给具体解锁按钮留定位标记，离开后不再重复提示这批价位。
    if (tabsWithUnlock.has(tab)) {
      for (const b of sheet.querySelectorAll('.purchase, [data-h=lord]')) {
        if (!hints.some((u) => u.kind === (b.dataset.kind || 'rulers') && u.id === b.dataset.id)) continue;
        b.classList.add('has-unlock');
        b.setAttribute('aria-label', b.getAttribute('aria-label') + '，当前可解锁');
      }
      if (rules.viewUnlocks(p, s, tab)) this.api.viewed();
    }
    $('hallBody').scrollTop = pos;
    if (top) sheet.querySelector('.hall-tabs [aria-pressed="true"]').focus({ preventScroll: true });
    this.message = '';
  }
  show(content, order = null) {
    this.dialog = order || {};
    const afford = order && order.cost <= this.api.profile().merit;
    const body = $('sheet');
    for (const part of body.children) part.inert = true;
    body.insertAdjacentHTML(
      'beforeend',
      `<div class="inset-dialog"><section role="dialog" aria-label="军府详情" aria-modal="true">
      ${order && this.api.practice() ? '<div class="try-pay">演练军功 · 不影响正式存档</div>' : ''}
      ${content}<div><button class="mini-btn" data-h="dismiss">${afford ? '取消' : '返回'}</button>
      ${afford ? '<button class="mini-btn spend" data-h="pay">确认花费 ' + order.cost + '</button>' : ''}</div></section></div>`
    );
    body.querySelector('[data-h="dismiss"]').focus({ preventScroll: true });
  }
  dismiss() {
    if (!this.dialog) return false;
    $('sheet').querySelector('.inset-dialog')?.remove();
    for (const part of $('sheet').children) part.inert = false;
    this.dialog = null;
    return true;
  }
  handle(b) {
    const { h, id, kind } = b.dataset;
    const p = this.api.profile(),
      s = this.api.state();
    if (h === 'dismiss') {
      this.dismiss();
      return;
    }
    if (h === 'pay' && this.dialog?.kind) {
      const order = this.dialog;
      this.dismiss();
      const err = rules.purchase(p, order.kind, order.id);
      if (!err && order.kind === 'rulers' && this.view.tier === p.rulers[order.id])
        rules.equip(p, 'policy', order.id + ':' + this.view.tier + ':' + (order.side ? 'right' : 'left'));
      if (!err && order.auto) rules.equip(p, order.kind === 'rulers' ? 'ruler' : 'field', order.id);
      this.message =
        err ||
        costName(order.kind, order.id) +
          (order.auto ? '已解锁并选用' : order.kind === 'slots' ? '已解锁' : '已升阶');
      this.api.commit(!err);
    } else if (this.dialog) return;
    else if (h === 'lord') {
      this.inspectLord(id);
    } else if (h === 'inspect') {
      this.view.tier = Number(id);
      this.view.side = Number(b.dataset.side);
    } else if (h === 'apply') {
      this.api.apply();
      return;
    } else if (h === 'tab' || h === 'advance') {
      this.tab = id;
      this.api.navigate(id);
      this.draw(true);
      return;
    } else if (h === 'section') {
      this.section = id;
      this.draw(true);
      return;
    } else if (h === 'land') {
      this.show(fieldDetails(p, id));
      return;
    } else if (h === 'entry') {
      this.show(entryDetails(p, this.section, id, s));
      return;
    } else if (h === 'ledger') {
      this.show(ledger(p, s));
      return;
    } else if (h === 'explain') {
      this.show(handbook(p));
      return;
    } else if (h === 'buy') {
      const cost = rules.priceFor(p, kind, id);
      const auto = kind !== 'slots' && !p[kind][id];
      const side = this.view.side;
      this.show(nextPurchase(p, kind, id, side), { kind, id, cost, auto, side });
      return;
    } else if (h === 'equip' || h === 'mode') {
      if (kind === 'picks') this.writPreview = id;
      this.message = h === 'mode' ? rules.equip(p, 'pure', id === '1') : rules.equip(p, kind, id);
      if (!this.message) this.api.commit(false);
    }
    this.draw();
  }
}
const critLabel = (q) => '会心率 ' + rate(q) + ' · 会心伤害 ' + multi(q);

export { Hall, recap, seal, stampText, nextLabel, critLabel };
