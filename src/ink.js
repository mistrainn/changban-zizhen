/* 字镇山河 · 案头宣纸沙盘 —— 纯绘画模块（无事件、无图层、无随机）。
 * 单位像素，一格 96；每个函数独立 save/restore，继承传入 globalAlpha 只做相对衰减。
 * 颜色参数请用色板十六进制。 */

import { getArt } from './art.js';

var INK = '#1d2824',
  PAPER = '#e8dbb8',
  CINNABAR = '#b43322',
  MOON = '#f7f0d6',
  BROWN = '#4a2b23',
  SMOKE = '#392f42',
  TAU = Math.PI * 2,
  cache = {};

function rgb(hex) {
  // 十六进制 → [r,g,b]，带缓存
  var s = hex.slice(1),
    n;
  if (cache[hex]) return cache[hex];
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  n = parseInt(s, 16);
  return s.length === 6 && n === n ? (cache[hex] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]) : [29, 40, 36];
}
function rgba(hex, a) {
  var v = rgb(hex);
  return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a.toFixed(3) + ')';
}
function soft(hex) {
  // 低饱和：向自身灰度与熟宣靠拢
  var v = rgb(hex),
    g = v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11,
    p = rgb(PAPER),
    o = [],
    i;
  for (i = 0; i < 3; i++) o.push(Math.round(v[i] * 0.35 + g * 0.4 + p[i] * 0.25));
  return 'rgb(' + o + ')';
}
function h(s, k) {
  var x = Math.sin(s * 91.345 + k * 47.853) * 47453.5453;
  return x - Math.floor(x);
} // 种子伪随机，代替 Math.random
function clamp(u) {
  return u < 0 ? 0 : u > 1 ? 1 : u;
}

// 按源图原尺寸缓存。飞箭、微粒和大阵共用染色流程，绘制时只变换目标矩形。
const artTintCache = new WeakMap();
function tintedArt(c, name, color) {
  const image = getArt(name);
  if (!image || !color) return image;
  const doc = c.canvas?.ownerDocument;
  if (!doc?.createElement) return null;
  let tints = artTintCache.get(doc);
  if (!tints) {
    tints = new Map();
    artTintCache.set(doc, tints);
  }
  const key = name + '|' + color;
  let tinted = tints.get(key);
  if (!tinted) {
    tinted = doc.createElement('canvas');
    tinted.width = image.naturalWidth;
    tinted.height = image.naturalHeight;
    const q = tinted.getContext('2d');
    if (!q) return null;
    q.drawImage(image, 0, 0);
    q.globalCompositeOperation = 'source-in';
    q.fillStyle = color;
    q.fillRect(0, 0, tinted.width, tinted.height);
    tints.set(key, tinted);
  }
  return tinted;
}

function stamp(c, name, x, y, width, color, alpha = 1, angle = 0, height = width) {
  const image = tintedArt(c, name, color);
  if (!image) return false;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.drawImage(image, -width / 2, -height / 2, width, height);
  c.restore();
  return true;
}
function drawArt(c, name, x, y, size, alpha = 1, angle = 0) {
  return stamp(c, name, x, y, size, null, alpha, angle);
}

// 两端锚在真实落点，折角处略微叠住飞白，直线只需一次贴图。
function beam(c, points, width, color) {
  const ribbon = tintedArt(c, 'beam', color);
  if (!ribbon) return brush(c, points, width, color);
  const height = width * 2.2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.5) continue;
    const overlap = Math.min(width * 0.65, length * 0.18);
    const before = i > 1 ? overlap : 0;
    const after = i < points.length - 1 ? overlap : 0;
    c.save();
    c.translate(a.x, a.y);
    c.rotate(Math.atan2(dy, dx));
    c.drawImage(ribbon, -before, -height / 2, length + before + after, height);
    c.restore();
  }
}

// 文字由调用者写入，竖排印章可以单独指定高度。
function sealBase(c, x, y, width, height = width) {
  if (stamp(c, 'seal', x, y, width, null, 1, 0, height)) return;
  c.save();
  c.beginPath();
  c.roundRect(x - width / 2, y - height / 2, width, height, 3);
  c.fillStyle = CINNABAR;
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = MOON;
  c.stroke();
  c.restore();
}

