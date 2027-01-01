/* 敌军兵棋、敌将木匾、敌将预警与劈裂残骸。静态贴图优先，程序化 Canvas 2D 负责动态状态和回退。 */
import { atRisk } from './camps.js';
import * as ink from './ink.js';
import { preloadArt } from './art.js';
import { bosses, foes, eliteTraits, attackSlowCount } from './units.js';
import { col, pathAt, point, COLS, ROWS } from './field.js';

const P = 96,
  tau = Math.PI * 2;
// 统一色板：松烟墨 熟宣 古绢 朱砂 石青 藤黄泥金 花青 绛紫 月白
const INK = '#1d2824',
  XUAN = '#e8dbb8',
  SILK = '#d5c297',
  ZHU = '#b43322',
  QING = '#1e5f74',
  JIN = '#d49a38',
  HUA = '#236b58',
  YUE = '#f7f0d6',
  IRON = '#2c2b2a',
  OCHRE = '#8c3a26',
  JADE = '#1f6f68',
  DRED = '#5a1711',
  FROST = '#9fd0da',
  BURNT = '#151b19';
const FONT = "Zhen, 'STKaiti', 'KaiTi', serif";
const STILL = { t: 0, reduced: true, damaged: null, game: null };
const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const xy = (q) => ({ x: q.x * P, y: q.y * P });

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return '#' + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
}
function rgba(hex, a) {
  const p = parseInt(hex.slice(1), 16);
  return 'rgba(' + (p >> 16) + ',' + ((p >> 8) & 255) + ',' + (p & 255) + ',' + a + ')';
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
}
function txt(c, str, x, y, size, color, edge, edgeW) {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = size + 'px ' + FONT;
  if (edge) {
    c.lineJoin = 'round';
    c.lineWidth = edgeW || size * 0.13;
    c.strokeStyle = edge;
    c.strokeText(str, x, y);
  }
  c.fillStyle = color;
  c.fillText(str, x, y);
}

/* ---------- 兵棋轮廓 ---------- */
function arrowShape(c, r) {
  c.beginPath();
  c.moveTo(r * 1.25, 0);
  c.lineTo(r * 0.05, r * 0.88);
  c.lineTo(-r * 0.92, r * 0.3);
  c.lineTo(-r * 0.7, 0);
  c.lineTo(-r * 0.92, -r * 0.3);
  c.lineTo(r * 0.05, -r * 0.88);
  c.closePath();
}
function hexShape(c, r) {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * tau) / 6;
    if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
}
function pouchShape(c, r) {
  const rb = r * 0.88,
    cy = 3,
    hw = 6,
    a = Math.asin(hw / rb);
  c.beginPath();
  c.arc(0, cy, rb, -Math.PI / 2 + a, Math.PI * 1.5 - a);
  c.lineTo(-hw - 2.5, -r + 1);
  c.lineTo(hw + 2.5, -r + 1);
  c.closePath();
}
// 帅旗木匾：两端翘燕尾，中段内凹成燕尾缺口。
function plaqueShape(c, w, h) {
  c.beginPath();
  c.moveTo(0, -h + 5);
  c.lineTo(w - 15, -h + 5);
  c.quadraticCurveTo(w - 5, -h + 5, w + 3, -h - 5);
  c.quadraticCurveTo(w - 9, -h * 0.4, w - 8, 0);
  c.quadraticCurveTo(w - 9, h * 0.4, w + 1, h + 1);
  c.quadraticCurveTo(w - 4, h - 5, w - 15, h - 5);
  c.lineTo(0, h - 5);
  c.lineTo(-w + 15, h - 5);
  c.quadraticCurveTo(-w + 4, h - 5, -w - 1, h + 1);
  c.quadraticCurveTo(-w + 9, h * 0.4, -w + 8, 0);
  c.quadraticCurveTo(-w + 9, -h * 0.4, -w - 3, -h - 5);
  c.quadraticCurveTo(-w + 5, -h + 5, -w + 15, -h + 5);
  c.closePath();
}
// 木兵棋：下层墨色侧壁表现厚度，上层为棋面与厚边。
function token(c, shape, face, edge, ew, thick, rot) {
  c.save();
  c.translate(0, thick);
  if (rot) c.rotate(rot);
  shape(c);
  c.fillStyle = INK;
  c.fill();
  c.restore();
  c.save();
  if (rot) c.rotate(rot);
  shape(c);
  c.fillStyle = face;
  c.fill();
  c.lineJoin = 'round';
  c.lineWidth = ew;
  c.strokeStyle = edge;
  c.stroke();
  c.restore();
}

