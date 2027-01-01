/* 字阵显示层。地图只在开局和缩放时绘制，战斗坐标始终以格为单位。 */
import * as ink from './ink.js';
import * as plaque from './plaque.js';
import { getArt, onArtReady, prepareSkills } from './art.js';
import { COLS, ROWS, FIELD, point, pathAt, dist2, row } from './field.js';
import { attackRange, attackCoverage } from './camps.js';
import { boardArt, drawWeather, usesMapArt } from './landscape.js';
import { drawEnemy, drawRemains, drawWarnings, facesLeft } from './pieces.js';
import { castArt, drawSkillArt, dragonAura } from './skill-art.js';
import { bondArt, drawLink, drawBondZone } from './bond-art.js';

const vermilion = '#b43322',
  blue = '#1e5f74',
  gold = '#d49a38',
  green = '#236b58',
  purple = '#6c3b7a',
  moon = '#f7f0d6',
  paleGold = '#f2d89b',
  black = '#1d2824';
const pigments = {
  刀: vermilion,
  枪: blue,
  弓: gold,
  骑: purple,
  赵云: blue,
  岳云: gold,
  岳飞: vermilion,
  张飞: vermilion,
  张辽: gold,
  张良: blue,
  张角: purple,
  李白: blue,
  白起: vermilion,
  李广: gold,
  李牧: green,
  李信: gold,
  吴起: blue,
  李靖: blue,
  吴广: vermilion,
  陆羽: green,
  陆游: blue,
  马良: purple,
  马超: gold,
  韩信: green,
  杜牧: vermilion,
  杜甫: blue,
  关羽: green,
  项羽: vermilion,
};
const pigment = (t) => pigments[t.k] || green;
const glyphs = { 白起: '杀', 张飞: '吼', 李白: '醉', 韩信: '伏', 张角: '雷' };
const messages = new Set(['skillTag', 'tag', 'damage', 'money', 'critical', 'inscription', 'bondLink']);
const P = 96,
  W = COLS * P,
  H = ROWS * P,
  tau = 2 * Math.PI;
