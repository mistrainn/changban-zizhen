/* 案头宣纸沙盘 · 金石笔墨。棋盘底图只在开局与缩放时画一次，战时天气每帧极轻。
   纯 Canvas 2D 动态绘制，静态底图可选；只用自带的定值随机序列，不触碰游戏随机数。 */
import { COLS, ROWS, point } from './field.js';
import { getArt, STATIC_ART } from './art.js';
import { nameplate, sealBase, stamp as paintArt } from './ink.js';

const P = 96,
  W = COLS * P,
  H = ROWS * P,
  tau = Math.PI * 2,
  // 只占六成格宽，让道路像踩出的行军痕，而不是一条现代赛道。
  RW = 50;
const MOON = '#f7f0d6',
  CINNABAR = '#b43322',
  GOLD = '#d49a38',
  GREEN = '#236b58';
const FONT = "Zhen, 'STKaiti', 'KaiTi', serif";
const rgba = (rgb, a) => 'rgba(' + rgb + ',' + a + ')';

/* 三种战场：纸色、山色、路色、岸线与坡晕。rule/ridge 为 rgb 前缀。 */
const THEMES = [
  {
    key: 'guandu',
    paper: ['#f2ddb2', '#e6c68e', '#d1a96d'],
    edge: 'rgba(112,62,20,.25)',
    fd: 'rgba(126,76,30,.11)',
    fl: 'rgba(255,247,224,.18)',
    rule: '88,52,22',
    ridge: ['156,104,56', '122,82,46', '88,56,32'],
    road: '#92745b',
    stone: '#786c5c',
    bank: 'rgba(72,56,42,.42)',
    bankWash: 'rgba(116,92,67,.20)',
    water: ['rgba(96,58,24,.15)', 'rgba(255,246,216,.52)'],
  },
  {
    key: 'bagua',
    paper: ['#d6e8dc', '#c2dbce', '#a6c8bd'],
    edge: 'rgba(16,56,62,.26)',
    fd: 'rgba(24,74,78,.10)',
    fl: 'rgba(246,254,246,.20)',
    rule: '18,56,62',
    ridge: ['26,104,114', '34,114,90', '20,60,66'],
    road: '#718b88',
    stone: '#667d78',
    bank: 'rgba(32,59,60,.40)',
    bankWash: 'rgba(55,91,87,.18)',
    water: ['rgba(20,62,68,.15)', 'rgba(244,252,244,.58)'],
  },
  {
    key: 'hulao',
    paper: ['#dadbd3', '#c5c9c1', '#acb2ac'],
    edge: 'rgba(24,34,36,.30)',
    fd: 'rgba(38,46,48,.12)',
    fl: 'rgba(248,250,245,.18)',
    rule: '30,40,40',
    ridge: ['84,94,100', '56,68,74', '32,40,44'],
    road: '#7f837c',
    stone: '#6d726c',
    bank: 'rgba(34,39,37,.44)',
    bankWash: 'rgba(56,61,56,.20)',
    water: ['rgba(30,40,40,.14)', 'rgba(244,246,238,.48)'],
  },
];
function themeOf(g) {
  const f = (g && g.s && g.s.field) || '';
  return f.indexOf('八卦') >= 0 ? THEMES[1] : f.indexOf('虎牢') >= 0 ? THEMES[2] : THEMES[0];
}
function usesMapArt(game, name) {
  if (name.startsWith('road-')) return game.s.landform?.includes(name.slice(5));
  return name === themeOf(game).key || STATIC_ART.includes(name);
}
/* 定值随机：同一种子重绘结果一致，缩放不闪。 */
function rng(seed) {
  let a = seed >>> 0 || 0x9e3779b9;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function circle(c, x, y, r, fill, stroke, width) {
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
function artStamp(c, name, size) {
  const image = getArt(name);
  if (!image) return false;
  c.drawImage(image, -size / 2, -size / 2, size, size);
  return true;
}
function rr(c, x, y, w, h, r, fill, stroke, width) {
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
function trace(x, path, at, dx, dy) {
  dx = dx || 0;
  dy = dy || 0;
  x.beginPath();
  for (let j = 0; j < path.length; j++) {
    const a = at(path[j]);
    j ? x.lineTo(a.x + dx, a.y + dy) : x.moveTo(a.x + dx, a.y + dy);
  }
}
function traceFrom(x, path, at, from) {
  x.beginPath();
  for (let j = Math.max(0, from); j < path.length; j++) {
    const a = at(path[j]);
    j === Math.max(0, from) ? x.moveTo(a.x, a.y) : x.lineTo(a.x, a.y);
  }
}
function layer(c) {
  const cv = c.canvas.ownerDocument.createElement('canvas');
  cv.width = c.canvas.width;
  cv.height = c.canvas.height;
  const x = cv.getContext('2d');
  if (!x) return null;
  x.setTransform(c.getTransform());
  x.lineCap = 'round';
  x.lineJoin = 'round';
  return { cv, x };
}

/* 纸：底色渐变、四角旧色、帘纹与纤维。 */
function paperBase(c, T, rnd) {
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, T.paper[0]);
  g.addColorStop(0.55, T.paper[1]);
  g.addColorStop(1, T.paper[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const v = c.createRadialGradient(W * 0.5, H * 0.46, W * 0.22, W * 0.5, H * 0.5, W * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, T.edge);
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
  c.save();
  c.globalAlpha = 0.42;
  c.fillStyle = T.fd;
  for (let y = 5; y < H; y += 9) c.fillRect(0, y, W, 1);
  c.restore();
  c.lineCap = 'round';
  for (let i = 0; i < 560; i++) {
    const x = rnd() * W,
      y = rnd() * H,
      len = 5 + rnd() * 24,
      a = (rnd() - 0.5) * 0.5 + (rnd() < 0.2 ? 1.2 : 0);
    c.strokeStyle = rnd() < 0.55 ? T.fd : T.fl;
    c.lineWidth = 0.5 + rnd() * 0.8;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
}
/* 战场底图印记：官渡秋赭烽烟、八卦阵腹地罗盘、虎牢关城垛玄石。 */
function paperDress(c, T, rnd) {
  if (T.key === 'bagua') {
    c.save();
    c.strokeStyle = rgba(T.rule, 0.04);
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 16.5; x < W; x += 32) {
      c.moveTo(x, 0);
      c.lineTo(x, H);
    }
    c.stroke();
    // 淡墨八卦方位盘水印，一眼定调奇门阵图
    const cx = W * 0.5,
      cy = H * 0.48,
      R = 290;
    c.translate(cx, cy);
    c.strokeStyle = rgba(T.rule, 0.16);
    c.lineWidth = 2.2;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8 + Math.PI / 8,
        x = Math.cos(a) * R,
        y = Math.sin(a) * R;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
    c.stroke();
    circle(c, 0, 0, R * 0.82, null, rgba(T.rule, 0.14), 1.6);
    circle(c, 0, 0, R * 0.42, rgba(T.rule, 0.045), rgba(T.rule, 0.15), 1.5);
    // 淡太极弧线与八方卦爻
    c.beginPath();
    c.arc(0, -R * 0.21, R * 0.21, -Math.PI / 2, Math.PI / 2);
    c.arc(0, R * 0.21, R * 0.21, -Math.PI / 2, Math.PI / 2, true);
    c.strokeStyle = rgba(T.rule, 0.14);
    c.lineWidth = 1.8;
    c.stroke();
    circle(c, 0, -R * 0.21, 8, rgba(T.rule, 0.13));
    circle(c, 0, R * 0.21, 8, null, rgba(T.rule, 0.16), 1.6);
    const trigrams = [
      [1, 1, 1],
      [0, 1, 1],
      [1, 0, 1],
      [0, 0, 1],
      [1, 1, 0],
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
    ];
    c.lineCap = 'butt';
    c.strokeStyle = rgba(T.rule, 0.17);
    c.lineWidth = 3.4;
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i * tau) / 8);
      for (let row = 0; row < 3; row++) {
        const y = -(R * 0.58 + row * 13),
          broken = !trigrams[i][row];
        c.beginPath();
        if (broken) {
          c.moveTo(-24, y);
          c.lineTo(-5, y);
          c.moveTo(5, y);
          c.lineTo(24, y);
        } else {
          c.moveTo(-24, y);
          c.lineTo(24, y);
        }
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  } else if (T.key === 'hulao') {
    c.save();
    for (let i = 0; i < 600; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(29,40,36,.13)' : 'rgba(250,250,244,.14)';
      c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.4, 1 + rnd() * 2.4);
    }
    // 城关断崖裂纹与上下城垛暗纹
    c.strokeStyle = 'rgba(29,40,36,.18)';
    c.lineWidth = 1.2;
    c.lineJoin = 'round';
    for (let k = 0; k < 7; k++) {
      let x = rnd() * W,
        y = rnd() * H;
      c.beginPath();
      c.moveTo(x, y);
      for (let s = 0; s < 7; s++) {
        x += (rnd() - 0.5) * 74;
        y += 10 + rnd() * 22;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = rgba(T.rule, 0.1);
    for (let x = 20; x < W - 20; x += 48) {
      c.fillRect(x, 12, 26, 11);
      c.fillRect(x, H - 23, 26, 11);
    }
    c.restore();
  } else {
    // 官渡：秋赭暖晕 + 烽火余霞
    c.save();
    for (let k = 0; k < 6; k++) {
      const x = rnd() * W,
        y = rnd() * H,
        r = 110 + rnd() * 150,
        g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, k < 2 ? 'rgba(182,78,34,.12)' : 'rgba(176,116,46,.13)');
      g.addColorStop(1, 'rgba(176,116,46,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.restore();
  }
}

/* 一层山：官渡平丘、八卦烟峰、虎牢折角斧劈险崖。 */
function ridge(c, rnd, T, idx, y, amp, thick) {
  const n = 96,
    a = new Float32Array(n + 1),
    rgb = T.ridge[idx],
    A = [0.19, 0.24, 0.3][idx];
  const crag = T.key === 'hulao';
  const np = (crag ? 4 : 3) + Math.floor(rnd() * 2);
  for (let k = 0; k < np; k++) {
    const px = 0.06 + rnd() * 0.88,
      pw = (crag ? 0.038 : 0.058) + rnd() * (crag ? 0.045 : 0.08),
      ph = 0.5 + rnd() * 0.55;
    for (let i = 0; i <= n; i++) {
      const d = Math.abs(i / n - px) / pw;
      a[i] += crag ? ph * Math.max(0, 1 - d * 0.85) : ph * Math.exp(-d * d);
    }
  }
  for (let i = 0; i <= n; i++) a[i] += (rnd() - 0.5) * (crag ? 0.22 : 0.14);
  for (let k = 0; k < (crag ? 1 : 2); k++)
    for (let i = 1; i < n; i++) a[i] = (a[i - 1] + 2 * a[i] + a[i + 1]) * 0.25;
  const yy = (i) => y - a[i] * amp,
    X = (i) => (i / n) * W;
  c.beginPath();
  c.moveTo(-2, y + thick);
  for (let i = 0; i <= n; i++) c.lineTo(X(i), yy(i));
  c.lineTo(W + 2, y + thick);
  c.closePath();
  const g = c.createLinearGradient(0, y - amp, 0, y + thick);
  g.addColorStop(0, rgba(rgb, A));
  g.addColorStop(0.52, rgba(rgb, A * 0.55));
  g.addColorStop(1, rgba(rgb, 0));
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = rgba(rgb, crag ? 0.52 : 0.44);
  c.lineWidth = crag ? 1.4 : 1.1;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    if (rnd() < 0.22) continue;
    c.moveTo(X(i), yy(i));
    c.lineTo(X(i + 1), yy(i + 1));
  }
  c.stroke();
  c.strokeStyle = rgba(rgb, crag ? 0.38 : 0.3);
  for (let k = 0; k < (crag ? 58 : 44); k++) {
    const i = 2 + Math.floor(rnd() * (n - 4)),
      x = X(i),
      sl = (yy(i + 1) - yy(i - 1)) / ((2 * W) / n);
    const top = yy(i) + 4 + rnd() * amp * 0.4,
      len = Math.min(12 + rnd() * 28, y + thick * 0.7 - top);
    if (len < 6) continue;
    const dx = crag ? (sl >= 0 ? 1 : -1) * len * 0.35 : sl * len * (0.7 + rnd() * 0.7);
    c.lineWidth = (crag ? 1.1 : 0.7) + rnd() * 0.8;
    c.beginPath();
    c.moveTo(x, top);
    if (crag) c.lineTo(x + dx, top + len);
    else c.quadraticCurveTo(x + dx * 0.35 + (rnd() - 0.5) * 6, top + len * 0.5, x + dx, top + len);
    c.stroke();
  }
  c.fillStyle = rgba(rgb, 0.45);
  for (let k = 0; k < 14; k++) {
    const i = 1 + Math.floor(rnd() * (n - 1));
    circle(c, X(i) + (rnd() - 0.5) * 10, yy(i) + 2 + rnd() * 10, 1 + rnd() * 1.1, rgba(rgb, 0.45));
  }
}
/* 留白水纹：山脚几道细波。 */
function ripples(c, rnd, T, y0, y1, count) {
  for (let k = 0; k < count; k++) {
    const y = y0 + rnd() * (y1 - y0),
      x = rnd() * W,
      len = 90 + rnd() * 260,
      amp = 1.2 + rnd() * 2.2,
      ph = rnd() * tau,
      light = k % 3 === 0;
    c.strokeStyle = light ? T.water[1] : T.water[0];
    c.lineWidth = light ? 1.6 : 0.9;
    c.beginPath();
    for (let s = 0; s <= len; s += 8) {
      const yy = y + Math.sin(s * 0.045 + ph) * amp;
      s ? c.lineTo(x + s, yy) : c.moveTo(x, yy);
    }
    c.stroke();
  }
}
function landscape(c, T, rnd) {
  const scale = T.key === 'hulao' ? 1.18 : T.key === 'guandu' ? 0.84 : 1;
  ridge(c, rnd, T, 0, H * 0.29, 145 * scale, 150);
  ripples(c, rnd, T, H * 0.25, H * 0.39, T.key === 'bagua' ? 9 : 6);
  ridge(c, rnd, T, 1, H * 0.59, 165 * scale, 150);
  ripples(c, rnd, T, H * 0.55, H * 0.68, T.key === 'bagua' ? 9 : 6);
  ridge(c, rnd, T, 2, H * 0.9, 145 * scale, 120);
  ripples(c, rnd, T, H * 0.86, H * 0.97, 5);
}

/* 乌丝栏：竖栏略重、横栏更淡，双线边框，星位以朱砂点睛。 */
function ruling(c, T) {
  c.lineCap = 'butt';
  c.strokeStyle = rgba(T.rule, 0.12);
  c.lineWidth = 1;
  c.beginPath();
  for (let k = 1; k < COLS; k++) {
    c.moveTo(k * P + 0.5, 0);
    c.lineTo(k * P + 0.5, H);
  }
  c.stroke();
  c.strokeStyle = rgba(T.rule, 0.065);
  c.beginPath();
  for (let k = 1; k < ROWS; k++) {
    c.moveTo(0, k * P + 0.5);
    c.lineTo(W, k * P + 0.5);
  }
  c.stroke();
  c.strokeStyle = rgba(T.rule, 0.34);
  c.lineWidth = 2.4;
  c.strokeRect(5, 5, W - 10, H - 10);
  c.lineWidth = 1;
  c.strokeRect(10.5, 10.5, W - 21, H - 21);
  for (let k = 2; k < COLS; k += 2)
    for (let j = 2; j < ROWS; j += 2) {
      const x = k * P + 0.5,
        y = j * P + 0.5;
      circle(c, x, y, 4.6, null, rgba(T.rule, 0.3), 1.2);
      circle(c, x, y, 1.5, 'rgba(179,51,34,.5)');
    }
  c.lineCap = 'round';
}

/* 路面横缝：沿路径每隔 step 一道，暗缝加一道受光边。 */
function joints(x, path, at, step, dark, light) {
  x.lineCap = 'butt';
  for (let j = 1; j < path.length; j++) {
    const a = at(path[j - 1]),
      b = at(path[j]);
    const ux = (b.x - a.x) / P,
      uy = (b.y - a.y) / P,
      nx = -uy,
      ny = ux,
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    for (let s = -P / 2; s <= P / 2 + 0.1; s += step) {
      const px = mx + ux * s,
        py = my + uy * s;
      x.strokeStyle = dark;
      x.lineWidth = 1.5;
      x.beginPath();
      x.moveTo(px - nx * 44, py - ny * 44);
      x.lineTo(px + nx * 44, py + ny * 44);
      x.stroke();
      x.strokeStyle = light;
      x.lineWidth = 0.9;
      x.beginPath();
      x.moveTo(px - nx * 44 + ux * 1.5, py - ny * 44 + uy * 1.5);
      x.lineTo(px + nx * 44 + ux * 1.5, py + ny * 44 + uy * 1.5);
      x.stroke();
    }
  }
  x.lineCap = 'round';
}
/* 官渡：暖褐驿道，柔和车辙与碎石。 */
function patGuandu(x, path, at, rnd, T) {
  x.lineCap = 'round';
  for (let j = 1; j < path.length; j++) {
    const a = at(path[j - 1]),
      b = at(path[j]),
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1,
      ux = dx / len,
      uy = dy / len,
      nx = -uy,
      ny = ux,
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    for (const side of [-1, 1]) {
      if (rnd() < 0.25) continue;
      const off = side * (12 + rnd() * 7),
        half = 15 + rnd() * 12;
      x.beginPath();
      x.moveTo(mx - ux * half + nx * off, my - uy * half + ny * off);
      x.quadraticCurveTo(
        mx + (rnd() - 0.5) * 9 + nx * off,
        my + (rnd() - 0.5) * 9 + ny * off,
        mx + ux * half + nx * off,
        my + uy * half + ny * off
      );
      x.strokeStyle = 'rgba(76,55,37,.30)';
      x.lineWidth = 1.2 + rnd() * 1.1;
      x.stroke();
    }
  }
  for (let i = 0; i < 160; i++) {
    circle(x, rnd() * W, rnd() * H, 0.5 + rnd() * 1.4, 'rgba(64,48,34,.16)');
  }
}
/* 八卦阵：青石板路，纵横板缝，干支暗刻。 */
function patBagua(x, path, at, rnd) {
  for (let j = 1; j < path.length; j += 2) {
    const a = at(path[j - 1]),
      b = at(path[j]),
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1,
      nx = -dy / len,
      ny = dx / len,
      mx = (a.x + b.x) / 2 + nx * (rnd() < 0.5 ? -11 : 11),
      my = (a.y + b.y) / 2 + ny * (rnd() < 0.5 ? -11 : 11),
      size = 13 + rnd() * 8;
    x.save();
    x.translate(mx, my);
    x.rotate(Math.atan2(dy, dx) + (rnd() - 0.5) * 0.3);
    x.beginPath();
    x.roundRect(-size, -size * 0.38, size * 2, size * 0.76, 4);
    x.fillStyle = 'rgba(70,104,98,.23)';
    x.fill();
    x.strokeStyle = 'rgba(28,70,69,.34)';
    x.lineWidth = 1.1;
    x.stroke();
    x.restore();
    if (j % 6 === 1) {
      x.strokeStyle = 'rgba(168,145,78,.48)';
      x.lineWidth = 1.1;
      x.beginPath();
      x.moveTo(mx - 5, my);
      x.lineTo(mx + 8, my);
      x.stroke();
    }
  }
}
/* 虎牢关：粗粝青砖，错缝砌筑，颗粒斑驳。 */
function patHulao(x, path, at, rnd) {
  x.lineCap = 'round';
  for (let j = 1; j < path.length; j++) {
    if (rnd() < 0.18) continue;
    const a = at(path[j - 1]),
      b = at(path[j]),
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1,
      ux = dx / len,
      uy = dy / len,
      nx = -uy,
      ny = ux,
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2,
      span = 17 + rnd() * 17;
    x.beginPath();
    x.moveTo(mx - nx * span, my - ny * span);
    x.quadraticCurveTo(
      mx + ux * (rnd() - 0.5) * 10,
      my + uy * (rnd() - 0.5) * 10,
      mx + nx * span,
      my + ny * span
    );
    x.strokeStyle = 'rgba(30,39,38,.34)';
    x.lineWidth = 1.2 + rnd() * 1.2;
    x.stroke();
  }
  x.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    circle(
      x,
      rnd() * W,
      rnd() * H,
      0.6 + rnd() * 1.5,
      rnd() < 0.55 ? 'rgba(18,24,24,.20)' : 'rgba(246,246,236,.18)'
    );
  }
}
const PAT = { guandu: patGuandu, bagua: patBagua, hulao: patHulao };

/* 岸沿：同一路面减去偏移后的自身，留下贴边的一弯。 */
function rim(r, cv, path, at, color, offsets) {
  r.save();
  r.setTransform(1, 0, 0, 1, 0, 0);
  r.clearRect(0, 0, cv.width, cv.height);
  r.restore();
  for (const o of offsets) {
    r.globalCompositeOperation = 'source-over';
    r.strokeStyle = color;
    r.lineWidth = RW;
    trace(r, path, at);
    r.stroke();
    r.globalCompositeOperation = 'destination-out';
    trace(r, path, at, o[0], o[1]);
    r.stroke();
  }
  r.globalCompositeOperation = 'source-over';
}
// 浅浮雕坡岸：收炼立面厚度，让驿道如自然压入沙盘纸面，不浮在底图上方。
function embankment(x, r, cv, path, at, T, rnd) {
  const earth = T.key === 'guandu',
    fort = T.key === 'hulao';
  const stone = T.stone,
    depth = fort ? 9 : 8;
  for (const [sx, sy, color] of [
    [3, depth + 4, 'rgba(28,22,16,.24)'],
    [-3, 1.5, 'rgba(255,246,214,.32)'],
    [3, depth, stone],
  ]) {
    rim(r, cv, path, at, color, [[sx, sy]]);
    if (color === stone) {
      r.globalCompositeOperation = 'source-atop';
      const step = earth ? 4 : fort ? 9 : 6;
      for (let y = 3; y < H; y += P) {
        const shade = r.createLinearGradient(0, y, 0, y + depth);
        shade.addColorStop(0, 'rgba(255,242,202,.32)');
        shade.addColorStop(0.3, 'rgba(255,238,194,.06)');
        shade.addColorStop(1, 'rgba(20,16,14,.42)');
        r.fillStyle = shade;
        r.fillRect(0, y, W, depth);
        for (let k = 0; k < depth; k += step) {
          r.fillStyle = 'rgba(28,22,18,.34)';
          r.fillRect(0, y + k, W, 1.1);
          for (let u = rnd() * 24; u < W; u += earth ? 11 : fort ? 38 : 24) {
            const j = u + rnd() * 4;
            r.fillStyle = 'rgba(22,18,16,.30)';
            r.fillRect(j, y + k, earth ? 5 : 1.6, earth ? 1 + rnd() * 1.5 : step);
          }
        }
      }
      r.globalCompositeOperation = 'source-over';
    }
    x.drawImage(cv, 0, 0, W, H);
  }
}
function roadTextureLayer(c, path, at, T, rnd) {
  // 内存紧张时允许略过路面纹理，保留道路、路标和战场。
  const texture = layer(c);
  if (!texture) return;
  const { cv, x } = texture;
  // 不再给整条路铺白色高光，避免在宣纸上出现一块冷灰纸板。
  x.strokeStyle = 'rgba(255,246,220,.022)';
  x.lineWidth = RW * 0.34;
  trace(x, path, at, -1.5, -1.5);
  x.stroke();
  x.globalCompositeOperation = 'source-atop';
  const roadTexture = getArt('road');
  if (roadTexture) {
    const pattern = x.createPattern(roadTexture, 'repeat');
    if (pattern) {
      x.save();
      x.globalAlpha = 0.16;
      x.strokeStyle = pattern;
      x.lineWidth = RW * 0.9;
      trace(x, path, at);
      x.stroke();
      x.restore();
    }
  }
  PAT[T.key](x, path, at, rnd, T);
  x.globalCompositeOperation = 'source-over';
  c.drawImage(cv, 0, 0, W, H);
  // 图层只用于这次合成，转屏或换图后不等 WebKit 回收整块临时画布。
  cv.width = 0;
}
/* 道路与宣纸同层：外晕像踩松的土，主体像浅凹下去的行军痕，不再画成双边护栏。 */
function road(c, path, at, T, rnd) {
  c.save();
  c.strokeStyle = T.bankWash;
  c.globalAlpha = 0.34;
  c.lineWidth = RW + 18;
  trace(c, path, at);
  c.stroke();
  c.strokeStyle = T.road;
  c.globalAlpha = 0.48;
  c.lineWidth = RW;
  trace(c, path, at);
  c.stroke();
  c.restore();
  // 只在靠山一侧留下断续凹痕，避免形成两条平行硬边。
  c.save();
  c.lineCap = 'round';
  for (let j = 1; j < path.length; j++) {
    if (rnd() < 0.24) continue;
    const a = at(path[j - 1]),
      b = at(path[j]),
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1,
      nx = -dy / len,
      ny = dx / len,
      side = j % 2 ? -1 : 1,
      off = side * (RW * 0.42 + 2),
      x0 = (a.x + b.x) / 2 + nx * off - dx * 0.2,
      y0 = (a.y + b.y) / 2 + ny * off - dy * 0.2;
    c.beginPath();
    c.moveTo(x0 - dx * 0.22, y0 - dy * 0.22);
    c.quadraticCurveTo(x0, y0 + (rnd() - 0.5) * 3, x0 + dx * 0.22, y0 + dy * 0.22);
    c.strokeStyle = T.bank;
    c.globalAlpha = 0.42;
    c.lineWidth = 1.4 + rnd() * 1.2;
    c.stroke();
  }
  c.restore();
  roadTextureLayer(c, path, at, T, rnd);

  // 路缘只留下断续的毛笔干笔，打散等宽矢量边缘，不形成连续护栏。
  c.save();
  c.lineCap = 'round';
  for (let j = 1; j < path.length; j++) {
    if (rnd() < 0.38) continue;
    const a = at(path[j - 1]),
      b = at(path[j]),
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1,
      nx = -dy / len,
      ny = dx / len,
      side = rnd() < 0.5 ? -1 : 1,
      off = side * (RW * 0.48 + 1 + rnd() * 4),
      mx = (a.x + b.x) / 2 + nx * off,
      my = (a.y + b.y) / 2 + ny * off,
      span = 10 + rnd() * 16;
    c.beginPath();
    c.moveTo(mx - dx * (span / len), my - dy * (span / len));
    c.quadraticCurveTo(
      mx + (rnd() - 0.5) * 5,
      my + (rnd() - 0.5) * 5,
      mx + dx * (span / len),
      my + dy * (span / len)
    );
    c.strokeStyle = T.bank;
    c.globalAlpha = 0.18 + rnd() * 0.13;
    c.lineWidth = 0.7 + rnd() * 1.2;
    c.stroke();
  }
  c.restore();
}

/* 印章：守、敌。 */
function stamp(c, p, k, ink) {
  c.save();
  c.translate(p.x, p.y - 12);
  const r = 31;
  if (k === '敌') {
    sealBase(c, 0, 0, 2 * r + 4);
  } else {
    rr(c, -r, -r + 3, 2 * r, 2 * r, 9, 'rgba(29,40,36,.28)');
    rr(c, -r, -r, 2 * r, 2 * r, 9, ink, MOON, 2.4);
    rr(c, -r + 5, -r + 5, 2 * r - 10, 2 * r - 10, 5, null, 'rgba(247,240,214,.5)', 1.3);
    for (const a of [-1, 1]) for (const b of [-1, 1]) circle(c, a * 25, b * 25, 2, GOLD);
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '50px ' + FONT;
  c.lineWidth = 5;
  c.strokeStyle = 'rgba(29,40,36,.35)';
  c.strokeText(k, 0, 3);
  c.fillStyle = MOON;
  c.fillText(k, 0, 3);
  c.restore();
}
/* 古舆图方向记号：只有起点、拐角和少数大段节点出现，不形成交通标线。 */
function routeNotch(c, x, y, ang, alpha) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.setLineDash([7, 9]);
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(163,48,34,' + 0.46 * alpha + ')';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(-12, 0);
  c.lineTo(8, 0);
  c.stroke();
  c.setLineDash([]);
  c.translate(11, 0);
  c.rotate(Math.PI / 4);
  c.fillStyle = 'rgba(163,48,34,' + 0.58 * alpha + ')';
  c.fillRect(-3, -3, 6, 6);
  c.restore();
}
/* 据守段、方向、守、敌、终点。 */
function marks(c, g, path, at) {
  const gs = g.guardStart;
  const held = Number.isFinite(gs);
  if (held) {
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(35,107,88,.14)';
    c.lineWidth = 34;
    traceFrom(c, path, at, gs);
    c.stroke();
  }
  let last = -99;
  for (let j = 1; j < path.length - 1; j++) {
    const p = at(path[j]),
      n = at(path[j + 1]);
    const th = Math.atan2(n.y - p.y, n.x - p.x);
    const turn = path[j + 1] - path[j] !== path[j] - path[j - 1];
    if (j === gs) {
      stamp(c, p, '守', GREEN);
      nameplate(c, p.x, p.y + 31, g.terms?.rollingLogs ? '城防' : '缓兵', '#1e504b');
      continue;
    }
    if (g.s.landform?.[path[j]]) continue;
    let run = 1;
    while (j + run < path.length - 1 && path[j + run + 1] - path[j + run] === path[j + 1] - path[j]) run++;
    const key = turn || j === 1 || j === path.length - 2;
    const straight = !turn && run >= 5 && j % 5 === 1;
    if (!(key || straight) || j - last < 4) continue;
    last = j;
    const d = turn ? 14 : 22;
    routeNotch(c, p.x + Math.cos(th) * d, p.y + Math.sin(th) * d, th, turn ? 1 : 0.72);
  }
  const start = at(path[0]);
  stamp(c, start, '敌', CINNABAR);
  nameplate(c, start.x, start.y + 31, '敌营', '#793b25');
  const e = at(path[path.length - 1]);
  c.save();
  c.beginPath();
  c.ellipse(e.x, e.y + 14, 50, 10, 0, 0, tau);
  c.fillStyle = 'rgba(59,40,21,.22)';
  c.fill();
  c.restore();
}

/* 路貌只给中低饱和的底色，辨识度交给节点剪影和肌理，避免撞上兵牌。 */
const wash = {
  shoal: ['rgba(49,91,91,.48)', 'rgba(86,125,119,.46)', 'rgba(151,177,158,.28)'],
  slope: ['rgba(83,73,58,.44)', 'rgba(125,108,78,.38)', 'rgba(185,159,111,.24)'],
};
function segmentWash(c, path, at, first, end, kind, water) {
  const a = at(path[first - 1]),
    b = at(path[first]),
    d = at(path[end - 1]),
    e = at(path[end]);
  c.save();
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
  for (let j = first; j < end; j++) c.lineTo(at(path[j]).x, at(path[j]).y);
  c.lineTo((d.x + e.x) / 2, (d.y + e.y) / 2);
  // 特殊路貌只占行军痕的宽度，浅滩比普通路再收一圈，避免和收窄后的路肩鼓包错台。
  const widths = kind === 'shoal' ? [50, 42, 31] : [58, 49, 36];
  wash[kind].forEach((ink, i) => {
    c.lineWidth = widths[i];
    c.strokeStyle = ink;
    c.stroke();
  });
  // 溪石纹沿整段铺开，弯道处和直道共用同一套纹理坐标。
  if (kind === 'shoal' && water) {
    c.globalAlpha = 0.82;
    c.strokeStyle = water;
    c.lineWidth = kind === 'shoal' ? RW * 0.86 : RW;
    c.stroke();
  }
  c.restore();
}
function landformRipples(c, fog, water) {
  c.save();
  if (fog) {
    const mist = c.createRadialGradient(0, 0, 6, 0, 0, 46);
    mist.addColorStop(0, 'rgba(236,248,240,.42)');
    mist.addColorStop(1, 'rgba(236,248,240,0)');
    c.fillStyle = mist;
    c.fillRect(-48, -48, 96, 96);
  }
  if (water) {
    c.restore();
    return;
  }
  // 水底鹅卵石
  for (const [x, y, r] of [
    [-20, 18, 5],
    [18, -19, 4.5],
    [22, 16, 3.5],
    [-18, -18, 3.8],
  ]) {
    circle(c, x, y, r, 'rgba(38,70,70,.34)', 'rgba(196,218,207,.30)', 1);
  }
  // 明快流动水波双线
  c.lineCap = 'round';
  for (const [x, y, w] of [
    [-32, -17, 50],
    [-28, 0, 58],
    [-30, 17, 46],
  ]) {
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x + w * 0.3, y + 8, x + w * 0.6, y - 8, x + w, y);
    c.strokeStyle = 'rgba(35,70,70,.48)';
    c.lineWidth = 4.4;
    c.stroke();
    c.strokeStyle = 'rgba(224,239,226,.66)';
    c.lineWidth = 2.4;
    c.stroke();
  }
  c.restore();
}
// 关津/虎牢雄关：跨路双侧石墩 + 暗金朱漆关额，气势醒目且保持正立。
function gateway(c, fort) {
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (artStamp(c, 'road-gate', fort ? 118 : 106)) {
    c.restore();
    return;
  }
  // 路面石阶与影
  rr(c, -36, -24, 72, 48, 6, 'rgba(36,34,30,.32)');
  for (const y of [-14, 0, 14]) {
    c.strokeStyle = 'rgba(244,230,194,.36)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-30, y);
    c.lineTo(30, y);
    c.stroke();
  }
  // 两侧立柱石墩
  for (const sx of [-35, 23]) {
    rr(c, sx, -28, 12, 56, 2.5, '#555954', '#2f3430', 2);
    c.fillStyle = '#b8b7a7';
    c.fillRect(sx + 2, -25, 3, 50);
  }
  // 屋檐飞角与朱漆关梁
  c.beginPath();
  c.moveTo(-42, -16);
  c.quadraticCurveTo(0, -38, 42, -16);
  c.lineTo(34, -7);
  c.lineTo(-34, -7);
  c.closePath();
  c.fillStyle = fort ? '#2a3332' : '#3d3832';
  c.fill();
  c.strokeStyle = '#c8aa70';
  c.lineWidth = 2.2;
  c.stroke();
  // 虎牢关加双侧朱砂战旗
  if (fort) {
    for (const side of [-1, 1]) {
      c.strokeStyle = '#cbb67b';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(side * 33, -22);
      c.lineTo(side * 33, -40);
      c.stroke();
      c.fillStyle = '#873d2d';
      c.beginPath();
      c.moveTo(side * 33, -40);
      c.lineTo(side * 45, -34);
      c.lineTo(side * 33, -28);
      c.closePath();
      c.fill();
    }
  }
  c.restore();
}
function slopeArrow(c, x) {
  c.beginPath();
  c.moveTo(x - 5, -13);
  c.lineTo(x + 5, 0);
  c.lineTo(x - 5, 13);
  c.strokeStyle = '#52311e';
  c.lineWidth = 7;
  c.stroke();
  c.strokeStyle = '#f3cf81';
  c.lineWidth = 3.5;
  c.stroke();
}
// 栈板铺满一格，转弯时两截沿对角线拼接，箭纹始终指向行军方向。
function trestle(c, entry, exit) {
  const planks = getArt('road-slope');
  const half = P / 2;
  if (planks) {
    const turn = Math.sign(Math.sin(exit - entry));
    for (const angle of entry === exit ? [entry] : [entry, exit]) {
      c.save();
      c.rotate(angle);
      if (turn) {
        const edge = angle === entry ? -half : half;
        c.beginPath();
        c.moveTo(edge, -half);
        c.lineTo(edge, half);
        c.lineTo(-edge, -turn * half);
        c.closePath();
        c.clip();
      }
      c.drawImage(planks, -half, -68, P, 136);
      if (angle === entry) slopeArrow(c, -19);
      if (angle === exit) slopeArrow(c, 19);
      c.restore();
    }
    return;
  }
  c.save();
  c.rotate(exit);
  c.scale(0.82, 0.82);
  c.lineCap = 'round';
  // 两侧纵梁
  for (const y of [-28, 28]) {
    c.strokeStyle = '#4a4033';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(-42, y);
    c.lineTo(42, y);
    c.stroke();
    c.strokeStyle = '#a3916c';
    c.lineWidth = 2.5;
    c.stroke();
  }
  // 亮原木横板
  for (let x = -33; x <= 33; x += 16.5) {
    rr(c, x - 5.5, -30, 11, 60, 2, '#c8b58b', '#5b4b37', 1.8);
    c.fillStyle = 'rgba(255,247,224,.32)';
    c.fillRect(x - 3.5, -27, 2.2, 54);
  }
  slopeArrow(c, -12);
  slopeArrow(c, 12);
  c.restore();
}
// 火油粮草：黑亮油渍 + 金黄草捆（朱绳）+ 醒目火舌，在官渡土路上清晰跳出。
function oilSpill(c) {
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (artStamp(c, 'road-oil', 118)) {
    c.restore();
    return;
  }
  // 黑亮焦油面与琥珀反光
  c.beginPath();
  c.ellipse(0, 4, 34, 24, -0.15, 0, tau);
  c.fillStyle = 'rgba(24,16,14,.74)';
  c.fill();
  c.strokeStyle = 'rgba(165,119,66,.42)';
  c.lineWidth = 2;
  c.stroke();
  c.beginPath();
  c.ellipse(-10, -3, 13, 6, -0.25, 0, tau);
  c.fillStyle = 'rgba(232,164,78,.28)';
  c.fill();
  // 亮金草捆 + 朱绳束腰
  rr(c, -26, 2, 52, 20, 8, '#c7a666', '#5f4a2f', 2);
  c.strokeStyle = '#927244';
  c.lineWidth = 1.5;
  for (const y of [7, 12, 17]) {
    c.beginPath();
    c.moveTo(-22, y);
    c.lineTo(22, y);
    c.stroke();
  }
  c.strokeStyle = '#873d2d';
  c.lineWidth = 3.6;
  for (const x of [-10, 10]) {
    c.beginPath();
    c.moveTo(x, 2);
    c.lineTo(x, 22);
    c.stroke();
  }
  // 朱砂金芯火舌
  c.beginPath();
  c.moveTo(-14, -2);
  c.quadraticCurveTo(-18, -22, -4, -14);
  c.quadraticCurveTo(0, -34, 10, -16);
  c.quadraticCurveTo(20, -24, 16, -2);
  c.closePath();
  c.fillStyle = '#a55336';
  c.fill();
  c.strokeStyle = '#593126';
  c.lineWidth = 1.8;
  c.stroke();
  c.beginPath();
  c.moveTo(-7, -3);
  c.quadraticCurveTo(0, -22, 8, -3);
  c.closePath();
  c.fillStyle = '#ead39a';
  c.fill();
  c.restore();
}
/* 路肩小景：只落在道路外沿，遇到已开阵位或路貌节点就让出位置。 */
function roadShoulders(c, g, path, at, T, rnd) {
  const forms = g.s.landform || {},
    open = g.s.open || [];
  const blocked = (j) =>
    [j - 1, j, j + 1].some((k) => k > 0 && k < path.length - 1 && (open[path[k]] || forms[path[k]]));
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let j = 2; j < path.length - 2; j += 2) {
    if (blocked(j) || rnd() < 0.22) continue;
    const p = at(path[j]),
      a = at(path[j - 1]),
      b = at(path[j + 1]),
      dx = b.x - a.x,
      dy = b.y - a.y,
      length = Math.hypot(dx, dy) || 1,
      tx = dx / length,
      ty = dy / length,
      nx = -ty,
      ny = tx,
      side = rnd() < 0.5 ? -1 : 1,
      // 让草、碎石有一小截压进路缘，避免地形和道路像两张贴纸相接。
      edge = RW * 0.43 + 4 + rnd() * 4,
      along = (rnd() - 0.5) * 15,
      x = p.x + nx * side * edge + tx * along,
      y = p.y + ny * side * edge + ty * along,
      angle = Math.atan2(dy, dx);
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    if (T.key === 'guandu') {
      const kind = rnd();
      if (kind < 0.5) {
        c.strokeStyle = 'rgba(82,69,46,.52)';
        c.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) {
          const lean = (k - 1) * 3;
          c.beginPath();
          c.moveTo((k - 1) * 3, 4);
          c.quadraticCurveTo(lean - 2, -2, lean + (rnd() - 0.5) * 4, -8 - rnd() * 4);
          c.stroke();
        }
      } else if (kind < 0.8) {
        c.fillStyle = 'rgba(63,55,45,.48)';
        c.beginPath();
        c.moveTo(-6, 3);
        c.lineTo(-2, -4 - rnd() * 3);
        c.lineTo(5, -2);
        c.lineTo(7, 3);
        c.closePath();
        c.fill();
      } else {
        c.strokeStyle = 'rgba(91,68,42,.38)';
        c.lineWidth = 1.3;
        for (const off of [-3, 3]) {
          c.beginPath();
          c.moveTo(-11, off);
          c.quadraticCurveTo(-2, off + (rnd() - 0.5) * 2, 10, off + 1);
          c.stroke();
        }
      }
    } else if (T.key === 'bagua') {
      const kind = rnd();
      if (kind < 0.48) {
        c.fillStyle = 'rgba(57,94,83,.38)';
        c.beginPath();
        c.ellipse(0, 0, 8 + rnd() * 4, 3 + rnd() * 2, 0, 0, tau);
        c.fill();
        c.strokeStyle = 'rgba(191,214,194,.46)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(-5, -1);
        c.quadraticCurveTo(0, -4, 5, -1);
        c.stroke();
      } else if (kind < 0.78) {
        c.fillStyle = 'rgba(67,83,77,.42)';
        c.beginPath();
        c.moveTo(-3, 4);
        c.lineTo(-3, -5);
        c.lineTo(2, -8);
        c.lineTo(5, 4);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(205,218,197,.32)';
        c.lineWidth = 1;
        c.stroke();
      } else {
        c.strokeStyle = 'rgba(205,224,210,.38)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(-13, 3);
        c.quadraticCurveTo(-3, -5, 5, 1);
        c.quadraticCurveTo(11, 6, 16, -1);
        c.stroke();
      }
    } else {
      const kind = rnd();
      if (kind < 0.52) {
        c.fillStyle = 'rgba(55,61,57,.54)';
        c.beginPath();
        c.moveTo(-7, 4);
        c.lineTo(-3, -4 - rnd() * 4);
        c.lineTo(2, -1);
        c.lineTo(7, 3);
        c.closePath();
        c.fill();
      } else if (kind < 0.78) {
        c.fillStyle = 'rgba(43,50,47,.42)';
        c.fillRect(-7, -4, 14, 4);
        c.fillStyle = 'rgba(191,194,183,.18)';
        c.fillRect(-4, -7, 3, 4);
        c.fillRect(2, -8, 3, 5);
      } else {
        c.strokeStyle = 'rgba(91,83,68,.38)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(-15, 4);
        c.lineTo(14, -6);
        c.stroke();
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(-11, 7);
        c.lineTo(9, 0);
        c.stroke();
      }
    }
    c.restore();
  }
  c.restore();
}
function landforms(c, g, path, at, T) {
  const forms = g.s.landform;
  if (!forms) return;
  const shoal = forms.includes('shoal') && getArt('road-shoal');
  const water = shoal && c.createPattern(shoal, 'repeat');
  const names = {
    gate: T.key === 'hulao' ? '雄关' : '关津',
    oil: '火油',
    fence: '木栅',
    slope: '急坡',
    shoal: '浅滩',
  };
  const plates = [];
  for (let j = 1; j < path.length - 1; j++) {
    const kind = forms[path[j]];
    if (!kind) continue;
    if (forms[path[j - 1]] !== kind) {
      let end = j + 1;
      while (forms[path[end]] === kind) end++;
      if (wash[kind]) segmentWash(c, path, at, j, end, kind, water);
      // 一整段共用一块牌。转弯时取最下排的中点，避免名牌跑到弯道外的字牌上。
      const cells = path.slice(j, end).map(at);
      const y = Math.max(...cells.map((p) => p.y));
      const row = cells.filter((p) => p.y === y);
      const x = row.reduce((sum, p) => sum + p.x, 0) / row.length;
      plates.push({ kind, x, y: y + 31 });
    }
    const p = at(path[j]),
      next = at(path[j + 1]);
    c.save();
    c.translate(p.x, p.y);
    if (kind === 'oil' || kind === 'shoal') c.scale(0.74, 0.74);
    if (kind === 'shoal') landformRipples(c, T.key === 'bagua', water);
    if (kind === 'gate') {
      c.translate(0, -12);
      gateway(c, T.key === 'hulao');
    }
    if (kind === 'slope') {
      const prev = at(path[j - 1]);
      trestle(c, Math.atan2(p.y - prev.y, p.x - prev.x), Math.atan2(next.y - p.y, next.x - p.x));
    }
    if (kind === 'fence') {
      c.save();
      c.rotate(Math.atan2(next.y - p.y, next.x - p.x));
      c.lineWidth = 2;
      c.strokeStyle = '#543628';
      for (const y of [-27, -9, 9, 27]) {
        c.fillStyle = '#b88954';
        c.fillRect(-20, y - 5, 40, 10);
        c.strokeRect(-20, y - 5, 40, 10);
      }
      for (const x of [-12, 12]) {
        c.fillStyle = '#67432e';
        c.fillRect(x - 4, -36, 8, 72);
        c.fillStyle = '#edca88';
        for (const y of [-27, 27]) c.fillRect(x - 3, y - 3, 6, 6);
      }
      c.restore();
    }
    if (kind === 'oil') oilSpill(c);
    c.restore();
  }
  for (const { kind, x, y } of plates) {
    nameplate(c, x, y, names[kind], kind === 'shoal' ? '#1e504b' : undefined);
  }
}