/* 敌军不再是圆片：同一格里是三名错落的墨卒，靠姿态和兵器表现行军。 */
function inkFootman(c, x, y, s, face, spear) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = INK;
  c.beginPath();
  c.arc(0, -11, 4.2, 0, tau);
  c.fill();
  c.beginPath();
  c.moveTo(-7, 12);
  c.quadraticCurveTo(-8, -4, -3, -7);
  c.quadraticCurveTo(0, -9, 4, -6);
  c.quadraticCurveTo(8, -2, 7, 12);
  c.lineTo(3, 14);
  c.lineTo(0, 6);
  c.lineTo(-3, 14);
  c.closePath();
  c.fill();
  c.fillStyle = face;
  c.globalAlpha = 0.86;
  c.beginPath();
  c.moveTo(-5, 1);
  c.quadraticCurveTo(0, -4, 5, 1);
  c.lineTo(3, 9);
  c.lineTo(-4, 9);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;
  c.strokeStyle = INK;
  c.lineWidth = 2.3;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-2, 10);
  c.lineTo(-4, 17);
  c.moveTo(2, 10);
  c.lineTo(5, 17);
  c.stroke();
  if (spear) {
    c.lineWidth = 1.55;
    c.beginPath();
    c.moveTo(7, 11);
    c.lineTo(11, -22);
    c.stroke();
    c.beginPath();
    c.moveTo(11, -22);
    c.lineTo(7.5, -16);
    c.lineTo(14.5, -17);
    c.closePath();
    c.fillStyle = rgba(JIN, 0.85);
    c.fill();
  }
  c.restore();
}
function inkFootmen(c, r, face) {
  inkFootman(c, -r * 0.47, 2, 0.68, face, false);
  inkFootman(c, r * 0.08, -3, 0.84, face, true);
  inkFootman(c, r * 0.48, 4, 0.62, face, false);
}
function inkRider(c, r, face) {
  c.save();
  c.fillStyle = INK;
  c.beginPath();
  c.moveTo(-r * 0.88, 5);
  c.quadraticCurveTo(-r * 0.4, -r * 0.48, r * 0.35, -r * 0.16);
  c.quadraticCurveTo(r * 0.88, -r * 0.01, r * 0.9, r * 0.39);
  c.lineTo(r * 0.45, r * 0.53);
  c.lineTo(r * 0.12, r * 0.26);
  c.lineTo(-r * 0.38, r * 0.54);
  c.lineTo(-r * 0.88, r * 0.38);
  c.closePath();
  c.fill();
  c.fillStyle = face;
  c.globalAlpha = 0.82;
  c.beginPath();
  c.moveTo(-r * 0.5, -r * 0.06);
  c.quadraticCurveTo(-r * 0.05, -r * 0.42, r * 0.42, -r * 0.12);
  c.lineTo(r * 0.16, r * 0.27);
  c.lineTo(-r * 0.39, r * 0.28);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;
  c.beginPath();
  c.arc(r * 0.48, -r * 0.18, r * 0.18, 0, tau);
  c.fillStyle = INK;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.lineCap = 'round';
  for (const x of [-r * 0.48, r * 0.25]) {
    c.beginPath();
    c.moveTo(x, r * 0.22);
    c.lineTo(x - r * 0.12, r * 0.69);
    c.stroke();
  }
  c.restore();
}
function inkShieldman(c, r, face, armor) {
  c.save();
  c.scale(-1, 1);
  // 身后只留两条腿和头盔，前景由盾面承担识别，不再是一个六角圆片。
  c.fillStyle = INK;
  c.beginPath();
  c.arc(r * 0.17, -12, 4.7, 0, tau);
  c.fill();
  c.beginPath();
  c.moveTo(-1, -7);
  c.quadraticCurveTo(7, -2, 8, 12);
  c.lineTo(4, 14);
  c.lineTo(1, 7);
  c.lineTo(-2, 15);
  c.lineTo(-7, 13);
  c.closePath();
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 2.3;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(2, 10);
  c.lineTo(0, 18);
  c.moveTo(7, 10);
  c.lineTo(10, 17);
  c.stroke();
  // 盾是略偏向行进方向的方盾，留一块月白边和一枚青铜铆钉。
  c.save();
  c.translate(-r * 0.46, -1);
  c.rotate(-0.06);
  c.beginPath();
  c.moveTo(-r * 0.46, -r * 0.72);
  c.quadraticCurveTo(-r * 0.08, -r * 0.9, r * 0.3, -r * 0.65);
  c.lineTo(r * 0.28, r * 0.48);
  c.quadraticCurveTo(0, r * 0.8, -r * 0.28, r * 0.48);
  c.closePath();
  c.fillStyle = INK;
  c.fill();
  c.save();
  c.scale(0.88, 0.9);
  c.translate(r * 0.02, r * 0.01);
  c.fillStyle = face;
  c.fill();
  c.strokeStyle = armor ? JIN : rgba(SILK, 0.7);
  c.lineWidth = 2.2;
  c.stroke();
  c.restore();
  c.fillStyle = rgba(YUE, 0.48);
  c.fillRect(-1.1, -r * 0.62, 2.2, r * 1.08);
  c.fillStyle = JIN;
  c.beginPath();
  c.arc(0, -r * 0.08, 2.2, 0, tau);
  c.fill();
  c.restore();
  c.restore();
}
function inkMedic(c, r, face) {
  c.save();
  c.fillStyle = INK;
  c.beginPath();
  c.arc(0, -10, 4.5, 0, tau);
  c.fill();
  c.beginPath();
  c.moveTo(-8, 12);
  c.quadraticCurveTo(-7, -4, 0, -7);
  c.quadraticCurveTo(8, -4, 8, 12);
  c.closePath();
  c.fill();
  c.fillStyle = face;
  c.globalAlpha = 0.82;
  c.beginPath();
  c.moveTo(-5, -1);
  c.lineTo(5, -1);
  c.lineTo(4, 8);
  c.lineTo(-4, 8);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;
  c.strokeStyle = JIN;
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(11, -2);
  c.lineTo(11, 16);
  c.stroke();
  c.fillStyle = rgba(JIN, 0.85);
  c.beginPath();
  c.arc(11, -4, 4, 0, tau);
  c.fill();
  c.restore();
}
// 徽图随兵身转向。字牌最后叠在徽图下沿，保持正读，受击和霜封都不遮名字。
function bossEmblem(c, q) {
  c.save();
  if (q.left) c.scale(-1, 1);
  c.globalAlpha *= 1 - q.flash * 0.32;
  const wolf = q.info.skill === 'sima';
  const size = q.info.skill === 'qin' || q.info.skill === 'howl' ? 86 : 78;
  const drawn = wolf ? ink.stamp(c, q.k, 0, -10, 104, null, 1, 0, 47) : ink.drawArt(c, q.k, 0, -11, size);
  if (!drawn) ink.drawArt(c, 'flag', 0, -8, 106, 1, -0.08);
  c.restore();
}