// 折线 P=[x,y,t] 按半宽函数 hw(t) 沿法线偏移，返回左右两缘
function edges(P, hw) {
  var n = P.length,
    L = [],
    R = [],
    i,
    a,
    b,
    d,
    w;
  for (i = 0; i < n; i++) {
    a = P[Math.max(i - 1, 0)];
    b = P[Math.min(i + 1, n - 1)];
    d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    w = hw(P[i][2]);
    L.push([P[i][0] - ((b[1] - a[1]) / d) * w, P[i][1] + ((b[0] - a[0]) / d) * w]);
    R.push([P[i][0] + ((b[1] - a[1]) / d) * w, P[i][1] - ((b[0] - a[0]) / d) * w]);
  }
  return [L, R];
}
function trace(c, E) {
  // 两缘首尾相接成闭合笔触
  var i,
    n = E[0].length;
  c.beginPath();
  c.moveTo(E[0][0][0], E[0][0][1]);
  for (i = 1; i < n; i++) c.lineTo(E[0][i][0], E[0][i][1]);
  for (i = n - 1; i >= 0; i--) c.lineTo(E[1][i][0], E[1][i][1]);
  c.closePath();
}
function seam(c, P, E, k, t0, t1) {
  // 沿笔触内部 k∈[-1,1] 处画一段细线（外晕/飞白/高光）
  var i,
    on = false,
    q = E[1],
    x,
    y;
  c.beginPath();
  for (i = 0; i < P.length; i++) {
    if (P[i][2] < t0 || P[i][2] > t1) {
      on = false;
      continue;
    }
    x = P[i][0] + (q[i][0] - P[i][0]) * k;
    y = P[i][1] + (q[i][1] - P[i][1]) * k;
    if (on) c.lineTo(x, y);
    else c.moveTo(x, y);
    on = true;
  }
}

// 1 笔触：任意长度轨迹 → 两尖中饱闭合笔触；light=false 时省去外晕与高光（低特效）
function brush(c, pts, width, color, light) {
  var P = [],
    S = [0],
    i,
    k,
    n,
    a,
    b,
    d,
    A = c.globalAlpha,
    E,
    w = Math.max(1, width);
  if (!pts || !pts.length) return;
  if (light === undefined) light = true;
  P.push([pts[0].x, pts[0].y]);
  for (i = 1; i < pts.length; i++) {
    // 跳过重复点，直线按步长细分
    a = P[P.length - 1];
    b = pts[i];
    d = Math.hypot(b.x - a[0], b.y - a[1]);
    if (d < 0.01) continue;
    // 长轨迹不需要逐像素细分，放宽步长可显著降低觉醒穿梭时的顶点与 GC 压力。
    // 独立短线至少保留中锋和两段飞白，多点曲线沿用已有采样点。
    n = Math.max(pts.length === 2 ? 8 : 1, Math.ceil(d / Math.max(10, w * 0.85)));
    for (k = 1; k <= n; k++) P.push([a[0] + ((b.x - a[0]) * k) / n, a[1] + ((b.y - a[1]) * k) / n]);
  }
  c.save();
  c.lineCap = c.lineJoin = 'round';
  if (P.length < 2) {
    // 只有一个落点：点一个圆点
    c.fillStyle = color;
    c.beginPath();
    c.arc(P[0][0], P[0][1], w * 0.4, 0, TAU);
    c.fill();
    c.restore();
    return;
  }
  for (i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  for (i = 0; i < P.length; i++) P[i].push(S[i] / S[P.length - 1]); // 按弧长归一 t
  E = edges(P, function (t) {
    return w * 0.5 * (0.08 + 0.92 * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.55));
  });
  if (light) {
    // 低饱和颜料外晕
    c.globalAlpha = A * 0.18;
    c.strokeStyle = soft(color);
    c.lineWidth = w * 1.8;
    seam(c, P, E, 0, 0, 1);
    c.stroke();
  }
  c.globalAlpha = A;
  c.fillStyle = color;
  trace(c, E);
  c.fill();
  c.strokeStyle = PAPER;
  c.lineWidth = Math.max(0.75, w * 0.07);
  c.globalAlpha = A * 0.55; // 末段两条飞白
  seam(c, P, E, 0.42, 0.58, 0.96);
  c.stroke();
  seam(c, P, E, -0.36, 0.66, 0.93);
  c.stroke();
  if (light) {
    // 月白高光核
    c.strokeStyle = MOON;
    c.lineWidth = Math.max(1, w * 0.14);
    c.globalAlpha = A * 0.4;
    seam(c, P, E, 0.2, 0.1, 0.62);
    c.stroke();
  }
  c.restore();
}

