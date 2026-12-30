/* 本地单机入口。操作只改变棋盘，武将联动由规则层重新判定。 */
(function (C) {
  'use strict';
  const {
    Game,
    Scene,
    Effects,
    FIELD,
    SIZE,
    COLS,
    ROWS,
    PACK,
    STASH,
    SHADOW,
    STEP,
    TOOL,
    VERSION,
    soldiers,
    basics,
    bosses,
    foes,
    partners,
    clone,
  } = C;
  const T = C.tutorial;
  const $ = (id) => document.getElementById(id);
  const icon = (id, extra = '') =>
    `<svg class="symbol ${extra}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const set = (id, text) => {
    const n = $(id);
    if (n && n.textContent !== String(text)) n.textContent = text;
  };
  const strTime = (n) =>
    [Math.floor(n / 60), Math.floor(n % 60)].map((x) => String(x).padStart(2, '0')).join(':');
  const button = (doWhat, label, style = '') =>
    `<button data-do="${doWhat}" class="btn ${style}">${label}</button>`;
  const blink = (node, cls) => {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  };
  const key = 'changban.grid.' + VERSION,
    optionsKey = 'changban.options.' + VERSION;
  let canSave = true;
  function read(k) {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null');
    } catch {
      canSave = false;
      return null;
    }
  }
  function store(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      canSave = false;
    }
  }
  const release = document.querySelector('meta[name="application-version"]').content;
  const archive = new C.Archive({
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  });
  const local = archive.open();
  const saved = local?.state || C.loadSave(read(key) ?? read('changban.grid.4'));
  let profile = local?.profile || C.newProfile();
  const options = read(optionsKey) || read('changban.options.4') || read('changban.options.3') || {};
  const pref = {
    best: Number.isFinite(options.best) ? Math.max(0, options.best) : 0,
    speed: [1, 2, 3].includes(options.speed) ? options.speed : 1,
    volume: Number.isFinite(options.volume) ? Math.min(1, Math.max(0, options.volume)) : 0.68,
    quietFX: options.quietFX ?? matchMedia('(prefers-reduced-motion:reduce)').matches,
    sound: options.sound !== false,
    numbers: options.numbers !== false,
  };
  if (!local) profile.records.normal = Math.floor(pref.best);
  let lastBest = 0,
    receipt = null,
    replayed = false;
  let lesson = T.initial(local, !!saved || !!pref.best || !!archive.last),
    practice = null,
    coach;
  const currentTask = () => (lesson === 'board' ? T.task(game.s) : null);
  function finishBoardIfDone() {
    if (lesson !== 'board' || currentTask()) return;
    lesson = 'first';
    if (practice) queueMicrotask(() => practiceReport());
  }
  function teach() {
    if (!coach || (lesson !== 'board' && !coach.step)) return;
    coach.render(currentTask(), {
      selected,
      practice: !!practice,
      speed: pref.speed,
      dragging: !!drag?.moved,
      mobs: game.s.mobs.length,
    });
  }
  const best = () => C.bestWaves(profile, C.recordKey(game.s));
  function save() {
    if (practice) return;
    if (!replayed) C.recordProgress(profile, game.s);
    if (!archive.save(profile, game.s, lesson)) {
      if (archive.conflict) {
        if (overlay !== 'stale') queueMicrotask(staleSave);
      } else canSave = false;
    }
    saveAfter = 0;
  }
  function staleSave() {
    if (overlay === 'stale' || !archive.conflict) return;
    if (practice) leavePractice();
    previous = '';
    modal(
      'stale',
      '另一页更新了存档',
      `<p class="copy">本页已停止写入，以免覆盖更新的军功和战局。可以导出本页备份，或重新载入最新进度。</p>
      <div class="dialog-actions">${button('export', '导出本页')}${button('latest', '载入最新', 'green')}</div>`
    );
  }
  const slots = [],
    sfx = new Effects(),
    emblems = new C.Emblems(slots);
  const rosterWord = (n) =>
    game.buffs.length
      ? game.buffs.length + ' 羁绊'
      : n > 1
        ? '连营 ' + n
        : '空位 ' + game.s.open.filter((v, i) => v && !game.s.slots[i]).length;
  const aiming = () => !!(drag?.moved && game.s.slots[drag.i]);
  const shorten = (n) => (n >= 10000 ? (n / 10000).toFixed(n < 100000 ? 1 : 0) + '万' : Math.ceil(n));
  let game,
    scene,
    overlay = '',
    previous = '',
    toImport = null;
  let started = false,
    lastFrame = 0,
    delta = 0,
    saveAfter = 0,
    hpPrev = -1,
    foodPrev = -1;
  let selected = -1,
    selectedId = null,
    drag = null,
    previewIndex = -1,
    noticeTimer;
  let undo = [],
    changed = false,
    lastFocus = null,
    pressedInDialog = false;
  const seen = new Set();
  let links = [],
    holdTimer,
    warnedCells,
    quickPress;
  let urgent = '',
    lastDanger = -Infinity,
    grace = 0,
    dangerGrace = 0,
    breath = null,
    waveHUD;
  // 一波险情只减速一次。离开危险八秒后，下波敌军重新给出反应时间。
  const battleTempo = () =>
    game.s.phase === 'fight'
      ? C.battleRate(pref.speed, {
          dragging: aiming(),
          locked: game.boss?.prep > 0,
          returning: grace > 0,
          guard: dangerGrace > 0 || game.s.court.line !== null,
        })
      : 1;
  const randomSeed = () => ((Date.now() >>> 0) ^ Math.floor(Math.random() * 4294967296)) >>> 0 || 11;
  const routeKey = (s) => s.path.join('.');
  function newRun() {
    const old = game?.s;
    for (let n = 0; n < 100; n++) {
      const g = new Game(randomSeed(), notify, null, profile);
      if (
        !profile.history.includes(g.s.seed) &&
        !seen.has(routeKey(g.s)) &&
        (!old || old.open.some((v, i) => v !== g.s.open[i]))
      )
        return g;
    }
    return new Game(randomSeed(), notify, null, profile);
  }
  function notice(message, ms = 1600) {
    clearTimeout(noticeTimer);
    const box = $('notice');
    box.hidden = false;
    box.textContent = message;
    noticeTimer = setTimeout(() => (box.hidden = true), ms);
  }

  function face(u, ts = []) {
    const k = u.k,
      tool = k === TOOL,
      d = soldiers[k];
    const cls = tool
      ? 'tool'
      : k === SHADOW
        ? 'shadow'
        : d
          ? 'basic'
          : ts.length
            ? 'word awake' + (ts.length > 1 ? ' hub' : '')
            : 'word';
    const rank = tool ? '开格' : (d || ts.length ? icon('star') : '') + u.lv;
    const art =
      {
        弓: 'inkbow',
        刀: 'blade',
        枪: 'lance',
        骑: 'steed',
        谋: 'fan',
        索: 'camp',
        铲: 'shovel',
        影: 'knot',
      }[k] || 'scroll';
    return `<span class="piece ${cls}" ${tool ? '' : 'data-lv="' + u.lv + '"'} ${d ? 'style="--paint:' + d.color + '"' : ''}>${icon(art, 'watermark')}<span class="letter">${k}</span><span class="rank">${rank}</span></span>`;
  }
  function drawGrid(moveResult) {
    const s = game.s,
      plan = C.plaque.layout(game);
    C.plaque.mount($('mounts'), plan);
    for (const [i, b] of slots.entries()) {
      const field = i < FIELD,
        u = s.slots[i],
        ts = game.byCell[i] || [],
        road = game.road.has(i);
      const roadName = road && C.roadTitle(s, i);
      b.hidden = b.disabled = road && !roadName;
      b.classList.toggle('road-node', !!roadName);
      b.classList.toggle('locked', field && !road && !s.open[i]);
      b.classList.toggle('opened', field && s.open[i]);
      b.classList.toggle('voided', !u && !field);
      const ground = C.terrain[s.ground[i]];
      b.dataset.ground = s.ground[i] || '';
      b.classList.toggle('stash', i === STASH);
      if (field) {
        b.classList.remove('glint', 'welding');
        C.plaque.decorate(b, i, plan);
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
          C.effectiveLevel(u, s.hexes[i]) === game.hubThreshold(i) - 1
      );
      b.classList.toggle('hub-near', nearAwake);
      const name = ts
        .filter((t) => t.hero)
        .map((t) => t.k)
        .join('、');
      const ink = C.seal(
        Math.max(0, ...ts.filter((t) => t.hero).map((t) => C.rank(profile.book.heroes[t.k])))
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
        i === STASH ? '留牌位' : field ? `第${C.row(i) + 1}行第${C.col(i) + 1}列` : `兵营${i - FIELD + 1}`;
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
      if (ground && s.open[i] && ['high', 'focus', 'inkwell'].includes(s.ground[i])) {
        b.insertAdjacentHTML(
          'afterbegin',
          `<span aria-hidden="true" class="terrain-base ${s.ground[i]}"></span>`
        );
        if (u && s.ground[i] === 'inkwell')
          b.querySelector('.piece').insertAdjacentHTML(
            'beforeend',
            '<i class="ink-mark" aria-hidden="true">墨</i>'
          );
        if (u && s.ground[i] === 'high')
          b.querySelector('.piece').insertAdjacentHTML(
            'beforeend',
            '<i class="high-mark" aria-hidden="true">高</i>'
          );
      } else if (ground)
        b.insertAdjacentHTML(
          'beforeend',
          `<span class="landmark">${icon(s.ground[i] === 'camp' ? 'ruins' : s.ground[i])}<b>${ground.mark}</b></span>`
        );
    }
    waveHUD.board(s, slots);
    emblems.board(game);
    $('app').dataset.field = s.field;
    set('modeTag', C.stampText(s));
    $('office').classList.toggle('has-trials', !!s.run.trials.length);
    $('links').replaceChildren();
    if (scene) scene.plaques = plan;
    const weld = new Map();
    const awakeBefore = new Set(links.filter((l) => l.t.awake).map((l) => l.t.key));
    links = game.towers
      .filter((t) => t.hero)
      .map((t) => {
        const node = C.plaque.seal($('links'), t, plan);
        node.classList.toggle('disrupted', !!(s.hexes[t.left] || s.hexes[t.right]));
        const ink = C.seal(C.rank(profile.book.heroes[t.k]));
        if (ink) {
          node.dataset.ink = ink;
          node.title = t.k + ' · ' + ink + '印';
        }
        if (
          moveResult &&
          !pref.quietFX &&
          (moveResult.formed?.includes(t) || (t.awake && !awakeBefore.has(t.key)))
        ) {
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
      `${game.towers.filter((t) => !t.hero && !t.disabled).length}兵 ${count}将 · ${rosterWord(game.longest)}`
    );
    $('roster').classList.toggle('linked', game.longest >= 2);
    $('roster').classList.toggle('awakened', awake > 0);
    $('roster').setAttribute(
      'aria-label',
      `当前阵势，${$('stat').textContent}，觉醒 ${awake} 将，点击查看出战阵容和战功榜`
    );
    $('tacticIcon').setAttribute('href', '#i-' + { 官渡: 'fire', 八卦阵: 'hold', 虎牢关: 'stone' }[s.field]);
    set('cost', game.cost);
    $('recruit').setAttribute('aria-label', `花 ${game.cost} 桃子换五张，替换余牌`);
    drawMarks();
    if (scene) scene.draw(0);
  }
  function campHint() {
    const { run, draws } = game.s;
    const parts = [];
    if (run.picks.length)
      parts.push('钦点 ' + run.picks.join('·') + ' ×' + C.weight, '命中 ' + (run.hits || 0));
    if (game.terms.rebate) parts.push(game.rebateDue ? '下批返半价' : 3 - (draws % 3) + ' 批返桃');
    return parts.join('　') || '点选或拖动 · 长按查看';
  }
  function updateHint() {
    const u = game.s.slots[selected];
    const info = C.statusLine(game.byCell[selected] || []);
    const hub = game.byCell[selected]?.some((t) => t.hubs.includes(selected));
    const level = u && C.effectiveLevel(u, game.s.hexes[selected]);
    const threshold = game.hubThreshold(selected);
    const camp = u?.k === TOOL ? game.s.ground.indexOf('camp') : -1;
    const digHint =
      camp >= 0 && C.campNeighbors(game.s, camp).length ? '挖残营，绿框一并开启' : '点选未开地格';
    const action = hub
      ? level >= threshold
        ? '枢纽已觉醒'
        : '枢纽还差 ' + (threshold - level) + ' 星'
      : u?.k === SHADOW
        ? '选择同星牌复制'
        : u?.k === TOOL
          ? game.buildsLeft
            ? '普通地筑台 · 剩 ' + game.buildsLeft + ' 次'
            : digHint
          : u?.k + ' · ' + u?.lv + ' 星';
    const hint = game.threatened(selected)
      ? '青角可换位 · 红圈留在原格'
      : hub && level < threshold
        ? [action, info.split(' · ')[0]].filter(Boolean).join(' · ')
        : info || action;
    $('hint').classList.toggle('writ-live', !u && !!game.s.run.picks.length);
    set('hint', u ? hint : campHint());
  }
  const placeName = (i) =>
    i < FIELD
      ? C.row(i) + 1 + '行' + (C.col(i) + 1) + '列'
      : i === STASH
        ? '留牌位'
        : '兵营 ' + (i - FIELD + 1);
  const visiblePreview = (towers) =>
    towers?.filter(
      (t) => !t.hero || game.knownHero(t.k, profile.book.heroes) || game.towers.some((x) => x.k === t.k)
    );
  function showQuick(choice) {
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
  function drawMarks() {
    const s = game.s,
      u = s.slots[selected],
      step = currentTask();
    warnedCells = game.telegraph?.cells;
    const actions = game.mergeActions(selected),
      targets = actions.map((a) => (a.from === selected ? a.to : a.from)),
      escapes = game.escapeTargets(selected);
    const camp = !step && u?.k === TOOL ? s.ground.indexOf('camp') : -1;
    const extras = camp < 0 ? [] : game.checkMove(selected, camp).extra || [];
    const quick = !!u && !step && !drag?.moved && game.active && actions.length > 0;
    const choice = quick ? actions[0] : null;
    showQuick(choice);
    for (const [i, b] of slots.entries()) {
      b.classList.toggle('picked', i === selected);
      b.classList.toggle('held', i === selected && !!drag?.moved);
      const highlight = !step || step.to === i;
      const pair =
        selected < 0 &&
        !step &&
        !drag?.moved &&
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
              : C.mergeable(u, s.slots[i])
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
    emblems.focus(game, drag?.moved ? -1 : selected);
    updateHint();
    const cancel = selected >= 0;
    if ($('undo').classList.contains('cancel') !== cancel) {
      $('undo').classList.toggle('cancel', cancel);
      $('undo').innerHTML = cancel ? icon('cross') + '取消' : icon('back') + '撤销';
    }
    const prep = s.phase === 'prep';
    $('undo').hidden = !prep && !quick;
    $('undo').disabled = !cancel && (!prep || !undo.length);
    if (scene) scene.preview(game.byCell[selected]);
    teach();
  }
  function clearTarget() {
    slots[previewIndex]?.classList.remove('target', 'invalid');
    previewIndex = -1;
    $('reticle').hidden = true;
  }
  function select(i) {
    selected = i;
    selectedId = game.s.slots[i]?.id;
    clearTarget();
    if (i >= 0) $('notice').hidden = true;
    drawMarks();
    if (breath) updateHUD();
  }
  function preview(i) {
    if (i === previewIndex) return;
    clearTarget();
    previewIndex = i;
    let valid = false,
      verb = '松开取消',
      destination = i;
    const u = game.s.slots[selected],
      to = game.s.slots[i];
    if (i >= 0 && i !== selected && u) {
      const step = currentTask();
      const offTarget = step && step.to !== i;
      const { from, to: dest } = game.cardAction(selected, i);
      const result = offTarget ? { error: true } : game.probe(from, dest);
      valid = !result.error;
      slots[i].classList.add('target');
      slots[i].classList.toggle('invalid', !valid);
      if (result.type === 'merge') destination = dest;
      if (destination < FIELD) {
        const r = $('reticle');
        r.hidden = false;
        r.classList.toggle('bad', !valid);
        r.style.transform = `translate(${C.col(destination) * 100}%,${C.row(destination) * 100}%)`;
      }
      verb = valid
        ? {
            swap: '换出「' + to?.k + '」',
            move: i === STASH ? '保留此牌' : '放置',
            merge: '升至 ' + (u.lv + 1) + ' 星',
            dig: result.extra
              ? '开营 ' + (1 + result.extra.length) + ' 格'
              : result.built
                ? '筑高台'
                : '开' + (C.terrain[game.s.ground[i]]?.title || '地'),
            copy: '复制「' + to?.k + '」',
          }[result.type]
        : offTarget
          ? '移到亮格'
          : to?.stele
            ? '古碑固定'
            : game.road.has(i)
              ? '道路禁放'
              : game.s.ground[i] === 'rock'
                ? '山石禁放'
                : i < FIELD && !game.s.open[i]
                  ? '需要铲子'
                  : '不可放置';
      // 未发现的姓名不会在试探时泄露。
      const next = result.after?.byCell[dest];
      if (result.type === 'merge') {
        if (dest === selected) verb = '吸入升至 ' + (u.lv + 1) + ' 星';
        else if (dest >= FIELD && selected < FIELD) verb = '撤回合星';
      }
      scene.preview(visiblePreview(next), result.after);
    } else scene.preview(game.byCell[selected]);
    if (drag?.moved) {
      $('ghost').classList.toggle('bad', !valid);
      const place = i < 0 || i === selected ? '移到目标格' : placeName(destination);
      set('dropVerb', verb);
      set('dropPlace', place);
    }
  }
  function preferences() {
    sfx.configure(pref.sound, pref.volume);
    if (scene) scene.reduced = pref.quietFX;
    document.body.classList.toggle('quiet', pref.quietFX);
    $('sound').innerHTML = icon(pref.sound ? 'speaker' : 'muted');
    $('sound').setAttribute('aria-pressed', String(pref.sound));
    $('coachSound').innerHTML = $('sound').innerHTML;
    $('coachSound').setAttribute('aria-pressed', String(pref.sound));
    document.querySelectorAll('[data-rate]').forEach((btn) => {
      const same = Number(btn.dataset.rate) === pref.speed;
      btn.classList.toggle('on', same);
      btn.setAttribute('aria-pressed', String(same));
    });
    if (!practice) store(optionsKey, pref);
  }
  function updateHUD() {
    teach();
    const s = game.s;
    if (warnedCells !== game.telegraph?.cells) {
      drawMarks();
      if (drag?.moved) {
        const target = previewIndex;
        clearTarget();
        preview(target);
      }
    }
    if (s.life !== hpPrev) {
      hpPrev = s.life;
      emblems.health(game);
    }
    if (emblems.refresh(selected)) updateHint();
    if (s.food !== foodPrev) {
      set('food', s.food);
      if (foodPrev >= 0 && s.food > foodPrev) blink($('food').parentElement, 'earn');
      foodPrev = s.food;
    }
    set('record', Math.max(best(), replayed ? 0 : C.clearedWaves(s)) + ' 波');
    set('kills', s.kills);
    const danger = C.tacticHint(game, urgent === '敌军逼城');
    if (s.phase !== 'fight' || s.tactic > 0) lastDanger = -Infinity;
    if (!danger) dangerGrace = 0;
    else {
      if (s.time - lastDanger > 8) {
        dangerGrace = pref.speed > 1 ? 1.8 : 0;
        sfx.play('urgent');
      }
      lastDanger = s.time;
    }
    if (urgent !== danger) {
      urgent = danger;
      $('capital').classList.toggle('peril', danger === '敌军逼城');
    }
    if (breath) syncBreath();
    waveHUD.render(game, slots, battleTempo(), breath, urgent, pref.speed, selected);
    const recruit = $('recruit'),
      poor = s.food < game.cost;
    recruit.style.setProperty('--funds', Math.min(1, s.food / game.cost));
    if (!poor && recruit.classList.contains('dim') && s.phase === 'fight' && !pref.quietFX)
      blink(recruit, 'funded');
    recruit.classList.toggle('dim', poor);
    for (const link of links) {
      const { node, t } = link,
        ready = t.clock.skill <= 0;
      if (ready && !link.ready && !t.disabled) lightPlaque(t);
      link.ready = ready;
      node.style.setProperty('--fill', Math.max(0, 1 - t.clock.skill / t.skillCd) * 100 + '%');
      node.classList.toggle('ready', ready);
      const mark = t.clock.order ? '令' : t.clock.verse ? '诗' : t.clock.drunk ? '醉' : t.awake ? '觉' : '将';
      if (node.dataset.king !== mark) node.dataset.king = mark;
    }
  }
  function updateDiscoveries() {
    const s = game.s,
      unread = C.inProgress(s) && !replayed ? C.totalFinds(C.firstFinds(profile, s.run.log)) : 0;
    const office = $('office');
    const unlock = C.pendingUnlocks(profile, s).length > 0;
    office.classList.toggle('has-unlock', unlock && !unread);
    office.classList.toggle('new-find', unread > 0);
    office.dataset.finds = unread;
    const info = [unread ? unread + ' 项字谱新发现' : '', unlock ? '有新内容可解锁' : ''].filter(Boolean);
    office.title = '军府 · ' + (info.join('，') || '备战与山河字谱');
    office.setAttribute('aria-label', office.title);
  }
  function lightPlaque(t) {
    if (!scene || scene.reduced) return;
    for (const i of scene.plaques.cells.get(t.left)?.group.ids || []) slots[i].classList.add('glint');
  }
  function notify(ev, p) {
    if (ev === 'discovery') {
      updateDiscoveries();
      return;
    }
    if (ev === 'start') {
      changed = true;
      breath = null;
      undo = [];
      select(-1);
      $('notice').hidden = true;
      updateDiscoveries();
    }
    if (ev === 'waveClear') {
      finishBoardIfDone();
      beginBreath();
      grace = 0;
      waveHUD.banner('第 ' + p.wave.n + ' 波已破 · 桃子 +' + p.reward, true);
      sfx.play('waveClear', p);
      drawGrid();
      updateHUD();
      updateDiscoveries();
      save();
      return;
    }
    if (ev === 'warning') waveHUD.banner('敌将读条 · ' + p.name);
    if (ev === 'perk') {
      if (p.key === 'hold') {
        const speed = game.terms.escort ? ' · 兵速 +' + (game.terms.life - game.s.life) * 25 + '%' : '';
        notice('缓兵 · 停步 3 秒' + speed, 2100);
      }
      if (p.key === 'edict') notice('急诏 · 易伤 6 秒' + (p.orders ? ' · 敕令 ×' + p.orders : ''), 1900);
      return;
    }
    if (ev === 'draw') {
      const list = [];
      if (p.hits.length) {
        const names = p.hits.map((u) => u.k);
        list.push('钦点命中 ' + (names.length > 2 ? names.length + ' 张' : names.join('·')));
      }
      if (p.refund) list.push('返 ' + p.refund + ' 桃');
      if (p.trained.length) list.push('精练 ' + p.trained.length + ' 张');
      if (list.length) notice(list.join(' · '), 1800);
    }
    if (scene) scene.event(ev, p, pref.numbers);
    if (ev === 'fieldChanged') {
      const target = previewIndex;
      if (drag && game.s.slots[drag.i]?.id !== drag.source) cancelPointer();
      if (game.s.slots[selected]?.id !== selectedId) select(-1);
      drawGrid();
      if (drag?.moved) {
        clearTarget();
        preview(target);
      }
      return;
    }
    if (!['hit', 'heal', 'snare', 'echo'].includes(ev)) sfx.play(ev, p);
    if (ev === 'skill') lightPlaque(p.t);
    if (ev === 'attack' && !scene.reduced && !p.t.hero) {
      const dir = Math.atan2(p.targets[0].y - p.t.y, p.targets[0].x - p.t.x);
      for (const i of new Set([p.t.left, p.t.right])) {
        const n = slots[i];
        if (n.classList.contains('shoot')) continue;
        n.style.setProperty('--dx', Math.cos(dir) * 0.044 + 'em');
        n.style.setProperty('--dy', Math.sin(dir) * 0.044 + 'em');
        n.classList.add('shoot');
      }
    }
    if (ev === 'kill' && p.m.k === '将') {
      const fled = game.s.dispersedAt !== undefined ? ' · 援军溃散' : '';
      notice(`击退${bosses[p.m.boss].name}${fled} · 桃子 +${p.gain}${p.recover ? ' · 体力 +1' : ''}`);
    }
    if (ev === 'leak') {
      saveAfter = 1;
      blink($('vignette'), 'hurt');
      blink($('capital'), 'struck');
      emblems.payAid(p.aid, scene.reduced);
      notice(`${game.ruler.name}体力 −${p.harm} · 桃子 +${p.aid}`, 1800);
    }
    if (ev === 'guard') {
      saveAfter = 1;
      emblems.health(game);
      notice('虎符已用 · 虎贲出城', 2500);
    }
    if (ev === 'guardEnd') {
      emblems.health(game);
      notice(`虎贲驱退 ${p.count} 敌 · 虎符已用`, 2050);
    }
    if (ev === 'boss') notice(`${bosses[p.mob.boss].name} 入阵`, 1100);
    if (ev === 'bossSkill' && p.cells.length) {
      if (!p.hitCells.length) notice('撤离成功 · 未损失阵牌', 1100);
      else notice(`${p.name} · ${p.hitCells.length} 格受影响`, 1250);
    }
    if (ev === 'kill' && p.m.k === '将') updateDiscoveries();
    if (ev === 'lost') {
      cancelPointer();
      select(-1);
      receipt = C.settle(profile, game.s);
      if ((lesson === 'first' || lesson === 'board') && receipt) lesson = T.hallStep('book');
      updateDiscoveries();
      save();
      endReport();
    }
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
  function move(a, b) {
    if (a === b || !game.s.slots[a]) return;
    const step = currentTask();
    if (step && (step.from !== a || step.to !== b)) {
      coach.nudge();
      return;
    }
    const snapshot = game.s.phase === 'prep' ? clone(game.s) : null;
    const r = game.put(a, b);
    if (r.error) {
      notice(r.error, 1050);
      return;
    }
    if (snapshot) {
      undo.push(snapshot);
      if (undo.length > 24) undo.shift();
    }
    if (r.type === 'merge' && !pref.quietFX) converge(a, b);
    finishBoardIfDone();
    changed = true;
    select(-1);
    drawGrid(r);
    updateHUD();
    save();
    $('notice').hidden = true;
    if (r.type === 'dig') {
      if (r.extra) notice('残营 · 一铲开 ' + (1 + r.extra.length) + ' 格', 1300);
      else if (r.treasure) notice(`藏宝 · 桃子 +${r.treasure}，战法冷却 −8 秒`);
      else if (r.built)
        notice('筑台 · 新高台 ' + game.s.run.built + '/2' + (game.terms.join ? ' · 兼得聚灵' : ''), 1700);
      else if (game.s.ground[b]) notice(C.terrain[game.s.ground[b]].title + ' 已开启', 900);
      return;
    }
    if (r.type === 'copy') {
      notice('影已化为「' + game.s.slots[a].k + '」', 1000);
      blink(slots[a], 'flash');
    }
    if (r.type === 'merge') {
      notice(`${game.s.slots[b].k} · ${game.s.slots[b].lv} 星`, 820);
      if (!pref.quietFX) blink(slots[b], 'pressed');
    }
    if (r.formed.length) {
      if (r.formed.some((t) => !t.coverage.length)) notice('已成将，射程未覆盖道路');
      else if (game.terms.couplet && r.formed.some((t) => t.camp > 1))
        notice('对句 · 攻速 +25% 射程 +0.4', 1400);
    } else if (r.lost.length) notice(r.lost.map((t) => t.k).join('、') + ' 离阵', 900);
    else if (r.type !== 'merge') blink(slots[b], 'bounce');
  }
  function revert() {
    if (selected >= 0) {
      select(-1);
      return;
    }
    if (game.s.phase !== 'prep') return;
    if (!undo.length) return;
    const previous = undo.pop();
    if (game.s.awoke) previous.awoke = true; // 撤销阵位时不重复播放本局首次觉醒题字。
    game = new Game(1, notify, previous);
    scene.reset(game);
    foodPrev = -1;
    select(-1);
    drawGrid();
    updateHUD();
    save();
    notice('已撤销布阵', 600);
  }
  function buy() {
    $('notice').hidden = true;
    const msg = game.recruit();
    if (msg) {
      notice(msg);
      return;
    }
    finishBoardIfDone();
    undo = [];
    changed = true;
    select(-1);
    drawGrid();
    updateHUD();
    save();
    for (let i = FIELD; i < FIELD + PACK; i++) blink(slots[i], game.s.slots[i].writ ? 'flash' : 'bounce');
  }
  function drawCard() {
    if (game.s.food < game.cost) {
      notice('桃子不足，击破敌军可获得补给');
      return;
    }
    const hand = game.s.slots.slice(FIELD, FIELD + PACK).filter(Boolean);
    if (hand.length && (game.s.draws === 0 || hand.some((u) => u.lv > 1))) {
      modal(
        'replace',
        '替换兵营',
        `<p class="copy">还剩 ${hand.length} 张，换牌后将全部舍弃，不返还桃子。花 <b>${game.cost}</b> 桃子换五张？</p>
        <div class="dialog-actions">${button('back', '先布阵')}${button('buy', '换五张', 'green')}</div>`
      );
      return;
    }
    buy();
  }
  // 首波整备不计时。破波和载入整备存档都从对应波次的完整呼吸窗开始。
  function beginBreath() {
    const s = game.s;
    const cleared =
      s.breathWave === s.wave || (s.breathWave === undefined && s.phase === 'prep' && s.wave > 1);
    breath =
      !practice && s.phase === 'prep' && C.inProgress(s) && cleared
        ? { left: C.breathSeconds(C.clearedWaves(s)), busy: false }
        : null;
  }
  function syncBreath(elapsed = 0) {
    const busy = selected >= 0 || !!drag || !game.ready || !!currentTask();
    if (!busy) breath.left = breath.busy ? 1.5 : Math.max(0, breath.left - elapsed);
    breath.busy = busy;
  }
  function startWave() {
    // start 成功才由 start 事件清掉呼吸窗。没有火力时等补齐阵容，不循环报错。
    if (!game.start()) {
      notice('请先布下一名能打到道路的兵将');
      return;
    }
    lastFrame = performance.now();
    delta = 0;
    updateHUD();
    save();
  }
  function primary() {
    if (game.s.phase === 'prep' && !C.inProgress(game.s)) {
      startWave();
      return;
    }
    if (game.canCast) {
      activate();
      return;
    }
    notice(game.s.tactic ? '战法蓄力中' : '待敌军入场后释放', 900);
  }
  function changeSpeed(n) {
    pref.speed = n;
    preferences();
    updateHUD();
    sfx.play('ui');
  }
  function sound() {
    pref.sound = !pref.sound;
    preferences();
    if (pref.sound) {
      sfx.unlock();
      sfx.play('ui');
    }
    notice(pref.sound ? '音效已开' : '音效已关', 620);
  }
  function targetAllowed(i) {
    const step = currentTask();
    if (!step || i === step.from || (i === step.to && selected === step.from)) return true;
    coach.nudge();
    return false;
  }
  function clickSlot(i) {
    if (!targetAllowed(i)) return;
    if (game.road.has(i)) {
      if (selected < 0 && game.s.landform?.[i]) details(i);
      else select(-1);
      return;
    }
    const u = game.s.slots[i];
    if (selected === i) {
      select(-1);
      return;
    }
    if (selected >= 0) {
      const action = game.cardAction(selected, i);
      move(action.from, action.to);
      return;
    }
    if (u?.stele) {
      if (game.mergeActions(i).length) {
        sfx.play('ui');
        select(i);
        return;
      }
      details(i);
      return;
    }
    if (game.threatened(i)) {
      const target = game.dodgeTarget(i);
      if (target >= 0) {
        move(i, target);
        notice('闪避到安全格', 800);
        return;
      }
      select(i);
      sfx.play('ui');
      return;
    }
    if (u) {
      sfx.play('ui');
      select(i);
    } else if (i === STASH) notice('可留一张牌，换牌不会替换它');
    else if (i >= FIELD) notice('点击「换五张」补充兵营');
    else if (game.s.ground[i]) details(i);
    else if (game.s.open[i]) notice('先点牌，再点空位');
    else notice('抽到「铲」后可开格');
  }
  // 用同一份布局判断手势路径和落点。沙盘透视倾斜时按逆投影反算格坐标。
  function boardView() {
    const board = $('board'),
      frame = $('frame'),
      cs = frame ? getComputedStyle(frame) : null;
    const tilt = cs ? parseFloat(cs.getPropertyValue('--tilt')) || 0 : 0;
    const depth = cs ? parseFloat(cs.getPropertyValue('--depth')) || 0 : 0;
    return { rect: board.getBoundingClientRect(), w: board.offsetWidth, h: board.offsetHeight, tilt, depth };
  }
  function bounds() {
    return { board: boardView(), hand: slots.slice(FIELD).map((n) => n.getBoundingClientRect()) };
  }
  function hit(x, y, rects, moving = false) {
    const view = rects.board;
    const { cx, cy } = C.plaque.unproject(x, y, view);
    const dx = (view.w || view.rect.width) / COLS;
    if (
      moving &&
      previewIndex >= 0 &&
      previewIndex < FIELD &&
      !slots[previewIndex].classList.contains('invalid')
    ) {
      const c = C.point(previewIndex);
      if (Math.abs(cx - c.x) <= 0.61 && Math.abs(cy - c.y) <= 0.61) return previewIndex;
    }
    if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) return C.cell(Math.floor(cx), Math.floor(cy));
    const pad = moving ? Math.min(5, dx * 0.1) : 0;
    for (let i = FIELD; i < SIZE; i++) {
      const b = rects.hand[i - FIELD];
      if (x >= b.left - pad && x < b.right + pad && y >= b.top - pad && y < b.bottom + pad) return i;
    }
    return -1;
  }
  const holdDelay = 550;
  function down(e) {
    if (e.target.closest('#capital')) return;
    if (overlay || !started || drag || !e.isPrimary || e.button !== 0) return;
    const rects = bounds(),
      i = hit(e.clientX, e.clientY, rects);
    if (i < 0 || !targetAllowed(i)) return;
    e.preventDefault();
    drag = {
      id: e.pointerId,
      i,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      source: game.s.slots[i]?.id,
      threshold: e.pointerType === 'mouse' ? 6 : 10,
      node: e.currentTarget,
      rects,
    };
    drag.node.setPointerCapture(e.pointerId);
    slots[i].classList.add('pressing');
    if (currentTask()) return;
    holdTimer = setTimeout(() => {
      if (!drag || drag.moved) return;
      cancelPointer();
      select(-1);
      details(i);
    }, holdDelay);
  }
  function pointing(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const x = e.clientX,
      y = e.clientY;
    const u = game.s.slots[drag.i];
    if (!drag.moved) {
      if (Math.hypot(x - drag.x, y - drag.y) < drag.threshold) return;
      clearTimeout(holdTimer);
      slots[drag.i].classList.remove('pressing');
      if (u?.stele) {
        cancelPointer();
        notice('古碑不能移动，拖入同字同星牌可升星');
        return;
      }
      drag.moved = true;
      if (!u) return;
      select(drag.i);
      const ghost = $('ghost');
      ghost.innerHTML = `<span class="lifted">${face(u)}</span><span class="drop-info"><b id="dropVerb">松开取消</b><small id="dropPlace">移到目标格</small></span>`;
      ghost.classList.add('bad');
      ghost.hidden = false;
      updateHUD();
    }
    if (!u) return;
    const offset = Math.max(79, Math.min(110, scene.p * 1.56));
    const px = Math.max(77, Math.min(innerWidth - 77, x));
    const py = y < offset + 44 ? y + offset : y - offset;
    $('ghost').style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-50%)`;
    preview(hit(x, y, drag.rects, true));
  }
  function cancelPointer() {
    clearTimeout(holdTimer);
    if (!drag) return;
    const d = drag;
    drag = null;
    slots[d.i].classList.remove('pressing');
    if (d.node.hasPointerCapture(d.id)) d.node.releasePointerCapture(d.id);
    $('ghost').hidden = true;
    if (d.moved) {
      select(-1);
      updateHUD();
    } else clearTarget();
  }
  function up(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag,
      i = hit(e.clientX, e.clientY, d.rects, d.moved);
    cancelPointer();
    if (d.moved) {
      if (i < 0 || i === d.i || !d.source || game.s.slots[d.i]?.id !== d.source) return;
      const action = game.cardAction(d.i, i);
      move(action.from, action.to);
    } else if (i === d.i || Math.hypot(e.clientX - d.x, e.clientY - d.y) < d.threshold) {
      clickSlot(d.i);
    }
  }
  function bindSlots() {
    for (let i = 0; i < SIZE; i++) {
      const n = document.createElement('button');
      n.type = 'button';
      n.className = 'slot';
      n.dataset.index = i;
      if (i < FIELD) {
        n.style.gridRow = C.row(i) + 1;
        n.style.gridColumn = C.col(i) + 1;
      }
      n.addEventListener('click', (e) => {
        if (!e.detail && !e.pointerType && started && !overlay) clickSlot(i);
      });
      const finishAnimation = (e) => {
        const cls = {
          combine: 'flash',
          bounce: 'bounce',
          shoot: 'shoot',
          paperPress: 'pressed',
          weld: 'welding',
          glint: 'glint',
        }[e.animationName];
        if (cls) n.classList.remove(cls);
      };
      n.addEventListener('animationend', finishAnimation);
      n.addEventListener('animationcancel', finishAnimation);
      $(i < FIELD ? 'land' : 'bench').append(n);
      slots.push(n);
    }
    for (const id of ['board', 'bench']) {
      const n = $(id);
      n.addEventListener('pointerdown', down);
      n.addEventListener('pointermove', pointing);
      n.addEventListener('pointerup', up);
      n.addEventListener('pointercancel', (e) => {
        if (drag?.id === e.pointerId) cancelPointer();
      });
      n.addEventListener('lostpointercapture', (e) => {
        if (drag?.id === e.pointerId) cancelPointer();
      });
      n.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }
  function modal(type, title, content, wide = false) {
    cancelPointer();
    $('notice').hidden = true;
    if (!overlay) lastFocus = document.activeElement;
    overlay = type;
    pressedInDialog = false;
    $('modal').hidden = false;
    const close = ['end', 'stale', 'intro'].includes(type)
      ? ''
      : `<button class="close" data-do="back" aria-label="关闭">${icon('cross')}</button>`;
    $('sheet').dataset.page = type;
    $('sheet').className = wide ? 'wide' : type === 'end' ? 'final-report' : '';
    $('sheet').innerHTML = `${close}<h2 id="dlgTitle">${title}</h2>${content}`;
    $('sheet').scrollTop = 0;
    ($('sheet').querySelector('[data-focus]') || $('sheet').querySelector('button'))?.focus({
      preventScroll: true,
    });
  }
  function closeModal() {
    overlay = '';
    $('modal').hidden = true;
    $('sheet').innerHTML = '';
    lastFrame = performance.now();
    delta = 0;
    if (lastFocus?.isConnected && lastFocus.matches('button')) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }
  function back() {
    if (['end', 'stale', 'intro'].includes(overlay)) return;
    if (overlay === 'hall') {
      if (hall.dismiss()) return;
      if (practice) {
        leavePractice();
        return;
      }
      if (T.hallPage(lesson)) {
        lesson = '';
        save();
      }
    }
    const go = previous;
    previous = '';
    if (go === 'menu') menu();
    else if (go === 'end') endReport();
    else if (go === 'hall') openHall();
    else closeModal();
  }
  const toggle = (k, label) =>
    `<label>${label}<input type="checkbox" data-pref="${k}" ${pref[k] ? 'checked' : ''}><i></i></label>`;
  function stats() {
    const s = game.s;
    return `<div class="stats ${s.phase === 'ended' ? 'ended' : ''}"><div><b>${C.clearedWaves(s)}</b>已破波数</div><div><b>${strTime(s.time)}</b>坚守时间</div><div><b>${s.kills}</b>击破</div><div><b>${s.defeated}</b>击退敌将</div></div>`;
  }
  function menu() {
    previous = '';
    save();
    modal(
      'menu',
      '设置与存档',
      `${stats()}<div class="settings">
        ${toggle('sound', '战斗音效')}
        <label class="volume">音量<input type="range" min="0" max="100" step="1" data-pref="volume" value="${Math.round(pref.volume * 100)}"><output id="volume">${Math.round(pref.volume * 100)}%</output></label>
        ${toggle('numbers', '显示伤害数字')}${toggle('quietFX', '精简特效')}<p class="small">触屏拖牌自动进入 0.25 倍缓时，敌将读条时自动降速。</p>
      </div>
      ${C.lessons.entry}
      <p class="small">${canSave ? '军府和战局保存在当前浏览器。换设备前请导出全档。' : '自动保存不可用，请导出存档。'}</p>
      <div class="dialog-actions">${button('reset', '换图重开')}<button data-focus class="btn green" data-do="back">返回战场</button></div>
      <div class="footlinks"><button data-do="guide">玩法兵书</button><button data-do="hall">军府</button><button data-do="export">导出全档</button><button data-do="import">导入存档</button></div>
      <p class="small" id="release">字镇山河 · 无尽 v${release}</p>
      <input type="file" accept=".json,application/json" id="file" hidden><p id="feedback" class="feedback" hidden></p>`
    );
  }
  const battleNumber = (n) =>
    n < 10000 ? Math.round(n).toLocaleString('zh-CN') : (n / 10000).toFixed(1) + '万';
  function warTabs(label) {
    return `<div class="war-tabs" role="group" aria-label="切换战报">
      <button data-do="war-tab" data-view="overview" aria-pressed="true" aria-controls="formation-info">${label}</button>
      <button data-do="war-tab" data-view="rank" aria-pressed="false" aria-controls="battle-rank">${icon('flag')}战功榜</button>
    </div>`;
  }
  function switchWarTab(b) {
    const view = b.dataset.view;
    for (const other of b.parentNode.querySelectorAll('button'))
      other.setAttribute('aria-pressed', String(other === b));
    for (const panel of $('sheet').querySelectorAll('[data-report]'))
      panel.hidden = panel.dataset.report !== view;
  }
  function warPanel(s) {
    const rows = C.ranking(s).filter((r) => !soldiers[r.name]?.support);
    const total = rows.reduce((sum, r) => sum + r.damage, 0);
    const crits = rows.reduce((sum, r) => sum + r.crits, 0);
    const top = rows[0],
      title = (n) => soldiers[n]?.title || (n === '战法' ? game.terms.tactic.name : n);
    const note = s.trackedFrom ? '从旧档 ' + strTime(s.trackedFrom) + ' 起统计。' : '';
    const rowHTML = (r, i) => {
      const share = (100 * r.damage) / total;
      const bars = (100 * r.damage) / top.damage;
      const display = C.featLabels[r.name];
      const feat = display
        ? `<span class="war-feat">${display} ${r.name === '岳云' ? battleNumber(r.feat) : r.feat}${r.name === '白起' ? ' 层' : ''}</span>`
        : '';
      const cast = display ? '招式 ' + r.casts + ' 次' : '';
      return `<li class="war-row">
        <div class="war-entry"><i>${i + 1}</i><b>${title(r.name)}</b>${feat}
          <strong title="实际伤害 ${Math.round(r.damage)}">${battleNumber(r.damage)}</strong></div>
        <div class="war-bar"><i style="width:${bars}%"></i></div>
        <div class="war-figures"><span>${share.toFixed(1)}%</span><span>击破 ${r.kills}</span><span>会心 ${r.crits} 次</span><span>${cast}</span></div>
      </li>`;
    };
    return `<div id="battle-rank" class="report-details war-panel" data-report="rank" tabindex="0" role="region" aria-label="单局战功榜" hidden>${
      total
        ? `
      <div class="war-leader"><div><small>本局输出第一名</small><strong>${title(top.name)}</strong></div>
        <div><small>伤害占比 ${((100 * top.damage) / total).toFixed(1)}%</small><strong>${battleNumber(top.damage)}</strong></div></div>
      <p class="war-total">全军伤害 ${battleNumber(total)}　会心 ${crits} 次</p>
      <ol>${rows.map(rowHTML).join('')}</ol>
      <p class="small">${note}只计实际扣除的生命和护盾。同名合计，离阵保留。驱退不计击破。</p>`
        : `<p class="war-empty">${icon('flag')}${note}造成伤害后，这里会列出兵将和战法的战功。</p>`
    }</div>`;
  }
  function endReport() {
    previous = '';
    const s = game.s;
    const lessonReport = T.hallPage(lesson);
    const record = !practice && !replayed && C.clearedWaves(s) > lastBest;
    const top = C.ranking(s).find((r) => C.names.includes(r.name) && r.damage > 0);
    const merit = top
      ? `<button class="first-merit" data-do="first-merit" aria-controls="battle-rank">
      ${icon('flag')}<span>本局首功</span><b>${top.name}</b><strong>${battleNumber(top.damage)}</strong><span>会心 ${top.crits}</span>${icon('next')}</button>`
      : '';
    const next = lessonReport ? '学用军府' : '前往军府';
    const unlocking = C.pendingUnlocks(profile, s).length > 0;
    const subtitle = practice
      ? '演练已推演到失守，军功只供本次练习。'
      : lessonReport
        ? '首战军功已到账。去军府看看能解锁什么。'
        : record
          ? '本局刷新了破波纪录！'
          : game.ruler.name + '体力耗尽，城门失守。';
    const seal = record ? '<i class="result-seal record">新捷</i>' : '<i class="result-seal">苦战</i>';
    modal(
      'end',
      (practice ? '演练战报' : '山河战报') + seal,
      `${warTabs('战绩与军功')}
      <div id="formation-info" class="report-details" data-report="overview" tabindex="0" role="region" aria-label="战绩与军功">${merit}<p class="subtitle">${subtitle}</p>
      ${stats()}${C.recap(receipt, profile, s)}
      <p class="recap">${s.peakCamp ? '最长连营 <b>' + s.peakCamp + ' 将</b>' : '本局未连营'}　${s.peakAwake ? '同时觉醒 <b>' + s.peakAwake + ' 将</b>' : '尚未觉醒'}</p>
      <p class="small">最佳破 ${best()} 波　最久坚守 ${strTime(profile.records[C.recordKey(s)])}</p>
      <p class="small">开地 ${s.dug} 格　换牌 ${s.draws} 次　升星 ${s.merges} 次</p>
      <p class="small">守城获桃 ${s.court.aid} 枚　虎贲驱退 ${s.court.routed} 人</p>
      </div>
      ${warPanel(s)}
      <div class="dialog-actions settle-next">
        <button class="btn green ${unlocking ? 'has-unlock' : ''}" data-do="hall" ${lessonReport ? 'data-focus' : ''}>${next}${lessonReport ? icon('next') : ''}</button>
        ${practice ? button('leave', '退出演练') : `<button ${lessonReport ? '' : 'data-focus'} class="btn ${lessonReport ? '' : 'red'}" data-do="fresh">${icon('shuffle')}再战</button>`}
      </div>
      ${practice ? '' : '<div class="footlinks"><button data-do="lessons">新手教程</button><button data-do="guide">玩法兵书</button><button data-do="export">导出全档</button></div>'}`
    );
  }
  const planChanged = () => C.planChanged(game.s, profile);
  const untouched = () => game.s.phase === 'prep' && !C.inProgress(game.s) && !changed;
  function applyToEmptyBoard() {
    // 尚未布牌时，按当前种子和新编成重新生成开局。
    const seed = game.s.seed;
    game = new Game(seed, notify, null, profile);
    lastBest = best();
    foodPrev = hpPrev = -1;
    scene.reset(game);
    select(-1);
    drawGrid();
    updateHUD();
  }
  function hallFooter() {
    const s = game.s;
    if (s.phase === 'ended') return { tip: '下局 · ' + C.nextLabel(profile), label: '再战布阵' };
    if (C.inProgress(s)) {
      const bill = C.estimate(profile, s);
      const tip = replayed
        ? '已结算战局，不重复发奖'
        : planChanged()
          ? '已保存 · 下局生效'
          : '本局预计 +' + bill.total + ' 军功';
      return { tip, label: planChanged() ? '换阵新局' : '返回战场' };
    }
    if (changed && planChanged()) return { tip: '已保存 · 下局生效', label: '重新布阵' };
    return { tip: C.nextLabel(profile), label: '去布阵' };
  }
  function applyPlan() {
    if (practice) {
      leavePractice();
      return;
    }
    if (T.hallPage(lesson)) {
      lesson = '';
      save();
    }
    const s = game.s;
    if (s.phase === 'ended') {
      reset();
      return;
    }
    if (!planChanged()) {
      back();
      return;
    }
    if (!untouched()) {
      requestReset();
      return;
    }
    // 换战场会改路线和地形，同种子的兵营手牌不变。
    applyToEmptyBoard();
    save();
    closeModal();
    notice('已按军府编成布阵');
  }
  const hall = new C.Hall({
    profile: () => profile,
    state: () => game.s,
    apply: applyPlan,
    footer: hallFooter,
    practice: () => !!practice,
    viewed: () => {
      updateDiscoveries();
      save();
    },
    tour: (tab) => (T.hallPage(lesson) ? C.lessons.hallLesson(tab, profile, !!practice) : null),
    navigate: (tab) => {
      if (T.hallPage(lesson)) {
        lesson = T.hallStep(tab);
        save();
      }
    },
    commit: (paid) => {
      if (untouched() && planChanged()) applyToEmptyBoard();
      updateDiscoveries();
      save();
      if (paid) sfx.play('seal');
    },
  });
  function openHall() {
    previous = game.s.phase === 'ended' ? 'end' : overlay === 'menu' ? 'menu' : '';
    modal('hall', '军府', '');
    hall.open(T.hallPage(lesson));
  }
  function requestReset() {
    const s = game.s;
    if (untouched()) {
      reset();
      return;
    }
    previous = overlay;
    const eligible = !replayed && C.canRetire(s);
    const bill = eligible ? C.estimate(profile, s) : null;
    const note = !C.inProgress(s)
      ? '当前布阵将丢弃。'
      : replayed
        ? '已结算的战局不会重复发奖。'
        : bill
          ? '收兵可结算 <b>' + bill.total + ' 军功</b>，本局发现会记入字谱。'
          : '破 ' + C.retireWaves + ' 波或坚守满 ' + C.retireAt + ' 秒后可收兵。现在放弃不会结算军功和字谱。';
    modal(
      'confirm',
      eligible ? '收兵再战' : '换图重开',
      `<p class="copy">${note}</p>
      <p class="copy"><b>下局</b>${C.nextLabel(profile)}。将重新生成路线、地格和开局手牌。</p>
      <div class="dialog-actions">${button('back', '取消')}${button('fresh', eligible ? '结算并重开' : '换图重开', 'red')}</div>`
    );
  }
  function reset(incoming = null) {
    const bill = !incoming && !replayed && C.canRetire(game.s) ? C.settle(profile, game.s, true) : null;
    if (incoming || T.hallPage(lesson) || lesson === 'board') lesson = '';
    if (bill && lesson === 'first') lesson = T.hallStep('book');
    cancelPointer();
    closeModal();
    receipt = null;
    previous = '';
    emblems.clear();
    lastDanger = -Infinity;
    grace = dangerGrace = 0;
    urgent = '';
    $('capital').classList.remove('peril');
    waveHUD.clearBanner();
    game = incoming ? new Game(1, notify, incoming, profile) : newRun();
    seen.add(routeKey(game.s));
    beginBreath();
    lastBest = best();
    replayed = profile.history.includes(game.s.seed);
    changed = !!incoming;
    undo = [];
    hpPrev = foodPrev = -1;
    scene.reset(game);
    select(-1);
    drawGrid();
    updateHUD();
    updateDiscoveries();
    save();
    if (T.hallPage(lesson)) {
      openHall();
      return;
    }
    if (bill) {
      notice('收兵 · 军功 +' + bill.total + '　结余 ' + profile.merit, 2400);
      return;
    }
    const stone = game.s.slots.find((u) => u?.stele);
    if (!incoming && stone) {
      notice(`发现二星「${stone.k}」碑，向旁边开格可成将`, 2500);
      return;
    }
    notice(
      replayed
        ? '本局已结算，仅供重温'
        : incoming
          ? '已恢复第 ' + game.s.wave + ' 波'
          : '新路线和初始阵位已生成',
      1500
    );
  }
  function exportFile() {
    const state = game.s.phase === 'ended' ? C.fresh(randomSeed(), profile) : game.s;
    const out = C.encode(profile, state);
    const url = URL.createObjectURL(new Blob([out], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = '字镇山河-军府' + profile.history.length + '局-' + Math.floor(state.time) + '秒.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function importFile(file) {
    if (!file) return;
    try {
      if (file.size > 1500000) throw Error();
      const data = JSON.parse(await file.text());
      if (overlay !== 'menu') return;
      const incoming = C.unpack(data);
      if (!incoming) throw Error();
      toImport = incoming;
      previous = 'menu';
      const copy = incoming.profile,
        already = profile.history.includes(incoming.state.seed);
      modal(
        'load',
        '读取存档',
        `<p class="copy">存档坚守 ${strTime(incoming.state.time)}，击破 ${incoming.state.kills} 人。读取将替换当前战局，不结算旧局。</p>
        <p class="copy">${already ? '本局已结算，重玩不会重复发奖。' : '只读战局会保留本机军府。'}</p>
        ${copy ? `<p class="copy"><b>全档</b>含 ${copy.history.length} 局记录、${copy.merit} 军功。恢复全档将替换本机字谱与养成，不叠加军功。</p>` : ''}
        <div class="dialog-actions">${button('back', '取消')}${button('load', copy ? '只读战局' : '确认读取', 'green')}</div>
        ${copy ? '<div class="footlinks"><button data-do="restore">恢复整份档案</button></div>' : ''}`
      );
    } catch {
      if ($('feedback')) {
        $('feedback').textContent = '无法读取，请使用本游戏导出的有效存档。';
        $('feedback').hidden = false;
      }
    }
  }
  function restoreProfile() {
    if (!toImport?.profile) return;
    previous = 'menu';
    modal(
      'restore',
      '替换本机军府',
      `<p class="copy">本机 ${profile.history.length} 局、${profile.merit} 军功将替换为存档的 ${toImport.profile.history.length} 局、${toImport.profile.merit} 军功。当前战局会被覆盖，建议先导出备份。</p>
      <div class="dialog-actions">${button('back', '取消')}${button('load-all', '确认替换', 'red')}</div>`
    );
  }

  function folio(image, name, role, values) {
    const rows = values.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
    return `<div class="folio-head">${image}<div class="folio-info">
      <h3>${name}<span>${role}</span></h3><dl>${rows}</dl></div></div>`;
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
  function unitHead(t, units) {
    const d = t.def,
      range = +t.range.toFixed(2) + '格';
    const values = d.support
      ? [
          ['作用范围', range],
          ['类型', '辅助'],
        ]
      : [
          ['攻击', Math.round(t.damage * (1 + C.furyBonus(t)))],
          ['攻速', (C.attackRate(t) / t.cd).toFixed(2) + '/秒'],
          ['射程', range],
          t.hero ? ['技能冷却', +t.skillCd.toFixed(2) + '秒'] : ['攻击间隔', t.cd.toFixed(2) + '秒'],
        ];
    return folio(miniature(units, t.hero ? t : null), d.title || t.k, d.role || d.tag, values);
  }
  function spec(t, selectedCell) {
    const d = t.def;
    const notes = [],
      sources = [];
    if (t.hero) {
      const record = profile.book.heroes[t.k],
        now = game.s.run.log.heroes[t.k] || 0;
      if (record || C.has(game.s.run.log.heroes, t.k)) {
        const ink = C.seal(C.rank(record));
        const tier = record ? '印绶 ' + C.rank(record) + ' 阶' + (ink ? ' · ' + ink + '印' : '') : '初次出战';
        notes.push(tier + ' · 本局击破 ' + now + ' 人');
      }
    }
    const c = t.clock,
      row = game.s.war?.[t.k];
    if (row?.damage) notes.push('本局合计伤害 ' + battleNumber(row.damage) + ' · 会心 ' + row.crits + ' 次');
    if (t.k === '白起')
      notes.push('杀意 ' + (c.fury || 0) + ' 层 · 攻击 +' + Math.round(C.furyBonus(t) * 100) + '%');
    if (t.k === '项羽' && game.s.life < C.LIFE)
      notes.push('王城缺 ' + (C.LIFE - game.s.life) + ' 点体力 · 伤害 +' + (C.LIFE - game.s.life) * 25 + '%');
    if (t.k === '赵云') notes.push('龙胆 ' + (c.dragon || 0) + ' / 10 层');
    if (t.k === '李白')
      notes.push(c.drunk ? '醉剑还剩 ' + c.drunk.toFixed(1) + ' 秒' : '酒意 ' + (c.wine || 0) + ' / 5 层');
    if (t.k === '岳飞' && c.breaks && game.s.mobs.some((m) => m.id === c.prey))
      notes.push('破敌 ' + c.breaks + ' 层 · 追击增伤 ' + 12 * c.breaks + '%');
    if (t.k === '韩信')
      notes.push('沿路已埋 ' + game.s.zones.filter((z) => z.style === 'mine').length + ' 阵');
    if (c.verse) notes.push('诗韵 · 下一招伤害 +25%');
    if (c.rapid) notes.push('全速出击 · 剩余 ' + c.rapid.toFixed(1) + ' 秒');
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
      const def = C.hexDefs[h.skill];
      notes.push(def.name + ' · ' + def.desc + '，剩 ' + h.left.toFixed(1) + ' 秒');
    }
    if (t.camp > 1) sources.push(['camp', t.camp + ' 将连营 ×' + t.mult.toFixed(2)]);
    if (t.advice) sources.push(['aid', t.advice + ' 星谋士']);
    if (t.inkBonus) sources.push(['land', '墨池 +8%']);
    for (const g of t.ground)
      if (g !== 'inkwell' && (!t.def.support || g === 'high')) sources.push(['land', C.terrain[g].title]);
    for (const bond of t.bonds) {
      sources.push(['kin', bond.name]);
      notes.push(bond.a + '与' + bond.b + ' · ' + bond.desc);
    }
    if (t.awake) sources.push(['awake', '觉醒 · ' + t.awake[0]]);
    const chips = sources.map(([type, label]) => `<span class="${type}">${label}</span>`).join('');
    if (!t.awake && t.hubs.length)
      notes.push(
        t.hubs
          .map((i) => {
            const u = game.s.slots[i];
            return `共享字「${u.k}」当前 ${C.effectiveLevel(u, game.s.hexes[i])} 星，达到 ${game.hubThreshold(i)} 星可觉醒`;
          })
          .join('　')
      );
    if (t.awake) notes.push(`觉醒 · ${t.awake[0]}　${t.awake[1]}`);
    if (t.def.style === 'rope')
      notes.push(`已架索 ${game.ropes.filter((r) => r.start === t.left || r.end === t.left).length} 条`);
    const skill = t.hero
      ? `<small>${d.skillName} · 每 ${+t.skillCd.toFixed(2)} 秒　${t.clock.skill ? '还需 ' + t.clock.skill.toFixed(1) + ' 秒' : '已就绪'}</small>
      <div class="meter"><i style="width:${100 * Math.max(0, 1 - t.clock.skill / t.skillCd)}%"></i></div>`
      : '';
    const units = (t.hero ? [t.left, t.right] : [t.left]).map((i) => game.s.slots[i]);
    const summary = t.def.support
      ? ''
      : (t.hero
          ? (t.vertical ? '纵列' : '横排') + ' · 攻击间隔 ' + (t.cd / C.attackRate(t)).toFixed(2) + ' 秒 · '
          : '') +
        '覆盖 ' +
        t.coverage.length +
        ' 格';
    return `<div class="spec unit-spec">${unitHead(t, units)}
      ${chips ? '<div class="source-tags">' + chips + '</div>' : ''}${C.boostList(t)}
      ${summary ? '<small>' + summary + '</small>' : ''}<p>${d.desc}</p>${skill}
      ${notes.map((n) => '<p class="bonus">' + n + '</p>').join('')}</div>`;
  }
  function troop(k) {
    const d = soldiers[k];
    return `<div class="spec"><h3 style="color:${d.color}">${d.title} · ${d.tag}</h3><small>${d.support ? '作用距离 ' + d.range + ' 格' : `基础攻击 ${d.atk}　间隔 ${d.cd} 秒　射程 ${d.range}`}</small><p>${d.desc}</p></div>`;
  }
  function enemy(k) {
    const d = foes[k];
    return `<div class="spec"><h3>${d.name}</h3><small>基础生命 ${d.hp}　移速 ${d.speed}　护甲 ${d.armor}　掉落 ${d.drop} 桃子</small><p>${d.desc}</p></div>`;
  }
  function statusNotes(m) {
    const tags = [];
    const add = (ttl, label) => {
      if (ttl) tags.push(`${label} · ${ttl.toFixed(1)} 秒`);
    };
    add(m.stun, '眩晕');
    add(m.exposed, '伏兵 · 减速 65%，易伤 30%');
    add(m.dread, '胆寒 · 减速，敌将技能冷却暂停');
    add(m.chaos, '溃乱 · 护甲归零，易伤 40%，禁疗并封锁号令');
    if (m.wounds) add(m.wound, '箭创 ' + m.wounds + ' 层 · 受伤 +' + 6 * m.wounds + '%');
    add(m.flame?.left, (m.flame?.trueFire ? '真火' : '东风') + ' · 向邻敌传火，阵亡时引爆');
    add(m.blocked, '断桥 · 禁止加速与疾驰');
    if (!m.chaos) {
      add(m.armorBreak, '破甲');
      add(m.noHeal, '禁疗');
    }
    add(m.chill, '减疗 35%，减速 20%');
    add(m.mark, '标记 · 兵将直接伤害 +15%');
    return tags.length
      ? `<div class="spec">${tags.map((n) => '<p class="bonus">' + n + '</p>').join('')}</div>`
      : '';
  }
  function waveInfo() {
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
      <p class="copy"><b>兵种</b>${troops.map((k) => C.foes[k].name).join('、') || '混编'}</p>`;
    if (d) {
      bossInfo(m, d, note);
      return;
    }
    detailModal('本波军情', note + troops.map(enemy).join(''));
  }
  function alarmClick() {
    if (breath && !currentTask()) {
      startWave();
      return;
    }
    waveInfo();
  }
  function bossInfo(m, d = game.bossDef(m), note = '', title = '') {
    const id = bosses.indexOf(d);
    const stats = m
      ? `生命 ${shorten(m.hp)} / ${shorten(m.max)}　护盾 ${shorten(m.shield)}`
      : '本波敌将尚未入场';
    const image = '<canvas class="boss-portrait" width="288" height="240" aria-hidden="true"></canvas>';
    const header = folio(image, d.name, d.tag, [
      ['护甲', m ? (m.armorBreak || m.chaos ? 0 : m.armor) : d.armor],
      ['预警', d.wind + '秒'],
      ['冷却', +game.bossDelay(d).toFixed(2) + '秒'],
      [m?.prep ? '蓄力' : '下次施放', m ? (m.prep || m.bossCd).toFixed(1) + '秒' : '未至'],
    ]);
    detailModal(
      title || (note ? '本波军情' : '敌将战令'),
      note +
        `<div class="spec unit-spec">${header}<small>${stats}</small><p>${d.desc}</p></div>` +
        (m ? statusNotes(m) : '')
    );
    C.bossPortrait($('sheet').querySelector('.boss-portrait'), id);
  }
  function detailModal(title, body) {
    previous = '';
    modal('detail', title, body + `<div class="dialog-actions">${button('back', '返回战场', 'green')}</div>`);
  }
  function details(i) {
    const s = game.s,
      u = s.slots[i],
      ts = game.byCell[i] || [];
    let title = '',
      html = '';
    if (i === s.path.at(-1)) {
      courtInfo();
      return;
    }
    if (game.road.has(i)) {
      const landform = C.landforms[s.landform?.[i]],
        roadName = C.roadTitle(s, i);
      const effect = landform ? '<p class="copy">' + landform.desc + '</p>' : '';
      const m = s.mobs
        .filter((m) => C.dist2(C.point(i), m) < 0.68)
        .sort((a, b) => C.dist2(C.point(i), a) - C.dist2(C.point(i), b))[0];
      if (m?.k === '将') {
        bossInfo(m, game.bossDef(m), effect, roadName);
        return;
      }
      title = roadName || (m ? foes[m.k].name : '行军路线');
      html = m
        ? `<p class="subtitle">生命 ${Math.ceil(m.hp)} / ${m.max}　护盾 ${Math.ceil(m.shield)}　当前护甲 ${m.armorBreak ? 0 : m.armor}</p>` +
          enemy(m.k) +
          statusNotes(m)
        : `<p class="copy">从「敌」进攻${game.ruler.name}的王城。此处是第 ${s.path.indexOf(i) + 1} / ${s.path.length} 格，道路不能开挖或布阵。</p>`;
      html = effect + html;
    } else if (!u && s.ground[i]) {
      const ground = C.terrain[s.ground[i]];
      title = ground.title;
      html = `<p class="copy">${ground.desc}</p>`;
      if (s.ground[i] === 'camp') {
        const extras = C.campNeighbors(s, i);
        html +=
          '<p class="small">' +
          (extras.length
            ? '落铲时一并打开 ' + extras.map(placeName).join('、')
            : '相邻阵位都已开通或不可挖') +
          '</p>';
      }
      html += `<p class="small">${s.ground[i] === 'rock' ? '不可用' : s.open[i] ? '已开通，可放牌' : '需用铲子开启'}</p>`;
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
      if (ts.length) html = ts.map((t) => spec(t, i)).join('');
      else if (soldiers[u.k]) {
        // 用空阵推算当前星级，不把已上阵的增益算入兵营牌。
        const preview = C.formation(Object.assign(Array(C.FIELD).fill(null), { 0: u }), game.s.path)
          .towers[0];
        html =
          '<div class="spec unit-spec">' + unitHead(preview, [u]) + '<p>' + preview.def.desc + '</p></div>';
      } else
        html =
          '<p class="copy">未激活的字牌不会攻击。与另一字左右或上下紧邻，按从左到右、从上到下的顺序拼出姓名。一个字可以同时连出多个名字。</p>';
    }
    const hex = s.hexes[i];
    if (hex) {
      const def = C.hexDefs[hex.skill];
      const level = u && hex.skill === 'howl' ? ' · ' + u.lv + '→' + C.effectiveLevel(u, hex) + ' 星' : '';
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
      html += `<p class="copy">${C.terrain[s.ground[i]].title} · ${C.terrain[s.ground[i]].desc}</p>`;
    if (game.road.has(i)) {
      const mines = s.zones.filter((z) => z.style === 'mine' && z.lane === s.path.indexOf(i));
      if (mines.length)
        html += `<p class="copy"><b>伏兵 ×${mines.length}</b>敌军踩中时攻击周围 1.55 格，并使敌人减速 65%、易伤 30%，持续 3 秒。${mines.some((z) => z.awake) ? '兵仙伏阵额外击退 1 格。' : ''}</p>`;
    }
    if (game.road.has(i) && s.path.indexOf(i) >= game.guardStart)
      html += '<p class="copy">缓兵 · 兵将在这里命中敌军，直接伤害提高 45%。</p>';
    if (u?.writ)
      html += '<p class="copy">「' + u.k + '」为本局钦点牌，换牌时抽取权重 ×' + C.weight + '。</p>';
    if (game.terms.join && ['high', 'focus'].includes(s.ground[i]))
      html += '<p class="copy">榫卯 · 此地同时具有高台和聚灵两种增益。</p>';
    if (game.buildsLeft && (u?.k === TOOL || (i < FIELD && !s.ground[i] && !s.open[i] && game.onLand(i)))) {
      html += '<p class="copy">筑台 · 还能将 ' + game.buildsLeft + ' 块普通地建为高台。</p>';
    }
    if (i === STASH && u) html += '<p class="small">已留牌，换五张时保留。</p>';
    detailModal(title, html);
  }
  function courtInfo() {
    const { s, ruler, terms } = game,
      c = s.court;
    const state = !terms.guard ? '禁用' : c.line !== null ? '虎贲出城' : c.used ? '已使用' : '待命';
    const trial = s.run.trials.map((k) => C.trials[k].name);
    const powers = [3, 5]
      .filter((lv) => lv <= s.run.rank)
      .map((lv) => {
        const [name, desc] = C.promotion(c.ruler, lv);
        return `<p class="copy"><b>${name}</b>${desc}</p>`;
      })
      .join('');
    detailModal(
      ruler.title + ' · ' + ruler.name,
      `
      <div class="court-state"><b>体力 ${s.life} / ${terms.life}${s.run.trials.includes('frail') ? '（孤城 −1）' : ''}</b><b>${icon('guard')}虎符 · ${state}</b></div>
      <p class="copy"><b>${s.run.pure ? '纯净无尽' : ruler.style + ' · ' + s.run.rank + ' 级'}</b>${s.run.pure ? '本局沿用原始规则。无局外强化，正常结算字谱与军功。' : ruler.desc}</p>
      ${powers}
      ${s.run.pure ? '' : `<p class="copy"><b>全军</b>${C.critLabel(terms.crit)}，已触发 ${s.run.crits} 次。</p>`}
      ${s.run.picks.length ? '<p class="copy"><b>钦点</b>' + s.run.picks.join('、') + '，换牌权重 ×' + C.weight + '，本局命中 ' + (s.run.hits || 0) + ' 张。</p>' : ''}
      ${trial.length ? '<p class="copy"><b>天命</b>' + trial.join(' · ') + '　军功 ×' + (C.difficulty(s.run.trials) / 100).toFixed(2) + '</p>' : ''}
      <p class="copy"><b>守城</b>普通敌军进城损失 1 点体力，敌将损失 3 点。击退敌将可恢复 1 点体力。</p>
      <p class="copy"><b>驰援</b>按换牌价的${c.ruler === 'han' ? '三' : '四'}分之一向上取整${s.run.rank >= 4 ? '，另加 2 桃' : ''}，现在每点体力可得 ${C.reliefPerLife(game.cost, c.ruler, s.run.rank)} 枚桃子。</p>
      <p class="copy"><b>虎符</b>${terms.guard ? '每局自动挡住一次致命突破，并驱退沿途敌军。驱退不计击破，不发桃子，不回血。' : '本局选择了「背水」，虎符无法出击。'}</p>
      <p class="subtitle">本局驰援 ${c.aid} 桃子　驱退 ${c.routed} 人</p>`
    );
  }
  function showRoster() {
    const s = game.s,
      groups = game.groups.slice().sort((a, b) => b.length - a.length);
    const awake = game.awakeCount;
    const solos = groups.filter((team) => team.length === 1).flat();
    const rows = groups.filter((team) => team.length > 1).map((team) => ({ team, linked: true }));
    if (solos.length) rows.push({ team: solos, linked: false });
    const list = rows
      .map(({ team, linked }) => {
        const units = team
          .map((t) => `<span class="${t.awake ? 'awakened' : ''}">${t.k}${t.awake ? ' · 觉' : ''}</span>`)
          .join('');
        const hubs = [...new Set(team.flatMap((t) => t.hubs))];
        const why = hubs.map((i) => {
          const u = s.slots[i];
          const lv = C.effectiveLevel(u, s.hexes[i]),
            threshold = game.hubThreshold(i);
          return `${u.k} ${lv} 星 · ${lv < threshold ? '还差 ' + (threshold - lv) + ' 星' : s.ground[i] === 'inkwell' ? '墨池觉醒' : '已觉醒'}`;
        });
        const title = linked
          ? `${team.length} 将连营 · 伤害 ×${team[0].mult.toFixed(2)}${team[0].inkBonus ? '（含墨池）' : ''}`
          : '独立出战';
        return `<div class="unit-row"><h3>${title}</h3><div>${units}</div>${why.length ? '<small>' + why.join('　') + '</small>' : ''}</div>`;
      })
      .join('');
    const bonds = game.buffs
      .map(({ bond: b }) => `<p class="pair"><b>${icon('knot')} ${b.name}</b> ${b.a}、${b.b} · ${b.desc}</p>`)
      .join('');
    const info = groups.length
      ? list
      : '<p class="copy">字牌要横向从左到右，或竖向从上到下拼出姓名才能出战。单字没有攻击力。</p>';
    detailModal(
      '当前阵势',
      `${warTabs('出战阵容')}
    <div class="roster report-details" data-report="overview" id="formation-info" tabindex="0" role="region" aria-label="出战阵容">
      <p class="subtitle">${s.open.filter((v, i) => v && !s.slots[i]).length} 空位　${game.buffs.length} 羁绊　${awake} 将觉醒</p>
      ${info}${bonds}
      <p class="small">${icon('knot')} 红结表示羁绊，点牌查看相连武将。牌底金焰表示攻速强化。字环上的「诗」代表诗韵，「醉」代表醉剑。长按牌面查看层数。</p>
      <p class="copy"><b>共享字觉醒</b>两位不同武将共用一张 ${game.terms.hubStar} 星或更高的字牌，即可一起觉醒。墨池少需 1 星，差 1 星时星标微亮。断开后重新判定。双 7 星的武将也能独立觉醒。</p>
    </div>${warPanel(s)}`
    );
    $('sheet').classList.add('final-report', 'army-report');
  }
  function inspectTactic() {
    const s = game.s,
      t = game.terms.tactic;
    detailModal(
      s.field + ' · ' + s.run.fieldLevel + ' 级',
      `${s.landform ? `<p class="copy"><b>地利</b>${t.terrain}点路上的标记可看详情。</p>` : ''}<p class="copy">${t.passive}</p><div class="spec"><h3>${t.name} · 冷却 ${t.cd} 秒</h3>
      <p>${t.effect}</p>${game.terms.edict ? `<p>急诏 · 冷却已缩短 25%，施法后余敌易伤 6 秒。${game.terms.order ? '敕令 · 出战将技能立即就绪，下一次出招免冷却。' : ''}</p>` : ''}<small>${s.tactic ? '还有 ' + Math.ceil(s.tactic) + ' 秒' : '已经就绪'}，有敌人时点按战法释放。</small></div>`
    );
  }
  function activate() {
    if (!game.useTactic()) {
      inspectTactic();
      return;
    }
    undo = [];
    select(-1);
    drawGrid();
    updateHUD();
    save();
  }
  function guide() {
    if (overlay !== 'guide') previous = overlay;
    modal(
      'guide',
      '布阵兵书',
      `${C.lessons.entry}
      <p class="copy"><b>守卫王城</b>敌军从「敌」进攻${game.ruler.name}。城门下的红格表示体力。普通敌军进城扣 1 点，敌将扣 3 点，击退敌将可回复 1 点。</p>
      <p class="copy"><b>驰援与虎符</b>每掉 1 点体力，阿斗获得换牌价三分之一的桃子，其他国君为四分之一，向上取整。四级起每点多得 2 桃。城楼上的金盾代表虎符，首次致命时自动出兵，沿路驱退敌军，每局仅一次。「背水」会禁用虎符，点城门查看详情。</p>
      <p class="copy"><b>军府</b>换国君、选战场、钦点字牌与天命，开局时生效。纯净无尽没有局外加成，另记最佳成绩，同样能获得军功、点亮字谱。点军府上方的军功可查本局明细。</p>
      <p class="copy"><b>字谱</b>实际出战的名将、羁绊、觉醒和击破的敌将会在结算时入谱。名将同局只记一次出战，击破和出战提升印绶。字谱越丰富，下一局全军会心越强。印绶三阶点亮淡金印，五阶换朱砂印。字环和牌角只改变外观。</p>
      <p class="copy"><b>古碑</b>有时会在贴近弯道的阵位发现「碑」字标记。碑上已有一枚固定的二星字牌。向旁边开格就能拼将，同字同星可以往碑上合。</p>
      <p class="copy"><b>战功榜</b>点「当前阵势」或查看战报，可看本局每位名将和各兵种的实际伤害、击破与会心。离阵后的战功也会保留。</p>
      <p class="copy"><b>军功</b>每破一波 +${C.waveMerit}，击退敌将 +4，最长连营从第 2 将起每将 +4，每位不同名将觉醒 +8。首次入谱的名将 +8、羁绊 +12、觉醒 +15、敌将 +6。失守自动结算，破 ${C.retireWaves} 波或坚守满 ${C.retireAt} 秒即可收兵。</p>
      <p class="copy"><b>摆牌</b>点选一张牌再点目标，也能拖放。首波整备不限时，点「开战」迎敌。破波后休整 4 秒，敌将波后 6 秒，点顶部军情可速开。选牌或拖牌会暂停倒计时，操作结束后留 1.5 秒。迎敌时拖牌进入 0.25 倍缓时。异牌换位，同字同星合并升星，最高 7 星。「合」表示场上或兵营有匹配牌，选中后虚线圈出可合位置。</p>
      <p class="copy"><b>快捷操作</b>选中有同字同星目标的牌时，兵营上方出现「合星」按钮。金框标出升级方向，场上主力优先吸收兵营牌。上阵、留牌和开地可点选或拖放。选中铲子后，绿框标出挖残营时一并开启的地块。也能长按牌、敌人或地块查看详情。</p>
      <p class="copy"><b>成将</b>兵牌单独出战。将字须在战场横向从左到右或纵向从上到下紧邻成名，才能出战。同一字可以参与多个姓名。字阵完成后会直接按规则出战，不提前揭示姓名。「将」字环显示技能充能。</p>
      <p class="copy"><b>整批征兵</b>每次用桃子换五张，剩下的牌会被替换。价格逐批上涨，刘恒前十批不涨价。钦点牌在对应牌池权重 ×${C.weight}，命中显示「钦」印。击破主将后未入场的护卫撤退。破波时领取整笔军粮，击破和守城仍有额外补给。铲子随机出现，挖残营能额外开相邻两格。</p>
      <p class="copy"><b>留牌与影</b>最右的「留」格不会刷新。「影」能在原位复制同星的兵牌或将字。</p>
      <p class="copy"><b>连营与羁绊</b>共享字相连的武将每多一位，整支连营伤害再乘 1.28。断开后按剩余连通情况重算。有渊源的武将同场会触发羁绊，出现红色绳结。点牌看连线，牌底金焰表示攻速强化，长按看实际加成。</p>
      <p class="copy"><b>觉醒</b>两字都达到 7 星，或一个 ${game.terms.hubStar} 星及以上的共享字同时连出不同武将时，技能冷却缩短 20% 并解锁专属能力。差 1 星时星标微亮，墨池少需 1 星，达标后整营伤害再提高 8%。</p>
      <p class="copy"><b>中后期</b>第 4 波起，已出战武将的相关字更易抽到。第 6 波起有机会直接抽到 2 星字牌。第 24 至 43 波，敌军逐渐抵抗控制和按生命上限计算的战法伤害。第 47 波起，控制抗性进一步提高。</p>
      <p class="copy"><b>战场</b>随机或在军府自选，整备时点战法查看详情，迎敌时点主按钮释放。危急时战法会亮起红金色提示。高台加射程，聚灵加速，山石无法开挖，藏宝格可取补给。</p>
      <p class="copy"><b>路段</b>敌军涉水减速 30%，过隘口多受 25% 伤害，下急坡加速 25%。火油段使灼烧、流血与火攻伤害提高 20%。点路上的标记可看说明。</p>
      <p class="copy"><b>红圈闪避</b>敌将读条时自动缓至 0.75 倍。点被锁牌可闪到最近的安全空格。满格时可点虚线格合星，或点青色角标换位、撤回兵营。红圈锁定原格，换进去的牌也可能受影响。</p>
      <h3>兵牌</h3>${basics.map(troop).join('')}
      <h3>敌军</h3>${Object.keys(foes).map(enemy).join('')}
      <div class="dialog-actions">${button('back', '返回', 'green')}</div>`,
      true
    );
  }
  function startLesson() {
    lesson = 'board';
    closeModal();
    select(-1);
    updateHUD();
    save();
  }
  function exitLesson() {
    if (practice) {
      leavePractice();
      return;
    }
    const first = lesson === 'welcome';
    lesson = '';
    if (first) {
      reset();
    } else {
      cancelPointer();
      select(-1);
      updateHUD();
      save();
    }
    notice('设置中可随时重温教程', 2200);
  }
  // 演练只替换内存中的视图上下文，正式战局本身不走时，撤销栈与原战报一起保留。
  function showSession() {
    cancelPointer();
    closeModal();
    previous = '';
    emblems.clear();
    lastDanger = -Infinity;
    grace = dangerGrace = 0;
    urgent = '';
    delta = saveAfter = 0;
    $('capital').classList.remove('peril');
    waveHUD.clearBanner();
    hpPrev = foodPrev = -1;
    scene.reset(game);
    select(-1);
    drawGrid();
    updateHUD();
    updateDiscoveries();
    $('notice').hidden = true;
  }
  function enterPractice(jumpToHall) {
    if (practice) return;
    save();
    if (archive.conflict) return;
    practice = {
      game,
      profile,
      lesson,
      undo,
      changed,
      replayed,
      receipt,
      lastBest,
      breath,
      speed: pref.speed,
      sound: pref.sound,
    };
    breath = null;
    if (jumpToHall) {
      practiceReport(true);
      return;
    }
    profile = C.newProfile();
    game = new Game(T.seed, notify, null, profile);
    undo = [];
    changed = replayed = false;
    lastBest = 0;
    receipt = null;
    lesson = 'board';
    showSession();
  }
  function practiceReport(jumpToHall = false) {
    const sample = T.example();
    game = sample.game;
    profile = sample.profile;
    receipt = sample.receipt;
    undo = [];
    changed = replayed = false;
    lastBest = 0;
    lesson = T.hallStep('book');
    showSession();
    if (jumpToHall) openHall();
    else endReport();
  }
  function leavePractice() {
    if (!practice) return;
    ({ game, profile, lesson, undo, changed, replayed, receipt, lastBest, breath } = practice);
    pref.speed = practice.speed;
    pref.sound = practice.sound;
    preferences();
    practice = null;
    showSession();
    if (game.s.phase === 'ended') endReport();
    else notice(game.s.phase === 'fight' ? '已回到迎敌拍' : '已回到整备拍', 1400);
  }
  // 从按下到抬手，敌将可能刚好锁格或解锁。只有目标和牌都没变，才执行当时看到的动作。
  function quickIntent(button) {
    if (
      !button ||
      !started ||
      overlay ||
      drag ||
      $('quick').hidden ||
      button.hidden ||
      button.disabled ||
      !game.active ||
      currentTask() ||
      !selectedId ||
      game.s.slots[selected]?.id !== selectedId
    )
      return null;
    const { slots } = game.s;
    const choice = game.mergeActions(selected)[0];
    if (!choice || choice.to !== Number(button.dataset.to) || choice.from !== Number(button.dataset.from))
      return null;
    const { from, to } = choice;
    return {
      from,
      to,
      key: [button.id, selected, selectedId, from, slots[from].id, to, slots[to].id].join('/'),
    };
  }
  function bind() {
    $('quick').addEventListener('pointerdown', (e) => {
      quickPress = e.isPrimary && e.button === 0 ? quickIntent(e.target.closest('button')) : null;
    });
    $('quick').addEventListener('pointercancel', () => {
      quickPress = null;
    });
    $('quick').addEventListener('click', (e) => {
      const intent = quickIntent(e.target.closest('button')),
        pressed = quickPress;
      quickPress = null;
      if (!intent) return;
      if (e.detail && pressed?.key !== intent.key) {
        notice('目标已变，请重新确认');
        return;
      }
      move(intent.from, intent.to);
    });
    let tacticTimer;
    $('tactic').addEventListener('pointerdown', () => {
      if (!overlay && !drag && !currentTask())
        tacticTimer = setTimeout(() => {
          if (!overlay && !drag) inspectTactic();
        }, 440);
    });
    for (const e of ['pointerup', 'pointercancel', 'pointerleave'])
      $('tactic').addEventListener(e, () => clearTimeout(tacticTimer));
    $('tactic').addEventListener('contextmenu', (e) => e.preventDefault());
    const buttons = {
      office: openHall,
      capital: courtInfo,
      tactic: inspectTactic,
      march: inspectTactic,
      roster: showRoster,
      menu,
      sound,
      recruit: drawCard,
      primary,
      undo: revert,
      alarm: alarmClick,
    };
    $('coachSound').addEventListener('click', () => {
      if (!overlay && !drag) sound();
    });
    $('coachExit').addEventListener('click', () => {
      if (!overlay && !drag) exitLesson();
    });
    for (const [id, fn] of Object.entries(buttons))
      $(id).addEventListener('click', () => {
        if (!started || overlay || drag) return;
        if (!T.accepts(currentTask(), id)) {
          coach.nudge();
          return;
        }
        fn();
      });
    $('recruit').addEventListener('animationend', () => $('recruit').classList.remove('funded'));
    $('speed').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rate]');
      if (!b || overlay || drag) return;
      if (!T.accepts(currentTask(), 'speed')) {
        coach.nudge();
        return;
      }
      changeSpeed(Number(b.dataset.rate));
    });
    // 移动端长按会先打开详情，抬手产生的点击有时落在新弹窗的按钮上。
    $('modal').addEventListener('pointerdown', (e) => {
      pressedInDialog = e.isPrimary;
    });
    $('modal').addEventListener('pointercancel', () => {
      pressedInDialog = false;
    });
    $('modal').addEventListener('click', (e) => {
      if (e.detail && !pressedInDialog) {
        e.preventDefault();
        return;
      }
      if (e.target === $('modal')) {
        back();
        return;
      }
      if (overlay === 'hall' && e.target.classList.contains('inset-dialog')) {
        hall.dismiss();
        return;
      }
      const b = e.target.closest('button');
      if (!b) return;
      sfx.play('ui');
      if (overlay === 'hall' && b.dataset.h) {
        hall.handle(b);
        return;
      }
      switch (b.dataset.do) {
        case 'war-tab':
          switchWarTab(b);
          break;
        case 'first-merit': {
          const tab = $('sheet').querySelector('.war-tabs [data-view="rank"]');
          switchWarTab(tab);
          $('battle-rank').scrollTop = 0;
          tab.focus({ preventScroll: true });
          break;
        }
        case 'deploy':
          startLesson();
          break;
        case 'skip-intro':
          exitLesson();
          break;
        case 'old-player':
          exitLesson();
          menu();
          $('file').click();
          break;
        case 'lessons':
          if (overlay !== 'guide') previous = overlay;
          modal('lessons', '新手教程', C.lessons.replay);
          break;
        case 'practice-board':
          enterPractice(false);
          break;
        case 'practice-hall':
          enterPractice(true);
          break;
        case 'leave':
          leavePractice();
          break;
        case 'guide':
          guide();
          break;
        case 'back':
          back();
          break;
        case 'reset':
          requestReset();
          break;
        case 'fresh':
          reset();
          break;
        case 'export':
          exportFile();
          break;
        case 'import':
          $('file').click();
          break;
        case 'load':
          reset(toImport.state);
          toImport = null;
          break;
        case 'hall':
          openHall();
          break;
        case 'restore':
          restoreProfile();
          break;
        case 'load-all':
          profile = toImport.profile;
          reset(toImport.state);
          toImport = null;
          break;
        case 'latest':
          location.reload();
          break;
        case 'buy':
          closeModal();
          buy();
          break;
      }
    });
    $('sheet').addEventListener('input', (e) => {
      if (e.target.dataset.pref !== 'volume') return;
      pref.volume = Number(e.target.value) / 100;
      set('volume', e.target.value + '%');
      sfx.configure(pref.sound, pref.volume);
    });
    $('sheet').addEventListener('change', (e) => {
      const k = e.target.dataset.pref;
      if (k === 'volume') {
        store(optionsKey, pref);
        sfx.play('move');
      } else if (['numbers', 'sound', 'quietFX'].includes(k)) {
        pref[k] = e.target.checked;
        preferences();
        if (k === 'sound' && pref.sound) {
          sfx.unlock();
          sfx.play('ui');
        }
      } else if (e.target.id === 'file') {
        importFile(e.target.files[0]);
        e.target.value = '';
      }
    });
    document.addEventListener(
      'pointerdown',
      (e) => {
        sfx.unlock();
        if (!overlay && !drag && e.target === document.body) select(-1);
      },
      { capture: true }
    );
    const onHide = () => {
      if (!started) return;
      cancelPointer();
      if (game.s.phase === 'fight') {
        grace = 1.2;
        updateHUD();
      }
      save();
    };
    window.addEventListener('storage', (e) => {
      if (started && e.key === C.archiveKey && e.newValue !== archive.last) {
        archive.conflict = true;
        staleSave();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) onHide();
    });
    window.addEventListener('pagehide', onHide);
    window.addEventListener('blur', cancelPointer);
    new ResizeObserver(() => {
      cancelPointer();
      scene.resize();
    }).observe($('board'));
  }
  function loop(now) {
    requestAnimationFrame(loop);
    let real = Math.max(0, Math.min(0.18, (now - lastFrame) / 1000));
    lastFrame = now;
    if (overlay || document.hidden || !started) return;
    // 击退主将或虎符出城时短暂停在冲击帧。只推迟下一次固定步进，输入照常响应。
    if (scene.impact > 0) {
      const hold = Math.min(real, scene.impact);
      scene.impact -= hold;
      real -= hold;
      if (!real) return;
    }
    if (breath && !currentTask()) {
      syncBreath(real);
      if (!breath.busy && !breath.left) {
        startWave();
        real = 0;
      } else updateHUD();
    }
    const fighting = game.s.phase === 'fight';
    if (fighting) {
      const tempo = battleTempo();
      grace = Math.max(0, grace - real);
      dangerGrace = Math.max(0, dangerGrace - real);
      scene.tempo = tempo;
      delta += real * tempo;
      while (delta >= STEP && game.s.phase === 'fight') {
        game.tick();
        delta -= STEP;
        if (scene.impact > 0) break;
      }
      saveAfter += real;
      if (saveAfter >= 1) save();
      updateHUD();
    }
    if (!fighting) scene.tempo = 1;
    if (fighting || scene.fx.length || scene.particles.length || scene.damaged.size || scene.needsClear)
      scene.draw(real);
  }
  async function init() {
    bindSlots();
    waveHUD = new C.WaveHUD();
    const restore = !!saved && saved.phase !== 'ended';
    if (saved?.phase === 'ended') seen.add(routeKey(saved));
    const legacySetup = restore && !saved.run && saved.phase === 'prep';
    game = restore
      ? new Game(1, notify, saved, profile)
      : lesson === 'welcome'
        ? new Game(T.seed, notify, null, profile)
        : newRun();
    lastBest = best();
    replayed = profile.history.includes(game.s.seed);
    seen.add(routeKey(game.s));
    changed = restore;
    if (
      restore &&
      saved.phase === 'prep' &&
      !C.inProgress(saved) &&
      !saved.draws &&
      !saved.dug &&
      !saved.merges
    ) {
      const initial = C.fresh(saved.seed, saved.run.pure ? null : profile);
      if (
        ['slots', 'path', 'open', 'ground', 'landform'].every(
          (k) => JSON.stringify(saved[k]) === JSON.stringify(initial[k])
        )
      ) {
        changed = false;
        if (legacySetup) {
          game = new Game(saved.seed, notify, null, profile);
          lastBest = best();
        }
      }
    }
    beginBreath();
    preferences();
    drawGrid();
    updateHUD();
    updateDiscoveries();
    await document.fonts.ready;
    scene = new Scene(game, pref.quietFX);
    coach = new C.Coach();
    bind();
    started = true;
    save();
    teach();
    if (lesson === 'welcome') modal('intro', '初战守城', C.lessons.intro);
    else if (T.hallPage(lesson)) openHall();
    else if (!restore) notice('首波点「开战」，之后自动迎敌', 2700);
    if (archive.failure || !canSave) notice(archive.failure || '自动保存不可用，可在设置里导出存档', 3500);
    document.body.classList.add('ready');
    lastFrame = performance.now();
    requestAnimationFrame(loop);
  }
  init();
})(window.Changban);
