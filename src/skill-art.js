/* 专属战技只读出招时的落点和当前增益。普通攻击、通用笔触和缺图回退仍由 Scene 处理。 */
import { getArt, skillArt } from './art.js';
import { stamp, drawArt } from './ink.js';
import { pathAt, COLS, ROWS } from './field.js';

const P = 96;
const gold = '#d49a38';
const xy = (q) => ({ x: q.x * P, y: q.y * P });
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

export function castArt(scene, p, src) {
  const { t, targets } = p;
  const art = skillArt[t.k];
  if (scene.reduced || !art || !getArt(art)) return false;
  const awake = !!t.awake;
  const color = t.def.color;
  const play = (pos, seconds, props) => scene.add('skillArt', pos, seconds, { art, color, awake, ...props });
  switch (art) {
    case 'torch':
    case 'icewave': {
      if (!p.sweep) return false;
      // 只在出招时确定翻面，避免过折角时同一张浪纹来回翻转。
      const path = scene.game.s.path;
      const left = pathAt(path, p.sweep.end).x < pathAt(path, p.sweep.start).x;
      play(src, art === 'torch' ? 0.6 : 0.74, { sweep: p.sweep, twin: p.wave === 2, left, lag: p.lag || 0 });
      for (const hit of p.blasts?.slice(0, 4) || []) {
        scene.add('ring', xy(hit), 0.43, { color: gold, span: 73 });
        scene.bursts(xy(hit), 7, '#f5a12b');
      }
      break;
    }
    case 'shatter':
    case 'execute': {
      const main = p.shattered || targets[0];
      if (!main) return false;
      play(xy(main), 0.51, { flash: !!p.shattered, size: 188 });
      scene.bursts(xy(main), 9, p.shattered ? gold : color, 'shard');
      // 碎盾与斩痕只落在受击处，密集队列内相邻的印迹合并。
      const marks = [main];
      for (const m of targets) {
        if (marks.some((q) => Math.hypot(q.x - m.x, q.y - m.y) < 1.1)) continue;
        play(xy(m), 0.4, { size: 113, lag: 0.035 * marks.length });
        marks.push(m);
        if (marks.length === 4) break;
      }
      break;
    }
    case 'cavalry': {
      const to = xy(p.center || p.from?.[0] || targets[0] || t);
      play(src, 0.44, { to });
      if (p.follow && scene.tempo < 3) play(src, 0.32, { to, echo: true, lag: 0.15 });
      scene.bursts(to, 9, gold);
      break;
    }
    case 'roar': {
      const end = xy(p.center);
      play(src, 0.55, { angle: angle(src, end), size: p.r * P });
      for (const a of p.from.slice(0, 6)) scene.add('dashLine', xy(a), 0.32, { to: end, color });
      scene.bursts(end, 12, color);
      break;
    }
    case 'tea':
    case 'order': {
      const order = art === 'order';
      play(src, 0.88, { size: 2.6 * P, behind: true });
      for (const a of targets) {
        if (a === t) continue;
        const to = scene.source(a);
        if (order) scene.add('dashLine', src, 0.44, { to, color: gold });
        else if (!a.def.support) play(to, 0.54, { small: true, behind: true, lag: 0.12 });
      }
      break;
    }
    case 'inkdragon':
      for (const a of targets) {
        const to = scene.source(a);
        if (a !== t) scene.add('silk', src, 0.48, { to, cool: true });
        scene.bursts(to, 6, gold);
      }
      break;
    case 'lotus':
      play(src, 0.94, { behind: true });
      break;
    case 'spring-rain':
      play(awake ? { x: (COLS * P) / 2, y: (ROWS * P) / 2 } : src, 1.02, {
        behind: true,
        size: awake ? COLS * P : 2 * t.range * P,
      });
      for (const ally of targets.slice(0, 7)) {
        const to = scene.source(ally);
        scene.bursts(to, 5, '#f3b8b0', 'petal');
        if (ally !== t) scene.add('silk', src, 0.53, { to, cool: true });
      }
      break;
    default:
      return false;
  }
  return true;
}