// 2 金石残环：略不规则、三段缺口、带飞白
function ring(c, x, y, r, width, color) {
  var A = c.globalAlpha,
    i,
    k,
    a,
    q,
    P,
    E,
    w = Math.max(1, width);
  // 放大贴图也会放宽墨带。按笔宽与半径的比例淡出，给圈内的兵棋留出对比度。
  if (r >= 18 && stamp(c, 'ring', x, y, r * 2.15, color, Math.min(0.88, 0.42 + (5 * w) / r))) return;
  c.save();
  c.lineCap = 'round';
  c.fillStyle = color;
  for (i = 0; i < 3; i++) {
    P = [];
    for (k = 0; k <= 30; k++) {
      a = 0.5 + i * 2.24 + (k / 30) * 1.96;
      q = r * (1 + 0.022 * Math.sin(a * 3 + 1) + 0.014 * Math.sin(a * 7));
      P.push([x + Math.cos(a) * q, y + Math.sin(a) * q, k / 30]);
    }
    E = edges(P, function (t) {
      return w * 0.5 * (0.3 + 0.7 * Math.sqrt(Math.sin(Math.PI * t)));
    });
    c.globalAlpha = A;
    trace(c, E);
    c.fill();
    c.strokeStyle = PAPER;
    c.lineWidth = Math.max(0.75, w * 0.1);
    c.globalAlpha = A * 0.5;
    seam(c, P, E, i ? 0.3 : -0.3, 0.15, 0.9);
    c.stroke();
  }
  c.restore();
}

function slash(c, r, color, u) {
  return stamp(c, 'slash', 0, 0, r * 2.5, color, 0.8 + 0.2 * clamp(u), -Math.PI / 2);
}

// 3 粒子：已平移到位，u∈[0,1]，p={kind,r,color,vx,vy,seed}
function particle(c, p, u) {
  const { kind, seed, r, color } = p;
  u = clamp(u);
  c.save();
  let width = r * 3,
    height = width;
  let angle = seed * TAU + u * (seed > 0.5 ? 5 : -5);
  c.globalAlpha *= 1 - u * u;
  if (kind === 'ink') {
    angle = Math.atan2(p.vy, p.vx);
    width *= 1 + Math.min(1.6, Math.hypot(p.vx, p.vy) / 150);
    height *= 1 - 0.6 * clamp((u - 0.6) / 0.4);
  } else if (kind === 'spark') {
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha *= 0.55 + 0.45 * Math.sin(u * 38 + seed * TAU);
    width *= 1.8 - 0.8 * u;
    height *= 0.55;
  } else if (kind === 'petal') {
    width *= 1.45;
    height *= 0.32 + 0.48 * Math.abs(Math.cos(angle));
  } else if (kind === 'mist') {
    c.globalAlpha *= 0.15 * (1 - u);
    width = height = r * (2 + 4.4 * u);
  }
  c.rotate(angle);
  const image = tintedArt(c, 'particle', color);
  if (image) c.drawImage(image, -width / 2, -height / 2, width, height);
  else {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(0, 0, width / 3, height / 3, 0, 0, TAU);
    c.fill();
  }
  c.restore();
}

