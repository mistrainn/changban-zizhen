import { workActions } from './works.js';
// 返回可直接展示的详情。只读取打开时的战局，不持有下一局可能过期的引用。
import * as rules from './rules.js';
import { teaMistBonus } from './bonds.js';
import { FIELD, STASH, TOOL, SHADOW } from './field.js';
import { basics, bosses, foes, soldiers } from './units.js';
import { icon, face, placeName, button, roadLabel } from './ui.js';
import { seal as rankSeal, critLabel } from './hall.js';
import { boostList } from './emblems.js';
import { lessons } from './coach.js';
import { battleNumber, warPanel, warTabs } from './reports.js';

const detail = (title, body, options) => ({ title, body, ...options });
const shorten = (n) => (n >= 10000 ? (n / 10000).toFixed(n < 100000 ? 1 : 0) + '万' : Math.ceil(n));
function folio(image, name, role, values) {
  const rows = values.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  return `<div class="folio-head">${image}<div class="folio-info">
    <h3><b>${name}</b><span>${role}</span></h3><dl>${rows}</dl></div></div>`;
}
function miniature(units, hero) {
  return (
    '<div class="miniature' +
    (hero ? ' double' : '') +
    '" aria-hidden="true">' +
    units.map((u) => face(u, hero ? [hero] : [])).join('') +
    '</div>'
  );
}
const percent = (n) => +(n * 100).toFixed(2) + '%';
const troopForms = {
  刀: ['双刀交斩', '三刀连斩'],
  枪: ['双锋破阵', '三锋破阵'],
  弓: ['双箭齐发', '三箭齐发'],
  骑: ['双骑并进', '三骑并进'],
};
function growthEffects(t) {
  const level = t.frontStar;
  if (t.k === '索') return ['绊马减速 ' + percent(rules.ropeSlow(level))];
  if (t.k === '谋') {
    const aura = rules.advisorAura(level);
    return ['光环攻击 +' + percent(aura.damage - 1), '攻速 +' + percent(aura.rate - 1)];
  }
  const effects = [troopForms[t.k][t.growthTier === 1 ? 0 : 1]];
  if (t.starRate) effects.push('攻速 +' + percent(t.starRate));
  if (t.k === '枪') effects.push('基础破盾 ' + Math.round(2 * t.base.damage));
  return effects;
}
function growthStrip(t) {
  if (!t.growthTier) return '';
  const stars = rules.growthStars
    .map((lv) => `<i class="${t.frontStar >= lv ? 'lit' : ''}">★${lv}</i>`)
    .join('');
  const values = growthEffects(t)
    .map((v) => '<span>' + v + '</span>')
    .join('');
  return `<div class="star-growth"><b aria-label="已达${rules.growthStars[t.growthTier - 1]}星成长">${stars}</b><div>${values}</div></div>`;
}
function nameGrowth(t) {
  const { frontStar, backStar, harmony } = t;
  const support = rules.supportEffects[t.k];
  const fury = 1 + rules.furyBonus(t);
  let skill = `威力 <strong>${Math.round(t.skillPower * fury)}</strong>`;
  if (support) {
    const effect = t.k === '杜甫' ? '迅攻' : support;
    skill =
      t.k === '杜甫' && !t.awake
        ? '春雨'
        : `${effect} <strong>${+rules.supportDuration(t).toFixed(2)}</strong>秒`;
  }
  const frontBonus = t.starRate ? '攻速 +' + percent(t.starRate) : '';
  const backBonus = support
    ? support + '时长 +' + percent(t.supportPower - 1)
    : t.k === '张飞' || t.k === '陆游'
      ? '眩晕 +' + percent(t.controlPower - 1)
      : '威力 +' + percent(t.skillGrowth);
  const goal = Math.max(frontStar, backStar);
  const behind = t.k[frontStar < backStar ? 0 : 1];
  const match = harmony
    ? `<b>珠联璧合</b>绝技冷却 −${percent(harmony)}`
    : `「${behind}」升至 ★${goal} 可合璧，冷却 −${percent(rules.harmonyBonus(goal))}`;
  const badge = (level, effect) => {
    const star = rules.growthStars[rules.starTier(level) - 1];
    return star && effect ? '<span class="star-perk">★' + star + ' ' + effect + '</span>' : '';
  };
  return `<section class="name-growth">
    <div class="name-axis">
      <div><b>${t.k[0]}<i>★${frontStar}</i></b>前字 · 兵锋</div>
      <div class="name-values"><span>普攻 <strong>${Math.round(t.damage * fury)}</strong></span><span>${+(rules.attackRate(t) / t.cd).toFixed(2)} 击/秒</span></div>
      ${badge(frontStar, frontBonus)}
    </div>
    <div class="name-axis">
      <div><b>${t.k[1]}<i>★${backStar}</i></b>后字 · 绝技</div>
      <div class="name-values"><span>${skill}</span><span>冷却 ${+t.skillCd.toFixed(2)}秒</span></div>
      ${t.k === '杜甫' && !t.awake ? '' : badge(backStar, backBonus)}
    </div>
    <div class="harmony-note${harmony ? ' matched' : ''}">${match}</div>
  </section>`;
}
function unitHead(t, units, coverage) {
  const d = t.def,
    range = +rules.attackRange(t).toFixed(2) + '格';
  if (t.hero)
    return (
      folio(miniature(units, t), t.k, d.role, [
        ['射程', range],
        ['覆盖', coverage + '格'],
      ]) + nameGrowth(t)
    );
  const values = d.support
    ? [
        ['作用范围', range],
        ['类型', '辅助'],
      ]
    : [
        ['攻击', Math.round(t.damage * (1 + rules.furyBonus(t)))],
        ['攻速', (rules.attackRate(t) / t.cd).toFixed(2) + '/秒'],
        ['射程', range],
        ['攻击间隔', (t.cd / rules.attackRate(t)).toFixed(2) + '秒'],
      ];
  return folio(miniature(units), d.title, d.tag, values) + growthStrip(t);
}
function spec(game, profile, t, selectedCell) {
  const d = t.def;
  const notes = [],
    sources = [];
  if (t.hero) {
    const record = profile.book.heroes[t.k],
      now = game.s.run.log.heroes[t.k] || 0;
    if (record || rules.has(game.s.run.log.heroes, t.k)) {
      const ink = rankSeal(rules.rank(record));
      const tier = record
        ? '印绶 ' + rules.rank(record) + ' 阶' + (ink ? ' · ' + ink + '印' : '')
        : '初次出战';
      notes.push(tier + ' · 本局击破 ' + now + ' 人');
    }
  }
  const c = t.clock,
    row = game.s.war?.[t.k];
  if (row?.damage) notes.push('本局合计伤害 ' + battleNumber(row.damage) + ' · 会心 ' + row.crits + ' 次');
  if (t.k === '白起')
    notes.push('杀意 ' + (c.fury || 0) + ' 层 · 攻击 +' + Math.round(rules.furyBonus(t) * 100) + '%');
  if (t.k === '项羽' && game.s.life < game.terms.life)
    notes.push(
      '王城缺 ' +
        (game.terms.life - game.s.life) +
        ' 点体力 · 伤害 +' +
        (game.terms.life - game.s.life) * 25 +
        '%'
    );
  if (t.k === '赵云') notes.push('龙胆 ' + (c.dragon || 0) + ' / 10 层');
  if (c.quakes && t.bonds.some((b) => b.name === '霸王武圣'))
    notes.push('赏桃蓄震 · 下次掀飞追加 ' + c.quakes + ' 次余震');
  if (t.k === '李白' && t.bonds.some((b) => b.name === '诗酒知交'))
    notes.push('醉剑击破 ' + (c.rainKills || 0) + ' / 3 · 满三人落雨');
  if (t.k === '李白')
    notes.push(c.drunk ? '醉剑还剩 ' + c.drunk.toFixed(1) + ' 秒' : '酒意 ' + (c.wine || 0) + ' / 5 层');
  if (t.k === '岳飞' && c.breaks && game.s.mobs.some((m) => m.id === c.prey))
    notes.push('破敌 ' + c.breaks + ' 层 · 追击增伤 ' + 12 * c.breaks + '%');
  if (t.k === '韩信') notes.push('沿路已埋 ' + game.s.zones.filter((z) => z.style === 'mine').length + ' 阵');
  if (c.verse) notes.push('诗韵 · 下一招伤害 +25%');
  if (c.rapid) notes.push('全速出击 · 剩余 ' + c.rapid.toFixed(1) + ' 秒');
  if (c.tea) notes.push('清茗 · 剩余 ' + c.tea.toFixed(1) + ' 秒');
  if (c.teaReady) notes.push('茶烟已蓄 · 下次极寒使目标受到的兵将伤害 +' + percent(teaMistBonus));
  if (c.inkDragon) notes.push('墨龙 · 剩余 ' + c.inkDragon.toFixed(1) + ' 秒');
  if (t.clock.order) notes.push('敕令在身 · 下一次出招免冷却');
  if (t.royal && !t.disabled) notes.push(game.ruler.name + ' · ' + t.royal + ' 生效中');
  const effects = [
    ...new Set(
      [t.left, t.right]
        .filter((i) => i !== selectedCell)
        .map((i) => game.s.hexes[i])
        .filter(Boolean)
    ),
  ];
  for (const h of effects) {
    const def = rules.hexDefs[h.skill];
    notes.push(def.name + ' · ' + def.desc + '，剩 ' + h.left.toFixed(1) + ' 秒');
  }
  if (t.temporary && game.s.court.blessing)
    notes.push('御赐加封 · 剩余 ' + game.s.court.blessing.left.toFixed(1) + ' 秒');
  if (t.throne) notes.push('天子御座 · 额外一层连营，近卫共享会心');
  if (t.poetSeal) notes.push('词圣印 · 无视护甲，出招为战法回充 1.5 秒');
  if (t.ballista) notes.push('连弩 · 每两秒发射穿甲弩矢，伤害 ' + Math.round(t.ballista));
  if (t.critBonus) notes.push('孤注护驾 · 会心率 +' + +(t.critBonus * 100).toFixed(1) + '%');
  if (t.camp > 1) sources.push(['camp', t.camp + ' 层连营 ×' + t.mult.toFixed(2)]);
  if (t.advice) sources.push(['aid', t.advice + ' 星谋士']);
  if (t.inkwellBonus) sources.push(['land', '墨池 +8%']);
  for (const g of t.ground)
    if (g !== 'inkwell' && (!t.def.support || g === 'high')) sources.push(['land', rules.terrain[g].title]);
  for (const bond of t.bonds) {
    sources.push(['kin', bond.name]);
    notes.push(bond.desc);
  }
  if (t.awake) sources.push(['awake', '觉醒 · ' + t.awake[0]]);
  const chips = sources.map(([type, label]) => `<span class="${type}">${label}</span>`).join('');
  if (!t.awake && t.hubs.length)
    notes.push(
      t.hubs
        .map((i) => {
          const u = game.s.slots[i];
          return `共享字「${u.k}」当前 ${rules.effectiveLevel(u, game.s.hexes[i])} 星，达到 ${game.hubThreshold(i)} 星可觉醒`;
        })
        .join('　')
    );
  if (t.awake) notes.push(`觉醒 · ${t.awake[0]}　${t.awake[1]}`);
  if (t.def.style === 'rope') {
    const ropes = game.ropes.filter((r) => r.start === t.left || r.end === t.left);
    const maxSlow = ropes.length ? Math.max(...ropes.map((r) => r.slow)) : 0;
    notes.push(`已架索 ${ropes.length} 条 · 当前减速 ${Math.round(maxSlow * 100)}%`);
  }
  const skill = t.hero
    ? `<small>${d.skillName} · ${t.clock.skill ? '还需 ' + t.clock.skill.toFixed(1) + ' 秒' : '已就绪'}</small>
    <div class="meter"><i style="width:${100 * Math.max(0, 1 - t.clock.skill / t.skillCd)}%"></i></div>`
    : '';
  const units = (t.hero ? [t.left, t.right] : [t.left]).map((i) => game.s.slots[i]);
  const coverage = rules.attackCoverage(t, game.s.path).length;
  const summary = t.def.support || t.hero ? '' : '覆盖 ' + coverage + ' 格';
  return `<div class="spec unit-spec">${unitHead(t, units, coverage)}
    ${chips ? '<div class="source-tags">' + chips + '</div>' : ''}${boostList(t)}
    ${summary ? '<small>' + summary + '</small>' : ''}<p>${d.desc}</p>${skill}
    ${notes.map((n) => '<p class="bonus">' + n + '</p>').join('')}</div>`;
}
function troop(k) {
  const d = soldiers[k];
  return `<div class="spec"><h3 style="color:${d.color}">${d.title} · ${d.tag}</h3><small>${d.support ? '作用距离 ' + d.range + ' 格' : `基础攻击 ${d.atk}　间隔 ${d.cd} 秒　射程 ${d.range}`}</small><p>${d.desc}</p></div>`;
}
function enemy(k, mob) {
  const d = foes[k];
  const poiseNote = mob?.maxPoise ? '金色威势条未耗尽前会抵挡硬控与击退，破势后短暂承受额外伤害。' : '';
  if (mob?.elite) {
    const trait = rules.eliteTraits[k];
    const desc = trait.shield ? `携带额外 ${trait.shield * 100}% 生命的护盾。` : d.desc;
    return `<div class="spec"><h3>${d.name}校尉</h3><small>基础移速 ${mob.speed.toFixed(2)}　掉落 ${d.drop + trait.drop} 桃子</small><p>${desc}击破后战法冷却最多缩短 ${trait.cut} 秒。${poiseNote}</p></div>`;
  }
  return `<div class="spec"><h3>${d.name}</h3><small>基础生命 ${d.hp}　移速 ${d.speed}　护甲 ${d.armor}　掉落 ${d.drop} 桃子</small><p>${d.desc}${poiseNote}</p></div>`;
}
function statusNotes(s, m) {
  const tags = [];
  const add = (ttl, label) => {
    if (ttl) tags.push(`${label} · ${ttl.toFixed(1)} 秒`);
  };
  const { slow } = rules.controlEffects(s, m);
  if (slow) tags.push(`控制减速 ${+(slow * 100).toFixed(1)}% · 已计韧性，地形另算`);
  add(m.rage, '狂暴 · 免疫控制减速');
  add(m.stun, '眩晕');
  add(m.statue, '冰封 · 无法行军和施法');
  add(m.fracture, '裂甲 · 岳云金锤可引爆');
  add(m.snare, '绊马索');
  for (const { name, timer, strength } of rules.attackSlowSources) {
    const action = name === '骑' ? '骑兵拦截' : name + '牵制';
    add(m[timer], action + ' · 减速 ' + Math.round(strength * 100) + '%');
  }
  add(m.exposed, '伏兵 · 易伤 30%');
  add(m.dread, '胆寒 · 敌将技能冷却暂停');
  add(m.chaos, '溃乱 · 护甲归零，易伤 40%，禁疗并封锁号令');
  if (m.wounds) add(m.wound, '箭创 ' + m.wounds + ' 层 · 受伤 +' + 6 * m.wounds + '%');
  if (m.flame) {
    const source = m.flame.owner === '吴广' ? '炬火' : '东风';
    add(m.flame.left, source + (m.flame.trueFire ? '真火' : '') + ' · 向邻敌传火，阵亡时引爆');
  }
  add(m.blocked, '断桥 · 禁止加速与疾驰');
  if (!m.chaos) {
    add(m.armorBreak, '破甲');
    add(m.noHeal, '禁疗');
  }
  add(m.chill, m.freeze ? '寒霜 · 减速 20%' : '寒霜 · 减速 20%，减疗 35%');
  add(m.freeze, '极寒 · 减速 50%，减疗 65%');
  add(m.bounty, '斩将悬赏 · 击破多得 1 桃，关羽冷却减少 1.2 秒');
  if (m.prep && m.skillShield) add(m.prep, '魔威护盾 ' + shorten(m.skillShield) + ' · 集火打断');
  for (const zone of s.zones) {
    if (zone.style === 'fireWall' && m.d >= zone.end - 0.35 && m.d <= zone.start + 0.35)
      add(zone.ttl, '火墙 · 持续灼烧并吹退');
    if (zone.style === 'rubble' && rules.dist2(m, zone) <= zone.r ** 2) add(zone.ttl, '碎石困阵 · 减速 60%');
    if (zone.style === 'inkShoal' && rules.dist2(m, zone) <= zone.r ** 2) {
      add(zone.ttl, '水墨浅滩 · 减速 40%，易伤 20%');
    }
  }
  add(m.mark, '标记 · 兵将直接伤害 +15%');
  add(m.teaMist, '茶烟 · 兵将直接伤害 +' + percent(teaMistBonus));
  return tags.length
    ? `<div class="spec">${tags.map((n) => '<p class="bonus">' + n + '</p>').join('')}</div>`
    : '';
}
function waveInfo(game) {
  const { s, wave: w } = game,
    m = game.telegraph || game.boss;
  const coming = w.events.slice(game.cursor).find((e) => e.k === '将');
  const d = m ? game.bossDef(m) : coming ? w.boss : null;
  const troops = [
    ...new Set([...s.mobs, ...w.events.slice(game.cursor)].map((e) => e.k).filter((k) => k !== '将')),
  ];
  const hint =
    w.boss && !d
      ? s.dispersedAt !== undefined
        ? '主将已破，后续护卫溃散。清完路上的敌军即可整备。'
        : '主将已离场，留意剩余护卫。'
      : w.hint;
  const note = `<p class="subtitle">第 ${w.n} 波 · ${w.name}　破波 +${w.reward} 桃</p>
    <p class="copy"><b>军情</b>${hint}</p>
    <p class="copy"><b>兵种</b>${troops.map((k) => rules.foes[k].name).join('、') || '混编'}</p>`;
  if (d) return bossInfo(game, m, d, note);
  return detail('本波军情', note + troops.map((k) => enemy(k)).join(''));
}
function bossInfo(game, m, d, note = '', title = '') {
  const id = bosses.indexOf(d);
  const plates = d.armorCasts && m ? d.armorCasts - (m.armorCasts || 0) : null;
  const stats = m
    ? `生命 ${shorten(m.hp)} / ${shorten(m.max)}　护盾 ${shorten(m.shield)}`
    : '本波敌将尚未入场';
  const image = '<canvas class="boss-portrait" width="288" height="240" aria-hidden="true"></canvas>';
  const header = folio(image, d.name, d.tag, [
    ['护甲', m ? (m.armorBreak || m.chaos ? 0 : m.armor) : d.armor],
    ['预警', d.wind + '秒'],
    ['冷却', +game.bossDelay(d).toFixed(2) + '秒'],
    [
      m?.prep ? '蓄力' : '下次施放',
      plates === 0 ? '铁壁已尽' : m ? (m.prep || m.bossCd).toFixed(1) + '秒' : '未至',
    ],
  ]);
  return detail(
    title || (note ? '本波军情' : '敌将战令'),
    note +
      `<div class="spec unit-spec">${header}<small>${stats}${plates === null ? '' : '　可补盾 ' + plates + ' 次'}</small><p>${d.desc}</p></div>` +
      (m ? statusNotes(game.s, m) : ''),
    { bossIndex: id }
  );
}
// 沿用快捷合星选定的保留格，只对比已在场的将，不提前揭示新姓名。
function mergePreview(game, i) {
  const choice = game.mergeActions(i)[0];
  if (!choice || !game.heroCount(choice.to)) return '';
  const { from, to } = choice;
  const { after, slots, lost } = game.probe(from, to);
  const rows = [];
  for (const next of after.byCell[to]) {
    const old = game.byCell[to].find((t) => t.key === next.key);
    if (!old) continue;
    const front = next.left === to;
    const support = !front && rules.supportEffects[next.k];
    const mark = !!old.harmony === !!next.harmony ? '' : next.harmony ? '合璧' : '失璧';
    // 合星可能同时触发觉醒。白起保留已有杀意层数，按升星后的觉醒状态计威力。
    const stat = (t) => {
      const multiplier = 1 + rules.furyBonus({ ...t, clock: old.clock });
      return Math.round((front || support ? t.damage : t.skillPower) * multiplier);
    };
    const duration = (t) => (t.k === '杜甫' && !t.awake ? '—' : +rules.supportDuration(t).toFixed(2) + '秒');
    const showDuration = support && duration(old) !== duration(next);
    const value = showDuration ? duration : stat;
    const label = showDuration ? support : front || support ? '普攻' : '绝技';
    const before = value(old),
      now = value(next);
    const change = before === now ? '' : `${label} ${before}→${now}`;
    const cd = (t) => +t.skillCd.toFixed(2);
    const interval = cd(old) === cd(next) ? '' : `冷却 ${cd(old)}→${cd(next)}秒`;
    rows.push(`<div><b>${next.k} ${mark}</b><span>${change}</span><span>${interval}</span></div>`);
  }
  if (!rows.length) return '';
  const leave = lost.length ? ' · ' + lost.map((t) => t.k).join('、') + '离阵' : '';
  return `<section class="merge-preview">合星预览 · ${placeName(to)}「${slots[to].k}」★${slots[to].lv}${leave}${rows.join('')}</section>`;
}
function cellInfo(game, profile, i) {
  const s = game.s,
    u = s.slots[i],
    ts = game.byCell[i] || [];
  let title = '',
    html = '';
  if (i === s.path.at(-1)) return courtInfo(game);
  if (game.road.has(i)) {
    const landform = rules.landforms[s.landform?.[i]],
      roadName = roadLabel(game, i);
    const lane = s.path.indexOf(i);
    const mines = s.zones.filter((z) => z.style === 'mine' && z.lane === lane);
    let effect = landform ? '<p class="copy">' + landform.desc + '</p>' : '';
    if (game.terms.terrainPower) {
      const enhanced = {
        oil: '火油 · 火伤、流血与火攻伤害提高 40%。',
        gate: '关津 · 兵将伤害提高 50%。',
        shoal: '浅滩 · 涉水减速 60%。',
      }[s.landform?.[i]];
      if (enhanced) effect = '<p class="copy"><b>巧借地利</b>' + enhanced + '</p>';
    }
    if (mines.length)
      effect += `<p class="copy"><b>伏兵 ×${mines.length}</b>敌军踩中时攻击周围 1.55 格，并使敌人减速 65%、易伤 30%，持续 3 秒。${mines.some((z) => z.awake) ? '兵仙伏阵额外击退 1 格。' : ''}</p>`;
    if (lane >= game.guardStart)
      effect += game.terms.rollingLogs
        ? '<p class="copy"><b>城头滚木</b>此段减速 25%，守军每两秒齐射。</p>'
        : '<p class="copy"><b>阿斗 · 缓兵</b> 从绿色「守」印到王城，兵将命中青色路段里的敌军时，直接伤害提高 45%。</p>';
    const m = s.mobs
      .filter((m) => rules.dist2(rules.point(i), m) < 0.68)
      .sort((a, b) => rules.dist2(rules.point(i), a) - rules.dist2(rules.point(i), b))[0];
    if (m?.k === '将') return bossInfo(game, m, game.bossDef(m), effect, roadName);
    title = roadName || (m ? foes[m.k].name : '行军路线');
    html = m
      ? `<p class="subtitle">生命 ${Math.ceil(m.hp)} / ${m.max}　护盾 ${Math.ceil(m.shield)}　当前护甲 ${m.armorBreak ? 0 : m.armor}</p>` +
        enemy(m.k, m) +
        statusNotes(s, m)
      : `<p class="copy">从「敌」进攻${game.ruler.name}的王城。此处是第 ${s.path.indexOf(i) + 1} / ${s.path.length} 格，道路不能开挖或布阵。</p>`;
    html = effect + html;
  } else if (!u && s.ground[i]) {
    const ground = rules.terrain[s.ground[i]];
    title = ground.title;
    html = `<p class="copy">${s.ground[i] === 'rock' && game.terms.mineRock ? '用铲挖开山石，获得高台与 10 桃。' : ground.desc}</p>`;
    if (s.ground[i] === 'camp') {
      const extras = rules.campNeighbors(s, i);
      html +=
        '<p class="small">' +
        (extras.length ? '落铲时一并打开 ' + extras.map(placeName).join('、') : '相邻阵位都已开通或不可挖') +
        '</p>';
    }
    html += `<p class="small">${s.ground[i] === 'rock' ? (game.terms.mineRock ? '可用铲子开山' : '山石不可挖') : s.open[i] ? '已开通，可放牌' : '需用铲子开启'}</p>`;
  } else if (!u && i === STASH) {
    title = '留牌位';
    html = '<p class="copy">选牌后点「存留牌」，也能直接拖到这里。换五张时，这个位置会保留。</p>';
  } else if (!u) {
    title = i >= FIELD ? '兵营' : s.open[i] ? '空阵位' : '未开阵位';
    html = `<p class="copy">${i >= FIELD ? '换牌时会替换整排余牌。' : s.open[i] ? '点选一张牌，再点这里放置。' : '将铲子放在这里，永久开通本局阵位。'}</p>`;
  } else if (u.k === SHADOW) {
    title = '影 · ' + u.lv + ' 星';
    html =
      '<p class="copy">先选影，再选同星的兵牌或将字。「影」在原地变为目标的副本，目标不变。两张同星影可合并。</p>';
  } else if (u.k === TOOL) {
    title = '铲子';
    html = '<p class="copy">选中铲子，再点未开放的土地。挖残营还能顺带打开绿框里的相邻阵位，最多两格。</p>';
  } else {
    title = `${u.k} · ${u.lv} 星`;
    if (!soldiers[u.k]) html = mergePreview(game, i);
    if (ts.length) {
      if (!html && ts.length > 1) {
        const parts = ts.map((t) => t.k + (t.left === i ? ' · 兵锋' : ' · 绝技'));
        html = '<div class="shared-name">' + parts.map((part) => `<span>${part}</span>`).join('') + '</div>';
      }
      html += ts.map((t) => spec(game, profile, t, i)).join('');
    } else if (soldiers[u.k]) {
      // 用空阵推算当前星级，不把已上阵的增益算入兵营牌。
      const preview = rules.formation(Object.assign(Array(rules.FIELD).fill(null), { 0: u }), game.s.path)
        .towers[0];
      html =
        '<div class="spec unit-spec">' + unitHead(preview, [u]) + '<p>' + preview.def.desc + '</p></div>';
    } else
      html +=
        '<p class="copy">未激活的字牌不会攻击。与另一字左右或上下紧邻，按从左到右、从上到下的顺序拼出姓名。前字主普攻和攻速，后字主绝技威力和冷却。双字齐星，绝技冷却再缩短。</p>';
  }
  const hex = s.hexes[i];
  if (hex) {
    const def = rules.hexDefs[hex.skill];
    const level = u && hex.skill === 'howl' ? ' · ' + u.lv + '→' + rules.effectiveLevel(u, hex) + ' 星' : '';
    html =
      `<p class="subtitle">${def.name}${level} · 剩余 ${hex.left.toFixed(1)} 秒</p><p class="copy">${def.desc}。效果留在原格，破波后解除。</p>` +
      html;
  }
  if (u?.stele) {
    title = '古碑 · ' + title;
    html =
      '<p class="copy"><b>固定阵位</b>这枚字天生二星，不能搬动。同字同星可合到碑上，同星「影」可拓印。古碑免疫火笼、失联和震慑，仍会受到霜封。</p>' +
      html;
  }
  if (u && s.ground[i])
    html += `<p class="copy">${rules.terrain[s.ground[i]].title} · ${rules.terrain[s.ground[i]].desc}</p>`;
  if (u?.writ)
    html += '<p class="copy">「' + u.k + '」为本局钦点牌，换牌时抽取权重 ×' + rules.weight + '。</p>';
  if (game.terms.terrainLink && ['high', 'focus', 'jade'].includes(s.ground[i]))
    html += '<p class="copy">严丝合缝 · 高台与聚灵兼得，相邻的字牌也能得到一半增益。</p>';
  if (game.terms.join && ['high', 'focus'].includes(s.ground[i]))
    html += '<p class="copy">榫卯 · 此地同时具有高台和聚灵两种增益。</p>';
  if (game.buildsLeft && (u?.k === TOOL || (i < FIELD && !s.ground[i] && !s.open[i] && game.onLand(i)))) {
    html += game.terms.buildTerrain
      ? '<p class="copy">巧夺天工 · 还有 ' + game.buildsLeft + ' 次机会，开格时自选高台、聚灵或墨池。</p>'
      : '<p class="copy">筑台 · 还能将 ' + game.buildsLeft + ' 块普通地建为高台。</p>';
  }
  if (i === STASH && u) html += '<p class="small">已留牌，换五张时保留。</p>';
  if (i === STASH && s.court.gifts)
    html += '<p class="copy">还存着 ' + s.court.gifts + ' 张影，腾出留牌位即可领取。</p>';
  return detail(title, html + workActions(game, i));
}
function courtInfo(game) {
  const { s, ruler, terms } = game,
    c = s.court;
  const state = !terms.guard ? '禁用' : c.line !== null ? '虎贲出城' : c.used ? '已使用' : '待命';
  const trial = s.run.trials.map((k) => rules.trials[k].name);
  const legacy = s.run.policy === undefined;
  const powers = (
    legacy
      ? [2, 3, 4, 5].filter((lv) => lv <= s.run.rank).map((lv) => rules.promotion(c.ruler, lv))
      : rules.chosenNodes(c.ruler, s.run.policy)
  )
    .map(([name, desc]) => `<p class="copy"><b>${name}</b>${desc}</p>`)
    .join('');
  const core = legacy && c.ruler === 'wei' ? '体力 4 点，前十批换牌每批 20 桃。' : ruler.desc;
  return detail(
    ruler.title + ' · ' + ruler.name,
    `
    <div class="court-state"><b>体力 ${s.life} / ${terms.life}${s.run.trials.includes('frail') ? '（孤城 −1）' : ''}</b><b>${icon('guard')}虎符 · ${state}</b></div>
    <p class="copy"><b>${s.run.pure ? '纯净无尽' : ruler.style + ' · ' + s.run.rank + ' 阶'}</b>${s.run.pure ? '本局沿用原始规则。无局外强化，正常结算字谱与军功。' : core}</p>
    ${c.shield ? '<p class="copy"><b>仁政金盾</b>已备一面，可抵挡下一名入城敌军。</p>' : ''}
    ${c.guardWave ? `<p class="copy">再守过 ${c.guardWave + 6 - s.wave} 波重铸虎符。</p>` : ''}
    ${powers}
    ${s.run.pure ? '' : `<p class="copy"><b>全军</b>${critLabel(terms.crit)}，已触发 ${s.run.crits} 次。</p>`}
    ${s.run.picks.length ? '<p class="copy"><b>钦点</b>' + s.run.picks.join('、') + '，换牌权重 ×' + rules.weight + '，本局命中 ' + (s.run.hits || 0) + ' 张。</p>' : ''}
    ${trial.length ? '<p class="copy"><b>天命</b>' + trial.join(' · ') + '　军功 ×' + (rules.difficulty(s.run.trials) / 100).toFixed(2) + '</p>' : ''}
    <p class="copy"><b>守城</b>普通敌军进城损失 1 点体力，敌将损失 3 点。击退敌将可恢复 1 点体力。</p>
    <p class="copy"><b>驰援</b>按换牌价的${c.ruler === 'han' ? '三' : '四'}分之一向上取整${legacy && s.run.rank >= 4 ? '，另加 2 桃' : ''}，现在每点体力可得 ${rules.reliefPerLife(game.price, c.ruler, legacy ? s.run.rank : 1)} 枚桃子。</p>
    <p class="copy"><b>虎符</b>${terms.guard ? '虎符待命时自动挡住一次致命突破，并驱退沿途敌军。驱退不计击破，不发桃子，不回血。' : '本局选择了「背水」，虎符无法出击。'}</p>
    <p class="subtitle">本局驰援 ${c.aid} 桃子　驱退 ${c.routed} 人</p>`
  );
}
function rosterInfo(game) {
  const s = game.s,
    groups = game.groups.slice().sort((a, b) => b.length - a.length);
  const awake = game.awakeCount;
  const solos = groups.filter((team) => team.length === 1).flat();
  const rows = groups.filter((team) => team.length > 1).map((team) => ({ team, linked: true }));
  if (solos.length) rows.push({ team: solos, linked: false });
  const list = rows
    .map(({ team, linked }) => {
      const units = team
        .map(
          (t) =>
            `<span class="${t.awake ? 'awakened' : ''}">${t.k}${t.awake ? ' · 觉' : ''}${t.harmony ? ' · 璧' : ''}</span>`
        )
        .join('');
      const hubs = [...new Set(team.flatMap((t) => t.hubs))];
      const why = hubs.map((i) => {
        const u = s.slots[i];
        const lv = rules.effectiveLevel(u, s.hexes[i]),
          threshold = game.hubThreshold(i);
        return `${u.k} ${lv} 星 · ${lv < threshold ? '还差 ' + (threshold - lv) + ' 星' : s.ground[i] === 'inkwell' ? '墨池觉醒' : '已觉醒'}`;
      });
      const baseMult = rules.campMultiplier(team.length, team[0].inkwellBonus);
      const title = linked
        ? `${team.length} 将连营 · 伤害 ×${baseMult.toFixed(2)}${team[0].inkwellBonus ? '（含墨池）' : ''}`
        : '独立出战';
      return `<div class="unit-row"><h3>${title}</h3><div>${units}</div>${why.length ? '<small>' + why.join('　') + '</small>' : ''}</div>`;
    })
    .join('');
  const bonds = game.buffs
    .map(({ bond: b }) => `<p class="pair"><b>${icon('knot')} ${b.name}</b> ${b.desc}</p>`)
    .join('');
  const info = groups.length
    ? list
    : '<p class="copy">字牌要横向从左到右，或竖向从上到下拼出姓名才能出战。单字没有攻击力。</p>';
  return detail(
    '当前阵势',
    `${warTabs('出战阵容')}
  <div class="roster report-details" data-report="overview" id="formation-info" tabindex="0" role="region" aria-label="出战阵容">
    <p class="subtitle">${s.open.filter((v, i) => v && !s.slots[i]).length} 空位　${game.buffs.length} 羁绊　${awake} 将觉醒</p>
    ${info}${bonds}
    <p class="small">${icon('knot')} 金纹与「璧」表示双字齐星，绝技冷却缩短。红结标出羁绊，金线亮起时双将接招。牌底金焰表示攻速强化。字环上的「诗」代表诗韵，「醉」代表醉剑。长按牌面查看层数。</p>
    <p class="copy"><b>共享字觉醒</b>两位不同武将共用一张 ${game.terms.hubStar} 星或更高的字牌，即可一起觉醒。墨池少需 1 星，差 1 星时星标微亮。断开后重新判定。双 7 星的武将也能独立觉醒。</p>
  </div>${warPanel(game)}`,
    { roster: true }
  );
}
function tacticInfo(game) {
  const s = game.s,
    t = game.terms.tactic;
  const c = s.court;
  const deputy = game.terms.edictTwin
    ? '<p class="copy"><b>日月当空</b>副诏与主战法同时施放，整备时可改选。</p><div class="deputy-list">' +
      rules.fields
        .filter((f) => f !== s.field)
        .map(
          (f) =>
            `<button data-do="deputy" data-id="${f}" aria-pressed="${f === c.deputy}" ${s.phase !== 'prep' || f === c.deputy ? 'disabled' : ''}>${f} · ${rules.battlefields[f].name}</button>`
        )
        .join('') +
      '</div>'
    : '';
  const edict = game.terms.edictDouble
    ? `<p class="copy">再施法 ${3 - ((c.tacticCasts || 0) % 3)} 次触发御诏双发。</p>`
    : '';
  return detail(
    s.field + ' · ' + s.run.fieldLevel + ' 级',
    `${s.landform ? `<p class="copy"><b>地利</b>${t.terrain}点路上的标记可看详情。</p>` : ''}<p class="copy">${t.passive}</p><div class="spec"><h3>${t.name} · 基础冷却 ${t.cd} 秒</h3>
    <p>${t.effect}</p>${game.terms.edict ? `<p>急诏 · 冷却已缩短 25%，施法后余敌易伤 6 秒。${game.terms.order ? '敕令 · 出战将技能立即就绪，下一次出招免冷却。' : ''}</p>` : ''}<small>${s.tactic ? '还有 ' + Math.ceil(s.tactic) + ' 秒' : '已经就绪'}，有敌人时点按战法释放。</small></div>${deputy}${edict}`
  );
}
function guideContent(game) {
  return `${lessons.entry}
    <p class="copy"><b>守卫王城</b>敌军从「敌」进攻${game.ruler.name}。城门下的红格表示体力。普通敌军进城扣 1 点，敌将扣 3 点，击退敌将可回复 1 点。</p>
    <p class="copy"><b>驰援与虎符</b>每掉 1 点体力，阿斗获得换牌价三分之一的桃子，其他国君为四分之一，向上取整。城楼上方的虎符会在致命时出兵驱敌。阿斗选「托孤死守」可重铸虎符。「背水」会禁用虎符，点城门查看详情。</p>
    <p class="copy"><b>军府</b>国君每升一阶解锁两策，每层任选其一，换策免费。开始布阵后更改策论，下局生效。纯净无尽没有局外加成，另记最佳成绩，同样能获得军功、点亮字谱。点军府上方的军功可查本局明细。</p>
    <p class="copy"><b>久战</b>一波超过 90 秒后，敌军会逐渐抵抗击退。减速和眩晕仍生效。</p>
    <p class="copy"><b>字谱</b>实际出战的名将、羁绊、觉醒和击破的敌将会在结算时入谱。名将同局只记一次出战，击破和出战提升印绶。字谱越丰富，下一局全军会心越强。印绶三阶点亮淡金印，五阶换朱砂印。字环和牌角只改变外观。</p>
    <p class="copy"><b>古碑</b>有时会在贴近弯道的阵位发现「碑」字标记。碑上已有一枚固定的二星字牌。向旁边开格就能拼将，同字同星可以往碑上合。</p>
    <p class="copy"><b>战功榜</b>点「当前阵势」或查看战报，可看本局每位名将和各兵种的实际伤害、击破与会心。离阵后的战功也会保留。</p>
    <p class="copy"><b>军功</b>每破一波 +${rules.waveMerit}，击退敌将 +4，最长连营从第 2 将起每将 +4，每位不同名将觉醒 +8。首次入谱的名将 +8、羁绊 +12、觉醒 +15、敌将 +6。失守自动结算，破 ${rules.retireWaves} 波或坚守满 ${rules.retireAt} 秒即可收兵。</p>
    <p class="copy"><b>摆牌</b>点选一张牌再点目标，也能拖放。首波整备不限时，点「开战」迎敌。破波后休整 4 秒，敌将波后 6 秒，点顶部军情可速开。选牌和拖牌时可以从容调整阵形。异牌换位，同字同星合并升星，最高 7 星。「合」表示场上或兵营有匹配牌，选中后虚线圈出可合位置。</p>
    <p class="copy"><b>快捷操作</b>选中有同字同星目标的牌时，兵营上方出现「合星」按钮。金框标出升级方向，场上主力优先吸收兵营牌。上阵、留牌和开地可点选或拖放。选中铲子后，绿框标出挖残营时一并开启的地块。也能长按牌、敌人或地块查看详情。</p>
    <p class="copy"><b>成将</b>兵牌单独出战。将字须在战场横向从左到右或纵向从上到下紧邻成名，才能出战。同一字可以参与多个姓名。字阵完成后会直接按规则出战，不提前揭示姓名。「将」字环显示技能充能。</p>
    <p class="copy"><b>双字升星</b>前字主普攻和攻速，后字主绝技威力和冷却。共用字按姓名顺序分别生效。排成「李白起」，升「白」就能同时强化李白的绝技和白起的普攻。</p>
    <p class="copy"><b>珠联璧合</b>双字同星时，两字之间亮起合纹，绝技冷却额外缩短 ${percent(rules.harmonyBonus(1))}～${percent(rules.harmonyBonus(rules.MAX_STAR))}。单字升星会暂时拆开合纹，另一字追平就能恢复。合璧与觉醒可以同时生效。</p>
    <p class="copy"><b>整批征兵</b>每次用桃子换五张，剩下的牌会被替换。价格逐批上涨，刘恒前 ${game.s.run?.policy === undefined ? 10 : rules.weiSupply.batches} 批不涨价。钦点牌在对应牌池权重 ×${rules.weight}，命中显示「钦」印。击破主将后未入场的护卫撤退。破波时领取整笔军粮，击破和守城仍有额外补给。铲子随机出现，挖残营能额外开相邻两格。</p>
    <p class="copy"><b>留牌与影</b>最右的「留」格不会刷新。「影」能在原位复制同星的兵牌或将字。</p>
    <p class="copy"><b>连营与羁绊</b>共享字相连的武将每多一位，整支连营伤害再乘 1.28。断开后按剩余连通情况重算。双将同场便能结缘，只有关羽和项羽须同营。点牌看红结，长按看接招条件。金线亮起、朱印落下，就是两位名将出手配合了。</p>
    <p class="copy"><b>觉醒</b>两字都达到 7 星，或一个 ${game.terms.hubStar} 星及以上的共享字同时连出不同武将时，技能冷却缩短 20% 并解锁专属能力。差 1 星时星标微亮，墨池少需 1 星，达标后整营伤害再提高 8%。</p>
    <p class="copy"><b>中后期</b>第 3 波起，已出战武将的相关字更易抽到。第 6 波起有机会直接抽到 2 星字牌。第 24 至 43 波，敌军逐渐抵抗控制和按生命上限计算的战法伤害。第 47 波起，控制抗性进一步提高。</p>
    <p class="copy"><b>战场</b>随机或在军府自选，整备时点战法查看详情，迎敌时点主按钮释放。危急时战法会亮起红金色提示。高台加射程，聚灵加速，选「开山劈石」才能挖开山石，藏宝格可取补给。</p>
    <p class="copy"><b>路段</b>敌军涉水减速 30%，过隘口多受 25% 伤害，下急坡加速 25%。火油段使灼烧、流血与火攻伤害提高 20%。点路上的标记可看说明。</p>
    <p class="copy"><b>合力减速</b>绊马索、骑兵和武将的减速可以叠加。最强的一项全额生效，其余效果打折，同一招只刷新时间。地形另算。点敌人可看实际减速。</p>
    <p class="copy"><b>红圈闪避</b>敌将读条时战场会放慢。点被锁牌可闪到最近的安全空格。满格时可点虚线格合星，或点青色角标换位、撤回兵营。红圈锁定原格，换进去的牌也可能受影响。</p>
    <h3>兵牌</h3>${basics.map(troop).join('')}
    <h3>敌军</h3>${Object.keys(foes).map(enemy).join('')}
    <div class="dialog-actions">${button('back', '返回', 'green')}</div>`;
}

export { cellInfo, courtInfo, rosterInfo, tacticInfo, waveInfo, guideContent };
