// 长曲交给媒体元素按需读取。整备与战斗各保留自己的进度，波间不切歌。
const tracks = { prep: 'studio-stillness', fight: 'strategic-march' };

export class Music {
  constructor(context, output) {
    this.ctx = context;
    this.players = new Map();
    this.mix = context.createGain();
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 20000;
    this.filter.Q.value = 0.35;
    this.duckGain = context.createGain();
    this.duckGain.gain.value = 1;
    this.mix.connect(this.filter);
    this.filter.connect(this.duckGain);
    this.duckGain.connect(output);
    this.ducked = false;
  }

  player(scene) {
    if (!this.players.has(scene)) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = new URL('../assets/audio/' + tracks[scene] + '.mp3', import.meta.url).href;
      const fade = this.ctx.createGain();
      fade.gain.value = 0;
      this.ctx.createMediaElementSource(audio).connect(fade);
      fade.connect(this.mix);
      const player = { audio, gain: fade.gain };
      audio.addEventListener('canplay', () => {
        if (this.current === player) this.resume();
      });
      this.players.set(scene, player);
    }
    return this.players.get(scene);
  }

  set(scene, volume) {
    const now = this.ctx.currentTime;
    const level = this.mix.gain;
    level.cancelScheduledValues(now);
    level.setTargetAtTime(volume * 0.4, now, 0.02);
    // 战报沿用整备曲的进度，播到曲尾就停。回军府或再战时才恢复循环。
    const report = scene === 'report';
    const track = report ? 'prep' : scene;
    let next;
    if (volume && tracks[track]) {
      try {
        next = this.player(track);
        // WebKit 在曲尾直接重开循环，有时会保持播放状态却停在最后一帧。
        if (!report && next.audio.ended) next.audio.currentTime = 0;
        next.audio.loop = !report;
      } catch {
        // 不支持媒体节点的环境仍可使用短音效。
      }
    }
    if (next !== this.current) {
      this.current = next;
      for (const player of this.players.values()) {
        const { audio, gain } = player;
        clearTimeout(player.timer);
        gain.cancelScheduledValues(now);
        if (!next || (report && player !== next)) {
          gain.setValueAtTime(0, now);
          audio.pause();
        } else {
          gain.setTargetAtTime(player === next ? 1 : 0, now, 0.19);
          if (player !== next) player.timer = setTimeout(() => audio.pause(), 1000);
        }
      }
    }
    this.resume();
  }

  // 自动开战时浏览器可能拦下新曲目，在下一次玩家手势内重试。
  resume() {
    const audio = this.current?.audio;
    if (audio?.paused && !audio.error && !audio.ended) {
      audio.play().catch(() => {
        // 自动播放被浏览器拦下时，下一次用户手势或 canplay 会再次尝试。
      });
    }
  }

  setDucked(ducked) {
    ducked = !!ducked;
    if (ducked === this.ducked) return;
    this.ducked = ducked;
    const now = this.ctx.currentTime;
    const frequency = this.filter.frequency;
    const gain = this.duckGain.gain;
    frequency.cancelScheduledValues(now);
    gain.cancelScheduledValues(now);
    frequency.setTargetAtTime(ducked ? 1100 : 20000, now, ducked ? 0.12 : 0.17);
    gain.setTargetAtTime(ducked ? 0.65 : 1, now, ducked ? 0.12 : 0.17);
  }

  duck() {
    if (!this.current) return;
    const now = this.ctx.currentTime;
    const gain = this.duckGain.gain;
    const level = this.ducked ? 0.65 : 1;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(level * 0.42, now, 0.04);
    gain.setTargetAtTime(level, now + 0.38, 0.2);
  }
}