// 4 渍痕：已平移到位，multiply，约 1~1.6 格，随 u 渗透淡出
function stain(c, kind, seed, u) {
  var A = c.globalAlpha,
    S = 96 * (1 + 0.6 * h(seed, 1)) * (0.86 + 0.2 * u),
    af = A * (1 - u * u),
    i,
    j,
    k,
    a,
    r,
    x,
    y,
    P,
    g;
  u = clamp(u);
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.lineCap = c.lineJoin = 'round';
  if (kind === 'scorch' && stamp(c, 'splash', 0, 0, S * 1.55, BROWN, 0.48 * (1 - u * u))) {
    c.restore();
    return;
  }
  if (kind === 'crack') {
    if (stamp(c, 'crack', 0, 0, S * 1.15, INK, 0.46 * (1 - u * u), seed * TAU)) {
      c.restore();
      return;
    }
    // 龟裂：放射主裂 + 横向裂纹
    c.strokeStyle = INK;
    for (i = 0; i < 7; i++) {
      a = ((i + h(seed, 10 + i) * 0.7) / 7) * TAU;
      c.beginPath();
      c.moveTo(0, 0);
      for (k = 1; k <= 5; k++) {
        a += (h(seed, 20 + i * 7 + k) - 0.5) * 0.55;
        r = S * 0.1 * k * (0.7 + 0.4 * h(seed, 70 + i * 7 + k));
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.globalAlpha = af * 0.75;
      c.lineWidth = 1.8;
      c.stroke();
    }
    c.globalAlpha = af * 0.4;
    c.lineWidth = 1;
    for (i = 0; i < 2; i++) {
      c.beginPath();
      for (k = 0; k <= 7; k++) {
        a = (k / 7) * TAU;
        r = S * (0.2 + i * 0.14) * (0.8 + 0.4 * h(seed, 90 + i * 9 + (k % 7)));
        k ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.stroke();
    }
  } else if (kind === 'scorch') {
    // 暗褐焦痕：不规则渐变 + 边缘焦斑
    g = c.createRadialGradient(0, 0, S * 0.05, 0, 0, S * 0.55);
    g.addColorStop(0, rgba(BROWN, 0.85));
    g.addColorStop(0.5, rgba(BROWN, 0.5));
    g.addColorStop(1, rgba(BROWN, 0));
    c.fillStyle = g;
    c.globalAlpha = af;
    c.beginPath();
    for (i = 0; i <= 20; i++) {
      a = (i / 20) * TAU;
      r = S * (0.42 + 0.1 * Math.sin(a * 3 + seed * 9) + 0.1 * h(seed, 40 + (i % 20)));
      i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.fillStyle = BROWN;
    c.globalAlpha = af * 0.28;
    for (i = 0; i < 6; i++) {
      a = h(seed, 50 + i) * TAU;
      r = S * 0.36 * (0.7 + 0.5 * h(seed, 60 + i));
      c.beginPath();
      c.arc(Math.cos(a) * r, Math.sin(a) * r, S * 0.05 * (0.5 + h(seed, 70 + i)), 0, TAU);
      c.fill();
    }
  } else if (kind === 'blood') {
    // 一撇朱砂：重头尖尾 + 溅点
    a = -0.6 + (h(seed, 2) - 0.5) * 1.4;
    P = [];
    for (j = 0; j <= 14; j++) {
      k = j / 14;
      r = S * (k - 0.5) * 0.92;
      x = a + Math.sin(k * 2.2) * 0.3;
      P.push([Math.cos(x) * r, Math.sin(x) * r, k]);
    }
    c.fillStyle = CINNABAR;
    c.globalAlpha = af * 0.82;
    trace(
      c,
      edges(P, function (t) {
        return S * 0.085 * Math.pow(1 - t, 0.8) * Math.min(1, 0.3 + t * 7) + 0.4;
      })
    );
    c.fill();
    for (j = 0; j < 4; j++) {
      x = a + (h(seed, 90 + j) - 0.5) * 0.9;
      y = S * 0.52 * (0.5 + 0.5 * h(seed, 80 + j));
      c.beginPath();
      c.arc(Math.cos(x) * y, Math.sin(x) * y, S * 0.012 * (1 + 2 * h(seed, 100 + j)), 0, TAU);
      c.fill();
    }
  } else {
    // sigil：残破烟熏八卦
    g = c.createRadialGradient(0, 0, 0, 0, 0, S * 0.55);
    g.addColorStop(0, rgba(SMOKE, 0.45));
    g.addColorStop(1, rgba(SMOKE, 0));
    c.fillStyle = g;
    c.globalAlpha = af;
    c.beginPath();
    c.arc(0, 0, S * 0.55, 0, TAU);
    c.fill();
    c.strokeStyle = INK;
    for (i = 0; i < 8; i++) {
      // 缺卦、断爻
      if (h(seed, 110 + i) < 0.22) continue;
      c.save();
      c.rotate((i / 8) * TAU + seed * 0.5);
      c.globalAlpha = af * (0.35 + 0.35 * h(seed, 120 + i));
      c.lineWidth = Math.max(1.5, S * 0.026);
      for (j = 0; j < 3; j++) {
        y = -S * (0.2 + j * 0.075);
        x = S * (0.1 - j * 0.012);
        c.beginPath();
        if (h(seed, 130 + i * 3 + j) < 0.45) {
          c.moveTo(-x, y);
          c.lineTo(-x * 0.25, y);
          c.moveTo(x * 0.25, y);
          c.lineTo(x, y);
        } else {
          c.moveTo(-x, y);
          c.lineTo(x, y);
        }
        c.stroke();
      }
      c.restore();
    }
    c.lineCap = 'butt';
    c.lineWidth = Math.max(1.5, S * 0.022);
    c.globalAlpha = af * 0.4; // 断续外环
    for (i = 0; i < 4; i++) {
      a = i * 1.7 + h(seed, 150 + i);
      c.beginPath();
      c.arc(0, 0, S * 0.44, a, a + 0.8 + h(seed, 160 + i));
      c.stroke();
    }
  }
  c.restore();
}

// 5 巨字：已平移到位，2 格半透明狂草砸下，再化墨散开
function glyph(c, ch, color, u) {
  var A = c.globalAlpha,
    sd = (ch.charCodeAt(0) % 97) / 97,
    i,
    a,
    r,
    s,
    e,
    f,
    d;
  u = clamp(u);
  e = 1 - Math.pow(1 - Math.min(1, u / 0.2), 3); // 砸下
  f = 1 - Math.pow(1 - Math.min(1, u / 0.6), 2); // 飞墨
  d = Math.max(0, (u - 0.4) / 0.6); // 化墨
  c.save();
  c.fillStyle = c.strokeStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '192px Zhen, STKaiti, KaiTi, serif';
  for (i = 0; i < 12; i++) {
    // 飞墨：尾朝圆心的小泪滴
    a = h(sd, i) * TAU;
    r = 96 * (0.35 + 1.15 * f) * (0.6 + 0.7 * h(sd, i + 20));
    s = (2 + 6 * h(sd, i + 40)) * (1 - 0.6 * u);
    c.globalAlpha = A * 0.6 * (1 - u * u) * Math.min(1, u * 8);
    c.save();
    c.translate(Math.cos(a) * r, Math.sin(a) * r);
    c.rotate(a);
    c.beginPath();
    c.moveTo(-s * 2.4, 0);
    c.quadraticCurveTo(0, -s, s, 0);
    c.quadraticCurveTo(0, s, -s * 2.4, 0);
    c.fill();
    c.restore();
  }
  c.scale((2.4 - 1.4 * e) * (1 + 0.12 * d), (2.4 - 1.4 * e) * (1 + 0.12 * d));
  c.globalAlpha = A * 0.5 * Math.min(1, u * 10) * (1 - d * d);
  c.fillText(ch, 0, 0);
  if (d > 0) {
    // 描边晕开
    c.lineJoin = 'round';
    c.lineWidth = 3 + 30 * d;
    c.globalAlpha = A * 0.14 * (1 - d);
    c.strokeText(ch, 0, 0);
  }
  c.restore();
}

// 飞白横批与朱印。与落点错开一格，精简模式只保留静态题字。
function inscription(c, text, seal, color, u, quiet) {
  const width = text.length * 56,
    left = -width / 2 - 18,
    right = width / 2 + 18;
  const press = quiet ? 0 : Math.max(0, 1 - u * 5) ** 3;
  c.save();
  c.rotate(quiet ? 0 : -0.065);
  c.scale(1 + press * 0.18, 1 + press * 0.32);
  c.globalAlpha *= quiet ? 0.9 : 1 - press * 0.55;
  if (quiet) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(left - 8, -34, width + 52, 68, 8);
    c.fill();
  } else {
    // 锋头与收笔处留出飞白，笔迹固定，逐帧只改变落印尺度。
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(left - 24, -28);
    c.lineTo(left - 5, -38);
    c.quadraticCurveTo(0, -48, right + 30, -32);
    c.lineTo(right + 6, -18);
    c.lineTo(right + 32, -12);
    c.lineTo(right + 12, 26);
    c.quadraticCurveTo(3, 43, left - 20, 30);
    c.lineTo(left - 6, 21);
    c.lineTo(left - 38, 17);
    c.lineTo(left - 15, 1);
    c.closePath();
    c.fill();
    brush(
      c,
      [
        { x: left - 43, y: 24 },
        { x: left - 4, y: 34 },
        { x: right + 40, y: 29 },
      ],
      7,
      color,
      false
    );
    brush(
      c,
      [
        { x: left - 20, y: -34 },
        { x: -10, y: -45 },
        { x: right + 20, y: -34 },
      ],
      5,
      color,
      false
    );
    for (let i = 0; i < 7; i++) {
      const sign = i % 2 ? -1 : 1;
      c.beginPath();
      c.arc(sign * (right + 19 + 26 * h(0.71, i)), -31 + 63 * h(0.43, i), 2 + 4 * h(0.14, i), 0, TAU);
      c.fill();
    }
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '57px Zhen, STKaiti, KaiTi, serif';
  c.fillStyle = '#fff4cf';
  for (let i = 0; i < text.length; i++) c.fillText(text[i], left + 28 + i * 56, quiet ? 1 : i % 2 ? 3 : 0);
  c.translate(right + 4, -4);
  c.rotate(quiet ? 0 : 0.12);
  const height = seal.length * 24 + 8;
  sealBase(c, 0, 0, 34, height + 4);
  c.font = '23px Zhen, STKaiti, KaiTi, serif';
  c.fillStyle = '#fff0c2';
  for (let i = 0; i < seal.length; i++) c.fillText(seal[i], 0, 24 * i - 12 * (seal.length - 1) + 1);
  c.restore();
}

export { brush, beam, sealBase, ring, slash, stamp, drawArt, particle, stain, glyph, inscription };