function bossName(c, q) {
  const long = q.k.length === 3;
  const width = long ? 117 : 104;
  const y = 26;
  if (!ink.stamp(c, 'plaque', 0, y, width, null, 1, 0, 112)) {
    c.save();
    c.translate(0, y);
    plaqueShape(c, width * 0.43, 22);
    c.fillStyle = DRED;
    c.fill();
    c.strokeStyle = JIN;
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }
  txt(c, q.k, 0, y, long ? 24 : 28, YUE, INK, 3);
}

/* ---------- 单枚兵棋 ---------- */
const troops = {
  卒: { art: 'foot', scale: 2.65, draw: inkFootmen },
  疾: { art: 'rider', scale: 2.9, draw: inkRider },
  盾: { art: 'shield', scale: 2.65, draw: inkShieldman },
  医: { art: 'medic', scale: 2.6, draw: inkMedic },
};

function piece(c, q, mob) {
  const { r, k, kind } = q;
  if (q.boss) {
    bossEmblem(c, q);
    if (mob) dress(c, mob, q);
    bossName(c, q);
    return;
  }
  const face = q.flash > 0 ? mix(q.face, YUE, 0.55 * q.flash) : q.face;
  const troop = troops[kind];
  c.save();
  if (q.left) c.scale(-1, 1);
  if (q.elite) {
    const scale = eliteTraits[kind].scale;
    c.scale(scale, scale);
  }
  const drawn = ink.drawArt(c, troop.art, 0, 0, r * troop.scale, 1 - q.flash * 0.25);
  if (!drawn) troop.draw(c, r, face, q.shield > 0.5);
  c.restore();
  if (q.elite) {
    // 小竖旗和金红甲饰是精英的无字识别点，保持正向，不随行军方向翻转。
    c.save();
    c.translate(-r * 1.18, -r * 0.38);
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -r * 0.7);
    c.stroke();
    c.fillStyle = q.kind === '盾' ? ZHU : JIN;
    c.beginPath();
    c.moveTo(1, -r * 0.68);
    c.lineTo(r * 0.46, -r * 0.51);
    c.lineTo(1, -r * 0.31);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
  // 仅翻转兵身，兵种字和头顶状态始终正读。
  if (kind === '盾') txt(c, k, 0, r * 0.24, 20, SILK, INK, 2.4);
  if (kind === '医') txt(c, k, 0, r * 0.42, 20, YUE, INK, 2.4);
  if (kind === '卒') txt(c, k, 0, r * 0.52, 18, YUE, INK, 2.2);
  if (mob) dress(c, mob, q);
}

