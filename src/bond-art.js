/* 联动只消费战斗已结算的事件。金线连出招者与接招者，朱印落在实际生效处。 */
import { COLS, ROWS, pathAt, point } from './field.js';
import { getArt } from './art.js';
import { sealBase, stamp, nameplate } from './ink.js';

const cell = 96,
  width = COLS * cell,
  height = ROWS * cell;
const xy = (p) => ({ x: p.x * cell, y: p.y * cell });
const gold = '#e4ae4a',
  red = '#ad3926',
  blue = '#207694';
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// 朱印优先落在触发点周围的留白，不压武将的字、敌人和已有题字。
function freeSpot(scene, spot, links) {
  const s = scene.game.s;
  const nearby = scene.fx.filter((f) => f.type === 'skillTag');
  const dir = spot.y < 104 ? 1 : -1;
  for (const [dx, dy] of [
    [0, 80],
    [-99, 68],
    [99, 68],
    [0, -84],
    [-99, -76],
    [99, -76],
    [-137, 0],
    [137, 0],
    [0, 161],
    [0, -161],
  ]) {
    const x = spot.x + dx,
      y = spot.y + dir * dy;
    if (x < 45 || x > width - 45 || y < 25 || y > height - 25) continue;
    const crowded = (a, b, w = 85, h = 67) => Math.abs(x - a) < w && Math.abs(y - b) < h;
    if (links.some((f) => crowded(f.tagX, f.tagY, 88, 45)) || nearby.some((f) => crowded(f.x, f.y, 131, 55)))
      continue;
    if (s.mobs.some((m) => crowded(m.x * cell, m.y * cell, m.k === '将' ? 112 : 80, 90))) continue;
    if (
      s.slots.some((u, i) => {
        if (i >= COLS * ROWS || !u) return false;
        const pos = point(i);
        return crowded(pos.x * cell, pos.y * cell);
      })
    )
      continue;
    return { tagX: x, tagY: y };
  }
  return { tagX: clamp(spot.x, 45, width - 45), tagY: clamp(spot.y + dir * 80, 25, height - 25) };
}

function link(scene, p, from, to, spot) {
  // 同一刀连斩、连续传火或同一阵内弹射，半秒内合用一枚印。
  const links = scene.fx.filter((f) => f.type === 'bondLink');
  const pair = [p.from.key, p.to.key].sort().join('/');
  if (links.some((f) => f.pair === pair)) return;
  if (links.length >= 4) scene.fx.splice(scene.fx.indexOf(links.shift()), 1);
  scene.add('bondLink', from, 0.5, {
    to,
    name: p.bond.name,
    pair,
    ...freeSpot(scene, spot, links),
  });
}

export function drawLink(c, f, r, reduced) {
  if (!reduced) {
    const dx = f.to.x - f.x,
      dy = f.to.y - f.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const arc = Math.min(74, 30 + length * 0.095);
    const midX = (f.x + f.to.x) / 2 + (dy / length) * arc;
    const midY = (f.y + f.to.y) / 2 - (dx / length) * arc;
    const k = 1 - (1 - Math.min(1, r * 1.5)) ** 2;
    const x = (1 - k) ** 2 * f.x + 2 * (1 - k) * k * midX + k * k * f.to.x;
    const y = (1 - k) ** 2 * f.y + 2 * (1 - k) * k * midY + k * k * f.to.y;
    c.beginPath();
    c.moveTo(f.x, f.y);
    c.quadraticCurveTo(f.x + k * (midX - f.x), f.y + k * (midY - f.y), x, y);
    c.lineCap = 'round';
    c.strokeStyle = '#873017dc';
    c.lineWidth = 6;
    c.stroke();
    c.strokeStyle = '#ffe59a';
    c.lineWidth = 3;
    c.stroke();
    c.beginPath();
    c.arc(x, y, 6 + 3 * k, 0, Math.PI * 2);
    c.fillStyle = '#fff7ce';
    c.fill();
    c.strokeStyle = gold;
    c.stroke();
  }
  c.translate(f.tagX, f.tagY);
  if (!reduced) {
    c.rotate(-0.055);
    const size = 1 + 0.17 * Math.max(0, 1 - r * 5);
    c.scale(size, size);
  }
  c.fillStyle = '#902b1c';
  c.fillRect(-35, -16, 70, 32);
  sealBase(c, 0, 0, 82, 44);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '31px Zhen, STKaiti, KaiTi, serif';
  c.fillStyle = '#fff1c7';
  c.fillText(f.name.slice(0, 2), 0, 2);
}