/* 全局覆纸统一层：让道路、路貌、山水与宣纸共用同一层纤维、帘纹与天光，彻底消除图层割裂。 */
function paperUnify(c, T, rnd) {
  c.save();
  // 统一受光梯度（左上暖亮、右下微沉）
  const light = c.createLinearGradient(0, 0, W, H);
  light.addColorStop(0, 'rgba(255,250,232,.09)');
  light.addColorStop(0.5, 'rgba(255,250,232,0)');
  light.addColorStop(1, 'rgba(20,16,12,.11)');
  c.fillStyle = light;
  c.fillRect(0, 0, W, H);
  // 极淡横帘纹贯穿全图（含道路）
  c.fillStyle = T.fd;
  c.globalAlpha = 0.32;
  for (let y = 3; y < H; y += 9) c.fillRect(0, y, W, 1);
  // 细宣纸纤维贯穿全图
  c.globalAlpha = 0.46;
  c.lineCap = 'round';
  for (let i = 0; i < 280; i++) {
    const x = rnd() * W,
      y = rnd() * H,
      len = 6 + rnd() * 18,
      a = (rnd() - 0.5) * 0.45;
    c.strokeStyle = rnd() < 0.5 ? T.fd : T.fl;
    c.lineWidth = 0.6 + rnd() * 0.6;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
  c.restore();
}

function mistBand(c, y, h, x0, x1, a) {
  const g = c.createLinearGradient(0, y - h, 0, y + h);
  g.addColorStop(0, 'rgba(247,240,214,0)');
  g.addColorStop(0.5, 'rgba(247,240,214,' + a + ')');
  g.addColorStop(1, 'rgba(247,240,214,0)');
  c.fillStyle = g;
  c.fillRect(x0, y - h, x1 - x0, h * 2);
}
/* 静态天气只画在底图：余烬、轻雾、斜尘。 */
function still(c, T, rnd) {
  if (T.key === 'bagua') {
    mistBand(c, H * 0.33, 50, -40, W + 40, 0.2);
    mistBand(c, H * 0.66, 60, -40, W + 40, 0.17);
    mistBand(c, H * 0.9, 44, -40, W + 40, 0.14);
  } else if (T.key === 'hulao') {
    c.lineCap = 'round';
    for (let k = 0; k < 8; k++) {
      const x = rnd() * W - 80,
        y = rnd() * H * 0.9,
        len = 160 + rnd() * 220;
      c.strokeStyle = 'rgba(247,247,238,' + (0.07 + rnd() * 0.07) + ')';
      c.lineWidth = 1 + rnd() * 1.4;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + len, y + len * 0.32);
      c.stroke();
    }
  }
}