/* ---------- 状态：霜纱、火星、裂痕、索、印 ---------- */
function veil(c, r, id, strong, rx) {
  rx = rx || r;
  c.save();
  if (
    ink.stamp(c, 'frost', 0, -2, Math.max(rx, r) * 2.7, QING, strong ? 0.78 : 0.62, (hash(id) - 0.5) * 0.18)
  ) {
    c.restore();
    return;
  }
  c.rotate((hash(id) - 0.5) * 0.5);
  const n = 7;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * tau,
      d = 1 + hash(id * 1.7 + i) * 0.12,
      x = Math.cos(a) * (rx + 3) * d,
      y = Math.sin(a) * (r + 3) * d * 0.94 - 2;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.closePath();
  c.fillStyle = rgba(FROST, strong ? 0.34 : 0.24);
  c.fill();
  c.strokeStyle = rgba(YUE, 0.5);
  c.lineWidth = 1;
  c.stroke();
  c.beginPath();
  c.moveTo(-rx * 0.7, -r * 0.3);
  c.quadraticCurveTo(-rx * 0.1, 0, rx * 0.75, -r * 0.45);
  c.moveTo(-rx * 0.6, r * 0.4);
  c.quadraticCurveTo(0, r * 0.65, rx * 0.7, r * 0.25);
  c.strokeStyle = rgba(QING, 0.45);
  c.lineWidth = 1;
  c.stroke();
  c.restore();
}
function sparks(c, r, id, t, still, trueFire, rx) {
  rx = rx || r;
  const n = still ? 4 : 6;
  for (let i = 0; i < n; i++) {
    const ph = still ? hash(id + i) * 0.6 : (t * (1.1 + hash(id + i) * 0.9) + hash(id * 3 + i)) % 1;
    const x = (hash(id * 7 + i) - 0.5) * 2 * rx * (1 - ph * 0.45),
      y = -r * 0.25 - ph * (r + 10);
    const sz = 1.2 + hash(id * 11 + i) * 1.3;
    c.fillStyle = rgba(ph < 0.45 ? (trueFire ? YUE : JIN) : ZHU, (1 - ph) * 0.95);
    c.fillRect(x - sz, y - sz, sz * 2, sz * 2);
  }
}
function cracks(c, r, id, rx) {
  rx = rx || r;
  const dir = id % 2 ? 1 : -1,
    n = 5;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let j = 0; j < 3; j++) {
    const off = (j - 1) * r * 0.52;
    c.beginPath();
    for (let s = 0; s <= n; s++) {
      const p = s / n,
        x = dir * (-rx * 0.85 + p * rx * 1.7),
        y = -r * 0.8 + p * r * 1.6 + off + (s === 0 || s === n ? 0 : (hash(id + j * 5 + s) - 0.5) * r * 0.34);
      if (s) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.strokeStyle = INK;
    c.lineWidth = j === 1 ? 3 : 2.2;
    c.stroke();
    c.strokeStyle = rgba(JIN, 0.7);
    c.lineWidth = 0.9;
    c.stroke();
  }
  c.restore();
}
function cord(c, r, rx) {
  rx = rx || r;
  c.save();
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-rx - 3, r * 0.3);
  c.quadraticCurveTo(0, r * 0.85, rx + 3, r * 0.25);
  c.strokeStyle = INK;
  c.lineWidth = 4.6;
  c.stroke();
  c.strokeStyle = SILK;
  c.lineWidth = 2.4;
  c.stroke();
  c.beginPath();
  c.arc(rx * 0.5 + 2, r * 0.48, 3.2, 0, tau);
  c.fillStyle = SILK;
  c.fill();
  c.lineWidth = 1.2;
  c.strokeStyle = INK;
  c.stroke();
  c.restore();
}
function haste(c, back, r, hd) {
  const fx = Math.cos(hd),
    fy = Math.sin(hd),
    px = -fy,
    py = fx;
  c.lineCap = 'round';
  c.strokeStyle = rgba(INK, 0.55);
  c.lineWidth = 2;
  c.beginPath();
  for (const s of [-1, 1]) {
    const bx = -fx * (back + 5) + px * s * r * 0.5,
      by = -fy * (back + 5) + py * s * r * 0.5;
    c.moveTo(bx, by);
    c.lineTo(bx - fx * 9, by - fy * 9);
  }
  c.stroke();
}
function dress(c, m, q) {
  const { r, id, t, still } = q,
    back = q.boss ? q.wide / 2 : r,
    rx = q.boss ? q.wide * 0.5 : r;
  if (m.armorBreak > 0) cracks(c, r, id, rx);
  if (q.boss && q.info.windShield && m.prep > 0 && m.skillShield > 0) {
    const remaining = clamp(m.skillShield / (m.max * q.info.windShield), 0, 1);
    c.save();
    c.globalAlpha = still ? 0.85 : 0.8 + 0.14 * Math.sin(t * 7 + id);
    c.strokeStyle = '#392544';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, -4, rx + 13, 0, tau);
    c.stroke();
    c.strokeStyle = '#c09bf3';
    c.lineWidth = 4.5;
    c.beginPath();
    c.arc(0, -4, rx + 13, -Math.PI / 2, tau * remaining - Math.PI / 2);
    c.stroke();
    c.restore();
  }
  if (m.statue) {
    c.save();
    c.beginPath();
    c.moveTo(0, -r * 1.27);
    c.lineTo(rx * 1.13, -r * 0.65);
    c.lineTo(rx, r * 0.76);
    c.lineTo(-rx * 0.92, r * 0.84);
    c.lineTo(-rx * 1.12, -r * 0.58);
    c.closePath();
    c.fillStyle = '#79d5ec75';
    c.fill();
    c.strokeStyle = '#d5ffff';
    c.lineWidth = 3.5;
    c.stroke();
    ink.stamp(c, 'frost', 0, -r * 0.1, rx * 2.45, '#e7feff', 0.95);
    c.restore();
  } else if (attackSlowCount(m) || m.dread || m.chill || m.freeze)
    veil(c, r, id, !!(m.dread || m.freeze), rx);
  if (m.fracture) ink.stamp(c, 'crack', 0, 0, rx * 2.1, '#ffbd45', 0.96);
  if (m.burn > 0 || m.fireLeft > 0 || m.flame)
    sparks(c, r, id, t, still, !!(m.flame && m.flame.trueFire), rx);
  if (m.snare > 0) cord(c, r, rx);
  if (m.aura === 'ward') {
    c.beginPath();
    c.arc(0, 0, r + 7, Math.PI * 0.2, Math.PI * 0.8);
    c.lineCap = 'round';
    c.strokeStyle = JIN;
    c.lineWidth = 2.4;
    c.stroke();
  } else if (m.aura === 'haste') haste(c, back, r, q.hd);
  if (m.mark) {
    const mx = r * 0.74,
      my = r * 0.74;
    c.beginPath();
    c.moveTo(mx, my - 5);
    c.lineTo(mx + 4.5, my);
    c.lineTo(mx, my + 5);
    c.lineTo(mx - 4.5, my);
    c.closePath();
    c.fillStyle = JIN;
    c.fill();
    c.lineWidth = 1.2;
    c.strokeStyle = INK;
    c.stroke();
  }
  if (m.wounds)
    for (let j = 0; j < m.wounds; j++) {
      const a = tau * (0.06 + j * 0.08);
      c.beginPath();
      c.arc(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4), 3.8, 0, tau);
      c.fillStyle = HUA;
      c.fill();
      c.lineWidth = 1.1;
      c.strokeStyle = JIN;
      c.stroke();
    }
}
function seal(c, ch, x, y, size, rot) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  ink.sealBase(c, 0, 0, size);
  txt(c, ch, 0, 0.5, size * 0.68, YUE);
  c.restore();
}
// 血条与盾留在原位，不随兵棋颠簸；头顶至多一方小朱印。
function plate(c, m, q, top) {
  const { wide, id } = q,
    boss = q.boss;
  if (m.hp < m.max || m.shield > 0 || boss || m.maxPoise > 0) {
    rr(c, -wide / 2 - 1.5, top - 1.5, wide + 3, 10, 3);
    c.fillStyle = INK;
    c.fill();
    rr(c, -wide / 2, top, wide, 7, 2);
    c.fillStyle = rgba(XUAN, 0.16);
    c.fill();
    const hw = wide * clamp(m.hp / m.max, 0, 1);
    if (hw > 0) {
      rr(c, -wide / 2, top, Math.max(2, hw), 7, 2);
      c.fillStyle = boss ? JIN : ZHU;
      c.fill();
    }
    if (m.shield > 0) {
      const sw = wide * clamp(m.shield / m.max, 0, 1);
      rr(c, -wide / 2, top, Math.max(2, sw), 3.4, 1.6);
      c.fillStyle = YUE;
      c.fill();
    }
    if (m.maxPoise > 0) {
      rr(c, -wide / 2, top + 8.5, wide, 3.5, 1.2);
      c.fillStyle = rgba(INK, 0.72);
      c.fill();
      rr(c, -wide / 2, top + 8.5, Math.max(1.5, wide * clamp(m.poise / m.maxPoise, 0, 1)), 3.5, 1.2);
      c.fillStyle = m.breakLeft > 0 ? ZHU : JIN;
      c.fill();
    }
  }
  const ch =
    m.stun > 0
      ? '晕'
      : m.chaos
        ? '乱'
        : m.dread
          ? '寒'
          : m.exposed
            ? '伏'
            : m.flame
              ? '燃'
              : m.armorBreak > 0
                ? '破'
                : '';
  const status =
    q.boss && m.prep && m.skillShield
      ? '盾'
      : m.breakLeft > 0
        ? '破势'
        : m.statue
          ? '冻'
          : m.fracture
            ? '裂'
            : ch || (m.bounty ? '赏' : m.teaMist ? '茗' : m.freeze ? '霜' : '');
  if (status) seal(c, status, boss ? -wide / 2 : 0, top + (boss ? 19 : -13), 20, (hash(id) - 0.5) * 0.3);
}

