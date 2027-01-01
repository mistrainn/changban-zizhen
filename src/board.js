// 棋盘、连营和选中提示。只在阵形变化时重建牌面，技能冷却可逐帧更新。
import * as rules from './rules.js';
import * as plaque from './plaque.js';
import { prepareSkills } from './art.js';
import { FIELD, STASH, SHADOW, TOOL } from './field.js';
import { soldiers } from './units.js';
import { $, set, icon, face, landmark, placeName, roadLabel, harmonyShift } from './ui.js';
import { statusLine } from './emblems.js';
import { seal as rankSeal, stampText } from './hall.js';

const rosterWord = (game, n) =>
  game.buffs.length
    ? game.buffs.length + ' 羁绊'
    : n > 1
      ? '连营 ' + n
      : '空位 ' + game.s.open.filter((v, i) => v && !game.s.slots[i]).length;
function campHint(game) {
  const { run, draws } = game.s;
  const parts = [];
  if (run.picks.length)
    parts.push('钦点 ' + run.picks.join('·') + ' ×' + rules.weight, '命中 ' + (run.hits || 0));
  if (game.terms.rebate) parts.push(game.rebateDue ? '下批返半价' : 3 - (draws % 3) + ' 批返桃');
  return parts.join('　') || '选择牌面';
}
function nameHint(towers, cell) {
  const heroes = towers.filter((t) => t.hero);
  const axes = heroes.map((t) => t.k + (t.left === cell ? '兵锋' : '绝技'));
  if (heroes.length === 1 && heroes[0].harmony)
    axes.push('合璧冷却 −' + Math.round(100 * heroes[0].harmony) + '%');
  else if (heroes.length === 1 && heroes[0].bonds.length) axes.push(heroes[0].bonds[0].name);
  return axes.join(' · ');
}
function updateHint(game, selected, shift) {
  $('tierBar').hidden = selected >= 0;
  $('hint').hidden = selected < 0;
  const u = game.s.slots[selected];
  const towers = game.byCell[selected] || [];
  const info = nameHint(towers, selected) || statusLine(towers);
  const hub = towers.some((t) => t.hubs.includes(selected));
  const level = u && rules.effectiveLevel(u, game.s.hexes[selected]);
  const threshold = game.hubThreshold(selected);
  const camp = u?.k === TOOL ? game.s.ground.indexOf('camp') : -1;
  const digHint =
    camp >= 0 && rules.campNeighbors(game.s, camp).length ? '挖残营，绿框一并开启' : '点选未开地格';
  const action = hub
    ? level >= threshold
      ? '枢纽已觉醒'
      : '枢纽还差 ' + (threshold - level) + ' 星'
    : u?.k === SHADOW
      ? '选择同星牌复制'
      : u?.k === TOOL
        ? game.buildsLeft
          ? (game.terms.buildTerrain ? '自选地形' : '普通地筑台') + ' · 剩 ' + game.buildsLeft + ' 次'
          : digHint
        : u?.k + ' · ' + u?.lv + ' 星';
  const hint = game.threatened(selected)
    ? '青角可换位 · 红圈留在原格'
    : shift ||
      (hub && level < threshold
        ? [action, info.split(' · ')[0]].filter(Boolean).join(' · ')
        : info || action);
  $('hint').classList.toggle('writ-live', !u && !!game.s.run.picks.length);
  set('hint', u ? hint : campHint(game));
}
function showQuick(game, selected, choice) {
  const go = $('quickGo');
  $('quick').hidden = !choice;
  $('lineup').classList.toggle('selecting', !!choice);
  go.hidden = !choice;
  if (!choice) {
    delete go.dataset.to;
    delete go.dataset.from;
    go.classList.remove('absorb');
    go.removeAttribute('aria-label');
    set('quickVerb', '');
    set('quickPlace', '');
    return;
  }
  const { from, to } = choice,
    absorb = from !== selected,
    other = absorb ? from : to;
  const at = placeName(other),
    detail = game.s.slots[other];
  go.classList.toggle('absorb', absorb);
  go.dataset.to = to;
  go.dataset.from = from;
  set('quickVerb', '合星');
  set('quickPlace', at);
  go.setAttribute(
    'aria-label',
    (absorb ? '合星吸入' : '合星到') + at + '，' + detail.k + ' ' + detail.lv + ' 星'
  );
}

