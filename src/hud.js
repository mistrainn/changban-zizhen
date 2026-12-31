import * as rules from './rules.js';
import { renderCapital } from './emblems.js';
import { WaveHUD } from './wave-hud.js';
import { $, set, blink, strTime } from './ui.js';

// 旧档没有 breathWave。首波整备不限时，已破波的旧档仍恢复完整休整时间。
export function restWindow(state) {
  if (state.phase !== 'prep' || !rules.inProgress(state)) return null;
  const cleared = state.breathWave === state.wave || (state.breathWave === undefined && state.wave > 1);
  if (!cleared) return null;
  return {
    left: rules.breathSeconds(rules.clearedWaves(state)),
    busy: false,
    get tenths() {
      return this.busy ? null : Math.ceil(this.left * 10);
    },
    update(busy, elapsed = 0) {
      if (!busy) this.left = this.busy ? 1.5 : Math.max(0, this.left - elapsed);
      this.busy = busy;
      return !busy && this.left === 0;
    },
  };
}

export function createHUD({ slots, emblems, sfx, pref }) {
  const waves = new WaveHUD();
  let hpPrev = -1,
    foodPrev = -1,
    tierPrev = -1,
    urgent = '',
    lastDanger = -Infinity,
    grace = 0,
    dangerGrace = 0;
  function forgetResources() {
    hpPrev = foodPrev = -1;
  }
  function reset() {
    forgetResources();
    emblems.clear();
    lastDanger = -Infinity;
    grace = dangerGrace = 0;
    urgent = '';
    $('capital').classList.remove('peril');
    waves.clearBanner();
    tierPrev = -1;
  }
  function tempo(game, dragging, elapsed = 0) {
    if (game.s.phase !== 'fight') return 1;
    const rate = rules.battleRate(pref.speed, {
      dragging,
      locked: game.boss?.prep > 0,
      returning: grace > 0,
      guard: dangerGrace > 0 || game.s.court.line !== null,
    });
    grace = Math.max(0, grace - elapsed);
    dangerGrace = Math.max(0, dangerGrace - elapsed);
    return rate;
  }
  // 一波险情只减速一次。离开危险八秒后，下波敌军重新给出反应时间。
  function checkDanger(game) {
    const s = game.s;
    const danger = rules.tacticHint(game, urgent === 'approach');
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
      $('capital').classList.toggle('peril', danger === 'approach');
    }
  }
  function render(game, input, breath, record) {
    const s = game.s;
    const gateKey = s.life + (s.court.shield ? 10 : 0) + (s.court.used ? 100 : 0);
    if (gateKey !== hpPrev) {
      hpPrev = gateKey;
      renderCapital(game);
    }
    if (s.food !== foodPrev) {
      set('food', s.food);
      if (foodPrev >= 0 && s.food > foodPrev) blink($('food').parentElement, 'earn');
      foodPrev = s.food;
    }
    set('record', record + ' 波');
    set('runInfo', '第' + game.wave.n + '波 · ' + strTime(s.time));
    set('kills', s.kills);
    const stage = game.stage;
    if (stage !== tierPrev) {
      set('tierBadge', stage.seal);
      $('tierBadge').setAttribute('aria-label', stage.seal + '·' + stage.name + '，查看牌面概率');
      $('tierBadge').dataset.stage = stage.name;
      tierPrev = stage;
      const percent = (n) => +(n * 100).toFixed(1) + '%';
      $('tierOdds').innerHTML = stage.odds
        .map((n, i) => (n ? `<span class="star-${i + 1}">★${i + 1} ${percent(n)}</span>` : ''))
        .join('');
      $('tierOdds').classList.toggle(
        'dense',
        stage.odds.filter(Boolean).length > 3 &&
          stage.odds.some((n) => Math.abs(Math.round(n * 100) - n * 100) > 0.001)
      );
    }
    checkDanger(game);
    waves.render(game, slots, tempo(game, input.aiming), breath, urgent, pref.speed, input.selected);
    const recruit = $('recruit'),
      poor = s.food < game.cost;
    recruit.style.setProperty('--funds', game.cost ? Math.min(1, s.food / game.cost) : 1);
    if (!poor && recruit.classList.contains('dim') && s.phase === 'fight' && !pref.quietFX)
      blink(recruit, 'funded');
    recruit.classList.toggle('dim', poor);
  }
  function updateDiscoveries(game, profile, replayed) {
    const s = game.s,
      unread = rules.inProgress(s) && !replayed ? rules.totalFinds(rules.firstFinds(profile, s.run.log)) : 0;
    const office = $('office');
    const unlock = rules.pendingUnlocks(profile, s).length > 0;
    office.classList.toggle('has-unlock', unlock && !unread);
    office.classList.toggle('new-find', unread > 0);
    office.dataset.finds = unread;
    const info = [unread ? unread + ' 项字谱新发现' : '', unlock ? '有新内容可解锁' : ''].filter(Boolean);
    office.title = '军府 · ' + (info.join('，') || '备战与山河字谱');
    office.setAttribute('aria-label', office.title);
  }

  function waveCleared({ wave, reward }) {
    grace = 0;
    waves.banner('第 ' + wave.n + ' 波已破 · 桃子 +' + reward, true);
  }
  return {
    render,
    tempo,
    waveCleared,
    updateDiscoveries,
    reset,
    forgetResources,
    board: (state) => waves.board(state, slots),
    warning: (name) => waves.banner('敌将读条 · ' + name),
    resume: () => {
      grace = 1.2;
    },
  };
}