/* ---------- 墨气 ---------- */
// 蓄力：暗红墨气随读条向匾身收缩，越收越浓。
function inkAura(c, q, part) {
  const n = 14,
    w = q.wide / 2,
    r = q.r;
  for (let i = 0; i < n; i++) {
    const wob = q.still ? 0 : Math.sin(q.t * 3 + i * 1.7) * 0.12,
      a = (i / n) * tau + q.id;
    const grow = (1 - part) * 30 + 4,
      sz = (5 + hash(q.id + i) * 6) * (1.25 - part * 0.6);
    c.beginPath();
    c.arc(Math.cos(a + wob) * (w + grow * 0.8), Math.sin(a + wob) * (r + grow * 0.8), sz, 0, tau);
    c.fillStyle = rgba(i % 3 ? DRED : ZHU, 0.14 + 0.3 * part);
    c.fill();
  }
}
function rageWisps(c, q) {
  const w = q.wide / 2 - 16,
    y = -q.r + 6;
  for (let i = 0; i < 5; i++) {
    const x = -w + (i * (2 * w)) / 4,
      hgt = 8 + (q.still ? 2 : 3 + 3 * Math.sin(q.t * 8 + i * 1.3)) + hash(q.id + i) * 4;
    const tip = x + (q.still ? 0 : Math.sin(q.t * 6 + i) * 3);
    c.beginPath();
    c.moveTo(x - 5, y);
    c.quadraticCurveTo(x - 2, y - hgt * 0.6, tip, y - hgt);
    c.quadraticCurveTo(x + 3, y - hgt * 0.5, x + 5, y);
    c.closePath();
    c.fillStyle = rgba(i % 2 ? ZHU : DRED, 0.55);
    c.fill();
  }
}
// 疾兵蹄尘：淡墨小团，随行军距离向后飘散。
function dust(c, m, r, hd, id) {
  const fx = Math.cos(hd),
    fy = Math.sin(hd),
    px = -fy,
    py = fx;
  for (let i = 0; i < 4; i++) {
    const ph = (m.d * 2.4 + i * 0.25 + hash(id) * 0.3) % 1;
    const back = r * 1.05 + ph * r * 1.3,
      side = (hash(id + i * 3.1) - 0.5) * r * 0.9,
      sz = 3 + ph * 5;
    c.beginPath();
    c.arc(-fx * back + px * side, -fy * back + py * side + r * 0.35, sz, 0, tau);
    c.fillStyle = rgba(INK, 0.26 * (1 - ph));
    c.fill();
  }
}