/* 棋盘底图，替换原 boardArt。 */
function boardArt(c, g) {
  const path = g.s.path,
    at = (i) => {
      const q = point(i);
      return { x: q.x * P, y: q.y * P };
    };
  const T = themeOf(g),
    rnd = rng(((g.s.seed | 0) * 7919 + 13) ^ (T.key.length * 977));
  c.clearRect(0, 0, W, H);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const background = getArt(T.key);
  if (T.key === 'bagua') getArt('formation');
  if (background) {
    c.drawImage(background, 0, 0, W, H);
    // 轻覆一层本项目的纸色，压低生成图的高光，给字牌和路线留出对比度。
    c.fillStyle = T.key === 'guandu' ? 'rgba(232,219,184,.08)' : 'rgba(232,240,224,.06)';
    c.fillRect(0, 0, W, H);
    const paperTexture = getArt('paper');
    if (paperTexture) {
      const pattern = c.createPattern(paperTexture, 'repeat');
      if (pattern) {
        c.globalAlpha = 0.08;
        c.fillStyle = pattern;
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
      }
    }
  } else {
    paperBase(c, T, rnd);
    paperDress(c, T, rnd);
    landscape(c, T, rnd);
  }
  ruling(c, T);
  road(c, path, at, T, rnd);
  roadShoulders(c, g, path, at, T, rnd);
  landforms(c, g, path, at, T);
  paperUnify(c, T, rnd);
  marks(c, g, path, at);
  still(c, T, rnd);
}

