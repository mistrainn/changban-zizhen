/* 军府。编成只写入档案，当前战局的国君、会心和词条在开局时锁定。 */
import * as rules from './rules.js';

import { $, icon } from './ui.js';
const tabs = { home: '备战', book: '字谱', rulers: '国君', fields: '战场', picks: '点将', trials: '天命' };
const fieldIcon = { 官渡: 'fire', 八卦阵: 'hold', 虎牢关: 'stone' };
const seal = (rank) => (rank >= 5 ? '朱砂' : rank >= 3 ? '淡金' : '');
function previewTerms(p, field = p.plan.field || '官渡', lv = p.fields[field] || 1) {
  const run = { ...rules.planFor(p, field), fieldLevel: lv };
  return rules.termsFor({ run, field, court: { ruler: run.ruler } });
}
const fieldDef = (p, id, lv) => previewTerms(p, id, lv).tactic;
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
const modes = (p) => `<div class="mode-switch" role="group" aria-label="无尽模式">
  ${[false, true]
    .map((pure) => {
      const key = pure ? 'pure' : 'normal';
      return `<button data-h="mode" data-id="${Number(pure)}" aria-pressed="${p.plan.pure === pure}">${pure ? '纯净无尽' : '养成无尽'}<small>最佳 ${rules.bestWaves(p, key)} 波 · ${time(p.records[key])}</small></button>`;
    })
    .join('')}
</div>`;
function home(p) {
  const a = p.plan,
    k = a.ruler,
    r = rules.rulers[k],
    q = rules.mastery(p);
  const link = (
    key,
    image,
    name,
    value,
    extra = ''
  ) => `<button class="path-link" data-h="tab" data-id="${key}">
    <i>${icon(image)}</i><span><strong>${name}</strong><small>${extra}</small></span><b>${value}</b>${icon('next')}</button>`;
  const tally = bookCount(p);
  const library = `<button class="atlas-summary" data-h="tab" data-id="book">
      <span class="atlas-total">${icon('scroll')} 山河字谱 <b>${tally} / ${bookTotal}</b></span>
      <span>${a.pure ? '记录发现 · 本局不触发会心' : '会心 ' + rate(q) + '　伤害 ' + multi(q)}</span>${icon('next')}${bar(tally, bookTotal)}</button>`;
  if (a.pure)
    return (
      modes(p) +
      `<div class="banner virgin">${crest('han')}<span><h3>${rules.rulers.han.name} · 纯净无尽</h3>
    <strong>随机古战场　独立纪录</strong><p>只用原始规则，无会心、升阶、点将或天命效果。字谱仍可点亮，军功正常结算。</p></span></div>
    <p class="muted-row">养成编成已保留，切回养成无尽即可生效。</p>${library}`
    );
  const field = a.field
    ? '战法冷却 ' + fieldDef(p, a.field, p.fields[a.field]).cd + ' 秒'
    : '解锁后可自选，路线仍然随机';
  const unlocked = p.earned >= rules.trialUnlock,
    lv = p.rulers[k];
  const selected = rules.chosenNodes(k, rules.pathFor(p, k)),
    terms = previewTerms(p);
  const highlight = selected.length ? selected.map(([name]) => name).join(' · ') : r.desc;
  return (
    modes(p) +
    `<button class="banner ${k}" data-h="tab" data-id="rulers">
    ${crest(k)}<span><h3>${r.name} <small>${r.title} · ${rankName[lv]}</small></h3>
    <strong>${r.style}　体力 ${terms.life - Number(!!terms.bloodSupply)}　开局 ${terms.openingFood} 桃</strong><p>${highlight}</p></span>${icon('next')}</button>
    <div class="path-list">
    ${link('fields', fieldIcon[a.field] || 'flag', '战场', a.field || '随机', field)}
    ${link('picks', 'seal', '点将', a.picks.join(' · ') || '未钦点', '换牌权重 ×' + rules.weight + ' · 命中亮印')}
    ${link('trials', 'sword', '天命', unlocked ? bonus(a.trials) : '待开启', unlocked ? (a.trials.length ? a.trials.map((k) => rules.trials[k].name).join(' · ') : '选择挑战，获得额外军功') : '再获 ' + (rules.trialUnlock - p.earned) + ' 军功开启')}
    </div>${library}`
  );
}
function buyBtn(p, kind, id) {
  const cost = rules.priceFor(p, kind, id);
  if (cost === null) return '<span class="maxed">已满级</span>';
  const label = kind === 'slots' || !p[kind][id] ? '解锁' : '升阶';
  const poor = cost > p.merit;
  return `<button class="purchase ${poor ? 'poor' : ''}" data-h="buy" data-kind="${kind}" data-id="${id}" aria-label="${costName(kind, id)}${label}，${cost} 军功">
    <span>${label} ${price(cost)}</span>${poor ? '<small>还差 ' + (cost - p.merit) + '</small>' : ''}</button>`;
}
function pickBtn(p, type, id) {
  const active = p.plan[type] === id;
  return `<button class="choose" data-h="equip" data-kind="${type}" data-id="${id}" aria-pressed="${active}">${active ? icon('check') + '已选' : type === 'field' ? '选用' : '出战'}</button>`;
}
const rankName = ['未解锁', '一阶', '二阶', '三阶', '四阶', '五阶'];