function heading(scene, m) {
  const p = scene && scene.game && scene.game.s && scene.game.s.path;
  if (!p || !pathAt) return 0;
  const a = pathAt(p, m.d - 0.04),
    b = pathAt(p, m.d + 0.04);
  return Math.atan2(b.y - a.y, b.x - a.x);
}
// 竖路保持上一次横向朝向。入口就是竖路时，面向第一个弯道的出口。
// 只依赖路径和行程，读档、击退及残影无需额外记录朝向。
function facesLeft(path, distance, step = 1) {
  if (!path?.length || !Number.isFinite(distance)) return false;
  // 虎贲卫从王城逆行，竖路应沿用它自己刚经过的弯道。
  const start = step > 0 ? Math.floor(distance) : Math.ceil(distance);
  const end = clamp(start + step, 0, path.length - 1);
  const x = col(path[end]);
  for (let i = end - step; i >= 0 && i < path.length; i -= step) {
    if (col(path[i]) !== x) return col(path[i]) > x;
  }
  for (let i = end + step; i >= 0 && i < path.length; i += step) {
    if (col(path[i]) !== x) return col(path[i]) < x;
  }
  return step < 0;
}
const FACE = {};
function faceOf(k) {
  if (FACE[k]) return FACE[k];
  const col = (foes[k] || foes.卒).color;
  return (FACE[k] =
    k === '盾'
      ? IRON
      : k === '医'
        ? mix(col, SILK, 0.2)
        : k === '将'
          ? mix(col, INK, 0.16)
          : k === '卒'
            ? mix(col, OCHRE, 0.35)
            : col);
}
function setup(m, scene) {
  const boss = m.k === '将',
    info = boss ? bosses[m.boss] : null;
  if (boss && !info) return null;
  const kind = foes[m.k] ? m.k : '卒',
    k = boss ? info.name : m.k;
  // 敌军在手机棋盘上必须先被看见，再看清兵种，整体放大约两成。
  const r = boss ? 34 : kind === '盾' ? 33 : 29,
    wide = boss ? (k.length === 3 ? 86 : 76) : r * 2;
  return {
    kind,
    boss,
    info,
    k,
    r,
    wide,
    id: m.id || 0,
    t: scene.t || 0,
    still: !!scene.reduced,
    face: faceOf(kind),
    elite: !!m.elite,
    hd: heading(scene, m),
    left: facesLeft(scene.game?.s.path, m.d),
    flash: 0,
    shield: m.shield > 0 ? clamp(m.shield / m.max, 0, 1) : 0,
    poise: m.maxPoise > 0 ? clamp(m.poise / m.maxPoise, 0, 1) : 0,
    broken: m.breakLeft > 0,
  };
}

// 图鉴不走战斗循环。等本将的徽图和字牌就绪，补绘一次即可。
function bossPortrait(canvas, boss) {
  const q = setup({ k: '将', boss }, STILL);
  if (!q) return;
  const paint = () => {
    const c = canvas.getContext('2d');
    const scale = Math.min(canvas.width / 122, canvas.height / 104);
    c.save();
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.translate(canvas.width / 2, canvas.height / 2 + scale * 2);
    c.scale(scale, scale);
    piece(c, q);
    c.restore();
  };
  paint();
  Promise.all([preloadArt([q.k, 'plaque', 'flag']), canvas.ownerDocument?.fonts?.ready]).then(() => {
    if (canvas.isConnected) paint();
  });
}

/* ---------- 敌军 ---------- */
function drawEnemy(c, m, scene, air) {
  const sc = scene || STILL,
    q = setup(m, sc);
  if (!q) return;
  const { r, wide, id, t, still, kind, boss, info } = q;
  let x = air?.x ?? m.x * P,
    y = air?.y ?? m.y * P,
    h = air?.h || 0;
  // 受击：约 0.1 秒内 1.16×0.86 挤压后回弹。
  const hitAt = sc.damaged && typeof sc.damaged.get === 'function' ? sc.damaged.get(id) : undefined;
  const age = hitAt === undefined ? 9 : t - hitAt,
    u = age >= 0 && age < 0.11 ? age / 0.11 : 1;
  const kk = u < 1 ? Math.exp(-3.2 * u) * Math.cos(5.2 * u) * (1 - u) : 0;
  q.flash = u < 1 ? 1 - u : 0;
  const prep = boss && m.prep > 0 ? clamp(1 - m.prep / info.wind, 0, 1) : 0;
  const rage = m.rage > 0 || (boss && info.skill === 'lubu' && m.hp <= m.max * 0.5);
  const moving = !air && !still && !m.stun && !m.statue;
  if (moving) {
    // 各队列略错开半个身位，沿路线走出横向呼吸，不再像车轮压着单一中线。
    const sway = Math.sin(m.d * 1.72 + id * 1.91) * (boss ? 2.1 : kind === '疾' ? 4.2 : 3.1),
      nx = -Math.sin(q.hd),
      ny = Math.cos(q.hd);
    x += nx * sway;
    y += ny * sway;
  }
  const step = Math.abs(Math.sin(m.d * Math.PI));
  const hop = moving ? step * (kind === '疾' ? 2.4 : kind === '盾' ? 1.3 : boss ? 1.6 : 3) : 0;
  const tilt = moving
    ? Math.sin(m.d * Math.PI * 2) * (kind === '疾' ? 0.1 : kind === '盾' ? 0.025 : boss ? 0.03 : 0.055)
    : 0;
  const amp = prep > 0 && !still && !m.statue ? 1.5 * (0.35 + prep) : 0;
  // 边路给血条和燕尾匾留边。只移动绘制原点，不动寻敌和碰撞坐标。
  if (boss) {
    x = clamp(x, 70, COLS * P - 70);
    y = clamp(y, 78, ROWS * P - 66);
  }

  c.save();
  c.translate(x + (amp ? Math.sin(t * 93 + id) * amp : 0), y + (amp ? Math.cos(t * 81 + id * 1.7) * amp : 0));
  if (kind === '疾' && moving) dust(c, m, r, q.hd, id);
  c.beginPath();
  c.ellipse(h * 0.16, r * 0.62 + 5 + h * 0.12, wide * 0.42 * (1 - hop * 0.03), r * 0.3, 0, 0, tau);
  c.fillStyle = 'rgba(29,40,36,' + 0.2 / (1 + h * 0.016) + ')';
  c.fill();
  c.translate(0, -h);
  c.save();
  c.translate(0, -hop);
  c.rotate(tilt + h * 0.005);
  if (boss) c.scale(1.34, 1.34);
  c.scale(1 + 0.16 * kk, 1 - 0.14 * kk);
  // 暖白纸光托住浓墨脚影，灰石路和山影不会吞掉小兵轮廓。
  const halo = c.createRadialGradient(0, r * 0.2, 1, 0, r * 0.2, r * 1.1);
  halo.addColorStop(0, 'rgba(255,246,211,.22)');
  halo.addColorStop(0.52, 'rgba(255,246,211,.11)');
  halo.addColorStop(1, 'rgba(255,246,211,0)');
  c.fillStyle = halo;
  c.beginPath();
  c.ellipse(0, r * 0.2, wide * 0.62, r * 0.66, 0, 0, tau);
  c.fill();
  if (prep > 0) inkAura(c, q, prep);
  if (rage) rageWisps(c, q);
  piece(c, q, m);
  c.restore();
  plate(c, m, q, boss ? -61 : -r - 11);
  c.restore();
}

