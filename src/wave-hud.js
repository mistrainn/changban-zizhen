/* 波次界面只读导演已经排好的队列。军情预览、编队进度与实战共用同一份计划。 */
import { atRisk, effectiveLevel, hexDefs, battlefields } from './camps.js';
import { inProgress } from './progress.js';
import { $, set as text } from './ui.js';

export const alertLabels = { approach: '敌军逼城', interrupt: '打断敌将' };
const percent = (n) => Math.min(1, Math.max(0, n)).toFixed(3);
const mark = { blaze: '火', howl: '压', riot: '断', sima: '封' };

// 顶部军情只报需要提前准备的异动。普通波隐藏兵种，让玩家从战场上的小兵贴图识别敌情。
function waveSignal(wave) {
  if (wave.boss) return '敌将亲临';
  const events = wave.events?.filter((event) => event.k !== '将') || [];
  if (!events.length) return '';
  const fast = events.filter((event) => event.k === '疾').length;
  const shields = events.filter((event) => event.k === '盾').length;
  const threshold = Math.max(4, Math.ceil(events.length * 0.65));
  if (fast >= threshold) return '铁骑叩关';
  if (shields >= threshold) return '重甲压阵';
  return '';
}

class WaveHUD {
  constructor() {
    this.timers = [];
    this.locks = [];
  }
  clearBanner() {
    clearTimeout(this.timer);
    $('waveBanner').hidden = true;
  }
  banner(message, clear = false) {
    this.clearBanner();
    const node = $('waveBanner');
    node.textContent = message;
    node.classList.toggle('reward', clear);
    void node.offsetWidth;
    node.hidden = false;
    this.timer = setTimeout(() => (node.hidden = true), clear ? 1650 : 800);
  }
  // 按格计时，不把倒计时写入牌本身。调位时只重建仍存在的状态。
  board(s, slots) {
    this.timers = [];
    for (const [i, node] of slots.entries()) {
      const h = s.hexes[i];
      if (!h) {
        if (node.hasAttribute('data-hex')) {
          delete node.dataset.hex;
          node.removeAttribute('aria-description');
          node.querySelector('.hex')?.remove();
        }
        continue;
      }
      const u = s.slots[i],
        def = hexDefs[h.skill];
      node.dataset.hex = h.skill;
      let badge = node.querySelector('.hex');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'hex';
        badge.innerHTML = '<b></b><small></small><i></i>';
        node.append(badge);
      }
      badge.firstElementChild.textContent = mark[h.skill];
      const rank = badge.querySelector('small');
      rank.textContent = u && h.skill === 'howl' && u.lv > 1 ? u.lv + '→' + effectiveLevel(u, h) : '';
      badge.setAttribute('aria-hidden', 'true');
      node.setAttribute(
        'aria-description',
        def.name + '，' + def.desc + (rank.textContent ? '，' + rank.textContent : '')
      );
      this.timers.push({ h, badge, seconds: def.seconds });
    }
    this.countdown();
  }
  countdown() {
    for (const { h, badge, seconds } of this.timers) {
      const left = Math.ceil(h.left);
      if (badge.lastElementChild.textContent !== String(left)) badge.lastElementChild.textContent = left;
      badge.style.setProperty('--left', percent(h.left / seconds));
    }
  }
  alarm(game, slots, selected, breath) {
    const { s, wave: w } = game,
      prep = s.phase === 'prep',
      boss = game.telegraph || game.boss;
    const def = boss ? game.bossDef(boss) : w.boss,
      warning = boss?.prep > 0;
    const aimed = warning && boss.cells.length > 0;
    const locked = aimed ? atRisk(s.slots, def.skill, boss.cells) : [];
    if (locked.join() !== this.locks.join()) {
      for (const i of this.locks) slots[i].classList.remove('in-danger');
      for (const i of locked) slots[i].classList.add('in-danger');
      this.locks = locked;
    }
    const alarm = $('alarm');
    const spent = boss && def.armorCasts && boss.armorCasts >= def.armorCasts;
    const future = def && !boss && w.events.some((e, i) => i >= game.cursor && e.k === '将');
    const forecast = !!def && !boss && (prep || future);
    alarm.classList.toggle('forecast', forecast);
    alarm.classList.toggle('live', !!boss);
    alarm.classList.toggle('warning', warning);
    alarm.classList.toggle('avoided', !!aimed && !locked.length);
    const signal = !boss && !forecast && prep ? waveSignal(w) : '';
    const fraction = boss ? boss.hp / boss.max : prep ? 1 : 1 - game.remaining / Math.max(1, w.events.length);
    alarm.style.setProperty('--hp', percent(fraction));
    if (boss)
      alarm.style.setProperty(
        '--cast',
        spent ? '0' : percent(1 - (warning ? boss.prep / def.wind : boss.bossCd / game.bossDelay(def)))
      );
    const waiting = breath && !game.ready,
      terrain = prep && s.wave === 1 && s.landform && !inProgress(s);
    text(
      'leader',
      boss
        ? def.name
        : waiting
          ? '等待布防'
          : breath
            ? '下波将至'
            : prep
              ? signal || (terrain ? game.terms.tactic.name : s.field + ' · ' + game.terms.tactic.name)
              : def && !forecast
                ? '清剿残军'
                : '迎敌'
    );
    text(
      'trait',
      boss
        ? spent
          ? '铁壁已尽'
          : def.tag
        : waiting
          ? '先布兵守路'
          : breath
            ? '点此速开'
            : forecast
              ? def.name + ' · ' + def.tag
              : prep
                ? terrain
                  ? ''
                  : game.terms.tactic.passive
                : s.dispersedAt !== undefined
                  ? '援军已溃散'
                  : game.terms.tactic.passive
    );
    text(
      'eta',
      boss
        ? warning
          ? boss.prep.toFixed(1) + ' 秒'
          : Math.ceil(fraction * 100) + '%' + (spent ? '' : ' · ' + Math.ceil(boss.bossCd) + '秒')
        : breath
          ? breath.busy
            ? ''
            : (breath.tenths / 10).toFixed(1) + ' 秒'
          : prep
            ? ''
            : forecast
              ? '敌将将至'
              : s.dispersedAt !== undefined
                ? '援军溃散'
                : s.tactic
                  ? game.terms.tactic.name + ' · ' + Math.ceil(s.tactic) + '秒'
                  : game.terms.tactic.name + ' · 就绪'
    );
    const order = locked.includes(selected)
      ? '点亮格撤离'
      : locked.some((i) => !s.slots[i]?.stele)
        ? '点牌闪避'
        : '古碑被锁';
    text('order', aimed ? (locked.length ? order : '已避开') : '');
    const label = [
      $('leader').textContent,
      $('trait').textContent,
      $('geoHint').textContent,
      $('eta').textContent,
      $('order').textContent,
    ]
      .filter(Boolean)
      .join('，');
    if (alarm.getAttribute('aria-label') !== label) alarm.setAttribute('aria-label', label);
  }
  render(game, slots, rate, breath, danger, speed, selected = -1) {
    const { s, wave: w } = game,
      prep = s.phase === 'prep',
      fight = s.phase === 'fight';
    if (this.wave !== w) {
      this.wave = w;
      text('waveNo', '第 ' + w.n + ' 波');
    }
    if ($('app').dataset.phase !== s.phase) {
      $('app').dataset.phase = s.phase;
      text('stateTitle', prep ? '整备' : fight ? '迎敌' : '失守');
      $('tactic').hidden = !prep;
      $('march').hidden = !fight;
    }
    this.geography(game);
    this.alarm(game, slots, selected, breath);
    this.countdown();
    const tactic = game.terms.tactic,
      ready = game.canCast;
    const firstPrep = prep && !inProgress(s);
    const command = $('primary');
    const effect = firstPrep ? '#i-play' : $('tacticIcon').getAttribute('href');
    if ($('commandIcon').getAttribute('href') !== effect) $('commandIcon').setAttribute('href', effect);
    text('command', firstPrep ? '开战' : tactic.name);
    text(
      'commandHint',
      firstPrep
        ? '第 1 波'
        : ready
          ? danger
            ? '急令'
            : '释放'
          : s.tactic
            ? Math.ceil(s.tactic) + '秒'
            : '待敌'
    );
    command.classList.toggle('charging', !firstPrep && s.tactic > 0);
    command.classList.toggle('waiting', !firstPrep && !ready && !s.tactic);
    command.classList.toggle('cast', ready);
    command.classList.toggle('urgent', ready && !!danger);
    const disabled = String(!firstPrep && !ready);
    if (command.getAttribute('aria-disabled') !== disabled) command.setAttribute('aria-disabled', disabled);
    command.style.setProperty('--charge', percent(1 - s.tactic / tactic.cd));
    if (prep) {
      text('fieldName', s.field);
      text('tacticState', tactic.name + (s.court.deputy ? ' · ' + battlefields[s.court.deputy].name : ''));
      text('tacticClock', firstPrep ? (s.tactic ? Math.ceil(s.tactic) + ' 秒' : '就绪') : '战法详情');
      $('tactic').classList.toggle('available', firstPrep && !s.tactic);
      $('tactic').style.setProperty('--charge', percent(1 - s.tactic / tactic.cd));
    }
    if (fight) {
      text(
        'squadHint',
        alertLabels[danger] ||
          (this.locks.length
            ? $('order').textContent
            : s.dispersedAt !== undefined
              ? '清剿残军'
              : tactic.passive)
      );
      $('march').classList.toggle('urgent', !!danger);
    }
    const slow = fight && rate < speed;
    $('speed').classList.toggle('caution', slow);
    text('tempo', breath?.busy ? '布阵中' : slow ? rate + '×' : '倍速');
  }
  geography(game) {
    const s = game.s,
      terrain = s.phase === 'prep' && s.wave === 1 && s.landform && !inProgress(s);
    $('alarm').classList.toggle('geography', !!terrain);
    text('geoHint', terrain ? s.field + ' · ' + game.terms.tactic.hint : '');
  }
}

export { WaveHUD };
