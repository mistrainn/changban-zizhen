import { Music } from './music.js';

// 单声道短采样解码一次，播放时只建声源。数字为各采样在音效总音量下的相对响度。
const levels = {
  ui: 0.27,
  move: 0.38,
  draw: 0.46,
  merge: 0.43,
  dig: 0.33,
  copy: 0.26,
  seal: 0.48,
  'atk-slash': 0.105,
  'atk-arrow': 0.14,
  'atk-spear': 0.19,
  critical: 0.16,
  'skill-heavy': 0.34,
  'skill-magic': 0.16,
  kill: 0.095,
  start: 0.72,
  formation: 0.5,
  awake: 0.46,
  boss: 0.76,
  warning: 0.4,
  tactic: 0.29,
  'wave-clear': 0.52,
  lost: 0.66,
};

function sampleName(action, p) {
  switch (action) {
    case 'attack': {
      const style = p.t.def.style;
      if (style === 'arrow' || style === 'execute') return 'atk-arrow';
      return ['whirl', 'sweep', 'smash', 'roar'].includes(style) ? 'atk-slash' : 'atk-spear';
    }
    case 'special':
    case 'skill':
      return ['quake', 'hammer', 'roar', 'pillar'].includes(p.skillStyle) ? 'skill-heavy' : 'skill-magic';
    case 'formation':
      return p.awakened?.length ? 'awake' : 'formation';
    case 'swap':
      return 'move';
    case 'urgent':
      return 'warning';
    case 'bossSkill':
      return 'skill-heavy';
    case 'guard':
      return 'tactic';
    case 'tactic':
      return p.field === '虎牢关' ? 'skill-heavy' : 'tactic';
    case 'waveClear':
    case 'victory':
      return 'wave-clear';
    case 'leak':
      return 'lost';
    default:
      return action;
  }
}