function rulerPage(p, view) {
  const id = view.lord,
    rank = p.rulers[id],
    lord = rules.rulers[id];
  const tree = rules.policyTrees[id],
    path = rules.pathFor(p, id);
  const tier = view.tier,
    side = view.side;
  const [name, desc] = tree.rows[tier - 2][side];
  const selected = path[tier - 2] === (side ? 'R' : 'L');
  const bar = rules.lords
    .map((key) => {
      const inUse = p.plan.ruler === key;
      const result = rules.rulers[key].name;
      return `<button data-h="lord" data-id="${key}" aria-pressed="${key === id}" class="${inUse ? 'deployed' : ''}" aria-label="${result}，${rankName[p.rulers[key]]}${inUse ? '，出战中' : ''}">${result}</button>`;
    })
    .join('');
  const choices = tree.rows
    .map((row, i) => {
      const n = i + 2;
      const node = (j) => {
        const active = path[i] === (j ? 'R' : 'L');
        const inspected = tier === n && j === side;
        return `<button data-h="inspect" data-id="${n}" data-side="${j}" aria-pressed="${active}" aria-label="${rankName[n]}${row[j][0]}${rank < n ? '，未解锁' : ''}" class="decision${active ? ' taken' : ''}${inspected ? ' viewed' : ''}${rank < n ? ' waiting' : ''}">${row[j][0]}${active ? icon('check') : ''}</button>`;
      };
      return `<div class="decision-row">${node(0)}<span class="${rank >= n ? 'learned' : ''}">${rankName[n]}</span>${node(1)}</div>`;
    })
    .join('');
  const route = Array.from(path, (s, i) => [s === 'L' ? 33 : 67, 50 + 100 * i]);
  const line = route
    .map(([x, y], i) => {
      const [prev, top] = route[i - 1] || [50, 0];
      return `M${prev},${top} V${y - 50} H${x} V${y}`;
    })
    .join(' ');
  const action =
    tier > rank
      ? tier === rank + 1
        ? buyBtn(p, 'rulers', id)
        : `<small>${rankName[tier]}解锁</small>`
      : selected
        ? '<strong class="in-force">已选此策</strong>'
        : `<button class="choose" data-h="equip" data-kind="policy" data-id="${id}:${tier}:${side ? 'right' : 'left'}">免费切换</button>`;
  const select = rank ? pickBtn(p, 'ruler', id) : buyBtn(p, 'rulers', id);
  return `<div class="policy-page">
    <div class="sovereigns" role="group" aria-label="查看国君">${bar}</div>
    <div class="policy-head">${crest(id)}<h3>${tree.core} <small>${rankName[rank]}</small></h3>
    ${select}<p>${lord.desc}</p></div>
    <div class="policy-title"><span>${tree.paths[0]}</span><small>双策</small><span>${tree.paths[1]}</span></div>
    <div class="policy-tree">
      <svg class="policy-line" viewBox="0 0 100 400" preserveAspectRatio="none" aria-hidden="true"><path d="${line}" vector-effect="non-scaling-stroke"/></svg>
      ${choices}
    </div>
    <div class="decision-info" aria-live="polite"><h3>${name}</h3>${action}<p>${desc}</p></div>
    ${rank && rank < 5 && tier !== rank + 1 ? `<button class="next-tier" data-h="inspect" data-id="${rank + 1}" data-side="${tree.default === 'RRRR' ? 1 : 0}">查看${rankName[rank + 1]}双策 ${price(rules.priceFor(p, 'rulers', id))}${icon('next')}</button>` : ''}
  </div>`;
}