export function createBoardView(slots, emblems) {
  let links = [],
    warnedCells,
    shift;
  function render(game, profile, scene, quietFX, moveResult) {
    const s = game.s,
      plan = plaque.layout(game);
    // 读档时首轮布阵先于画布初始化，提前取图才能赶上首招。
    prepareSkills(game.towers, quietFX);
    plaque.mount($('mounts'), plan);
    for (const [i, b] of slots.entries()) {
      const field = i < FIELD,
        u = s.slots[i],
        ts = game.byCell[i] || [],
        road = game.road.has(i);
      const roadName = road && roadLabel(game, i);
      b.hidden = b.disabled = road && !roadName;
      b.classList.toggle('road-node', !!roadName);
      b.classList.toggle('locked', field && !road && !s.open[i]);
      b.classList.toggle('opened', field && s.open[i]);
      b.classList.toggle('voided', !u && !field);
      const ground = rules.terrain[s.ground[i]];
      b.dataset.ground = s.ground[i] || '';
      b.classList.toggle('stash', i === STASH);
      if (field) {
        b.classList.remove('glint', 'welding');
        plaque.decorate(b, i, plan);
      }
      b.classList.toggle(
        'blessed',
        ts.some((t) => t.bonds.length)
      );
      b.classList.toggle(
        'divine',
        ts.some((t) => t.awake)
      );
      b.classList.toggle(
        'supported',
        ts.some((t) => t.advice)
      );
      b.classList.toggle('frozen', s.hexes[i]?.skill === 'sima');
      b.classList.toggle(
        'conduit',
        ts.some((t) => t.hubs.includes(i))
      );
      const nearAwake = ts.some(
        (t) =>
          !t.awake &&
          !t.isolated &&
          t.hubs.includes(i) &&
          rules.effectiveLevel(u, s.hexes[i]) === game.hubThreshold(i) - 1
      );
      b.classList.toggle('hub-near', nearAwake);
      const name = ts
        .filter((t) => t.hero)
        .map((t) => t.k + (t.left === i ? '前字，主兵锋' : '后字，主绝技') + (t.harmony ? '，珠联璧合' : ''))
        .join('、');
      const ink = rankSeal(
        Math.max(0, ...ts.filter((t) => t.hero).map((t) => rules.rank(profile.book.heroes[t.k])))
      );
      const label = road
        ? roadName || '道路'
        : u
          ? u.k === TOOL
            ? '铲子'
            : u.k + u.lv + '星 ' + (name || (!soldiers[u.k] ? '未激活' : ''))
          : s.open[i]
            ? '空位'
            : field
              ? '未开地块'
              : '空位';
      const marked = !field && !!u?.writ;
      const badge =
        (nearAwake ? '枢纽还差一星觉醒，' : '') +
        (u?.stele ? '古碑，固定阵位，' : '') +
        (ink ? ink + '印，' : '');
      const cardKey = badge + label + (ground?.mark || '') + ts.length + (marked ? '钦' : '');
      if (b.dataset.card === cardKey) continue;
      b.dataset.card = cardKey;
      b.classList.toggle('stele', !!u?.stele);
      if (ink) b.dataset.seal = ink;
      else delete b.dataset.seal;
      const at =
        i === STASH
          ? '留牌位'
          : field
            ? `第${rules.row(i) + 1}行第${rules.col(i) + 1}列`
            : `兵营${i - FIELD + 1}`;
      b.setAttribute(
        'aria-label',
        at + '，' + (marked ? '钦点命中，' : '') + (ground?.title || '') + badge + label
      );
      b.innerHTML = road
        ? ''
        : u
          ? face(u, ts)
          : !field
            ? ''
            : s.open[i]
              ? '<span class="pad"></span>'
              : '<span class="earth"></span>' + icon('shovel', 'dig');
      if (ink)
        b.querySelector('.piece').insertAdjacentHTML(
          'beforeend',
          '<i class="seal-corners" aria-hidden="true"></i>'
        );
      if (marked)
        b.querySelector('.piece').insertAdjacentHTML(
          'beforeend',
          '<i class="writ-mark" aria-hidden="true">钦</i>'
        );
      if (ground && s.open[i] && ['high', 'focus', 'inkwell', 'jade'].includes(s.ground[i])) {
        b.insertAdjacentHTML(
          'afterbegin',
          `<span aria-hidden="true" class="terrain-base ${s.ground[i] === 'jade' ? 'focus jade' : s.ground[i]}"></span>`
        );
        if (!u) b.insertAdjacentHTML('beforeend', landmark(s.ground[i], true));
        if (u && ['inkwell', 'jade'].includes(s.ground[i]))
          b.querySelector('.piece').insertAdjacentHTML(
            'beforeend',
            '<i class="ink-mark" aria-hidden="true">墨</i>'
          );
        if (u && s.ground[i] === 'high')
          b.querySelector('.piece').insertAdjacentHTML(
            'beforeend',
            '<i class="high-mark" aria-hidden="true">高</i>'
          );
      } else if (ground) b.insertAdjacentHTML('beforeend', landmark(s.ground[i]));
    }
    emblems.board(game);
    $('app').dataset.field = s.field;
    set('modeTag', stampText(s));
    $('office').classList.toggle('has-trials', !!s.run.trials.length);
    $('links').replaceChildren();
    if (scene) scene.plaques = plan;
    const weld = new Map();
    const before = new Map(links.map(({ t }) => [t.key, t]));
    links = game.towers
      .filter((t) => t.hero)
      .map((t) => {
        const node = plaque.seal($('links'), t, plan);
        const old = before.get(t.key);
        if (moveResult && !quietFX && t.harmony && !old?.harmony) node.classList.add('united');
        node.classList.toggle('disrupted', !!(s.hexes[t.left] || s.hexes[t.right]));
        const ink = rankSeal(rules.rank(profile.book.heroes[t.k]));
        if (ink) {
          node.dataset.ink = ink;
          node.title = t.k + ' · ' + ink + '印';
        }
        if (moveResult && !quietFX && (moveResult.formed?.includes(t) || (t.awake && !old?.awake))) {
          node.classList.add('stamping');
          for (const i of plan.cells.get(t.left)?.group.ids || []) {
            const sign = i === t.left ? -1 : i === t.right ? 1 : 0;
            if (sign || !weld.has(i))
              weld.set(i, { x: t.vertical ? 0 : sign * 0.12, y: t.vertical ? sign * 0.12 : 0 });
          }
        }
        return { node, t, ready: t.clock.skill <= 0 };
      });
    for (const [i, pull] of weld) {
      slots[i].style.setProperty('--pull-x', pull.x + 'em');
      slots[i].style.setProperty('--pull-y', pull.y + 'em');
      slots[i].classList.add('welding');
    }
    const count = links.filter((item) => !item.t.disabled).length;
    const awake = game.awakeCount;
    set(
      'stat',
      `${game.towers.filter((t) => !t.hero && !t.disabled).length}兵 ${count}将 · ${rosterWord(game, game.longest)}`
    );
    $('roster').classList.toggle('linked', game.longest >= 2);
    $('roster').classList.toggle('awakened', awake > 0);
    $('roster').setAttribute(
      'aria-label',
      `当前阵势，${$('stat').textContent}，觉醒 ${awake} 将，点击查看出战阵容和战功榜`
    );
    $('tacticIcon').setAttribute('href', '#i-' + { 官渡: 'fire', 八卦阵: 'hold', 虎牢关: 'stone' }[s.field]);
    const cost = game.cost || (s.court.review ? '大阅' : '免费');
    set('cost', cost);
    $('recruit').classList.toggle('gift', !game.cost);
    $('recruit').setAttribute('aria-label', (game.cost ? '花 ' + cost + ' 桃子' : cost) + '换五张，替换余牌');
    const works = $('works');
    const remaining = (s.court.gold || 0) + (s.court.works || 0);
    works.hidden = s.phase !== 'prep' || !remaining;
    if (!works.hidden) set('works', '营造 · ' + remaining);
  }
  function mark(game, scene, { selected, dragging }, step, canUndo) {
    const s = game.s,
      u = s.slots[selected];
    warnedCells = game.telegraph?.cells;
    const actions = game.mergeActions(selected),
      targets = actions.map((a) => (a.from === selected ? a.to : a.from)),
      escapes = game.escapeTargets(selected);
    const camp = !step && u?.k === TOOL ? s.ground.indexOf('camp') : -1;
    const extras = camp < 0 ? [] : game.checkMove(selected, camp).extra || [];
    const quick = !!u && !step && !dragging && game.active && actions.length > 0;
    const choice = quick ? actions[0] : null;
    shift = '';
    if (choice && game.heroCount(choice.to)) {
      const target = game.probe(choice.from, choice.to);
      shift =
        harmonyShift(game, target) ||
        (selected !== choice.to ? nameHint(target.after.byCell[choice.to], choice.to) : '');
    }
    showQuick(game, selected, choice);
    for (const [i, b] of slots.entries()) {
      b.classList.toggle('picked', i === selected);
      b.classList.toggle('held', i === selected && dragging);
      const highlight = !step || step.to === i;
      const pair =
        selected < 0 &&
        !step &&
        !dragging &&
        !!s.slots[i] &&
        !warnedCells?.includes(i) &&
        game.mergeActions(i).length > 0;
      b.classList.toggle('field-pair', pair);
      const match = highlight && targets.includes(i),
        escape = highlight && escapes.includes(i);
      b.classList.toggle('mergeable', match);
      b.classList.toggle('escape', escape);
      b.classList.toggle('suggested', (choice?.to === selected ? choice?.from : choice?.to) === i);
      if (pair || match || escape)
        b.setAttribute(
          'aria-description',
          pair
            ? '有同字同星牌'
            : match
              ? '可合星'
              : rules.mergeable(u, s.slots[i])
                ? '撤回兵营并合星'
                : s.slots[i]
                  ? '可换位，红圈仍留在原格'
                  : '可移出红圈'
        );
      else if (i === camp) b.setAttribute('aria-description', '挖残营，共开 ' + (extras.length + 1) + ' 格');
      else if (extras.includes(i)) b.setAttribute('aria-description', '开残营时一并打开');
      else if (!s.hexes[i]) b.removeAttribute('aria-description');
      b.classList.toggle('camp-extra', extras.includes(i));
      b.classList.toggle('diggable', highlight && u?.k === TOOL && !s.open[i] && game.onLand(i));
      b.setAttribute('aria-pressed', String(i === selected));
    }
    emblems.focus(game, dragging ? -1 : selected);
    updateHint(game, selected, shift);
    const cancel = selected >= 0;
    if ($('undo').classList.contains('cancel') !== cancel) {
      $('undo').classList.toggle('cancel', cancel);
      $('undo').innerHTML = cancel ? icon('cross') + '取消' : icon('back') + '撤销';
    }
    const prep = s.phase === 'prep';
    $('undo').hidden = !prep && !quick;
    $('undo').disabled = !cancel && (!prep || !canUndo);
    if (scene) scene.preview(game.byCell[selected]);
  }
  function lightPlaque(scene, t) {
    if (!scene || scene.reduced) return;
    for (const i of scene.plaques.cells.get(t.left)?.group.ids || []) slots[i].classList.add('glint');
  }
  function converge(a, b) {
    const start = slots[a].getBoundingClientRect(),
      end = slots[b].getBoundingClientRect();
    const flight = document.createElement('span');
    flight.className = 'merge-flight';
    flight.setAttribute('aria-hidden', 'true');
    flight.append(slots[a].querySelector('.piece').cloneNode(true));
    Object.assign(flight.style, {
      left: start.left + 'px',
      top: start.top + 'px',
      fontSize: start.width + 'px',
    });
    flight.style.setProperty('--tx', end.left - start.left + (end.width - start.width) / 2 + 'px');
    flight.style.setProperty('--ty', end.top - start.top + (end.height - start.height) / 2 + 'px');
    flight.addEventListener('animationend', (e) => {
      if (e.target === flight) flight.remove();
    });
    document.body.append(flight);
  }

  function refresh(game, scene, selected) {
    const rangeChanged = scene?.refreshRange(game.byCell[selected]);
    if (emblems.refresh(selected) || rangeChanged) updateHint(game, selected, shift);
    for (const link of links) {
      const { node, t } = link,
        ready = t.clock.skill <= 0;
      if (ready && !link.ready && !t.disabled) lightPlaque(scene, t);
      link.ready = ready;
      node.style.setProperty('--fill', Math.max(0, 1 - t.clock.skill / t.skillCd) * 100 + '%');
      node.classList.toggle('ready', ready);
      const mark = t.clock.order ? '令' : t.clock.verse ? '诗' : t.clock.drunk ? '醉' : t.awake ? '觉' : '将';
      if (node.dataset.king !== mark) node.dataset.king = mark;
    }
  }

  return {
    render,
    mark,
    refresh,
    lightPlaque,
    converge,
    warningsChanged: (game) => warnedCells !== game.telegraph?.cells,
  };
}