// 沿路程取切线，让浪头在折角平滑转向。
function roadWave(c, f, r, path) {
  const fire = f.art === 'torch';
  const { start, end } = f.sweep;
  const d = start + (end - start) * Math.min(1, r * 1.15);
  const center = pathAt(path, d);
  const heading = angle(pathAt(path, d + 0.45), pathAt(path, d - 0.45));
  const size = (fire ? 229 : 251) * (0.67 + 0.33 * Math.min(1, r * 3));
  c.translate(center.x * P, center.y * P);
  c.rotate(heading);
  if (f.left) c.scale(1, -1);
  if (fire) {
    // 火把在原图左端，向后拖出焰尾。
    c.scale(-1, 1);
    stamp(c, f.art, size * 0.2, 0, size, f.awake ? '#db571f' : f.color);
    if (f.awake) stamp(c, f.art, size * 0.18, -6, size * 0.88, '#ffc04b', 0.75);
  } else {
    if (f.twin) {
      stamp(c, f.art, -size * 0.32, -46, size, f.color, 0.75);
      stamp(c, f.art, -size * 0.32, -50, size, '#9fd0da');
    }
    stamp(c, f.art, -size * 0.18, f.twin ? 29 : -6, size, f.color);
  }
}

export function drawSkillArt(c, f, r, path) {
  const { art, color, awake, x, y, size } = f;
  const rise = 1 - (1 - r) ** 3;
  switch (art) {
    case 'torch':
    case 'icewave':
      return roadWave(c, f, r, path);
    case 'shatter':
    case 'execute': {
      const span = size * (0.52 + 0.65 * rise);
      stamp(c, art, x, y, span, color, 0.96, 0.12 * (rise - 1));
      if (f.flash && r < 0.36) stamp(c, art, x, y, span * 0.95, '#ffc961', 1 - r / 0.36);
      break;
    }
    case 'roar': {
      const radius = size * (0.38 + 0.88 * rise);
      c.translate(x, y);
      c.rotate(f.angle);
      stamp(c, art, radius * 0.46, 0, radius, color, 0.95, 0, radius * 1.34);
      break;
    }
    case 'cavalry':
    case 'inkdragon': {
      const dragon = art === 'inkdragon';
      const d = Math.hypot(f.to.x - x, f.to.y - y);
      const progress = Math.min(1, 1.42 * r);
      const width = dragon ? 128 : f.echo ? 155 : 254;
      c.translate(x, y);
      const theta = angle(f, f.to);
      c.rotate(theta);
      if (Math.cos(theta) < 0) c.scale(1, -1);
      const arc = (dragon ? -26 : -10) * Math.sin(Math.PI * progress);
      const head = progress * d + (dragon ? 0 : width * 0.27);
      drawArt(c, art, head - width * 0.32, arc, width, f.echo ? 0.68 : 1, dragon ? 0.24 : 0.2);
      break;
    }
    case 'tea':
    case 'order': {
      const tea = art === 'tea';
      const tint = tea ? (awake ? '#2e8a6b' : '#236b58') : color;
      const width = f.small ? 110 + 58 * rise : size * (0.6 + 1.6 * rise);
      stamp(c, art, x, y, width, tint, f.small ? 0.82 : 1, r * 1.42);
      if (f.small) break;
      if (!tea) stamp(c, art, x, y, width * 0.77, gold, 0.94, -r);
      if (awake) stamp(c, art, x, y, width * (1 + rise), tint, 0.5, -r);
      break;
    }
    case 'lotus': {
      const width = 233 + 316 * rise;
      stamp(c, art, x, y, width, awake ? '#75478b' : color, 0.95, r * 0.85);
      if (awake) stamp(c, art, x, y, width * 0.67, gold, 0.96, -r * 0.65);
      break;
    }
    case 'spring-rain': {
      const drift = (r - 0.5) * size * 0.23;
      // 远雨与近处花瓣错开速度、角度和落点。
      const width = size * (awake ? 1.22 : 1.05);
      stamp(c, art, x - drift * 0.42, y + drift, width, color, 0.92);
      stamp(c, art, x + size * 0.14 - drift * 0.65, y + drift * 1.4, size * 0.85, '#ef99a0', 0.96, 0.1);
      if (awake)
        stamp(
          c,
          art,
          x - size * 0.25 - drift * 0.35,
          y + size * 0.07 + drift,
          size * 0.7,
          color,
          0.75,
          -0.12
        );
      break;
    }
  }
}

export function dragonAura(c, t, origin, time, reduced) {
  // 长牌只拉长游龙轨道，龙身和点睛始终以原比例绘制。
  const phase = reduced ? 0 : time * 2.1;
  const x = origin.x + Math.sin(phase) * (t.hero && !t.vertical ? 86 : 41);
  const y = origin.y - Math.cos(phase) * (t.hero && t.vertical ? 86 : 41);
  drawArt(c, 'inkdragon', x, y, 143, 0.92 * Math.min(1, t.clock.inkDragon * 3), phase);
}