/* 战时天气：每帧寥寥数笔，位置只由时间推出；低特效模式直接跳过。 */
function drawWeather(c, g, t, reduced) {
  if (reduced) return;
  const T = themeOf(g),
    tt = t || 0;
  c.save();
  c.lineCap = 'round';
  if (T.key === 'bagua') {
    for (let k = 0; k < 3; k++) {
      const y = H * (0.2 + 0.3 * k) + Math.sin(tt * 0.11 + k * 2.1) * 10,
        w = 300 + k * 90,
        x = ((tt * (6 + k * 3) + k * 380) % (W + w)) - w;
      mistBand(c, y, 34 + k * 6, x, x + w * 1.5, 0.1);
    }
  } else if (T.key === 'hulao') {
    c.strokeStyle = 'rgba(247,247,238,.2)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (let k = 0; k < 9; k++) {
      const len = 60 + k * 13,
        u = ((tt * (46 + k * 7) + k * 197) % (W + 400)) - 200,
        y = ((k * 113) % (H + 120)) - 60 + u * 0.32;
      paintArt(c, 'particle', u, y, 8 + (k % 4), MOON, 0.7, tt + k);
      c.moveTo(u, y);
      c.lineTo(u + len, y + len * 0.32);
    }
    c.stroke();
  } else {
    for (let k = 0; k < 5; k++) {
      const y = H + 20 - ((tt * (9 + k * 2.4) + k * 171) % (H + 40));
      const x = ((k * 211 + 37) % (W - 80)) + 40 + Math.sin(tt * 0.7 + k * 1.7) * 14;
      const a = 0.35 + 0.35 * Math.sin(tt * 2.1 + k * 2.3);
      circle(c, x, y, 4.2, 'rgba(212,154,56,' + (a * 0.45).toFixed(3) + ')');
      if (!paintArt(c, 'particle', x, y, 8, CINNABAR, a, tt + k))
        circle(c, x, y, 1.6, 'rgba(179,51,34,' + a.toFixed(3) + ')');
    }
  }
  c.restore();
}

export { boardArt, drawWeather, usesMapArt };