/* ---------- 劈裂残骸 ---------- */
function drawRemains(c, f, r) {
  const m = f && f.m;
  if (!m) return;
  const q = setup(m, f.scene || STILL);
  if (!q) return;
  r = clamp(+r || 0, 0, 1);
  const id = q.id,
    boss = q.boss,
    e = 1 - (1 - r) * (1 - r);
  const th = (id % 2 ? 1 : -1) * (0.55 + hash(id) * 0.35);
  const slide = boss ? 26 : 16,
    spin = boss ? 0.75 : 0.6,
    alpha = clamp(1 - r * r, 0, 1);
  c.save();
  c.translate(f.x, f.y);
  for (const side of [1, -1]) {
    c.save();
    c.rotate(th);
    c.beginPath();
    c.rect(-300, side > 0 ? 0 : -300, 600, 300);
    c.clip();
    c.translate(side * 3 * e, side * (2 + slide * e));
    c.rotate(side * spin * e);
    c.rotate(-th);
    c.globalAlpha = alpha;
    piece(c, q);
    c.restore();
  }
  if (f.cut) {
    const L = (q.wide * 0.5 + q.r) * 1.15 + 10;
    c.save();
    c.rotate(th);
    const drawn = ink.stamp(c, 'slash', 0, -L * 0.12, L * 2.3, ZHU, 1 - r, 0.1, L * 0.86);
    if (!drawn || r < 0.5) {
      c.beginPath();
      c.moveTo(-L * 0.8, 0);
      c.lineTo(L * 0.8, 0);
      c.strokeStyle = drawn ? rgba(YUE, 1 - r * 2) : rgba(ZHU, 1 - r);
      c.lineWidth = drawn ? 1.6 : 5;
      c.stroke();
    }
    c.restore();
  }
  if (boss) {
    // 帅旗折断化墨：断口处墨团洇开，随进度淡去。
    const reach = q.wide / 2 + 4,
      co = Math.cos(th),
      si = Math.sin(th);
    for (let i = 0; i < 9; i++) {
      const p = (hash(id + i * 2.3) - 0.5) * 2 * reach,
        n = (hash(id * 5 + i) - 0.5) * 14 * (1 - e);
      c.beginPath();
      c.arc(
        co * p - si * n,
        si * p + co * n - e * 10 * hash(i + id),
        (3 + hash(id + i * 7) * 6) * (0.5 + e * 1.5),
        0,
        tau
      );
      c.fillStyle = rgba(INK, 0.62 * (1 - r));
      c.fill();
    }
  }
  c.restore();
}