function fieldPage(p) {
  return (
    gridTitle('古战场', previewTerms(p).edictCut ? '已计入急诏 · 冷却 −20%' : '每升 1 级，战法冷却 −1.5 秒') +
    `<article class="rank-row random ${!p.plan.field ? 'chosen' : ''}">
    <span class="field-tile">${icon('shuffle')}</span><div class="rank-body"><h3>随机战场</h3>
    <p>三个战场均可能出现，保留已获得的等级。</p></div>${pickBtn(p, 'field', '')}</article>
    <div class="rank-list">${rules.fields
      .map((id) => {
        const lv = p.fields[id],
          d = fieldDef(p, id, lv || 1);
        return `<article class="rank-row ${p.plan.field === id ? 'chosen' : ''}">
        <span class="field-tile ${fieldIcon[id]}">${icon(fieldIcon[id])}</span>
        <div class="rank-body"><h3>${id} <small>${d.name} · ${d.cd} 秒</small></h3>
        <p>${d.terrain}</p><p>${d.passive}${d.effect}</p><div class="rank-note">${stars(lv)} ${lv ? lv + ' 级' : '解锁后可自选'}</div></div>
        <div class="rank-actions">${lv ? pickBtn(p, 'field', id) : ''}${buyBtn(p, 'fields', id)}</div></article>`;
      })
      .join('')}</div>`
  );
}
function writPage(p) {
  const list = p.plan.picks;
  const choice = (k) =>
    `<button data-h="equip" data-kind="picks" data-id="${k}" aria-pressed="${list.includes(k)}">${k}</button>`;
  return (
    gridTitle('点将台', '已钦点 ' + list.length + ' / ' + p.slots) +
    `<div class="writ-top">
    ${[0, 1].map((i) => `<div class="writ-slot">${list[i] ? `<button data-h="equip" data-kind="picks" data-id="${list[i]}"><b>${list[i]}</b><span>撤下 ${icon('cross')}</span></button>` : i < p.slots ? '待钦点' : buyBtn(p, 'slots', '')}</div>`).join('')}
    </div>
    <p class="writ-note">换五张时，钦点牌在对应牌池的权重变为 <b>${rules.weight} 倍</b>。抽中会亮「钦」印，兵营记录命中张数。其他牌仍可抽到，铲子保底不变。</p>
    ${gridTitle('将字', '再点一次可撤下')}<div class="writ-grid">${[...rules.glyphs]
      .sort((a, b) => a.localeCompare(b, 'zh-Hans'))
      .map(choice)
      .join('')}</div>
    ${gridTitle('奇门与辅兵')}<div class="writ-grid rare">${['影', '谋', '索'].map(choice).join('')}</div>`
  );
}
function trialPage(p) {
  const ids = p.plan.trials,
    locked = p.earned < rules.trialUnlock;
  const next = rules.stages.map((k) => rules.trials[k]).find((t) => p.earned < t.unlock);
  return (
    gridTitle('天命试炼', '累计军功 ' + p.earned) +
    `<div class="destiny">
    <div><h3>${locked ? '再获 ' + (rules.trialUnlock - p.earned) + ' 军功开启' : '军功 ' + bonus(ids)}</h3>
    <p>${locked ? '消费不影响开启进度。' : ids.length ? '本组合最佳 ' + (p.records.waves?.marks[rules.mask(ids)] || 0) + ' 波 · ' + time(p.records.marks[rules.mask(ids)] || 0) : '勾选多个词条，奖励相加。'}</p></div>
    <strong>${locked ? p.earned + ' / ' + rules.trialUnlock : rules.trialKeys.filter((k) => rules.hasMark(p, k)).length + ' / 4 印'}</strong>
    ${next ? bar(p.earned, next.unlock) : ''}</div>
    <div class="vow-list">${rules.stages
      .map((id) => {
        const t = rules.trials[id],
          waiting = p.earned < t.unlock;
        return `<button data-h="equip" data-kind="trials" data-id="${id}" aria-pressed="${ids.includes(id)}" ${waiting ? 'disabled' : ''}>
        <i class="vow-mark ${rules.hasMark(p, id) ? 'stamped' : ''}">${rules.hasMark(p, id) ? t.name[0] : icon(t.icon)}</i>
        <span><strong>${t.name} <em>+${t.bonus}%</em></strong><small>${t.desc}</small>
        ${waiting ? '<small class="locked-until">累计 ' + t.unlock + ' 军功开放 · 还差 ' + (t.unlock - p.earned) + '</small>' : ''}</span>
        <b>${icon(waiting ? 'locked' : 'check')}</b></button>`;
      })
      .join('')}</div>
    <p class="muted-row">破 ${rules.markWaves} 波或坚持满 3 分钟，结算时获得所选词条的独立印记。倍率只加成战绩军功，字谱首获奖励另计。</p>`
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
      return `<div class="unlit" aria-label="未发现"><i>${icon('locked')}</i><small>未发现 · ${int(i + 1)}</small></div>`;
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
    <button data-h="explain" aria-label="会心和印绶规则">?</button>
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
      <p>每局出战得 20 熟练，每次击破再加 1 点。同名武将合并计算。</p>
      <p class="seal-guide"><b>${seal(lv) ? '已佩' + seal(lv) + '印' : '印绶牌面'}</b>　三阶亮淡金印，五阶换朱砂印。只改变成将后的字环和牌角。</p>`;
    if (rules.inProgress(s) && !p.history.includes(s.seed) && rules.has(s.run.log.heroes, n))
      body += '<p>本局已击破 ' + s.run.log.heroes[n] + ' 人，尚未结算。</p>';
  } else if (k === 'bonds') {
    const b = rules.bonds.find((v) => v.name === n);
    body = `<div class="duo">${b.a} ${icon('knot')} ${b.b}</div><p>${b.desc}。</p>`;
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
function nextPurchase(p, kind, id) {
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
      '</p><p>两策一同解锁，每次择一，随时免费切换。';
  } else
    effect =
      rules.battlefields[id].name +
      '冷却从 ' +
      fieldDef(p, id, lv).cd +
      ' 秒缩短至 ' +
      fieldDef(p, id, lv + 1).cd +
      ' 秒。';
  const verb = lv ? name + ' · 升至 ' + (lv + 1) + ' 级' : '解锁' + name,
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
        label: lv ? costName(k, id) + '升至 ' + (lv + 1) + ' 级' : '解锁' + costName(k, id),
        lv,
      });
    }
  }
  const now = candidates.filter((c) => c.cost <= p.merit).sort((a, b) => a.lv - b.lv || a.cost - b.cost)[0];
  if (now) return '可' + now.label + ' · ' + now.cost + ' 军功';
  const nearest = candidates.sort((a, b) => a.cost - b.cost)[0];
  if (nearest) return '再得 ' + (nearest.cost - p.merit) + ' 军功可' + nearest.label;
  return '国君与战场均已满级';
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
      picks: writPage,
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
      <button class="wallet" data-h="ledger" aria-label="军功簿，可用军功 ${p.merit}">${icon('medal')} 军功 <b>${p.merit}</b>${icon('next')}</button>
      <button class="exit-hall" data-do="back" aria-label="关闭军府">${icon('cross')}</button></div>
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
        <button class="btn green" ${tip?.next ? `data-h="advance" data-id="${tip.next}"` : 'data-h="apply"'}>${f.label}${icon('next')}</button>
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
        rules.equip(p, 'policy', order.id + ':' + this.view.tier + ':' + (this.view.side ? 'right' : 'left'));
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
      this.show(nextPurchase(p, kind, id), { kind, id, cost, auto });
      return;
    } else if (h === 'equip' || h === 'mode') {
      this.message = h === 'mode' ? rules.equip(p, 'pure', id === '1') : rules.equip(p, kind, id);
      if (!this.message) this.api.commit(false);
    }
    this.draw();
  }
}
const critLabel = (q) => '会心率 ' + rate(q) + ' · 会心伤害 ' + multi(q);

export { Hall, recap, seal, stampText, nextLabel, critLabel };
