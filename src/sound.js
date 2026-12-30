/* 短促的打击、风声与泛音，全部在手势解锁后的同一个音频上下文中生成。 */
(function (C) {
  'use strict';
  const quietTime = {
    attack: 0.135,
    critical: 0.28,
    skill: 0.22,
    kill: 0.19,
    warning: 0.25,
    bossSkill: 0.16,
    urgent: 2,
  };
  class Effects {
    constructor() {
      this.on = true;
      this.volume = 0.68;
      this.ctx = null;
      this.last = {};
      this.hushUntil = 0;
    }
    configure(on, volume) {
      if (this.on === on && this.volume === volume) return;
      this.on = on;
      this.volume = volume;
      if (!this.master) return;
      const now = this.ctx.currentTime,
        gain = this.master.gain;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(on ? volume : 0, now, 0.009);
    }
    attach(c) {
      const master = c.createGain(),
        limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 10;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.13;
      master.gain.value = this.on ? this.volume : 0;
      limiter.connect(master);
      master.connect(c.destination);
      const noise = c.createBuffer(1, Math.round(c.sampleRate * 0.5), c.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = c;
      this.noise = noise;
      this.bus = limiter;
      this.master = master;
    }
    unlock() {
      if (!this.on) return;
      try {
        if (!this.ctx || this.ctx.state === 'closed') {
          const Audio = window.AudioContext || window.webkitAudioContext;
          if (!Audio) return;
          this.attach(new Audio());
        }
        if (['suspended', 'interrupted'].includes(this.ctx.state)) this.ctx.resume().catch(() => {});
      } catch {
        this.ctx = this.master = null;
      }
    }
    envelope(node, t, level, duration) {
      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.003);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      node.connect(amp);
      amp.connect(this.bus);
    }
    tone(start, end, level, duration, type = 'sine', delay = 0) {
      const c = this.ctx,
        t = c.currentTime + delay,
        o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(start, t);
      o.frequency.exponentialRampToValueAtTime(end, t + duration);
      this.envelope(o, t, level, duration);
      o.start(t);
      o.stop(t + duration + 0.01);
    }
    noiseHit(start, end, level, duration, delay = 0) {
      const c = this.ctx,
        t = c.currentTime + delay,
        hit = c.createBufferSource(),
        filter = c.createBiquadFilter();
      hit.buffer = this.noise;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(start, t);
      filter.frequency.exponentialRampToValueAtTime(end, t + duration);
      hit.connect(filter);
      this.envelope(filter, t, level, duration);
      hit.start(t);
      hit.stop(t + duration + 0.01);
    }
    knock(hz, level, delay = 0) {
      this.tone(hz, hz * 0.61, level, 0.105, 'triangle', delay);
      this.noiseHit(2200, 650, level * 0.85, 0.058, delay);
    }
    drum(level, delay = 0) {
      this.tone(158, 51, level, 0.39, 'sine', delay);
      this.noiseHit(1200, 110, level, 0.17, delay);
    }
    chime(hz, level) {
      this.tone(hz, hz * 0.989, level, 0.46);
      this.tone(hz * 2.41, hz * 2.38, level * 0.27, 0.23);
    }
    play(action, p = {}) {
      if (!this.on || !this.volume || !this.ctx || this.ctx.state !== 'running') return;
      if (action === 'kill' && p.m.k === '将') action = 'victory';
      if (action === 'skill' && p.t.awake) action = 'special';
      const t = this.ctx.currentTime;
      // 按真实时间限流。高倍速下也保留预警的独立发声窗口。
      if (t < this.hushUntil && ['attack', 'skill', 'kill', 'special', 'critical'].includes(action)) return;
      if (t - (this.last[action] ?? -1) < (quietTime[action] ?? 0.06)) return;
      this.last[action] = t;
      if (['warning', 'formation', 'boss', 'lost', 'tactic', 'victory', 'guard', 'urgent'].includes(action))
        this.hushUntil = t + 0.32;
      switch (action) {
        case 'attack': {
          const style = p.t.def.style;
          if (style === 'execute' || style === 'arrow') {
            this.tone(530, 156, 0.039, 0.092, 'triangle');
            this.noiseHit(4200, 1250, 0.043, 0.086);
          } else if (style === 'charge') {
            this.knock(204, 0.056);
            this.knock(176, 0.036, 0.058);
          } else if (['whirl', 'sweep', 'smash', 'roar'].includes(style)) {
            this.noiseHit(890, 2480, 0.092, 0.15);
            this.knock(154, 0.045, 0.034);
          } else this.noiseHit(2950, 455, 0.083, 0.116);
          break;
        }
        case 'critical':
          this.knock(496, 0.074);
          this.noiseHit(760, 2960, 0.071, 0.074);
          break;
        case 'seal':
          this.drum(0.095);
          this.chime(828, 0.103);
          break;
        case 'special':
          this.chime(746, 0.083);
          this.noiseHit(470, 3450, 0.18, 0.32);
          break;
        case 'skill':
          if (['quake', 'hammer', 'roar'].includes(p.skillStyle)) this.drum(0.16);
          else {
            this.noiseHit(480, 3360, 0.15, 0.225);
            this.tone(394, 117, 0.056, 0.24, 'triangle');
          }
          break;
        case 'urgent':
          this.knock(955, 0.125);
          this.knock(945, 0.11, 0.15);
          break;
        case 'guard':
          this.drum(0.25);
          this.drum(0.2, 0.2);
          this.drum(0.16, 0.39);
          this.noiseHit(360, 2650, 0.19, 0.45, 0.1);
          this.chime(635, 0.095);
          break;
        case 'warning':
          this.knock(712, 0.174);
          this.knock(712, 0.18, 0.128);
          this.drum(0.155);
          break;
        case 'bossSkill':
          this.drum(0.2);
          this.noiseHit(1600, 210, 0.25, 0.34);
          break;
        case 'kill':
          this.knock(385, 0.036);
          break;
        case 'draw':
          for (let i = 0; i < 4; i++) this.knock(385 + i * 18, 0.074, i * 0.034);
          break;
        case 'swap':
        case 'move':
          this.knock(560, 0.12);
          break;
        case 'merge':
          this.knock(360, 0.12);
          this.chime(895, 0.115);
          break;
        case 'copy':
          this.noiseHit(375, 3250, 0.2, 0.23);
          this.chime(1064, 0.08);
          break;
        case 'dig':
          this.noiseHit(2900, 230, 0.25, 0.22);
          this.knock(175, 0.12, 0.052);
          break;
        case 'formation':
          this.drum(0.13);
          this.chime(p.awakened.length ? 967 : 638, 0.13);
          if (p.awakened.length) this.noiseHit(380, 3840, 0.23, 0.43);
          break;
        case 'start':
          this.drum(0.16);
          break;
        case 'waveClear':
          this.chime(784, 0.14);
          this.chime(1175, 0.09, 0.105);
          break;
        case 'boss':
          this.drum(0.24);
          this.drum(0.145, 0.18);
          break;
        case 'victory':
          this.drum(0.14);
          this.chime(535, 0.135);
          break;
        case 'tactic':
          this.drum(0.22);
          this.noiseHit(230, 2300, 0.205, 0.43);
          break;
        case 'leak':
        case 'lost':
          this.tone(243, 51, 0.18, 0.45, 'triangle');
          this.noiseHit(2340, 175, 0.19, 0.27);
          break;
        case 'ui':
          this.knock(682, 0.078);
          break;
      }
    }
  }
  C.Effects = Effects;
})(window.Changban);