export function bondArt(scene, p) {
  const from = scene.source(p.from),
    to = scene.source(p.to),
    at = xy(p.at);
  link(scene, p, from, to, at);
  if (scene.reduced) return;
  const ring = (spot, color, span = 85) => scene.add('ring', spot, 0.44, { color, span });
  switch (p.effect) {
    case 'tea':
      ring(to, '#286950', 68);
      break;
    case 'crescent':
      scene.add('crescent', at, 0.48, { r: (p.to.range + 0.45) * cell, color: '#236b58' });
      break;
    case 'hammer':
      scene.add('hammer', to, 0.55, { q: at });
      scene.add('quake', at, 0.38, { r: 1.6 * cell, lag: 0.23 / Math.sqrt(scene.tempo) });
      break;
    case 'pursuit':
      scene.add('dashTrail', to, 0.45, { pts: [to, ...p.targets.map(xy)], color: gold });
      break;
    case 'arrows': {
      const center = xy(p.center);
      for (const side of [-1, 0, 1])
        scene.add('arrow', at, 0.31, {
          q: { x: center.x + side * p.r * 55, y: center.y + 29 },
          color: gold,
          special: true,
        });
      scene.add('rain', center, 0.55, { r: p.r * cell, lag: 0.1 });
      break;
    }
    case 'execute':
      for (const m of (p.targets || [p.at]).slice(0, 4)) {
        const q = xy(m);
        scene.add('dashLine', to, 0.22, { to: q, color: '#993045' });
        if (getArt('execute')) scene.add('skillArt', q, 0.4, { art: 'execute', size: 128, color: '#993045' });
        else scene.add('slash', q, 0.35, { q: to, color: red, special: true });
      }
      break;
    case 'rout':
      for (const m of p.targets.slice(0, 4)) scene.add('dashLine', at, 0.32, { to: xy(m), color: red });
      break;
    case 'shards':
    case 'fracture':
      for (const m of p.targets.slice(0, 4)) {
        const q = xy(m);
        const color = p.effect === 'shards' ? blue : gold;
        scene.bursts(q, 10, color, 'shard');
        ring(q, color, 105);
      }
      break;
    case 'spark':
      scene.bursts(at, 8, gold);
      ring(at, red, 100);
      break;
    case 'quakes':
      for (let i = 0; i < p.echoes; i++)
        scene.add('quake', at, 0.37, {
          r: cell * (p.to.range + 1),
          lag: (i * 0.13) / Math.sqrt(scene.tempo),
        });
      break;
    case 'shower':
      if (getArt('spring-rain'))
        scene.add('skillArt', at, 0.73, { art: 'spring-rain', color: blue, size: cell * 3.6 });
      else scene.add('rain', at, 0.61, { spring: true, r: cell * 2.1 });
      break;
    case 'spear':
      scene.add('freezeBolt', from, 0.4, { to: at });
      scene.add('stab', from, 0.35, { q: at, special: true, color: blue });
      break;
    case 'charge':
      if (p.follow) scene.add('stab', from, 0.33, { q: at, special: true, color: gold, lag: 0.08 });
      ring(to, gold, 63);
      break;
    case 'pull':
      scene.add('dashLine', at, 0.29, { to: xy(p.end), color: red });
      scene.add('quake', at, 0.41, { r: cell * 1.1 });
      break;
    case 'bounty':
    case 'mark':
    case 'wine':
    case 'order':
      ring(at, gold);
      break;
    // 其余联动沿用墨龙、地面阵、冰雕、传火和反击技能自身的画面。
  }
}

export function drawBondZone(scene, c, z, alpha) {
  const g = scene.ground;
  const { x, y } = xy(z);
  const wall = z.style === 'fireWall';
  g.save();
  g.globalAlpha = alpha;
  if (wall) {
    // 采样道路上的拐点，折返路段的火焰不会横穿中间的字牌。
    const path = scene.game.s.path;
    const start = xy(pathAt(path, z.start));
    g.beginPath();
    g.moveTo(start.x, start.y);
    for (let i = Math.ceil(z.start) - 1; i > z.end; i--) {
      const q = xy(pathAt(path, i));
      g.lineTo(q.x, q.y);
    }
    const end = xy(pathAt(path, z.end));
    g.lineTo(end.x, end.y);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 66;
    g.strokeStyle = '#b0331d70';
    g.stroke();
    g.lineWidth = 18;
    g.strokeStyle = '#fac061ca';
    g.stroke();
    for (let i = z.start; i >= z.end; i -= 0.82) {
      const q = xy(pathAt(path, i));
      const h = scene.reduced ? 88 : 90 + 9 * Math.sin(scene.t * 7 + i * 3);
      stamp(g, 'flame', q.x, q.y - 23, h, red, 0.87);
    }
  } else {
    const r = z.r * cell;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fillStyle = '#8361444f';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#684330cc';
    g.stroke();
    stamp(g, 'crack', x, y, r * 2.05, '#4d3928', 0.78);
  }
  g.restore();
  c.save();
  c.globalAlpha = alpha;
  nameplate(
    c,
    clamp(x, 37, width - 37),
    clamp(y + (wall ? 39 : 74), 18, height - 18),
    wall ? '火墙' : '困阵',
    wall ? '#8d2c1b' : '#594331'
  );
  c.restore();
}
