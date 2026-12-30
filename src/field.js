/* 字镇山河 | 纯规则模块，无 DOM 依赖。位置为行优先的一维格号，出战区在前。 */
(function (root) {
  'use strict';
  const COLS = 10,
    ROWS = 9,
    FIELD = COLS * ROWS,
    PACK = 5,
    STASH = FIELD + PACK,
    BENCH = PACK + 1,
    SIZE = FIELD + BENCH;
  const STEP = 1 / 60,
    VERSION = 6,
    LIFE = 5,
    TOOL = '铲',
    SHADOW = '影',
    MAX_STAR = 7;
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  const row = (i) => Math.floor(i / COLS),
    col = (i) => i % COLS,
    cell = (x, y) => y * COLS + x;
  const inside = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
  const point = (i) => ({ x: col(i) + 0.5, y: row(i) + 0.5 });
  const neighbors = (i) =>
    dirs
      .map(([x, y]) => [col(i) + x, row(i) + y])
      .filter((p) => inside(...p))
      .map((p) => cell(...p));
  const near = Array.from({ length: FIELD }, (_, i) => neighbors(i));
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const adjacent = (a, b) => a >= 0 && b >= 0 && a < FIELD && b < FIELD && col(a) < COLS - 1 && b === a + 1;
  const has = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
  const pick = (xs, random) => xs[Math.floor(random() * xs.length)];
  const clone = (data) => JSON.parse(JSON.stringify(data));
  function shuffle(xs, random) {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  }
  function stepRandom(source, key) {
    let x = source[key] >>> 0 || 21471;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    source[key] = x >>> 0;
    return source[key] / 4294967296;
  }

  const border = (i) => col(i) === 0 || col(i) === COLS - 1 || row(i) === 0 || row(i) === ROWS - 1;

  function pathAt(path, d) {
    const p = Math.max(0, Math.min(d, path.length - 1)),
      i = Math.min(path.length - 2, Math.floor(p));
    const a = point(path[i]),
      b = point(path[i + 1]),
      r = p - i;
    return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r };
  }

  // 统计非道路地块中 2×2 与 2×3/3×2 连通矩形区块数量，确保能拼出武将
  function countBlocks(road) {
    let b22 = 0,
      b23 = 0;
    for (let y = 0; y <= ROWS - 2; y++) {
      for (let x = 0; x <= COLS - 2; x++) {
        if (
          !road.has(cell(x, y)) &&
          !road.has(cell(x + 1, y)) &&
          !road.has(cell(x, y + 1)) &&
          !road.has(cell(x + 1, y + 1))
        ) {
          b22++;
        }
      }
    }
    for (let y = 0; y <= ROWS - 2; y++) {
      for (let x = 0; x <= COLS - 3; x++) {
        let ok = true;
        for (let dy = 0; dy < 2 && ok; dy++)
          for (let dx = 0; dx < 3 && ok; dx++) if (road.has(cell(x + dx, y + dy))) ok = false;
        if (ok) b23++;
      }
    }
    for (let y = 0; y <= ROWS - 3; y++) {
      for (let x = 0; x <= COLS - 2; x++) {
        let ok = true;
        for (let dy = 0; dy < 3 && ok; dy++)
          for (let dx = 0; dx < 2 && ok; dx++) if (road.has(cell(x + dx, y + dy))) ok = false;
        if (ok) b23++;
      }
    }
    return { b22, b23 };
  }

  // 黄金格必须正贴一路，且周围八格中至少四格能接敌。
  function mapStats(path) {
    const road = new Set(path);
    const land = near.map((_, i) => i).filter((i) => !road.has(i));
    const edge = land.filter((i) => near[i].some((j) => road.has(j)));
    const gold = edge.filter(
      (i) => path.filter((j) => Math.abs(col(i) - col(j)) <= 1 && Math.abs(row(i) - row(j)) <= 1).length >= 4
    );
    let turns = 0;
    for (let i = 1; i < path.length - 1; i++) if (path[i + 1] - path[i] !== path[i] - path[i - 1]) turns++;
    return { road, land, edge, gold, turns, ...countBlocks(road) };
  }
  function connected(path) {
    if (!Array.isArray(path) || path.length < 2 || path.length > FIELD) return false;
    const road = new Set(path);
    return (
      path.length === road.size &&
      path.every(
        (i, k) =>
          Number.isInteger(i) &&
          i >= 0 &&
          i < FIELD &&
          (!k || near[i].includes(path[k - 1])) &&
          near[i].filter((j) => road.has(j)).length === (k === 0 || k === path.length - 1 ? 1 : 2)
      )
    );
  }
  // 共用首字与末字各有一条延伸方向，且刚成将时就能覆盖至少三格道路。
  function openingPairs(path, { road, land }) {
    const result = [];
    for (const i of land) {
      const next = forward(i).filter((n) => !road.has(n));
      if (next.length < 2) continue;
      for (const j of next) {
        if (!near[j].some((n) => n < j && n !== i && !road.has(n))) continue;
        const a = point(i),
          b = point(j),
          mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (path.filter((k) => dist2(mid, point(k)) <= 1.9 ** 2).length >= 3) result.push([i, j]);
      }
    }
    return result;
  }
  function validConstraints(path, layout = {}) {
    const {
      min = 35,
      max = 43,
      turns: minTurns = 10,
      maxTurns = Infinity,
      minBlocks = 1,
      maxBlocks = Infinity,
    } = layout;
    if (
      path.length < min ||
      path.length > max ||
      !connected(path) ||
      !border(path[0]) ||
      !border(path.at(-1))
    )
      return false;
    const stats = mapStats(path),
      { edge, gold, turns, b22, b23 } = stats;
    return (
      turns >= minTurns &&
      turns <= maxTurns &&
      edge.length >= 32 &&
      edge.length <= 49 &&
      gold.length >= 12 &&
      gold.length <= 24 &&
      b22 >= 3 &&
      b23 >= minBlocks &&
      b23 <= maxBlocks &&
      openingPairs(path, stats).length > 0
    );
  }
  // 三地共用单线、黄金格与开局连位约束。搜索失败时按战场翻转保底图。
  const landscapes = {
    官渡: {
      min: 40,
      max: 43,
      turns: 15,
      fallback: [
        8, 18, 28, 27, 26, 16, 6, 5, 4, 3, 13, 12, 11, 10, 20, 30, 40, 41, 51, 52, 62, 72, 73, 74, 84, 85, 86,
        87, 77, 67, 66, 65, 55, 45, 46, 47, 48, 58, 59, 69, 79,
      ],
    },
    八卦阵: {
      min: 35,
      max: 41,
      turns: 10,
      minBlocks: 19,
      fallback: [
        81, 71, 70, 60, 50, 51, 52, 62, 63, 64, 54, 55, 56, 57, 67, 68, 69, 59, 49, 48, 38, 28, 29, 19, 9, 8,
        7, 6, 5, 4, 3, 2, 12, 22, 32, 31, 30, 20, 10,
      ],
    },
    虎牢关: {
      min: 35,
      max: 38,
      turns: 10,
      maxTurns: 14,
      maxBlocks: 20,
      fallback: [
        81, 71, 61, 62, 63, 64, 65, 66, 67, 68, 58, 59, 49, 39, 29, 28, 18, 8, 7, 6, 5, 4, 3, 2, 1, 0, 10, 20,
        21, 22, 23, 24, 34, 44, 43, 42, 41, 40,
      ],
    },
  };
  // 每次换一个腹地留白。阵心至少有 3×3 整片可拼，山石也要避开。
  function interior(road) {
    for (let y = 2; y <= 4; y++)
      for (let x = 2; x <= 5; x++) {
        const cells = [0, 1, 2, 10, 11, 12, 20, 21, 22].map((d) => cell(x, y) + d);
        if (cells.every((i) => !road.has(i))) return cells;
      }
    return [];
  }
  function route(random, field = pick(Object.keys(landscapes), random)) {
    const layout = landscapes[field],
      maxTurns = layout.maxTurns ?? Infinity,
      fort = field === '虎牢关',
      array = field === '八卦阵';
    for (let attempt = 0; attempt < 24; attempt++) {
      const vertical = random() < 0.5,
        side = random() < 0.5;
      const start = vertical
        ? cell(1 + Math.floor(random() * (COLS - 2)), side ? 0 : ROWS - 1)
        : cell(side ? 0 : COLS - 1, 1 + Math.floor(random() * (ROWS - 2)));
      const head = near[start].find((i) => !border(i));
      const path = [start, head],
        seen = new Set(path);
      const target = layout.min + Math.floor(random() * (layout.max - layout.min));
      const x = 2 + Math.floor(random() * 4),
        y = 2 + Math.floor(random() * 3);
      const reserved = (i) => array && col(i) >= x && col(i) < x + 3 && row(i) >= y && row(i) < y + 3;
      let steps = 550;
      function walk(turns) {
        if (--steps < 0 || turns > maxTurns) return false;
        const i = path.at(-1),
          prev = path.at(-2);
        if (
          path.length >= target &&
          turns >= layout.turns &&
          border(i) &&
          Math.abs(row(start) - row(i)) + Math.abs(col(start) - col(i)) >= 5 &&
          validConstraints(path, layout)
        )
          return true;
        if (path.length >= layout.max) return false;
        const choices = shuffle([...near[i]], random);
        if (path.length >= target - 2) choices.sort((a, b) => Number(border(b)) - Number(border(a)));
        else if (fort && random() < 0.55)
          choices.sort((a, b) => Number(b - i === i - prev) - Number(a - i === i - prev));
        for (const j of choices) {
          if (steps <= 0) break;
          if (reserved(j) || seen.has(j) || near[j].some((k) => k !== i && seen.has(k))) continue;
          seen.add(j);
          path.push(j);
          if (walk(turns + Number(j - i !== i - prev))) return true;
          seen.delete(j);
          path.pop();
        }
        return false;
      }
      if (walk(0)) return path;
    }
    const flipX = random() < 0.5,
      flipY = random() < 0.5;
    const path = layout.fallback.map((i) =>
      cell(flipX ? COLS - 1 - col(i) : col(i), flipY ? ROWS - 1 - row(i) : row(i))
    );
    return random() < 0.5 ? path.reverse() : path;
  }
  const forward = (i) => near[i].filter((j) => j > i);
  // 首战脚本以旧版种子的盘面和开牌前的随机数为起点，之后照常发牌、换牌。
  const firstBattle = {
    seed: 392508,
    field: '虎牢关',
    drawRng: 3133487841,
    starts: [15, 16, 52, 44, 81, 65],
    path: [
      69, 68, 58, 48, 49, 39, 29, 19, 9, 8, 7, 17, 27, 37, 36, 35, 45, 55, 54, 64, 63, 62, 72, 71, 70, 60, 50,
      40, 41, 42, 43, 33, 23, 24, 14, 4, 3, 2, 1, 0,
    ],
  };
  function newMap(random, field = pick(Object.keys(landscapes), random), training = false) {
    const open = Array(FIELD).fill(false);
    if (training) {
      const { starts, path } = firstBattle;
      starts.forEach((i) => (open[i] = true));
      return { field, path: path.slice(), open, starts: starts.slice() };
    }
    const path = route(random, field),
      stats = mapStats(path),
      { edge, road } = stats;
    const starts = pick(openingPairs(path, stats), random).slice();
    const available = (i) => !starts.includes(i) && !near[i].some((j) => starts.includes(j));
    const want = random() < 0.5 ? 6 : 7;
    // 首批阵位横跨前、中、后段，保留出兵口的反应空间，也让玩家能观察敌军后再补阵。
    const byBand = (lo, hi) =>
      shuffle(
        edge.filter((i) =>
          near[i].some(
            (j) => road.has(j) && path.indexOf(j) >= path.length * lo && path.indexOf(j) < path.length * hi
          )
        ),
        random
      );
    const bands = [...byBand(0.25, 0.75), ...shuffle(edge.slice(), random)];
    for (const i of bands) {
      if (starts.length === want) break;
      if (available(i)) starts.push(i);
    }
    starts.forEach((i) => (open[i] = true));
    return { field, path, open, starts };
  }

  const field = {
    STASH,
    SHADOW,
    COLS,
    ROWS,
    FIELD,
    PACK,
    BENCH,
    SIZE,
    STEP,
    VERSION,
    LIFE,
    TOOL,
    MAX_STAR,
    row,
    col,
    cell,
    point,
    near,
    forward,
    dist2,
    adjacent,
    has,
    pick,
    clone,
    shuffle,
    stepRandom,
    pathAt,
    connected,
    mapStats,
    validConstraints,
    route,
    interior,
    firstBattle,
    newMap,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = field;
  else root.Changban = field;
})(globalThis);