const scale = [1, 1.122, 1.26, 1.498, 1.682];
const quietTime = {
  attack: 0.135,
  critical: 0.28,
  skill: 0.22,
  special: 0.32,
  kill: 0.19,
  warning: 0.25,
  bossSkill: 0.16,
  urgent: 2,
};
class Effects {
  constructor() {
    this.on = true;
    this.volume = 0.68;
    this.musicVolume = 0.32;
    this.musicOn = true;
    this.scene = null;
    this.musicDucked = false;
    this.hidden = false;
    this.ctx = null;
    this.last = {};
    this.hushUntil = 0;
    this.samples = new Map();
    this.pending = new Map();
    this.note = 0;
    this.noteTime = -Infinity;
  }
  configure(on, volume, musicVolume = this.musicVolume, musicOn = this.musicOn) {
    this.on = on;
    this.volume = volume;
    this.musicVolume = musicVolume;
    this.musicOn = musicOn;
    this.sync();
  }
  setScene(scene) {
    if (this.scene === scene) return;
    this.scene = scene;
    this.sync();
  }
  setMusicDucked(ducked) {
    this.musicDucked = !!ducked;
    this.music?.setDucked(this.musicDucked);
  }
  setHidden(hidden) {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.sync();
    if (!hidden && this.ctx) this.unlock();
  }
  sync() {
    if (!this.ctx) return;
    const active = this.on && !this.hidden;
    const now = this.ctx.currentTime;
    const gain = this.bus.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(active ? this.volume : 0, now, 0.009);
    this.music.set(this.scene, !this.hidden && this.musicOn ? this.musicVolume : 0);
    if (active && this.volume && !this.loading) {
      this.loading = true;
      for (const key of Object.keys(levels)) this.decode(key);
    }
  }
  // 首屏只提前取常用音效，解码和背景音乐都等首次操作。
  preload() {
    if (!this.on || !this.volume || this.loading) return;
    for (const key of ['ui', 'move', 'merge', 'draw', 'formation', 'start', 'warning'])
      this.pending.set(key, this.fetchSample(key));
  }
  async fetchSample(key) {
    try {
      const response = await fetch(new URL('../assets/audio/' + key + '.mp3', import.meta.url));
      if (response.ok) return await response.arrayBuffer();
    } catch {
      // 某一条不可用时，其余声音仍可独立加载。
    }
  }
  async decode(key) {
    const data = await (this.pending.get(key) || this.fetchSample(key));
    this.pending.delete(key);
    if (!data) return;
    try {
      this.samples.set(key, await this.ctx.decodeAudioData(data));
    } catch {
      // 不支持该编码时继续走合成音。
    }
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
    master.connect(limiter);
    limiter.connect(c.destination);
    const noise = c.createBuffer(1, Math.round(c.sampleRate * 0.5), c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.ctx = c;
    this.noise = noise;
    this.bus = master;
    this.music = new Music(c, limiter);
    this.music.setDucked(this.musicDucked);
    this.last = {};
    this.hushUntil = 0;
    this.sync();
  }
  unlock() {
    if (this.hidden || ((!this.on || !this.volume) && (!this.musicOn || !this.musicVolume))) return;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        this.attach(new Context());
      }
      const resume = ['suspended', 'interrupted'].includes(this.ctx.state)
        ? this.ctx.resume()
        : Promise.resolve();
      resume.then(() => this.music.resume()).catch(() => {});
    } catch {
      this.ctx = null;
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
  chime(hz, level, delay = 0) {
    this.tone(hz, hz * 0.989, level, 0.46, 'sine', delay);
    this.tone(hz * 2.41, hz * 2.38, level * 0.27, 0.23, 'sine', delay);
  }
  pitch(action, p, now) {
    if (['attack', 'move', 'swap', 'kill'].includes(action)) return 0.93 + Math.random() * 0.14;
    if (action === 'merge' || action === 'formation') {
      // 连续合星、成将依宫商角徵羽上行，停手后从宫音重新开始。
      this.note = now - this.noteTime < 2 ? Math.min(this.note + 1, scale.length - 1) : 0;
      this.noteTime = now;
      return scale[this.note];
    }
    if (action === 'waveClear') return scale[((p.wave?.n || 1) - 1) % 3];
    if (action === 'victory') return scale[3];
    if (action === 'special') return 1.08;
    return 1;
  }
  play(action, p = {}) {
    if (!this.on || this.hidden || !this.volume || this.ctx?.state !== 'running') return;
    if (action === 'kill' && p.m?.k === '将') action = 'victory';
    if (action === 'skill' && p.t?.awake) action = 'special';
    const t = this.ctx.currentTime;
    // 按真实时间限流。高倍速下也保留预警的独立发声窗口。
    if (t < this.hushUntil && ['attack', 'skill', 'kill', 'special', 'critical'].includes(action)) return;
    const key = sampleName(action, p);
    if (!Object.hasOwn(levels, key)) return;
    const buffer = this.samples.get(key);
    // 漏兵和失守共用一声锣，按同一段录音的时长去重。
    const channel = key === 'lost' ? 'lost' : action;
    const interval = key === 'lost' ? (buffer?.duration ?? 0.48) : (quietTime[action] ?? 0.06);
    if (t - (this.last[channel] ?? -Infinity) < interval) return;
    if (action === 'waveClear' && t - this.last.victory < 0.8) return;
    if (action === 'urgent' && t - this.last.warning < 0.45) return;
    this.last[channel] = t;
    if (
      ['warning', 'formation', 'boss', 'lost', 'tactic', 'victory', 'guard', 'urgent', 'waveClear'].includes(
        action
      )
    ) {
      this.hushUntil = t + 0.32;
      this.music.duck();
    }
    if (!buffer) return this.synthesize(action, p);
    const hit = this.ctx.createBufferSource();
    const amp = this.ctx.createGain();
    hit.buffer = buffer;
    hit.playbackRate.value = this.pitch(action, p, t);
    amp.gain.value = levels[key] * (action === 'leak' ? 0.62 : 1);
    hit.connect(amp);
    amp.connect(this.bus);
    hit.start(t);
  }
  synthesize(action, p) {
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
        this.chime(p.awakened?.length ? 967 : 638, 0.13);
        if (p.awakened?.length) this.noiseHit(380, 3840, 0.23, 0.43);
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

export { Effects };