const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
const xy = (q) => ({ x: q.x * P, y: q.y * P });
const at = (i) => xy(point(i));
// (x,y) 是地面投影，h 是离地高度。阴影和实体在同一帧使用同一个姿态。
function arc(a, b, k, peak) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  return {
    x: a.x + k * dx,
    y: a.y + k * dy,
    h: 4 * peak * k * (1 - k),
    angle: Math.atan2(dy - 4 * peak * (1 - 2 * k), dx),
  };
}
function flight(f, r) {
  switch (f.type) {
    case 'arrow':
      return arc(f, f.q, r, Math.min(54, Math.hypot(f.q.x - f.x, f.q.y - f.y) * 0.2));
    case 'sunArrow':
      return arc(f, f.q, Math.min(1, r * 1.6), 0);
    case 'hammer':
      return arc(f, f.q, Math.min(1, r * 1.65), 102);
    case 'stone': {
      const k = clamp((r - f.delay) / 0.38, 0, 1);
      if (k > 0 && k < 1) return { x: f.x + 84 * (1 - k), y: f.y, h: 217 * (1 - k * k) };
    }
  }
}
function castShadow(c, p, arrow) {
  c.save();
  c.translate(p.x + p.h * 0.16, p.y + p.h * 0.12);
  c.globalAlpha = 0.34 / (1 + p.h * 0.016);
  c.fillStyle = black;
  if (arrow) c.rotate(p.angle);
  c.beginPath();
  c.ellipse(arrow ? -21 : 0, 0, arrow ? 23 : 29, arrow ? 4 : 12, 0, 0, tau);
  c.fill();
  c.restore();
}
// 墨柱上段延到屏顶，底部的飞溅保持原比例，落笔点始终压在目标上。
function drawPillar(c, image, x, y, r) {
  const width = 148 + 36 * Math.sin(Math.PI * r);
  const split = image.height * 0.625;
  const joint = y - width * 0.26;
  const top = Math.min(0, joint - width * 0.625);
  const left = x - width / 2;
  c.drawImage(image, 0, 0, image.width, split, left, top, width, joint - top);
  c.drawImage(image, 0, split, image.width, image.height - split, left, joint, width, width * 0.375);
}
function rect(c, x, y, w, h, r, fill, stroke, width = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function circle(c, x, y, r, fill, stroke, width = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function line(c, x, y, u, v, color, w = 1) {
  c.lineWidth = w;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}
function text(c, x, y, str, size, color, edge = '', font = 'Zhen') {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const fam = font === 'Zhen' ? "Zhen, 'STKaiti', 'KaiTi', serif" : font + ', serif';
  c.font = (font === 'Zhen' ? '' : 'bold ') + size + 'px ' + fam;
  if (edge) {
    c.lineWidth = size * 0.135;
    c.strokeStyle = edge;
    c.strokeText(str, x, y);
  }
  c.fillStyle = color;
  c.fillText(str, x, y);
}
function road(c, path, width, color) {
  c.beginPath();
  for (const [index, i] of path.entries()) {
    const a = at(i);
    if (index === 0) c.moveTo(a.x, a.y);
    else c.lineTo(a.x, a.y);
  }
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
// 箭尖落在轨迹端点，箭身沿抛物线切线向后展开。
function arrow(c, x, y, angle, length, color) {
  const height = length * 0.25;
  const cx = x - Math.cos(angle) * length * 0.48;
  const cy = y - Math.sin(angle) * length * 0.48;
  if (ink.stamp(c, 'arrow', cx, cy, length, color, 1, angle, height)) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  line(c, -length, 0, 0, 0, color, height * 0.28);
  line(c, -height, -height * 0.45, 0, 0, color, height * 0.28);
  line(c, -height, height * 0.45, 0, 0, color, height * 0.28);
  c.restore();
}

function drawFormation(c, r) {
  const size = Math.min(W, H) * (0.78 + 0.24 * (1 - (1 - r) ** 4));
  const angle = r * 1.15;
  const alpha = 0.68 * Math.min(1, r * 7, (1 - r) * 3);
  if (ink.stamp(c, 'formation', W / 2, H / 2, size, blue, alpha, angle)) return;
  c.save();
  c.translate(W / 2, H / 2);
  c.rotate(angle);
  c.globalAlpha *= alpha;
  const radius = size * 0.46;
  circle(c, 0, 0, radius, null, green, 8);
  circle(c, 0, 0, radius * 0.67, null, blue, 5);
  for (let n = 0; n < 8; n++) {
    c.rotate(tau / 8);
    for (let j = 0; j < 3; j++) {
      const x = radius - 27 - j * 24;
      if (n & (1 << j)) {
        line(c, x, -52, x, -9, green, 12);
        line(c, x, 9, x, 52, green, 12);
      } else line(c, x, -52, x, 52, green, 12);
    }
  }
  c.restore();
}

function setCanvas(c, ratio) {
  const width = Math.round(W * ratio),
    height = Math.round(H * ratio);
  if (c.canvas.width !== width) c.canvas.width = width;
  if (c.canvas.height !== height) c.canvas.height = height;
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
  c.lineCap = 'round';
  c.lineJoin = 'round';
}
class Scene {
  constructor(game, reduced, doc = document) {
    const el = (id) => doc.getElementById(id);
    this.board = el('board');
    this.ground = el('residue').getContext('2d');
    this.map = el('map').getContext('2d');
    this.aim = el('aim').getContext('2d');
    this.fg = el('battle').getContext('2d');
    this.layers = [this.map, this.ground, this.aim, this.fg];
    this.restoreLayers = () => this.resize();
    for (const { canvas } of this.layers) canvas.addEventListener?.('contextrestored', this.restoreLayers);
    this._reduced = reduced ?? doc.defaultView.matchMedia('(prefers-reduced-motion:reduce)').matches;
    // 同一帧到达的多张路面图只重绘一次地图。兵身和特效随战斗帧更新。
    this._stopArtReady = onArtReady((name) => {
      // 读档进入布阵时可能已有绊马索，静止的前景也要补画一次。
      if (name === 'rope' && this.game.ropes.length) this.needsClear = true;
      if (this._mapFrame != null || !usesMapArt(this.game, name)) return;
      this._mapFrame = doc.defaultView.requestAnimationFrame(() => {
        this._mapFrame = null;
        boardArt(this.map, this.game);
      });
    });
    this.shake = 0;
    this.reset(game);
  }
  get reduced() {
    return this._reduced;
  }
  set reduced(value) {
    if (value === this._reduced) return;
    this._reduced = value;
    if (value) {
      this.fx = this.fx.filter((f) => messages.has(f.type) && f.type !== 'money');
      this.particles.length = this.stains.length = 0;
      this.damaged.clear();
      this.impact = this.shake = 0;
    } else prepareSkills(this.game.towers);
    // 设置页和整备拍也要刷新已有的天气、战痕与受击帧。
    this.draw(0);
  }
  reset(game) {
    this.stains = [];
    this.impact = 0;
    this.plaques = plaque.layout(game);
    this.game = game;
    if (game.wave?.boss) getArt(game.wave.boss.name);
    this.tempo = 1;
    this.needsClear = false;
    this.fx = [];
    this.particles = [];
    this.damaged = new Map();
    this.t = 0;
    this.range = null;
    this.shake = 0;
    this.resize();
  }
  resize() {
    const board = this.board;
    const width = board.offsetWidth || board.getBoundingClientRect().width;
    if (!width) return;
    this.p = width / COLS;
    const view = board.ownerDocument.defaultView;
    // 触屏上四层共享两倍分辨率上限，避免三倍屏在转屏或恢复页面时反复申请大画布。
    const touch = view.matchMedia?.('(pointer: coarse)').matches;
    const ratio = Math.min(view.devicePixelRatio || 1, touch ? 2 : Infinity);
    const scale = Math.min(2.65, (this.p / P) * Math.max(1.5, ratio));
    for (const ctx of this.layers) setCanvas(ctx, scale);
    boardArt(this.map, this.game);
    this.preview(this.range);
    this.draw(0);
  }
  destroy() {
    for (const { canvas } of this.layers) canvas.removeEventListener?.('contextrestored', this.restoreLayers);
    this._stopArtReady?.();
    this._stopArtReady = null;
    if (this._mapFrame != null) this.board.ownerDocument.defaultView.cancelAnimationFrame(this._mapFrame);
    this._mapFrame = null;
  }
  refreshRange(units) {
    // 拖牌时显示的是落点预演，不能被原阵地的临时增益覆盖。
    if (!units || units !== this.range) return false;
    if (!units.some((t, i) => attackRange(t) !== this.drawnRanges[i])) return false;
    this.preview(units);
    return true;
  }
  preview(input, plan = this.game) {
    this.range = input;
    const c = this.aim;
    c.clearRect(0, 0, W, H);
    const list = Array.isArray(input) ? input : input ? [input] : [];
    this.drawnRanges = list.map(attackRange);
    for (const [i, t] of list.entries()) {
      const { x, y } = xy(t),
        r = this.drawnRanges[i] * P;
      c.save();
      const ok = t.def.support || attackCoverage(t, this.game.s.path).length > 0;
      if (t.def.style === 'rope') {
        for (const rope of plan.ropes)
          if (rope.start === t.left || rope.end === t.left) {
            const a = at(rope.start),
              b = at(rope.end);
            line(c, a.x, a.y, b.x, b.y, green, 9);
            for (const j of rope.crossing) {
              const target = at(this.game.s.path[j]);
              circle(c, target.x, target.y, 15, moon, green, 5);
            }
          }
        c.restore();
        continue;
      }
      c.setLineDash([8, 6]);
      circle(c, x, y, r, ok ? '#236b5821' : '#b4332223', ok ? '#236b58cc' : vermilion, 3.1);
      c.setLineDash([]);
      if (t.def.style === 'advisor') {
        for (const ally of plan.towers)
          if (!ally.disabled && !ally.def.support && dist2(t, ally) <= t.range * t.range) {
            for (const i of new Set([ally.left, ally.right])) {
              const p = at(i);
              rect(c, p.x - 45, p.y - 46, 90, 90, 12, null, purple, 6);
            }
          }
        c.restore();
        continue;
      }
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.clip();
      road(c, this.game.s.path, 54, '#236b5855');
      road(c, this.game.s.path, 5, '#236b58e6');
      c.restore();
    }
  }
  stain(p, kind, delay = 0) {
    if (this.reduced) return;
    if (this.stains.length === 25) this.stains.shift();
    this.stains.push({ ...p, kind, seed: Math.random(), t: -delay, d: 2 + Math.random() });
  }
  drawGround(dt) {
    const c = this.ground;
    c.clearRect(0, 0, W, H);
    drawWeather(c, this.game, this.t, this.reduced);
    if (this.reduced) {
      this.stains.length = 0;
      return;
    }
    for (const f of this.stains) {
      f.t += dt;
      if (f.t < 0 || f.t >= f.d) continue;
      c.save();
      c.translate(f.x, f.y);
      ink.stain(c, f.kind, f.seed, f.t / f.d);
      c.restore();
    }
    this.stains = this.stains.filter((f) => f.t < f.d);
    for (const f of this.fx) {
      const r = clamp(f.t / f.d, 0, 1);
      if (f.type === 'sigil') {
        drawFormation(c, r);
        f.t += dt;
        continue;
      }
      f.pose = flight(f, r);
      if (f.pose?.h > 0) castShadow(c, f.pose, f.type === 'arrow' || f.type === 'sunArrow');
    }
  }
  bursts(p, n, color, kind = 'spark') {
    if (this.reduced) return;
    const budget = this.tempo >= 3 ? 58 : 128;
    n = Math.min(Math.ceil(n / Math.sqrt(this.tempo)), budget - this.particles.length);
    const mist = kind === 'mist';
    for (let i = 0; i < n; i++) {
      const a = Math.random() * tau,
        v = (66 + Math.random() * 140) * (mist ? 0.33 : 1);
      this.particles.push({
        ...p,
        kind,
        seed: Math.random(),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 42,
        r: (mist ? 18 : kind === 'shard' ? 5 : 2) + Math.random() * (mist ? 15 : 4),
        ttl: (mist ? 0.55 : 0.23) + Math.random() * 0.23,
        t: 0,
        color: kind === 'spark' && i % 3 === 0 ? moon : color,
      });
    }
  }
  calligraphy(p, char, color, priority = false, lag = 0) {
    if (this.reduced) {
      this.add('tag', p, 0.62, { text: char });
      return;
    }
    // 同一击杀链只盖一次印，战法和觉醒优先。
    if (priority) this.fx = this.fx.filter((f) => f.type !== 'glyph');
    else if (this.fx.some((f) => f.type === 'glyph' && (f.text === char || f.t < 0.3))) return;
    this.add('glyph', p, 0.72, { text: char, color, lag });
  }
  inscription(p, text, seal, color, below = p.y < P * 1.9) {
    const pad = text.length * 28 + 80;
    const x = clamp(p.x, pad, W - pad);
    const step = below ? P : -P;
    let y = clamp(p.y + 1.2 * step, 0.73 * P, H - 0.73 * P);
    // 落笔时若正好盖住邻牌，优先用外侧的空行。只选一次位置，播放时不漂移。
    const coversTile = (cy) =>
      this.game.s.slots.some((tile, i) => {
        if (!tile || i >= FIELD) return false;
        const pos = at(i);
        return Math.abs(pos.x - x) < pad + P * 0.25 && Math.abs(pos.y - cy) < P * 0.9;
      });
    const next = p.y + 2 * step;
    if (next > 0.73 * P && next < H - 0.73 * P && coversTile(y) && !coversTile(next)) y = next;
    this.add('inscription', { x, y }, 0.5, { text, seal, color });
  }
  lift(t) {
    return this.plaques.cells.get(t.left)?.group.lift || 0;
  }
  source(t) {
    const p = xy(t);
    p.y -= this.lift(t);
    return p;
  }
  join(t) {
    if (this.reduced) return;
    const a = at(t.left),
      b = at(t.right),
      lift = this.lift(t);
    a.y -= lift;
    b.y -= lift;
    this.add('join', a, 0.36, { to: b, lag: 0.06 });
    this.shake = Math.max(this.shake, 0.13);
  }
  add(type, p, d, props) {
    const fast = this.tempo >= 3,
      busy = fast || this.game.s.mobs.length > 18;
    const message = messages.has(type);
    if (this.reduced && !message) return;
    if (type === 'money' && (busy || this.reduced)) return;
    if (
      type === 'skillTag' &&
      !props.bad &&
      this.fx.some(
        (f) => f.type === 'skillTag' && (busy || (Math.abs(f.x - p.x) < 160 && Math.abs(f.y - p.y) < 68))
      )
    )
      return;
    if (type === 'damage' && this.fx.filter((f) => f.type === 'damage').length >= (busy ? 4 : 9)) return;
    if (
      !message &&
      type !== 'glyph' &&
      type !== 'sigil' &&
      type !== 'join' &&
      type !== 'remains' &&
      this.fx.length >= (busy ? 35 : 68)
    )
      return;
    if (this.fx.length >= 80) this.fx.shift();
    const duration =
      type === 'remains' || type === 'inscription' || type === 'bondLink'
        ? d
        : message
          ? busy
            ? d * 0.74
            : d
          : d / Math.sqrt(this.tempo);
    this.fx.push({ type, ...p, d: duration, t: -(props.lag || 0), ...props });
  }
  event(ev, p, numbers) {
    if (ev === 'bond') return bondArt(this, p);
    if (ev === 'relay') {
      const source = this.source(p.t);
      if (!this.reduced && !castArt(this, p, source)) {
        const origin = xy(pathAt(this.game.s.path, p.sweep.start));
        if (p.skillStyle === 'ice') this.add('freezeBolt', source, 0.45, { to: origin, lag: p.lag });
        else
          this.add('dashTrail', origin, 0.62, { pts: this.game.s.path.map(at).reverse(), color: vermilion });
      }
      return;
    }
    if (ev === 'start' && p.wave?.boss) getArt(p.wave.boss.name);
    this.plaques = plaque.layout(this.game);
    if (ev === 'formation') {
      const { group = [], newBonds, awakened } = p;
      for (const t of group) {
        if (t.camp >= 2) this.add('ring', xy(t), 0.55, { color: green, span: 59 });
      }
      for (const { bond, from, to } of newBonds) {
        this.add('silk', xy(from), 1.15, { to: xy(to) });
        for (const t of [from, to]) this.bursts(xy(t), 10, vermilion);
        const pt = xy({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
        this.add('skillTag', pt, 1.28, { text: bond.name });
      }
      for (const t of awakened) {
        this.join(t);
        if (!p.firstAwakening && group.length < 3) this.add('pillar', xy(t), 0.61, {});
        this.add('ring', xy(t), 0.88, { color: purple, span: 120 });
        this.bursts(xy(t), 18, purple);
      }
      if (group.length >= 3) {
        const n = '〇一二三四五六七八九'[group.length] || group.length;
        const rows = group.flatMap((t) => [row(t.left), row(t.right)]);
        const top = Math.min(...rows),
          bottom = Math.max(...rows);
        const x = group.reduce((sum, t) => sum + t.x, 0) / group.length;
        const y = top >= 2 ? top + 0.5 : bottom + 0.5;
        this.inscription(xy({ x, y }), n + '将连营', p.firstAwakening ? '觉醒' : '合', '#193f37', top < 2);
      } else if (p.firstAwakening) {
        const anchor = awakened[0],
          focus = anchor.litHubs?.[0];
        this.inscription(focus === undefined ? xy(anchor) : at(focus), '觉醒', '初', '#4b3157');
      } else if (group.length > 1 && !newBonds.length) {
        this.add('skillTag', xy(group[0]), 1, { text: group.length + ' 将连营', color: green });
      }
    } else if (ev === 'copy') {
      if (p.a < FIELD || p.b < FIELD)
        this.add('ring', at(p.a < FIELD ? p.a : p.b), 0.52, { color: purple, span: 69 });
    } else if (ev === 'echo') {
      this.add('dashTrail', xy(p.t), 0.32, { pts: [xy(p.t), ...p.targets.map(xy)], color: purple });
    } else if (ev === 'guard') {
      const gate = at(this.game.s.path.at(-1));
      if (!this.reduced) this.impact = 0.06;
      this.add('ring', gate, 0.82, { color: gold, span: 148 });
      this.add('skillTag', gate, 1.38, { text: '虎符 · 虎贲出城', color: gold });
      this.bursts(gate, 27, gold);
    } else if (ev === 'rout') {
      for (const m of p.targets.slice(0, 5)) {
        this.bursts(xy(m), 6, gold);
        this.add('ring', xy(m), 0.27, { color: gold, span: 37 });
      }
    } else if (ev === 'volley') {
      for (const m of p.targets.slice(0, 6))
        this.add('arrow', xy(p.from), 0.3, { q: xy(m), color: gold, special: true });
    } else if (ev === 'tactic' || ev === 'deputy') {
      if (!p.targets.length) return;
      const focus = p.targets.find((m) => m.k === '将') || p.targets[0];
      if (p.echo) this.add('skillTag', xy(focus), 1.1, { text: '御诏双发', color: gold });
      if (ev !== 'deputy')
        this.calligraphy(
          xy(focus),
          { 官渡: '焚', 八卦阵: '定', 虎牢关: '崩' }[p.field],
          p.field === '八卦阵' ? blue : vermilion,
          true
        );
      if (p.field === '虎牢关') {
        const hit = [
          ...p.targets.filter((m) => m.k === '将'),
          ...p.targets.filter((m) => m.k !== '将').slice(0, 7),
        ];
        hit.slice(0, 11).forEach((m, i) => this.add('stone', xy(m), 0.69, { delay: i * 0.025 }));
      } else if (p.field === '八卦阵') {
        this.add('sigil', { x: W / 2, y: H / 2 }, 1.13, {});
        for (const m of p.targets.slice(0, 10)) this.add('ring', xy(m), 0.73, { color: green, span: 48 });
      } else {
        for (const m of p.targets.slice(0, 8))
          this.stain(xy(m), 'scorch', 0.22 + (m.d / this.game.s.path.length) * 0.65);
        this.add('flames', { x: 0, y: 0 }, 1.46, { pts: this.game.s.path.map(at) });
      }
    } else if (ev === 'snare') {
      this.add('ring', xy(p.m), 0.31, { color: blue, span: 35 });
    } else if (ev === 'charge') {
      this.add('skillTag', xy(p.t), 0.85, { text: p.text, color: pigment(p.t) });
    } else if (ev === 'mine') {
      const spot = xy(p.z);
      this.stain(spot, 'sigil');
      this.bursts(spot, 4, black, 'mist');
      this.add('quake', spot, 0.38, { r: p.z.r * P });
      this.add('ring', spot, 0.62, { color: green, span: p.z.r * P });
      this.bursts(spot, 15, gold);
    } else if (ev === 'spread') {
      const spot = xy(p.m);
      for (const m of p.targets.slice(0, 4))
        this.add('dashLine', spot, 0.32, { to: xy(m), color: vermilion });
      if (p.death) {
        this.stain(spot, 'scorch');
        this.add('ring', spot, 0.37, { color: vermilion, span: (p.radius ?? 2) * P });
        this.bursts(spot, 12, vermilion);
      }
    } else if (ev === 'swordWave') {
      const { t, first, targets } = p;
      const angle = Math.atan2(first.y - t.y, first.x - t.x);
      for (let j = -2; j <= 2; j++)
        this.add('crescent', xy(t), 0.28, {
          r: (t.range + 0.45) * P,
          angle: angle + j * 0.24,
          lag: ((j + 2) * 0.032) / Math.sqrt(this.tempo),
          color: blue,
          fan: true,
        });
      if (t.awake)
        for (const m of targets.slice(0, 6)) this.add('slash', xy(t), 0.26, { q: xy(m), color: blue });
    } else if (ev === 'attack') {
      const { t, targets, special } = p;
      if (this.reduced || this.fx.length >= (this.tempo >= 3 ? 18 : 42)) return;
      const src = this.source(t),
        a = t.def.style,
        cut = ['whirl', 'sweep', 'roar', 'smash'].includes(a);
      if (t.clock?.inkDragon && targets.length && getArt('inkdragon')) {
        this.add('skillArt', src, 0.34, { art: 'inkdragon', to: xy(targets[0]) });
      }
      if (a === 'arc') {
        this.add('dashTrail', src, 0.28, { pts: [src, ...targets.map(xy)], color: pigment(t) });
        return;
      }
      const type = cut ? 'slash' : ['arrow', 'execute'].includes(a) ? 'arrow' : 'stab';
      for (const m of targets.slice(0, cut ? 1 : special ? 4 : 2)) {
        const q = xy(m);
        this.add(type, src, type === 'arrow' ? 0.29 : type === 'slash' ? 0.22 : 0.16, {
          q,
          special,
          color: pigment(t),
          // 同一招的副锋共用原轨迹和命中事件，贯穿后续目标不再重复铺开。
          strokes: !t.hero && t.growthTier && m === targets[0] ? Math.min(3, 1 + t.growthTier) : 1,
          rider: a === 'charge',
        });
      }
    } else if (ev === 'skill') {
      const { t, targets, skillName, skillStyle } = p;
      const src = this.source(t);
      if (p.echo) this.add('skillTag', src, 0.72, { text: '回响', color: gold });
      const target = p.center || p.zone || p.target || targets[0] || t;
      if (glyphs[t.k]) {
        // 先让人看清十字斩、虎啸和莲阵，再盖「杀」「吼」「醉」大字。
        const lag = ['reap', 'roar', 'poem'].includes(skillStyle) ? 0.26 / Math.sqrt(this.tempo) : 0;
        this.calligraphy(xy(target), glyphs[t.k], pigment(t), false, lag);
      } else {
        const pos = { x: src.x, y: src.y - (t.vertical ? 57 : 10) };
        if (pos.y < 70) pos.y = src.y + (t.vertical ? 174 : 128);
        this.add('skillTag', pos, 0.84, { text: skillName, color: t.awake ? purple : pigment(t) });
      }
      if (!this.reduced && ['roar', 'quake', 'pillar', 'crescent'].includes(skillStyle))
        this.shake = Math.max(this.shake, 0.22);
      if (castArt(this, p, src)) return;
      if (t.awake) this.add('ring', src, 0.52, { color: purple, span: 69 });
      if (['dash', 'raid', 'rush'].includes(skillStyle)) {
        const pts = p.points.map(xy);
        if (pts.length) {
          const spear = skillStyle === 'dash';
          if (skillStyle === 'dash' && t.awake)
            this.add('dashTrail', src, 1.34, { pts, passes: 7, color: t.def.color, spear });
          else
            this.add('dashTrail', src, skillStyle === 'dash' ? 0.79 : 0.53, {
              pts: [src, ...pts],
              color: spear ? t.def.color : pigment(t),
              spear,
            });
        }
        for (const spot of pts.slice(0, 8)) this.bursts(spot, 5, pigment(t));
      } else if (skillStyle === 'roar') {
        const end = xy(p.center);
        for (const a of p.from.slice(0, 8)) this.add('dashLine', xy(a), 0.38, { to: end, color: vermilion });
        this.add('ring', src, 0.53, { color: vermilion, span: p.r * P });
        this.add('cloud', end, 0.5, { size: 112, color: vermilion });
        this.bursts(end, 20, vermilion);
      } else if (skillStyle === 'thunder') {
        // 雷法的最后一弹更亮。同一目标连中时交替劈落，避免画成一束静止的线。
        this.add('thunder', src, 0.33 + targets.length * 0.051, { pts: targets.map(xy) });
        if (p.punished) this.add('pillar', xy(p.punished), 0.56, { color: purple });
      } else if (skillStyle === 'hammer') {
        const spot = xy(p.center);
        this.add('hammer', src, 0.44, { q: spot });
        this.add('quake', spot, 0.45, { r: 1.6 * P, lag: 0.26 / Math.sqrt(this.tempo) });
        if (p.shock) this.add('ring', spot, 0.67, { color: gold, span: 1.6 * P });
      } else if (skillStyle === 'poem') {
        this.add('ring', src, 0.5, { color: blue, span: 94 });
      } else if (['order', 'spring', 'breach', 'fire', 'reap'].includes(skillStyle)) {
        const color = pigment(t);
        this.add('ring', src, 0.6, { color, span: (skillStyle === 'order' ? 2.6 : t.range) * P });
        for (const m of targets.slice(0, 7)) {
          if (skillStyle === 'spring') this.bursts(xy(m), 6, '#f2b7a0', 'petal');
          else this.bursts(xy(m), 7, color);
          if (skillStyle === 'fire') {
            this.stain(xy(m), 'scorch');
            this.add('ring', xy(m), 0.42, { color: vermilion, span: 45 });
          }
          if (skillStyle === 'reap') this.add('slash', src, 0.29, { q: xy(m), special: true, color });
          if (skillStyle === 'spring') this.add('silk', src, 0.59, { to: xy(m), cool: true });
        }
        if (skillStyle === 'spring')
          this.add('rain', t.awake ? { x: W / 2, y: H / 2 } : src, 0.7, {
            r: t.awake ? W * 0.55 : t.range * P,
            spring: true,
          });
        if (skillStyle === 'spring') this.add('cloud', src, 0.58, { size: t.awake ? 150 : 102, color: blue });
        if (skillStyle === 'order')
          for (const ally of targets) this.add('dashLine', src, 0.44, { to: xy(ally), color: gold });
      } else if (skillStyle === 'pillar') {
        const tgt = xy(p.target || targets[0] || t);
        this.add('pillar', tgt, 0.52, { color: gold });
        this.bursts(tgt, p.stacks ? 28 : 18, gold);
      } else if (skillStyle === 'crescent') {
        this.add('crescent', src, 0.46, { r: (t.range + 0.38) * P, color: green });
        this.bursts(src, 16, green);
      } else if (skillStyle === 'quake') {
        for (const m of p.from.slice(0, 3)) this.stain(xy(m), 'crack');
        this.add('quake', src, 0.55, { r: (t.range + 0.3) * P });
        this.bursts(src, 22, gold);
        if (!this.reduced)
          for (const [i, m] of targets.entries()) {
            if (m.hp > 0 && (m.x !== p.from[i].x || m.y !== p.from[i].y))
              this.add('toss', xy(p.from[i]), 0.38, { mob: m });
          }
        for (const m of p.collisions.slice(0, 4)) this.add('ring', xy(m), 0.45, { span: 82, color: gold });
      } else if (skillStyle === 'ambush') {
        for (const z of p.zones) this.add('ring', xy(z), 0.55, { color: green, span: 44 });
      } else if (skillStyle === 'volley') {
        // 贯日箭按地面直线判定穿阵，不能用普通箭的抛物线或牌匾抬升后的起点。
        const origin = xy(t);
        const a = Math.atan2(p.target.y - t.y, p.target.x - t.x);
        const dx = Math.cos(a),
          dy = Math.sin(a);
        const len = Math.min(
          (dx > 0 ? W - origin.x : origin.x) / Math.abs(dx),
          (dy > 0 ? H - origin.y : origin.y) / Math.abs(dy)
        );
        this.add('sunArrow', origin, 0.48, { q: { x: origin.x + dx * len, y: origin.y + dy * len } });
        if (p.turn?.length > 1)
          this.add('dashTrail', src, 0.77, { pts: p.turn.map(xy), color: gold, delay: 0.25, arrow: true });
      } else if (skillStyle === 'rain') {
        const ctr = xy(p.zone);
        this.add('rain', ctr, 0.55, { r: p.zone.r * P });
        this.add('cloud', ctr, 0.58, { size: Math.min(170, p.zone.r * P * 1.15), color: green });
        this.bursts(ctr, 16, green);
      } else if (['torch', 'tea', 'ice', 'inkDragon', 'charge'].includes(skillStyle)) {
        const color = pigment(t);
        this.add('ring', src, 0.56, { color, span: (t.range + 0.5) * P });
        for (const m of targets.slice(0, 8)) this.bursts(xy(m), skillStyle === 'ice' ? 8 : 6, color);
        if (skillStyle === 'ice') this.add('freezeBolt', src, 0.5, { to: xy(targets[0] || t) });
        if (skillStyle === 'inkDragon') this.add('silk', src, 0.58, { to: xy(targets[0] || t), cool: true });
      }
    } else if (ev === 'heal') {
      this.add('ring', xy(p.m), 0.6, { color: green, span: P * 2 });
      this.add('cloud', xy(p.m), 0.48, { size: 82, color: green });
    } else if (ev === 'warning') {
      this.add('warning', xy(p.boss), 0.55, { color: vermilion, span: P });
    } else if (ev === 'bossSkill') {
      const b = p.boss,
        pt = xy(b);
      const missed = p.cells.length && !p.hitCells.length;
      // 徽图上方留出血条。贴着顶边出招时，招式名改落在燕尾匾下方。
      const label = { x: pt.x, y: pt.y < P * 1.25 ? pt.y + 151 : pt.y - 36 };
      this.add('skillTag', label, 1.1, { text: missed ? '避开' : p.name, bad: !missed, color: green });
      if (['blaze', 'riot', 'howl'].includes(p.skill)) {
        for (const i of p.hitCells) {
          const target = at(i);
          this.add('dashLine', pt, 0.36, { to: target, color: vermilion });
          if (p.skill === 'blaze') this.add('pillar', target, 0.44, {});
          this.add('ring', target, 0.5, { color: vermilion, span: 70 });
          this.bursts(target, 12, vermilion);
        }
      } else if (p.skill === 'lubu' && !p.prep) {
        this.add('dashLine', xy(p.from), 0.42, { to: xy(p.to), color: vermilion });
        if (!this.reduced) this.shake = 0.2;
      } else if (p.skill === 'dongzhuo') {
        this.add('ring', pt, 0.5, { color: moon, span: 74 });
      } else if (p.skill === 'caocao') {
        this.add('ring', pt, 0.6, { color: gold, span: 2.6 * P });
      } else if (p.skill === 'sima') {
        for (const i of p.hitCells) {
          const to = at(i);
          to.y -= this.lift({ left: i });
          this.add('freezeBolt', pt, 0.5, { to });
          this.bursts(to, 5, '#c7eff4', 'snow');
        }
      } else if (p.skill === 'qin') {
        for (const ln of p.lines || []) {
          this.add('dashLine', xy(ln), 0.46, { to: pt, color: vermilion });
        }
      }
    } else if (ev === 'critical') {
      const pt = xy(p.m);
      if (!this.reduced) this.damaged.set(p.m.id, this.t);
      this.bursts(pt, 7, vermilion);
      if (!numbers) return;
      // 多段技能只合并同一受击者的数字，避免高倍速下整条路被遮住。
      const old = this.fx.find((e) => e.type === 'critical' && e.id === p.m.id && e.t < 0.21);
      if (old) {
        old.amount += p.damage;
        return;
      }
      const active = this.fx.filter((e) => e.type === 'critical');
      if (
        active.length >= (this.tempo >= 3 ? 3 : 5) ||
        active.some((e) => e.t < 0.26 && Math.abs(e.x - pt.x) < 120 && Math.abs(e.y - pt.y) < 62)
      )
        return;
      this.add('critical', pt, 0.77, { id: p.m.id, amount: p.damage });
    } else if (ev === 'hit') {
      const { m, damage, special } = p,
        pt = xy(m);
      if (!this.reduced) this.damaged.set(m.id, this.t);
      this.bursts(pt, special ? 5 : 2, black, 'ink');
      if (!numbers || damage <= 0 || (this.tempo >= 3 && !special && m.k !== '将')) return;
      const old = this.fx.find(
        (e) => e.type === 'damage' && e.t < 0.25 && Math.abs(e.x - pt.x) < 66 && Math.abs(e.y - pt.y) < 50
      );
      if (old && old.id === m.id) {
        old.amount += damage;
        old.special = old.special || special;
      } else if (!old && this.fx.length < 38)
        this.add('damage', pt, 0.5, { id: m.id, amount: damage, special });
    } else if (ev === 'bossInterrupt') {
      const pt = xy(p.boss);
      this.bursts(pt, 12, purple, 'shard');
      this.add('skillTag', { x: pt.x, y: pt.y < P * 1.25 ? pt.y + 132 : pt.y - 40 }, 0.95, {
        text: '破盾打断',
        color: green,
      });
    } else if (ev === 'shieldBreak') {
      this.bursts(xy(p.m), 12, moon, 'shard');
    } else if (ev === 'poiseBreak') {
      const pt = xy(p.mob);
      this.bursts(pt, 14, gold, 'shard');
      this.add('skillTag', { x: pt.x, y: pt.y - 42 }, 0.72, { text: '破势', color: vermilion });
    } else if (ev === 'kill') {
      const pt = xy(p.m);
      const boss = p.m.k === '将';
      const cut = p.cut || p.source === '岳飞';
      if (p.source === '白起' || p.source === '岳飞') this.stain(pt, 'blood');
      // 斩杀通知先于技能通知，给十字斩和朱砂战痕留出露脸的时间。
      if (!boss && p.source === '白起' && p.cut)
        this.calligraphy(pt, '杀', vermilion, false, 0.26 / Math.sqrt(this.tempo));
      this.add('remains', pt, 0.28, { m: p.m, cut });
      this.bursts(pt, boss ? 18 : 6, cut ? vermilion : black, 'ink');
      if (p.m.elite) this.bursts(pt, 8, gold, 'ink');
      if (boss) {
        this.bursts(pt, 6, black, 'mist');
        this.inscription(pt, '斩将', '捷', '#612416');
      }
      if (numbers && this.fx.length < 34) this.add('money', pt, 0.75, { amount: p.gain });
    } else if (ev === 'dig' || ev === 'merge' || ev === 'move' || ev === 'swap') {
      if (p.b < FIELD) {
        const pt = at(p.b),
          strong = ev === 'merge' || ev === 'dig';
        pt.y -= this.lift({ left: p.b });
        this.bursts(pt, strong ? 18 : 5, gold);
        for (const i of p.extra || []) this.add('ring', at(i), 0.4, { color: gold, span: 50, lag: 0.08 });
        if (strong) this.add('ring', pt, 0.44, { color: gold, span: 66, lag: ev === 'merge' ? 0.14 : 0 });
      }
      if (p.formed)
        for (const f of p.formed) {
          this.join(f);
          this.bursts(this.source(f), 16, gold);
        }
    } else if (ev === 'leak')
      this.add('tag', at(this.game.s.path.at(-1)), 0.92, { text: '−' + p.harm, bad: true });
  }
  drawZones(c) {
    const { zones = [], path, landform } = this.game.s;
    for (const z of zones) {
      const { x, y } = xy(z),
        r = z.r * P;
      if (z.style === 'mine') {
        c.save();
        // 与路段名牌同格时把阵盘上提，给下面的路段名称留出一行。
        const shared = landform?.[path[z.lane]] || z.lane === this.game.guardStart || z.lane === 0;
        c.translate(x, y - (shared ? 23 : 11));
        if (shared) c.scale(0.74, 0.74);
        const small = z.bonus === 'pursuit';
        if (small) c.scale(0.75, 0.75);
        // 伏兵踩中才消失，没有其他区域的 ttl。
        const size = this.reduced ? 82 : 82 + Math.sin(this.t * 4.2) * 2;
        const seal = getArt('mine');
        if (seal) {
          // 火油和石路上也要看得清阵心的绳结。
          circle(c, 0, 0, size * 0.34, '#e1eed6d9', z.awake ? purple : green, 3);
          c.drawImage(seal, -size / 2, -size / 2, size, size);
        } else {
          circle(c, 0, 0, 32, '#236b58e6', z.awake ? purple : paleGold, 3);
          circle(c, 0, 0, 26, null, '#f7f0d67d', 2);
          text(c, 0, 0, '伏', 38, moon);
        }
        c.restore();
        ink.nameplate(c, x, y + (shared ? 0 : 31), small ? '伏雷' : '伏兵', z.awake ? '#533664' : '#1e504b');
        continue;
      }
      const alpha = Math.min(1, z.ttl * 0.8);
      if (z.style === 'fireWall' || z.style === 'rubble') {
        drawBondZone(this, c, z, alpha);
        continue;
      }
      if (z.style === 'inkShoal') {
        c.save();
        c.globalAlpha = alpha;
        const angle = this.reduced ? 0 : this.t * 0.26;
        const pool = ink.stamp(this.ground, 'inkpool', x, y, r * 2.38, '#4c668d', 0.65 * alpha, angle);
        this.ground.save();
        this.ground.globalAlpha = alpha;
        circle(this.ground, x, y, r, pool ? null : '#1e5f743a', '#1e5f74aa', 2.5);
        const ripple = this.reduced ? 0.78 : 0.78 + Math.sin(this.t * 3) * 0.08;
        circle(this.ground, x, y, r * ripple, null, '#e5f5edb0', 2);
        this.ground.restore();
        ink.nameplate(c, clamp(x, 36, W - 36), clamp(y + r * 0.86, 16, H - 17), '墨滩', blue);
        c.restore();
        continue;
      }
      c.save();
      c.translate(x, y);
      c.globalAlpha = alpha * 0.85;
      circle(c, 0, 0, r, '#236b5824', '#236b58cc', 2.8);
      if (z.style === 'rain' && !this.reduced) {
        for (let n = 0; n < 9; n++) {
          const fall = (this.t * 2.5 + n * 0.47) % 1;
          const ax = Math.cos(n * 2.4) * r * 0.64,
            ay = (fall - 0.5) * r;
          arrow(c, ax, ay, Math.atan2(22, -9), 51, green);
        }
      }
      if (!this.reduced) c.rotate(this.t * 0.9);
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8,
          rx = Math.cos(a) * (r * 0.88),
          ry = Math.sin(a) * (r * 0.88);
        if (i === 0) c.moveTo(rx, ry);
        else c.lineTo(rx, ry);
      }
      c.closePath();
      c.strokeStyle = '#d49a38cc';
      c.lineWidth = 2;
      c.stroke();
      c.restore();
      if (z.style === 'rain') {
        c.save();
        c.globalAlpha *= alpha;
        ink.nameplate(c, clamp(x, 36, W - 36), clamp(y + r * 0.86, 16, H - 17), '箭阵', '#1e504b');
        c.restore();
      }
    }
  }
  drawRopes(c) {
    for (const rope of this.game.ropes) {
      const a = at(rope.start),
        b = at(rope.end);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const length = Math.hypot(b.x - a.x, b.y - a.y) - 74;
      if (!ink.stamp(c, 'rope', (a.x + b.x) / 2, (a.y + b.y) / 2, length, null, 1, angle, 28)) {
        const dx = Math.cos(angle) * 37,
          dy = Math.sin(angle) * 37;
        line(c, a.x + dx, a.y + dy, b.x - dx, b.y - dy, black, 6);
        line(c, a.x + dx, a.y + dy, b.x - dx, b.y - dy, paleGold, 3);
      }
      for (const j of rope.crossing) {
        const p = at(this.game.s.path[j]);
        circle(c, p.x, p.y, 6, gold, moon, 2);
      }
      const { path, landform, zones } = this.game.s;
      const lane = rope.crossing.find(
        (j) =>
          !landform?.[path[j]] &&
          j !== this.game.guardStart &&
          !zones.some((z) => z.style === 'mine' && z.lane === j)
      );
      if (lane !== undefined) {
        const p = at(this.game.s.path[lane]);
        ink.nameplate(c, p.x, p.y + 31, '绊马索');
      }
    }
  }
  drawGuard(c) {
    const { path, court } = this.game.s;
    if (court.line === null) return;
    const guard = getArt('guard');
    const lead = xy(pathAt(path, court.line));
    if (!guard) {
      circle(c, lead.x, lead.y, 34, '#75341c', gold, 4);
      text(c, lead.x, lead.y + 1, '卫', 44, moon);
      return;
    }
    // 每匹马按自己的路程过弯。投影留在地面，马身只做水平翻转。
    for (let i = this.reduced ? 0 : 2; i >= 0; i--) {
      const distance = court.line + i * 0.95;
      if (distance > path.length - 1) continue;
      const { x, y } = i ? xy(pathAt(path, distance)) : lead;
      const width = i ? 104 : 136,
        height = (width * guard.height) / guard.width;
      const stride = this.reduced ? 0 : Math.sin(this.t * 26 - i * 2) * 3;
      c.save();
      c.translate(x, y);
      c.globalAlpha = 1 - i * 0.18;
      c.beginPath();
      c.ellipse(0, height * 0.33, width * 0.31, 10, 0, 0, tau);
      c.fillStyle = '#3f250956';
      c.fill();
      if (facesLeft(path, distance, -1)) c.scale(-1, 1);
      c.drawImage(guard, -width * 0.5, -height * 0.64 + stride, width, height);
      c.restore();
    }
    // 贴下边行军时把名牌挪到马背上方，留出马蹄和底边路段的标记。
    const tagY = lead.y > H - 64 ? lead.y - 78 : lead.y + 44;
    ink.nameplate(c, clamp(lead.x, 48, W - 48), tagY, '虎贲卫', '#793b25');
  }
  shot(c, f, q) {
    const { x, y, color, special } = f,
      dx = f.q.x - x,
      dy = f.q.y - y,
      len = Math.hypot(dx, dy);
    if (f.type === 'arrow') {
      const p = f.pose;
      for (let i = 1; i < f.strokes; i++) {
        const side = i === 1 ? 1 : -1;
        const spread = side * Math.sin(Math.PI * q) * 25;
        arrow(
          c,
          p.x - Math.sin(p.angle) * spread,
          p.y - p.h + Math.cos(p.angle) * spread,
          p.angle + 0.24 * side * Math.cos(Math.PI * q),
          special ? 80 : 64,
          '#93501c'
        );
      }
      arrow(c, p.x, p.y - p.h, p.angle, special ? 92 : 74, color);
      return;
    }
    c.translate(x, y);
    c.rotate(Math.atan2(dy, dx));
    if (f.type === 'slash') {
      const r = special ? 70 : 46;
      c.translate(len, 0);
      c.rotate(q * 2.2 - 1.1);
      for (let i = 1; i < f.strokes; i++) {
        const side = i === 1 ? 1 : -1;
        ink.stamp(
          c,
          'slash',
          -side * 14,
          0,
          2.15 * r,
          i === 1 ? gold : color,
          0.84,
          -Math.PI / 2 + side * 1.16
        );
      }
      if (!ink.slash(c, r, color, q))
        ink.brush(
          c,
          [
            { x: -r * 0.44, y: -r },
            { x: r * 0.18, y: -r * 0.55 },
            { x: r * 0.46, y: 0 },
            { x: r * 0.18, y: r * 0.55 },
            { x: -r * 0.4, y: r },
          ],
          special ? 22 : 14,
          color
        );
    } else {
      const end = len * Math.min(1, q * 3.6);
      const start = Math.min(end, Math.max(18, len * (q - 0.18)));
      if (end - start < 1) return;
      // 枪芒两端各有约 6% 飞白留边，枪尖始终顶到命中点。
      const width = (end - start) / 0.88;
      for (let i = 1; i < f.strokes; i++) {
        const side = i === 1 ? 1 : -1;
        ink.stamp(
          c,
          f.rider ? 'beam' : 'pierce',
          (start + end) / 2 - 8,
          side * 18,
          width * 0.91,
          f.rider ? purple : blue,
          0.8,
          -side * 0.13,
          f.rider ? 28 : 64
        );
      }
      if (!ink.stamp(c, 'pierce', (start + end) / 2, 0, width, color, 1, 0, special ? 131 : 96))
        ink.brush(
          c,
          [
            { x: start, y: 0 },
            { x: end, y: 0 },
          ],
          special ? 15 : 9,
          color
        );
    }
  }
  drawFx(c, f, r) {
    const { x, y } = f;
    if (f.type === 'bondLink') {
      drawLink(c, f, r, this.reduced);
    } else if (f.type === 'skillArt') {
      drawSkillArt(c, f, r, this.game.s.path);
    } else if (f.type === 'remains') {
      drawRemains(c, { ...f, scene: this }, r);
    } else if (f.type === 'inscription') {
      c.translate(x, y);
      ink.inscription(c, f.text, f.seal, f.color, r, this.reduced);
    } else if (f.type === 'glyph') {
      c.translate(clamp(x, P, W - P), clamp(y, P, H - P));
      ink.glyph(c, f.text, f.color, r);
    } else if (f.type === 'join') {
      const k = Math.min(1, r * 3.5);
      ink.beam(
        c,
        [
          { x, y },
          { x: x + (f.to.x - x) * k, y: y + (f.to.y - y) * k },
        ],
        22 * (1 - r) + 5,
        gold
      );
    } else if (f.type === 'silk') {
      const { x: u, y: v } = f.to;
      const bend = Math.min(1, r * 2.4),
        mx = (x + u) * 0.5 + (v - y) * 0.16,
        my = (y + v) * 0.5 - (u - x) * 0.16;
      const points = [{ x, y }];
      for (let n = 1; n <= 3; n++) {
        const k = (bend * n) / 3;
        points.push({
          x: (1 - k) ** 2 * x + 2 * k * (1 - k) * mx + k * k * u,
          y: (1 - k) ** 2 * y + 2 * k * (1 - k) * my + k * k * v,
        });
      }
      ink.beam(c, points, 9, f.cool ? blue : vermilion);
      for (const [dx, dy] of [
        [x, y],
        [u, v],
      ])
        circle(c, dx, dy, 24 + Math.sin(r * Math.PI) * 12, null, f.cool ? blue : vermilion, 4);
    } else if (f.type === 'hammer') {
      const p = f.pose;
      if (r >= 1 / 1.65 && !f.landed) {
        f.landed = true;
        this.stain(p, 'crack');
        this.bursts(p, 11, gold, 'shard');
      }
      const swing = Math.min(1, r * 1.65) * 2.3;
      const hammer = getArt('hammer');
      c.translate(p.x, p.y - p.h);
      if (hammer) {
        // 锤头在原图右上，绕锤头挥动，让落点、阴影和地裂重合。
        if (f.q.x < x) c.scale(-1, 1);
        c.rotate(swing - 0.75);
        c.drawImage(hammer, -86, -46, 136, 136);
      } else {
        c.rotate(swing - 1.65);
        line(c, 0, 0, 0, -84, black, 12);
        line(c, -2, 0, -2, -84, gold, 5);
        rect(c, -33, -19, 66, 38, 7, '#764222', paleGold, 3);
        rect(c, -28, -16, 56, 25, 4, gold, black, 2);
        for (const u of [-19, 14]) rect(c, u, -19, 5, 35, 2, moon);
      }
    } else if (f.type === 'stone') {
      const k = clamp((r - f.delay) / 0.38, 0, 1),
        land = clamp((r - 0.38 - f.delay) / 0.3, 0, 1);
      if (!k) return;
      if (k < 1) {
        // 石块右上方的飞白是下坠拖尾，保持朝上，石心对准投影。
        if (!ink.drawArt(c, 'stone', f.pose.x + 5, f.pose.y - f.pose.h - 10, 112, 1, (k - 0.5) * 0.25)) {
          c.translate(f.pose.x, f.pose.y - f.pose.h);
          c.rotate(k * 1.1);
          for (const dx of [-16, 1, 16]) line(c, dx + 12, -72, dx, 0, '#d49a38ba', 8);
          c.beginPath();
          c.moveTo(-29, -12);
          c.lineTo(-8, -32);
          c.lineTo(20, -24);
          c.lineTo(31, 10);
          c.lineTo(10, 30);
          c.lineTo(-26, 20);
          c.closePath();
          c.fillStyle = '#62432f';
          c.fill();
          c.strokeStyle = paleGold;
          c.lineWidth = 4;
          c.stroke();
          c.beginPath();
          c.moveTo(-25, -11);
          c.lineTo(-6, -27);
          c.lineTo(14, -21);
          c.lineTo(-7, 1);
          c.closePath();
          c.fillStyle = gold;
          c.fill();
        }
      } else {
        if (!f.landed) {
          f.landed = true;
          this.bursts(f, 9, gold, 'shard');
          this.stain(f, 'crack');
        }
        ink.ring(c, x, y, 10 + 44 * land, 6 * (1 - land) + 0.5, gold);
      }
    } else if (f.type === 'flames') {
      for (const [i, p] of f.pts.entries()) {
        const k = r * 1.9 - i / f.pts.length;
        if (k < 0 || k > 1) continue;
        const h = 42 * Math.sin(k * Math.PI);
        if (ink.stamp(c, 'flame', p.x, p.y + 8, 116 * Math.max(0.55, Math.sin(k * Math.PI)), vermilion, 0.72))
          continue;
        c.save();
        c.translate(p.x, p.y + 14);
        c.beginPath();
        c.moveTo(0, 11);
        c.quadraticCurveTo(-34, 4, -15, -h * 0.63);
        c.quadraticCurveTo(-3, -7, 8, -1.6 * h);
        c.bezierCurveTo(4, -h * 0.5, 48, -8, 0, 11);
        c.fillStyle = '#b43322bb';
        c.fill();
        circle(c, 0, -0.3 * h, h * 0.28, paleGold);
        c.restore();
      }
    } else if (f.type === 'cloud') {
      const pulse = Math.sin(r * Math.PI),
        size = (f.size || 96) * (0.72 + pulse * 0.3),
        alpha = (1 - r) * 0.82;
      if (!ink.stamp(c, 'cloud', x, y, size, f.color || green, alpha, (r - 0.5) * 0.18))
        ink.ring(c, x, y, size * 0.28, 4 * (1 - r) + 1, f.color || green);
    } else if (f.type === 'tag')
      text(
        c,
        clamp(x, 67, W - 67),
        clamp(y - 40 - 42 * r, 24, H - 18),
        f.text,
        29,
        f.bad ? paleGold : moon,
        black
      );
    else if (f.type === 'skillTag') {
      const hw = f.text.length * 13 + 5;
      text(
        c,
        clamp(x, hw, W - hw),
        clamp(y - 46 - 28 * r, 21, H - 21),
        f.text,
        26,
        f.bad ? vermilion : f.color || black,
        moon
      );
    } else if (f.type === 'critical') {
      const str = f.amount >= 1e4 ? (f.amount / 1e4).toFixed(1) + '万' : String(Math.ceil(f.amount));
      const scale = this.reduced ? 1 : 1 + 0.19 * Math.sin(Math.min(1, r * 3) * Math.PI);
      c.translate(clamp(x, 113, W - 113), clamp(y - 40 - 61 * r, 36, H - 34));
      c.scale(scale, scale);
      c.rotate(-0.085);
      const sealX = f.amount ? -Math.min(66, str.length * 11) - 18 : -22;
      ink.sealBase(c, sealX, 0, 43);
      text(c, sealX, 2, '会', 32, moon);
      if (f.amount) text(c, 21, 3, str, 43, vermilion, moon, 'Georgia');
      else text(c, 21, 2, '心', 39, vermilion, moon);
    } else if (f.type === 'money') {
      const str = '+' + f.amount;
      const half = 7 * str.length;
      const cx = clamp(x + 16, half + 37, W - half - 5);
      const cy = Math.max(20, y - 12 - 49 * r);
      ink.drawArt(c, 'peach', cx - half - 15, cy - 2, 32);
      text(c, cx, cy, str, 24, paleGold, black, 'Georgia');
    } else if (f.type === 'damage')
      text(
        c,
        clamp(x - 5, 28, W - 28),
        Math.max(18, y - 33 - 51 * r),
        f.amount >= 1e4 ? (f.amount / 1e4).toFixed(1) + '万' : Math.round(f.amount),
        f.special ? 29 : 22,
        f.special ? paleGold : moon,
        black,
        'Georgia'
      );
    else if (f.type === 'warning') {
      const radius = 6 + f.span * (1 - (1 - r) ** 2);
      if (!ink.stamp(c, 'warning', x, y, radius * 2.15, f.color, 1 - r * 0.7, r * 0.25))
        ink.ring(c, x, y, radius, 8 * (1 - r) + 1, f.color);
    } else if (f.type === 'ring')
      ink.ring(c, x, y, 6 + f.span * (1 - (1 - r) ** 2), 8 * (1 - r) + 1, f.color);
    else if (f.type === 'sunArrow') {
      const head = f.pose;
      ink.beam(c, [f, head], 18 * (1 - r) + 4, gold);
      arrow(c, head.x, head.y, head.angle, 158, '#8e4418');
    } else if (f.type === 'thunder') {
      const n = f.pts.length;
      for (let i = 0; i < n; i++) {
        const age = r * (n + 2) - i;
        if (age < 0 || age > 3) continue;
        const b = f.pts[i],
          from = f.pts[i - 1];
        const a =
          from && Math.hypot(from.x - b.x, from.y - b.y) > 12
            ? from
            : { x: b.x + (i % 2 ? 1 : -1) * 34, y: Math.max(0, b.y - 250) };
        const points = [a];
        for (let j = 1; j < 5; j++)
          points.push({
            x: a.x + ((b.x - a.x) * j) / 5 + (j % 2 ? 15 : -15),
            y: a.y + ((b.y - a.y) * j) / 5 + (j % 2 ? -9 : 9),
          });
        points.push(b);
        if (ink.stamp(c, 'lightning', b.x, b.y - 78, 176, i === n - 1 ? gold : purple, 0.82)) {
          circle(c, b.x, b.y, 10 + age * 9, null, purple, 4);
          continue;
        }
        ink.brush(c, points, 12 + i * 0.75, i === n - 1 ? gold : purple);
        circle(c, b.x, b.y, 10 + age * 9, null, purple, 4);
      }
    } else if (f.type === 'dashTrail') {
      const pts = f.pts;
      if (pts.length < 2) return;
      // 让剑光沿实际攻击顺序扫过目标，长路径只保留移动中的一段尾迹。
      if (f.delay && r < f.delay) return;
      const phase = f.delay ? (r - f.delay) / (1 - f.delay) : r;
      const pass = Math.min(1, phase) * (f.passes || 1);
      const progress = f.passes ? 1 - Math.abs(1 - (pass % 2)) : Math.min(1, phase * 1.35);
      const end = (pts.length - 1) * progress;
      const tailSize = pts.length > 10 ? 8 : pts.length;
      const start =
        f.passes && Math.floor(pass) % 2
          ? Math.min(pts.length - 1, end + tailSize)
          : Math.max(0, end - tailSize);
      const along = (v) => {
        const i = Math.min(pts.length - 2, Math.floor(v)),
          a = pts[i],
          b = pts[i + 1];
        return { x: a.x + (b.x - a.x) * (v - i), y: a.y + (b.y - a.y) * (v - i) };
      };
      const head = along(end),
        trail = [along(start)];
      if (start <= end) for (let i = Math.floor(start) + 1; i < end; i++) trail.push(pts[i]);
      else for (let i = Math.ceil(start) - 1; i > end; i--) trail.push(pts[i]);
      trail.push(head);
      ink.beam(c, trail, 17 * (1 - r) + 4, f.color);
      if (f.spear) {
        const next = along(clamp(end + (start > end ? -0.3 : 0.3), 0, pts.length - 1));
        const prev = along(clamp(end + (start > end ? 0.3 : -0.3), 0, pts.length - 1));
        const theta = Math.atan2(next.y - prev.y, next.x - prev.x);
        if (
          ink.stamp(
            c,
            'dragon-spear',
            head.x - Math.cos(theta) * 43,
            head.y - Math.sin(theta) * 43,
            177,
            f.color,
            1,
            theta
          )
        )
          return;
      }
      if (f.arrow) {
        const prev = trail.at(-2);
        arrow(c, head.x, head.y, Math.atan2(head.y - prev.y, head.x - prev.x), 119, '#8e4418');
      } else circle(c, head.x, head.y, 7, moon, f.color, 2.6);
    } else if (f.type === 'dashLine') {
      ink.beam(c, [{ x, y }, f.to], 14 * (1 - r) + 2, f.color);
      const n = 1 - (1 - r) ** 2;
      circle(c, x + (f.to.x - x) * n, y + (f.to.y - y) * n, 8, moon, f.color, 2.5);
    } else if (f.type === 'freezeBolt') {
      ink.beam(c, [{ x, y }, f.to], 11 * (1 - r) + 2, blue);
      if (!ink.stamp(c, 'frost', f.to.x, f.to.y, 110 * Math.min(1, r * 3), blue, 0.94))
        circle(c, f.to.x, f.to.y, 40 * r, null, blue, 4 * (1 - r) + 1);
    } else if (f.type === 'pillar') {
      const pillar = f.color && getArt('pillar');
      if (pillar) drawPillar(c, pillar, x, y, r);
      ink.beam(
        c,
        [
          { x, y: 0 },
          { x, y: y + 24 },
        ],
        (pillar ? 9 : 58) * (1 - r * 0.6),
        f.color || gold
      );
      ink.ring(c, x, y, 95 * (1 - (1 - r) ** 2), 6 * (1 - r) + 2, f.color || gold);
    } else if (f.type === 'crescent') {
      c.translate(x, y);
      const radius = f.fan ? f.r * (0.28 + 0.72 * r) : f.r;
      c.rotate(f.fan ? f.angle : -1.3 + r * tau);
      const height = radius * (f.fan ? 1.36 : 1.95);
      const width = height * (f.fan ? 0.33 : 0.43);
      if (
        !ink.stamp(c, 'crescent', radius - width * 0.44, 0, width, f.color, f.fan ? 0.72 : 0.8, 0, height)
      ) {
        c.beginPath();
        c.arc(0, 0, radius, -1.04, 1.04);
        c.lineWidth = (f.fan ? 8 : 24) * (1 - r) + 2;
        c.strokeStyle = f.color;
        c.stroke();
      }
    } else if (f.type === 'quake') {
      const radius = f.r * (1 - (1 - r) ** 2);
      ink.ring(c, x, y, radius, 7 * (1 - r) + 2, gold);
      // 震波向外绽裂，散开后只保留地面上的墨痕。
      if (ink.stamp(c, 'crack', x, y, radius * 1.85, black, 0.6 * (1 - r))) return;
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8 + 0.2;
        ink.brush(
          c,
          [
            { x, y },
            { x: x + Math.cos(a) * f.r * r, y: y + Math.sin(a) * f.r * r },
          ],
          5 * (1 - r),
          black,
          false
        );
      }
    } else if (f.type === 'rain') {
      if (f.spring) c.globalAlpha *= 0.55;
      for (let i = 0; i < 10; i++) {
        const ang = i * 2.399,
          dist = ((i % 4) + 1) * f.r * 0.22;
        const fall = clamp(r * 1.6 - i * 0.05, 0, 1);
        const ax = x + Math.cos(ang) * dist + 52 * (1 - fall);
        const ay = y + Math.sin(ang) * dist - 160 * (1 - fall);
        arrow(c, ax, ay, Math.atan2(160, -52), f.spring ? 55 : 78, f.spring ? blue : green);
      }
      circle(c, x, y, f.r, null, f.spring ? '#1e5f7499' : '#236b5899', 3 * (1 - r) + 1);
    } else this.shot(c, f, r);
  }
  draw(dt) {
    const c = this.fg,
      s = this.game.s;
    c.save();
    c.clearRect(0, 0, W, H);
    this.t += dt;
    if (this.shake > 0 && !this.reduced && this.tempo < 3) {
      this.shake = Math.max(0, this.shake - dt);
      const mag = this.shake * 22;
      c.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    } else this.shake = 0;
    this.drawGround(dt);
    this.drawRopes(c);
    this.drawZones(c);
    for (const t of this.game.towers) {
      if (t.clock?.inkDragon && !t.disabled) dragonAura(c, t, this.source(t), this.t, this.reduced);
    }
    // 只排绘制副本，不改变寻敌和结算顺序。击飞过程用地面落点排序。
    let airborne;
    for (const f of this.fx)
      if (f.type === 'toss') {
        (airborne ??= new Map()).set(f.mob, arc(f, xy(f.mob), Math.min(1, f.t / f.d), 72));
        f.t += dt;
      }
    const depth = (m) => airborne?.get(m)?.y ?? m.y * P;
    const ordered = s.mobs.slice().sort((a, b) => depth(a) - depth(b) || (a.k === '将') - (b.k === '将'));
    for (const m of ordered) drawEnemy(c, m, this, airborne?.get(m));
    this.needsClear = !!(this.stains.length || this.fx.length || this.particles.length || this.damaged.size);
    // 技能名和觉醒印最后绘制，雷光、剑气和击破数字不会把名字挡住。
    for (let pass = 0; pass < 2; pass++)
      for (const f of this.fx) {
        if (f.type === 'toss' || f.type === 'sigil') continue;
        const label =
          f.type === 'skillTag' || f.type === 'glyph' || f.type === 'inscription' || f.type === 'bondLink';
        if (label !== (pass === 1)) continue;
        if (f.t < 0) {
          f.t += dt;
          continue;
        }
        const r = Math.min(1, f.t / f.d);
        // 地面阵纹压在兵将和字牌下方，冲击与追击仍在前景。
        const layer = f.behind ? this.ground : c;
        layer.save();
        layer.globalAlpha = f.type === 'arrow' ? 1 : Math.min(1, 2 - 2 * r);
        this.drawFx(layer, f, this.reduced ? 0.48 : r);
        layer.restore();
        f.t += dt;
      }
    this.fx = this.fx.filter((f) => f.t < f.d);
    for (const p of this.particles) {
      const u = p.t,
        gravity = p.kind === 'mist' ? 0 : p.kind === 'spark' ? 100 : 260;
      c.save();
      c.translate(p.x + p.vx * u, p.y + p.vy * u + gravity * u * u);
      c.globalAlpha = Math.min(1, (p.ttl - u) * 9);
      ink.particle(c, p, u / p.ttl);
      c.restore();
      p.t += dt;
    }
    c.globalAlpha = 1;
    this.drawGuard(c);
    drawWarnings(c, this);
    c.restore();
    this.particles = this.particles.filter((p) => p.t < p.ttl);
    for (const [id, start] of this.damaged) if (this.t - start > 0.11) this.damaged.delete(id);
  }
}

export { Scene };
