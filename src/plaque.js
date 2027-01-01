/* 连匾只消费已成阵的武将，不改变单字位置和战斗坐标。尺寸单位为 96px 一格。 */
import { COLS, ROWS, col, row as cellRow } from './field.js';

const P = 96,
  dirs = ['t', 'r', 'b', 'l'],
  dx = [1, 0, -1, 0],
  dy = [0, 1, 0, -1];
// 每条有向边右手边都是玉料。角点有两个出口时优先右转，内孔自然反向绕行。
function outlines(edges) {
  const key = (x, y, d) => (y * (COLS + 1) + x) * 4 + d;
  const rest = new Map(edges.map((e) => [key(e.x, e.y, e.d), e])),
    loops = [];
  for (const [start, e] of rest) {
    const loop = [];
    let { x, y, d } = e;
    do {
      rest.delete(key(x, y, d));
      x += dx[d];
      y += dy[d];
      const next = [1, 0, 3]
        .map((n) => (d + n) % 4)
        .find((n) => key(x, y, n) === start || rest.has(key(x, y, n)));
      if (next !== d) loop.push({ x: x * P, y: y * P, d, next });
      d = next;
    } while (key(x, y, d) !== start);
    loops.push(loop);
  }
  return loops;
}
function path(loops, inset) {
  return loops
    .map(
      (loop) =>
        loop
          .map(({ x, y, d, next }, i) => {
            x -= inset * (dy[d] + dy[next]);
            y += inset * (dx[d] + dx[next]);
            const r = (d + 1) % 4 === next ? 13 - inset : inset + 2;
            return (
              (i ? 'L' : 'M') +
              (x - r * dx[d]) +
              ' ' +
              (y - r * dy[d]) +
              'Q' +
              x +
              ' ' +
              y +
              ' ' +
              (x + r * dx[next]) +
              ' ' +
              (y + r * dy[next])
            );
          })
          .join('') + 'Z'
    )
    .join('');
}
// rebuild 每次都会产生新的 groups。同一次合字可能同时触发 move、formation 和 drawGrid。
const plans = new WeakMap();
function layout(game) {
  if (plans.has(game.groups)) return plans.get(game.groups);
  const cells = new Map(),
    teams = [];
  for (const team of game.groups) {
    const ids = new Set(team.flatMap((t) => [t.left, t.right])),
      edges = [];
    const high = [...ids].some((i) => game.s.ground[i] === 'high');
    const group = { ids, lift: 0, high, team };
    for (const i of ids) {
      const x = col(i),
        y = cellRow(i),
        joins = [];
      for (let d = 0; d < 4; d++) {
        const nx = x + dy[d],
          ny = y - dx[d];
        if (nx >= 0 && nx < COLS && ids.has(ny * COLS + nx)) joins.push(dirs[d]);
        else edges.push({ x: x + Number(d === 1 || d === 2), y: y + Number(d >= 2), d });
      }
      cells.set(i, { joins, group });
    }
    group.loops = outlines(edges);
    teams.push(group);
  }
  const plan = { cells, teams };
  plans.set(game.groups, plan);
  return plan;
}
function mount(root, plan) {
  const shapes = plan.teams
    .map(({ loops, high }) => {
      const d = path(loops, 3);
      return (
        '<g>' +
        '<path d="' +
        d +
        '" transform="translate(1 5)" fill="#132624" stroke="#382c1c" stroke-width="3"/>' +
        '<path d="' +
        d +
        '" fill="url(#plaque-jade-texture)" stroke="#513615" stroke-width="5"/>' +
        '<path d="' +
        d +
        '" fill="none" stroke="url(#plaque-gilt)" stroke-width="3"/>' +
        '<path d="' +
        path(loops, 6) +
        '" fill="none" stroke="' +
        (high ? '#f6df98' : '#edcd80') +
        '" stroke-width="' +
        (high ? '1.7' : '1.35') +
        '"/></g>'
      );
    })
    .join('');
  root.innerHTML = shapes
    ? '<svg class="plaques" viewBox="0 0 960 864" preserveAspectRatio="none"><defs>' +
      '<linearGradient id="plaque-jade" x2=".35" y2="1"><stop stop-color="#326958"/><stop offset="1" stop-color="#122e2d"/></linearGradient>' +
      '<linearGradient id="plaque-gilt" x2=".3" y2="1"><stop stop-color="#fff0b5"/><stop offset=".46" stop-color="#c58d3a"/><stop offset=".7" stop-color="#f7d78e"/><stop offset="1" stop-color="#976122"/></linearGradient>' +
      '<pattern id="plaque-jade-texture" patternUnits="userSpaceOnUse" width="512" height="512">' +
      '<rect width="512" height="512" fill="url(#plaque-jade)"/>' +
      '<image href="assets/art/tex-jade.webp" width="512" height="512" opacity=".42" preserveAspectRatio="xMidYMid slice"/>' +
      '</pattern>' +
      '</defs>' +
      shapes +
      '</svg>'
    : '';
}
function decorate(b, i, plan) {
  const part = plan.cells.get(i);
  b.classList.toggle('top-row', cellRow(i) === 0);
  b.classList.toggle('joined', !!part);
  for (const d of dirs) b.classList.toggle('join-' + d, !!part?.joins.includes(d));
  b.style.setProperty('--row', cellRow(i));
  b.style.setProperty('--lift', -(part?.group.lift || 0) / P + 'em');
}
// 合纹放在两枚字的中缝，留出将印、充能槽和右下角星标。
const harmonyMark = `<svg class="harmony-mark" viewBox="0 0 24 42" aria-hidden="true">
  <path d="M12 1 23 13 16 21 23 29 12 41 1 29 8 21 1 13Z" fill="#673612" stroke="#ffdf89" stroke-width="1.5"/>
  <path d="M12 5 19 13 12 21 5 13ZM12 21 19 29 12 37 5 29Z" fill="#244a3c" stroke="#ffce62" stroke-width="3"/>
  <path d="M12 14 18 21 12 28 6 21Z" fill="#fff1a6"/>
</svg>`;
function seal(root, t, plan) {
  const node = document.createElement('span'),
    part = plan.cells.get(t.left);
  node.className =
    'bond' +
    (t.vertical ? ' vertical' : '') +
    (t.disabled ? ' sealed' : t.isolated ? ' isolated' : '') +
    (t.awake ? ' ascended' : '') +
    (t.bonds.length ? ' tied' : '');
  node.dataset.king = t.awake ? '觉' : '将';
  node.style.left = (t.x / COLS) * 100 + '%';
  node.style.top = ((t.y - (part?.group.lift || 0) / P) / ROWS) * 100 + '%';
  for (const other of part?.group.team || []) {
    if (other === t) continue;
    if (t.vertical === other.vertical) {
      if (other.right === t.left) node.style.setProperty('--start', '.46em');
      if (other.left === t.right) node.style.setProperty('--end', '.46em');
    } else if (!t.vertical && other.right === t.left) {
      node.classList.add('corner');
    }
  }
  node.innerHTML = '<i></i>' + (t.harmony ? harmonyMark : '');
  root.append(node);
  return node;
}
// 棋盘绕中心作 perspective(depth) rotateX(tiltDeg) 透视倾倒后的精确逆投影。
// view={rect,w,h,tilt,depth}，返回局部棋盘格坐标 {cx,cy}；tilt=0 时退化为线性映射。
function unproject(x, y, view) {
  const r = view.rect,
    w = view.w || r.width,
    h = view.h || r.height;
  const deg = Number.isFinite(view.tilt) ? view.tilt : 0,
    D = Number.isFinite(view.depth) ? view.depth : 0;
  if (!deg || D <= 0) {
    return { cx: (x - r.left) / (r.width / COLS), cy: (y - r.top) / (r.height / ROWS) };
  }
  const rad = (deg * Math.PI) / 180,
    sin = Math.sin(rad),
    cos = Math.cos(rad);
  const halfH = h / 2;
  const topY = (-halfH * cos * D) / (D + halfH * sin);
  const originX = (r.left + r.right) / 2,
    originY = r.top - topY;
  const sx = x - originX,
    sy = y - originY;
  const denom = D * cos + sy * sin;
  if (denom <= 1e-3) return { cx: -1, cy: -1 };
  const v = (sy * D) / denom;
  const scale = D / (D - v * sin);
  const u = sx / scale;
  return { cx: (u + w / 2) / (w / COLS), cy: (v + halfH) / (h / ROWS) };
}

export { layout, mount, decorate, seal, unproject };
