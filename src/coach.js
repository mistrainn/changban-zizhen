/* 网页端教学视图。高亮从真实按钮取位置，棋盘、抽牌、选中和结算仍由游戏处理。 */
(function (C) {
  'use strict';
  const T = C.tutorial;
  const $ = (id) => document.getElementById(id);
  const symbol = (k) => `<svg class="symbol" aria-hidden="true"><use href="#i-${k}"/></svg>`;
  const cell = (n) => document.querySelector(`[data-index="${n}"]`);
  const card = (n) => `<span>${n}</span>`;
  const rule = `<div class="formation-art" aria-label="李和白左右相邻，组成李白">${card('李')}${card('白')}<i>将</i></div>`;
  const entry = `<button class="learn-entry" data-do="lessons">${symbol('book')}<b>新手教程</b><span>布阵与军府</span>${symbol('next')}</button>`;
  const intro = `${rule}
    <p class="intro-goal">敌军正向阿斗进军。在弯道旁布兵，把相邻的字拼成名将，守住城门。</p>
    <p class="small">首波点「开战」，之后破波领桃，自动迎敌。选牌时倒计时会等你。</p>
    <div class="dialog-actions"><button class="btn" data-do="skip-intro">跳过教程</button>
    <button class="btn green" data-focus data-do="deploy">开始布阵${symbol('next')}</button></div>
    <div class="footlinks"><button data-do="old-player">已有存档？前往导入</button></div>`;
  const replay = `<p class="subtitle">演练使用独立战局，不会改动你的棋盘和军功。</p>
    <button class="chapter" data-do="practice-board">${symbol('camp')}<span><b>实战布阵</b><small>从第一张兵牌到连营、释放战法</small></span>${symbol('next')}</button>
    <button class="chapter" data-do="practice-hall">${symbol('hall')}<span><b>军府养成</b><small>用演练军功试试升阶、点将和备战</small></span>${symbol('next')}</button>
    <div class="dialog-actions"><button class="btn green" data-do="back">返回</button></div>`;

  function illustration(t) {
    const tile = (name, label = '') =>
      `<span class="practice-tile">${name}${label ? '<small>' + label + '</small>' : ''}</span>`;
    const arrow = symbol('next');
    const pair = `<div class="mini-pair">${tile('李')}${tile('白')}${tile('起')}</div>`;
    if (t.fighting) return symbol('stone') + arrow + tile('敌');
    if (t.button === 'recruit') return symbol('peach') + ' ' + t.cost + ' ' + arrow + ' 五张';
    if (t.button === 'primary') return rule + arrow + tile('敌');
    return {
      枪: tile('枪') + arrow + tile('＋'),
      弓: tile('弓', '★1') + ' + ' + tile('弓', '★1') + arrow + tile('弓', '★2'),
      白: rule,
      铲: symbol('shovel') + arrow + tile('＋'),
      刀: tile('刀') + arrow + tile('留'),
      起: pair + arrow + symbol('knot'),
    }[t.card];
  }
  function ring(el, active, pad = 3) {
    const r = el.getBoundingClientRect(),
      x = r.left - pad,
      y = r.top - pad,
      w = r.width + pad * 2,
      h = r.height + pad * 2;
    const rect = `x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(10, h / 5)}"`;
    const edge = x + w / 2;
    const point = el.closest('#land') ? `M${edge} ${y + h + 3}l-8 10h16Z` : `M${edge} ${y - 3}l-8-10h16Z`;
    return `<g class="${active ? 'mark-now' : 'mark-later'}">
      <rect ${rect} class="rim"/><rect ${rect} class="shimmer"/>
      ${active ? `<path class="beacon" d="${point}"/>` : ''}</g>`;
  }
  function arc(a, b) {
    const from = a.getBoundingClientRect(),
      to = b.getBoundingClientRect();
    const x = from.left + from.width / 2,
      y = from.top + from.height / 2;
    const u = to.left + to.width / 2,
      v = to.top + to.height / 2;
    const dx = u - x,
      dy = v - y,
      len = Math.hypot(dx, dy);
    if (len < Math.max(from.height, to.height) * 1.6) return '';
    const edge = (w, h) => Math.min((w / 2 + 7) / Math.abs(dx), (h / 2 + 7) / Math.abs(dy));
    const start = edge(from.width, from.height),
      end = 1 - edge(to.width, to.height);
    const bow = Math.min(len * 0.14, 42) * (u < innerWidth * 0.6 ? 1 : -1);
    const mx = Math.max(18, Math.min(innerWidth - 18, (x + u) / 2 + bow)),
      my = (y + v) / 2;
    const d = `M${x + start * dx} ${y + start * dy} Q${mx} ${my} ${x + end * dx} ${y + end * dy}`;
    // 虚线从文字和已有卡牌后面穿过，长距离拖放仍可看清阵容和战法。
    const clear = [...document.querySelectorAll('#coach,#lineup,.cap,.slot .piece,#capital')]
      .map((n) => {
        const r = n.getBoundingClientRect();
        return `<rect x="${r.left - 2}" y="${r.top - 2}" width="${r.width + 4}" height="${r.height + 4}" rx="4"/>`;
      })
      .join('');
    return `<defs><mask id="routeClip" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
      <rect width="100%" height="100%" fill="white"/>${clear}</mask></defs>
      <g mask="url(#routeClip)"><path class="route-shadow" d="${d}"/><path class="guide-route" d="${d}"/></g>`;
  }
  class Coach {
    constructor() {
      this.key = '';
      // 安全区变化也能只移动牌、不改牌宽，必须在同一轮布局更新标记。
      const rescale = () => {
        if (this.step) this.point();
      };
      window.visualViewport?.addEventListener('resize', rescale);
      window.addEventListener('resize', rescale);
      window.addEventListener('scroll', rescale, true);
      const observer = new ResizeObserver(rescale);
      observer.observe(document.body);
      for (const id of ['app', 'board', 'bench', 'coach']) observer.observe($(id));
    }
    render(t, { selected, practice, speed, dragging }) {
      const chosen = !!t && selected === t.from;
      const key = t ? [t.index, t.button, chosen, practice, speed, dragging].join(',') : '';
      if (key === this.key) return;
      clearTimeout(this.timer);
      this.key = key;
      this.step = t;
      this.chosen = chosen;
      this.speed = speed;
      $('app').classList.toggle('coaching', !!t);
      $('coach').hidden = !t;
      $('coachMarks').toggleAttribute('hidden', !t);
      if (!t) {
        $('coachMarks').replaceChildren();
        return;
      }
      const waiting = t.button === 'speed';
      const action = t.card
        ? dragging
          ? '拖到' + t.aim + '松手'
          : chosen
            ? '再点' + t.aim
            : '先点兵营里的「' + t.card + '」'
        : waiting && speed > 1
          ? '已加速至 ' + speed + '×，看李白出招'
          : t.action;
      this.action = action;
      $('coachExit').textContent = practice ? '退出演练' : '跳过引导';
      $('coachStep').textContent = (practice ? '演练' : '首战') + ' ' + (t.index + 1) + '/' + T.stepCount;
      $('coachTitle').textContent = t.title;
      $('coachAction').classList.remove('correcting');
      $('coachAction').textContent = action;
      $('coachExample').innerHTML = illustration(t);
      $('coachReason').textContent = t.why;
      $('coachMeter').style.transform = 'scaleX(' + (t.index + 1) / T.stepCount + ')';
      $('coach').dataset.step = String(t.index + 1);
      this.point();
    }
    point() {
      const t = this.step;
      if (!t) return;
      let marks;
      if (t.card) {
        const from = cell(t.from),
          to = cell(t.to);
        marks = arc(from, to) + ring(from, !this.chosen, 0) + ring(to, this.chosen, t.to === C.STASH ? 0 : 1);
      } else if (t.button === 'speed' && this.speed > 1) {
        marks = '';
      } else {
        const el = t.button === 'speed' ? document.querySelector('[data-rate="3"]') : $(t.button);
        marks = ring(el, true, 2);
      }
      $('coachMarks').innerHTML = marks;
    }
    nudge() {
      const t = this.step;
      if (!t) return;
      const n = $('coachAction');
      clearTimeout(this.timer);
      n.textContent = t.card
        ? this.chosen
          ? '请点金框里的目标格'
          : '请先选亮起的「' + t.card + '」'
        : this.action;
      n.classList.remove('correcting');
      void n.offsetWidth;
      n.classList.add('correcting');
      this.timer = setTimeout(() => {
        n.textContent = this.action;
        n.classList.remove('correcting');
      }, 1100);
    }
  }
  function hallLesson(tab, p, practice) {
    const i = T.pages.indexOf(tab),
      next = T.pages[i + 1];
    const names = {
      book: '字谱',
      rulers: '国君',
      fields: '战场',
      picks: '点将',
      trials: '天命',
      home: '备战',
    };
    const cards = p.plan.picks,
      lit = Object.keys(p.book.heroes);
    const rate = +(100 * C.mastery(p).rate).toFixed(2);
    const price = C.priceFor(p, 'rulers', 'han');
    const upgrade =
      p.rulers.han > 1
        ? '阿斗已升至 ' + p.rulers.han + ' 级。'
        : p.merit < price
          ? '还差 ' + (price - p.merit) + ' 军功可升阿斗。'
          : practice
            ? '可试升阿斗。'
            : '可以升级阿斗，也能攒下军功。';
    const explanation = {
      book: lit.length
        ? `点名将看印绶。收集字谱、提升印绶能强化会心，当前 ${rate}%。`
        : '实战拼出名将，战后就会入谱。点亮字谱和提升印绶可提高会心。',
      rulers: upgrade + '2、4 级加补给，3、5 级解锁专长。',
      fields: '花军功解锁战场就能自选战法，升阶缩短冷却。路线依旧随机。',
      picks: cards.length
        ? '已钦点「' + cards.join('、') + '」，权重 ×' + C.weight + '，抽中会亮印。'
        : '首个位置免费。试着钦点「李」，下局更容易抽到它。',
      trials:
        '累计军功解锁天命，花掉也算。叠加挑战能提高战绩军功，破 ' +
        C.markWaves +
        ' 波或坚持 3 分钟可获印记。',
      home: practice
        ? '演练即将结束。正式备战时可以切到纯净无尽，单独记录原始规则下的成绩。'
        : '下局按此编成出战。纯净无尽关闭局外加成，另记成绩，照常赚军功。',
    };
    const text =
      p.plan.pure && tab !== 'home' && tab !== 'book'
        ? '纯净无尽不使用这些加成。点「切回养成」可继续配置。'
        : explanation[tab];
    return {
      step: (practice ? '演练' : '军府') + ' ' + (i + 1) + '/' + T.pages.length,
      tip: text,
      label: next ? '看' + names[next] : practice ? '结束演练' : '完成备战',
      next,
    };
  }
  C.Coach = Coach;
  C.lessons = { entry, intro, replay, hallLesson };
})(window.Changban);