/* ---------- 敌将预警 ---------- */
// 朱砂手绘圈：起笔收笔有提按，圈尾略叠出锋。
function brushRing(c, x, y, rad, seed) {
  const a0 = -Math.PI * 0.6 + hash(seed) * tau,
    total = tau + 0.42,
    n = 56;
  const rw = (a) =>
    2.6 +
    4.6 *
      clamp(Math.min(1, a / 0.5) * Math.min(1, (total - a) / 0.7), 0, 1) *
      (0.72 + 0.28 * Math.sin(a * 2.3 + seed));
  const rd = (a) => rad + Math.sin(a * 3 + seed * 1.3) * 1.3 + Math.sin(a * 7 + seed * 2.1) * 0.6;
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * total,
      d = rd(a) + rw(a) / 2,
      px = x + Math.cos(a0 + a) * d,
      py = y + Math.sin(a0 + a) * d;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  for (let i = n; i >= 0; i--) {
    const a = (i / n) * total,
      d = rd(a) - rw(a) / 2;
    c.lineTo(x + Math.cos(a0 + a) * d, y + Math.sin(a0 + a) * d);
  }
  c.closePath();
  c.fillStyle = rgba(ZHU, 0.92);
  c.fill();
  c.beginPath();
  for (let i = 0; i <= 20; i++) {
    const a = a0 + total * (0.55 + (i / 20) * 0.3),
      d = rd(a) + 4.2,
      px = x + Math.cos(a) * d,
      py = y + Math.sin(a) * d;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.lineCap = 'round';
  c.strokeStyle = rgba(ZHU, 0.5);
  c.lineWidth = 1.3;
  c.stroke();
}
// 焦墨裂纹：从圈沿向外渗开，随读条变长变浓。
function warnCracks(c, x, y, rad, seed, part) {
  const n = 6;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * tau + hash(seed + i) * 0.7,
      len = 6 + (6 + hash(seed * 3 + i) * 8) * part;
    let px = x + Math.cos(a) * (rad - 3),
      py = y + Math.sin(a) * (rad - 3);
    c.beginPath();
    c.moveTo(px, py);
    for (let s = 1; s <= 4; s++) {
      const aa = a + (hash(seed + i * 7 + s) - 0.5) * 0.9;
      px += (Math.cos(aa) * len) / 4;
      py += (Math.sin(aa) * len) / 4;
      c.lineTo(px, py);
    }
    c.strokeStyle = rgba(BURNT, 0.4 + 0.45 * part);
    c.lineWidth = 1.1 + hash(seed * 9 + i) * 1.1;
    c.stroke();
    c.beginPath();
    c.arc(x + Math.cos(a) * (rad + 1), y + Math.sin(a) * (rad + 1), 1.6 + 2.6 * part, 0, tau);
    c.fillStyle = rgba(BURNT, 0.18 + 0.2 * part);
    c.fill();
  }
  c.restore();
}
function drawWarnings(c, scene) {
  const sc = scene || STILL,
    s = sc.game.s,
    t = sc.t || 0,
    still = !!sc.reduced;
  for (const boss of s.mobs) {
    if (!boss.prep) continue;
    const def = bosses[boss.boss],
      part = clamp(1 - boss.prep / def.wind, 0, 1);
    c.save();
    if (def.skill === 'lubu') {
      // 吕布冲锋路线：朱砂宽带 + 虚线引路 + 箭头。
      const pts = [];
      for (let d = 0; d <= 3.31; d += 0.1) pts.push(xy(pathAt(s.path, boss.d + d)));
      c.lineCap = 'butt';
      c.lineJoin = 'round';
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.strokeStyle = rgba(ZHU, 0.26);
      c.lineWidth = 44;
      c.stroke();
      c.setLineDash([12, 9]);
      c.strokeStyle = rgba(ZHU, 0.75);
      c.lineWidth = 2.4;
      c.stroke();
      c.setLineDash([]);
      const e = pts[pts.length - 1],
        p = pts[pts.length - 2];
      if (Math.hypot(e.x - p.x, e.y - p.y) > 0.5) {
        c.save();
        c.translate(e.x, e.y);
        c.rotate(Math.atan2(e.y - p.y, e.x - p.x));
        c.beginPath();
        c.moveTo(14, 0);
        c.lineTo(-10, -13);
        c.lineTo(-4, 0);
        c.lineTo(-10, 13);
        c.closePath();
        c.fillStyle = rgba(ZHU, 0.85);
        c.fill();
        c.restore();
      }
    }
    const targets = atRisk(s.slots, def.skill, boss.cells);
    for (const i of boss.cells) {
      const { x, y: base } = xy(point(i)),
        y = base - (sc.lift?.({ left: i }) || 0);
      if (!targets.includes(i)) {
        // 已避开：花青虚圈与对勾。
        c.save();
        c.setLineDash([7, 6]);
        c.beginPath();
        c.arc(x, y, 41, 0, tau);
        c.fillStyle = rgba(HUA, 0.09);
        c.fill();
        c.strokeStyle = HUA;
        c.lineWidth = 4;
        c.stroke();
        c.restore();
        const px = x + 26,
          py = y - 27;
        c.beginPath();
        c.arc(px, py, 14, 0, tau);
        c.fillStyle = HUA;
        c.fill();
        c.strokeStyle = YUE;
        c.lineWidth = 2;
        c.stroke();
        c.beginPath();
        c.moveTo(px - 6, py);
        c.lineTo(px - 1, py + 5);
        c.lineTo(px + 6, py - 5);
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.strokeStyle = YUE;
        c.lineWidth = 3;
        c.stroke();
        continue;
      }
      // 中央留给牌面与星级，倒计时沿外圈收缩，数值由军情栏显示。
      const pulse = still ? 0 : Math.sin(t * 11) * 2,
        rad = 41 + pulse,
        seed = boss.id * 31 + i;
      c.beginPath();
      c.arc(x, y, rad, 0, tau);
      c.fillStyle = rgba(ZHU, 0.09);
      c.fill();
      warnCracks(c, x, y, rad, seed, part);
      brushRing(c, x, y, rad, seed);
      c.beginPath();
      c.arc(x, y, rad, -tau * 0.25, tau * (0.75 - part));
      c.lineCap = 'round';
      c.strokeStyle = rgba(INK, 0.5);
      c.lineWidth = 5.6;
      c.stroke();
      c.strokeStyle = YUE;
      c.lineWidth = 3.4;
      c.stroke();
      seal(c, '危', x - 32, y - 32, 26, -0.14);
    }
    c.restore();
  }
}

export { facesLeft, bossPortrait, drawEnemy, drawRemains, drawWarnings };
