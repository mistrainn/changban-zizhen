/* 案头宣纸沙盘 · 金石笔墨。棋盘底图只在开局与缩放时画一次，战时天气每帧极轻。
   纯 Canvas 2D 程序化绘制，零贴图；只用自带的定值随机序列，不触碰游戏随机数。 */
(function (C) {
  'use strict';
  const { COLS, ROWS } = C;
  const P = 96,
    W = COLS * P,
    H = ROWS * P,
    tau = Math.PI * 2,
    RW = 82;
  const INK = '#1d2824',
    MOON = '#f7f0d6',
    CINNABAR = '#b43322',
    AZURITE = '#1e5f74',
    GOLD = '#d49a38',
    GREEN = '#236b58',
    SILK = '#d5c297';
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
      road: '#ac7e50',
      stone: '#93653b',
      bank: 'rgba(82,48,22,.46)',
      bankWash: 'rgba(136,88,42,.22)',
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
      road: '#6d9190',
      stone: '#537576',
      bank: 'rgba(18,54,58,.44)',
      bankWash: 'rgba(36,88,88,.20)',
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
      road: '#8c928b',
      stone: '#666d68',
      bank: 'rgba(28,36,36,.48)',
      bankWash: 'rgba(48,56,56,.22)',
      water: ['rgba(30,40,40,.14)', 'rgba(244,246,238,.48)'],
    },
  ];
  function themeOf(g) {
    const f = (g && g.s && g.s.field) || '';
    return f.indexOf('八卦') >= 0 ? THEMES[1] : f.indexOf('虎牢') >= 0 ? THEMES[2] : THEMES[0];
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
    const cv = document.createElement('canvas');
    cv.width = c.canvas.width;
    cv.height = c.canvas.height;
    const x = cv.getContext('2d');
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
    x.strokeStyle = 'rgba(66,38,14,.16)';
    x.lineWidth = 38;
    trace(x, path, at);
    x.stroke();
    x.strokeStyle = T.road;
    x.lineWidth = 28;
    trace(x, path, at);
    x.stroke();
    joints(x, path, at, 48, 'rgba(58,32,12,.22)', 'rgba(255,240,206,.18)');
    for (let i = 0; i < 360; i++) {
      circle(
        x,
        rnd() * W,
        rnd() * H,
        0.7 + rnd() * 1.6,
        rnd() < 0.55 ? 'rgba(56,32,12,.20)' : 'rgba(255,242,208,.18)'
      );
    }
  }
  /* 八卦阵：青石板路，纵横板缝，干支暗刻。 */
  function patBagua(x, path, at, rnd, T) {
    joints(x, path, at, 24, 'rgba(12,40,44,.24)', 'rgba(226,242,234,.20)');
    x.strokeStyle = 'rgba(12,40,44,.16)';
    x.lineWidth = 1.1;
    for (let j = 1; j < path.length; j++) {
      const a = at(path[j - 1]),
        b = at(path[j]);
      x.beginPath();
      x.moveTo(a.x, a.y);
      x.lineTo(b.x, b.y);
      x.stroke();
    }
    const GZ = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥';
    x.font = '15px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let j = 1; j < path.length; j++) {
      const a = at(path[j - 1]),
        b = at(path[j]);
      const nx = -(b.y - a.y) / P,
        ny = (b.x - a.x) / P,
        s = j % 2 ? 26 : -26,
        cx = (a.x + b.x) / 2 + nx * s,
        cy = (a.y + b.y) / 2 + ny * s,
        ch = GZ[(j * 5) % 22];
      x.fillStyle = 'rgba(226,242,234,.22)';
      x.fillText(ch, cx + 1, cy + 1.1);
      x.fillStyle = 'rgba(10,36,40,.34)';
      x.fillText(ch, cx, cy);
    }
  }
  /* 虎牢关：粗粝青砖，错缝砌筑，颗粒斑驳。 */
  function patHulao(x, path, at, rnd, T) {
    joints(x, path, at, 16, 'rgba(18,24,24,.26)', 'rgba(242,244,234,.18)');
    x.strokeStyle = 'rgba(18,24,24,.20)';
    x.lineWidth = 1.1;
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
      let k = 0;
      for (let s = -40; s < 48; s += 16, k++)
        for (const o of k % 2 ? [21, -21] : [0, 42, -42]) {
          const px = mx + ux * s + nx * o,
            py = my + uy * s + ny * o;
          x.beginPath();
          x.moveTo(px - ux * 8, py - uy * 8);
          x.lineTo(px + ux * 8, py + uy * 8);
          x.stroke();
        }
    }
    x.lineCap = 'round';
    for (let i = 0; i < 500; i++) {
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
  /* 道路与宣纸同层：去掉割裂的亮白外发光，改为同色系岸坡柔晕 + 浅浮雕岸壁。 */
  function road(c, path, at, T, rnd) {
    c.save();
    c.strokeStyle = T.bankWash;
    c.lineWidth = RW + 15;
    trace(c, path, at);
    c.stroke();
    c.strokeStyle = T.bankWash;
    c.lineWidth = RW + 7;
    trace(c, path, at);
    c.stroke();
    c.strokeStyle = T.bank;
    c.lineWidth = RW + 2.5;
    trace(c, path, at);
    c.stroke();
    c.restore();
    const L = layer(c),
      x = L.x,
      R = layer(c),
      r = R.x;
    x.strokeStyle = T.road;
    x.lineWidth = RW;
    trace(x, path, at);
    x.stroke();
    x.globalCompositeOperation = 'source-atop';
    const lg = x.createLinearGradient(0, 0, W, H);
    lg.addColorStop(0, 'rgba(255,246,220,.14)');
    lg.addColorStop(1, 'rgba(18,14,10,.13)');
    x.fillStyle = lg;
    x.fillRect(0, 0, W, H);
    PAT[T.key](x, path, at, rnd, T);
    embankment(x, r, R.cv, path, at, T, rnd);
    x.globalCompositeOperation = 'source-over';
    c.drawImage(L.cv, 0, 0, W, H);
  }

  /* 印章：守、敌。 */
  function stamp(c, p, k, ink) {
    c.save();
    c.translate(p.x, p.y);
    const r = 34;
    rr(c, -r, -r + 3, 2 * r, 2 * r, 9, 'rgba(29,40,36,.28)');
    rr(c, -r, -r, 2 * r, 2 * r, 9, ink, MOON, 2.4);
    rr(c, -r + 5, -r + 5, 2 * r - 10, 2 * r - 10, 5, null, 'rgba(247,240,214,.5)', 1.3);
    for (const a of [-1, 1]) for (const b of [-1, 1]) circle(c, a * 25, b * 25, 2, GOLD);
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
  /* 手绘笔锋箭纹：月白起笔，渐入淡金，收笔出锋；无圆底无描边。 */
  function brushChevron(c, x, y, ang, s, alpha) {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    const gr = c.createLinearGradient(-s * 0.46, 0, s * 0.42, 0);
    gr.addColorStop(0, 'rgba(226,200,150,' + 0.14 * alpha + ')');
    gr.addColorStop(0.5, 'rgba(240,231,205,' + 0.52 * alpha + ')');
    gr.addColorStop(1, 'rgba(247,240,214,' + 0.78 * alpha + ')');
    c.fillStyle = gr;
    for (const k of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 0.42, 0);
      c.quadraticCurveTo(s * 0.03, k * s * 0.476, -s * 0.46, k * s * 0.72);
      c.quadraticCurveTo(-s * 0.149, k * s * 0.287, s * 0.16, 0);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  /* 据守段、方向、守、敌、终点。 */
  function marks(c, g, path, at) {
    const gs = g.guardStart;
    const held = Number.isFinite(gs);
    if (g.terms && g.terms.hold && held) {
      c.lineCap = 'butt';
      c.strokeStyle = 'rgba(35,107,88,.42)';
      c.lineWidth = 58;
      traceFrom(c, path, at, gs);
      c.stroke();
      c.strokeStyle = 'rgba(35,107,88,.30)';
      c.lineWidth = 50;
      traceFrom(c, path, at, gs);
      c.stroke();
      c.lineCap = 'round';
    }
    let last = -99;
    for (let j = 1; j < path.length - 1; j++) {
      const p = at(path[j]),
        n = at(path[j + 1]);
      const th = Math.atan2(n.y - p.y, n.x - p.x);
      const turn = path[j + 1] - path[j] !== path[j] - path[j - 1];
      if (j === gs) {
        stamp(c, p, '守', GREEN);
        continue;
      }
      if (g.s.landform?.[path[j]]) continue;
      let run = 1;
      while (j + run < path.length - 1 && path[j + run + 1] - path[j + run] === path[j + 1] - path[j]) run++;
      const key = turn || j === 1 || j === path.length - 2;
      const straight = !turn && run >= 4 && j % 4 === 1;
      if (!(key || straight) || j - last < 3) continue;
      last = j;
      const d = turn ? 18 : 27;
      brushChevron(c, p.x + Math.cos(th) * d, p.y + Math.sin(th) * d, th, turn ? 15 : 12, turn ? 1 : 0.82);
    }
    stamp(c, at(path[0]), '敌', CINNABAR);
    const e = at(path[path.length - 1]),
      sc = c.canvas.width / W;
    c.save();
    c.shadowColor = 'rgba(255,240,190,.85)';
    c.shadowBlur = 15 * sc;
    circle(c, e.x, e.y, 42, '#ffecb2', '#986335', 3);
    c.restore();
    circle(c, e.x, e.y, 34, null, 'rgba(212,154,56,.6)', 1.4);
  }

  /* 路貌底色：提高色相与明度对比，让浅滩、火油、急坡在手机小屏也能一眼识别，同时保持水墨质感。 */
  const wash = {
    shoal: ['rgba(26,96,104,.74)', 'rgba(64,146,144,.76)', 'rgba(130,196,188,.54)'],
    oil: ['rgba(42,24,18,.78)', 'rgba(74,38,24,.66)', 'rgba(148,74,32,.34)'],
    slope: ['rgba(96,70,40,.58)', 'rgba(156,118,68,.54)', 'rgba(222,190,132,.36)'],
  };
  function segmentWash(c, path, at, first, end, kind) {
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
    wash[kind].forEach((ink, i) => {
      c.lineWidth = [78, 66, 46][i];
      c.strokeStyle = ink;
      c.stroke();
    });
    c.restore();
  }
  function landformRipples(c, fog) {
    c.save();
    if (fog) {
      const mist = c.createRadialGradient(0, 0, 6, 0, 0, 46);
      mist.addColorStop(0, 'rgba(236,248,240,.42)');
      mist.addColorStop(1, 'rgba(236,248,240,0)');
      c.fillStyle = mist;
      c.fillRect(-48, -48, 96, 96);
    }
    // 水底鹅卵石
    for (const [x, y, r] of [
      [-20, 18, 5],
      [18, -19, 4.5],
      [22, 16, 3.5],
      [-18, -18, 3.8],
    ]) {
      circle(c, x, y, r, 'rgba(18,58,64,.42)', 'rgba(216,240,234,.35)', 1);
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
      c.strokeStyle = 'rgba(16,58,64,.62)';
      c.lineWidth = 4.4;
      c.stroke();
      c.strokeStyle = 'rgba(236,250,242,.92)';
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
      rr(c, sx, -28, 12, 56, 2.5, '#4b4c46', '#1f2422', 2);
      c.fillStyle = '#c9c4b0';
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
    c.strokeStyle = '#e8c47a';
    c.lineWidth = 2.2;
    c.stroke();
    // 虎牢关加双侧朱砂战旗
    if (fort) {
      for (const side of [-1, 1]) {
        c.strokeStyle = '#ebd08a';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(side * 33, -22);
        c.lineTo(side * 33, -40);
        c.stroke();
        c.fillStyle = '#b83222';
        c.beginPath();
        c.moveTo(side * 33, -40);
        c.lineTo(side * 45, -34);
        c.lineTo(side * 33, -28);
        c.closePath();
        c.fill();
      }
    }
    // 醒目关匾
    rr(c, -23, 5, 46, 23, 4, fort ? '#a32a1c' : '#7e3e24', '#f6dc99', 2.2);
    c.fillStyle = '#fff4d2';
    c.font = 'bold 16px ' + FONT;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(fort ? '雄关' : '隘口', 0, 17.5);
    c.restore();
  }
  // 急坡栈道：高对比浅原木横板 + 顺行淡金双箭，一眼辨识提速段。
  function trestle(c, angle) {
    c.save();
    c.rotate(angle);
    c.lineCap = 'round';
    // 两侧纵梁
    for (const y of [-28, 28]) {
      c.strokeStyle = '#3d2817';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(-42, y);
      c.lineTo(42, y);
      c.stroke();
      c.strokeStyle = '#b9854a';
      c.lineWidth = 2.5;
      c.stroke();
    }
    // 亮原木横板
    for (let x = -33; x <= 33; x += 16.5) {
      rr(c, x - 5.5, -30, 11, 60, 2, '#dfc087', '#4a311a', 1.8);
      c.fillStyle = 'rgba(255,248,224,.45)';
      c.fillRect(x - 3.5, -27, 2.2, 54);
    }
    // 顺行加速双箭纹
    for (const ox of [-10, 12]) {
      c.beginPath();
      c.moveTo(ox - 9, -14);
      c.lineTo(ox + 7, 0);
      c.lineTo(ox - 9, 14);
      c.strokeStyle = '#5a2a10';
      c.lineWidth = 6;
      c.stroke();
      c.strokeStyle = '#fff1b8';
      c.lineWidth = 2.8;
      c.stroke();
    }
    c.restore();
  }
  // 火油粮草：黑亮油渍 + 金黄草捆（朱绳）+ 醒目火舌，在官渡土路上清晰跳出。
  function hay(c) {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // 黑亮焦油面与琥珀反光
    c.beginPath();
    c.ellipse(0, 4, 34, 24, -0.15, 0, tau);
    c.fillStyle = 'rgba(24,16,14,.74)';
    c.fill();
    c.strokeStyle = 'rgba(218,128,48,.52)';
    c.lineWidth = 2;
    c.stroke();
    c.beginPath();
    c.ellipse(-10, -3, 13, 6, -0.25, 0, tau);
    c.fillStyle = 'rgba(232,164,78,.28)';
    c.fill();
    // 亮金草捆 + 朱绳束腰
    rr(c, -26, 2, 52, 20, 8, '#e5b858', '#5c3614', 2);
    c.strokeStyle = '#9a6420';
    c.lineWidth = 1.5;
    for (const y of [7, 12, 17]) {
      c.beginPath();
      c.moveTo(-22, y);
      c.lineTo(22, y);
      c.stroke();
    }
    c.strokeStyle = '#b83222';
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
    c.fillStyle = '#cf4122';
    c.fill();
    c.strokeStyle = '#5a1a10';
    c.lineWidth = 1.8;
    c.stroke();
    c.beginPath();
    c.moveTo(-7, -3);
    c.quadraticCurveTo(0, -22, 8, -3);
    c.closePath();
    c.fillStyle = '#ffe28a';
    c.fill();
    c.restore();
  }
  function landforms(c, g, path, at, T) {
    const forms = g.s.landform;
    if (!forms) return;
    for (let j = 1; j < path.length - 1; j++) {
      const kind = forms[path[j]];
      if (!kind) continue;
      if (wash[kind] && forms[path[j - 1]] !== kind) {
        let end = j + 1;
        while (forms[path[end]] === kind) end++;
        segmentWash(c, path, at, j, end, kind);
      }
      const p = at(path[j]),
        next = at(path[j + 1]);
      c.save();
      c.translate(p.x, p.y);
      if (kind === 'shoal') landformRipples(c, T.key === 'bagua');
      if (kind === 'gate') gateway(c, T.key === 'hulao');
      if (kind === 'slope') trestle(c, Math.atan2(next.y - p.y, next.x - p.x));
      if (kind === 'oil') hay(c);
      c.restore();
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
  C.boardArt = function (c, g) {
    const path = g.s.path,
      at = (i) => {
        const q = C.point(i);
        return { x: q.x * P, y: q.y * P };
      };
    const T = themeOf(g),
      rnd = rng(((g.s.seed | 0) * 7919 + 13) ^ (T.key.length * 977));
    c.clearRect(0, 0, W, H);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    paperBase(c, T, rnd);
    paperDress(c, T, rnd);
    landscape(c, T, rnd);
    ruling(c, T);
    road(c, path, at, T, rnd);
    landforms(c, g, path, at, T);
    paperUnify(c, T, rnd);
    marks(c, g, path, at);
    still(c, T, rnd);
  };

  /* 战时天气：每帧寥寥数笔，位置只由时间推出；低特效模式直接跳过。 */
  C.drawWeather = function (c, g, t, reduced) {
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
        circle(c, x, y, 1.6, 'rgba(179,51,34,' + a.toFixed(3) + ')');
      }
    }
    c.restore();
  };
})(window.Changban);
