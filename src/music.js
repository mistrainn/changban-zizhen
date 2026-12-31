// 长曲交给媒体元素按需读取。两首曲子各保留自己的进度，波间切换时只交叠一小段。
const tracks = { prep: 'studio-stillness', fight: 'strategic-march' };

export class Music {
  constructor(context, output) {
    this.ctx = context;
    this.players = new Map();
    this.mix = context.createGain();
    this.mix.connect(output);
  }

  player(scene) {
    if (!this.players.has(scene)) {
      const audio = new Audio();
      audio.loop = true;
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
    let next;
    if (volume && tracks[scene]) {
      try {
        next = this.player(scene);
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
        if (!next) {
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
    if (audio?.paused && !audio.error) {
      audio.play().catch(() => {
        // 自动播放被浏览器拦下时，下一次用户手势或 canplay 会再次尝试。
      });
    }
  }

  duck() {
    if (!this.current) return;
    const now = this.ctx.currentTime;
    const gain = this.current.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.42, now, 0.04);
    gain.setTargetAtTime(1, now + 0.38, 0.2);
  }
}
