var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// src/field.js
var require_field = __commonJS({
  "src/field.js"(exports, module) {
    (function(root) {
      "use strict";
      const COLS = 10, ROWS = 9, FIELD = COLS * ROWS, PACK = 5, STASH = FIELD + PACK, BENCH = PACK + 1, SIZE = FIELD + BENCH;
      const STEP = 1 / 60, VERSION = 5, LIFE = 5, TOOL = "\u94F2", SHADOW = "\u5F71", MAX_STAR = 7;
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      const row = (i) => Math.floor(i / COLS), col = (i) => i % COLS, cell = (x, y) => y * COLS + x;
      const inside = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
      const point = (i) => ({ x: col(i) + 0.5, y: row(i) + 0.5 });
      const neighbors = (i) => dirs.map(([x, y]) => [col(i) + x, row(i) + y]).filter((p) => inside(...p)).map((p) => cell(...p));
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
        const p = Math.max(0, Math.min(d, path.length - 1)), i = Math.min(path.length - 2, Math.floor(p));
        const a = point(path[i]), b = point(path[i + 1]), r = p - i;
        return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r };
      }
      function countBlocks(road) {
        let b22 = 0, b23 = 0;
        for (let y = 0; y <= ROWS - 2; y++) {
          for (let x = 0; x <= COLS - 2; x++) {
            if (!road.has(cell(x, y)) && !road.has(cell(x + 1, y)) && !road.has(cell(x, y + 1)) && !road.has(cell(x + 1, y + 1))) {
              b22++;
            }
          }
        }
        for (let y = 0; y <= ROWS - 2; y++) {
          for (let x = 0; x <= COLS - 3; x++) {
            let ok = true;
            for (let dy = 0; dy < 2 && ok; dy++) for (let dx = 0; dx < 3 && ok; dx++) if (road.has(cell(x + dx, y + dy))) ok = false;
            if (ok) b23++;
          }
        }
        for (let y = 0; y <= ROWS - 3; y++) {
          for (let x = 0; x <= COLS - 2; x++) {
            let ok = true;
            for (let dy = 0; dy < 3 && ok; dy++) for (let dx = 0; dx < 2 && ok; dx++) if (road.has(cell(x + dx, y + dy))) ok = false;
            if (ok) b23++;
          }
        }
        return { b22, b23 };
      }
      function mapStats(path) {
        const road = new Set(path);
        const land = near.map((_, i) => i).filter((i) => !road.has(i));
        const edge = land.filter((i) => near[i].some((j) => road.has(j)));
        const gold = edge.filter((i) => path.filter((j) => Math.abs(col(i) - col(j)) <= 1 && Math.abs(row(i) - row(j)) <= 1).length >= 4);
        let turns = 0;
        for (let i = 1; i < path.length - 1; i++) if (path[i + 1] - path[i] !== path[i] - path[i - 1]) turns++;
        return { road, land, edge, gold, turns, ...countBlocks(road) };
      }
      function connected(path) {
        if (!Array.isArray(path) || path.length < 2 || path.length > FIELD) return false;
        const road = new Set(path);
        return path.length === road.size && path.every((i, k) => Number.isInteger(i) && i >= 0 && i < FIELD && (!k || near[i].includes(path[k - 1])) && near[i].filter((j) => road.has(j)).length === (k === 0 || k === path.length - 1 ? 1 : 2));
      }
      function openingPairs(path, { road, land }) {
        const result = [];
        for (const i of land) {
          const next = forward(i).filter((n) => !road.has(n));
          if (next.length < 2) continue;
          for (const j of next) {
            if (!near[j].some((n) => n < j && n !== i && !road.has(n))) continue;
            const a = point(i), b = point(j), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            if (path.filter((k) => dist2(mid, point(k)) <= 1.9 ** 2).length >= 3) result.push([i, j]);
          }
        }
        return result;
      }
      function validConstraints(path) {
        if (path.length < 35 || path.length > 43 || !connected(path) || !border(path[0]) || !border(path.at(-1))) return false;
        const stats = mapStats(path), { edge, gold, turns, b22, b23 } = stats;
        return turns >= 10 && edge.length >= 32 && edge.length <= 49 && gold.length >= 12 && gold.length <= 24 && b22 >= 3 && b23 >= 1 && openingPairs(path, stats).length > 0;
      }
      const fallback = [50, 51, 61, 71, 72, 82, 83, 84, 85, 75, 65, 66, 56, 57, 58, 48, 38, 39, 29, 19, 18, 17, 7, 6, 5, 15, 14, 24, 34, 44, 43, 42, 32, 22, 21, 20, 10, 0, 1, 2];
      function route(random) {
        for (let attempt = 0; attempt < 16; attempt++) {
          let walk = function(turns) {
            if (--steps < 0) return false;
            const i = path2.at(-1), prev = path2.at(-2);
            if (path2.length >= target && turns >= 10 && border(i) && Math.abs(row(start) - row(i)) + Math.abs(col(start) - col(i)) >= 5 && validConstraints(path2)) return true;
            if (path2.length >= 43) return false;
            const choices = shuffle([...near[i]], random);
            if (path2.length >= target - 2) choices.sort((a, b) => Number(border(b)) - Number(border(a)));
            for (const j of choices) {
              if (steps <= 0) break;
              if (seen.has(j) || near[j].some((k) => k !== i && seen.has(k))) continue;
              seen.add(j);
              path2.push(j);
              if (walk(turns + Number(j - i !== i - prev))) return true;
              seen.delete(j);
              path2.pop();
            }
            return false;
          };
          const vertical = random() < 0.5, side = random() < 0.5;
          const start = vertical ? cell(1 + Math.floor(random() * (COLS - 2)), side ? 0 : ROWS - 1) : cell(side ? 0 : COLS - 1, 1 + Math.floor(random() * (ROWS - 2)));
          const head = near[start].find((i) => !border(i));
          const path2 = [start, head], seen = new Set(path2);
          const target = 35 + Math.floor(random() * 8);
          let steps = 550;
          if (walk(0)) return path2;
        }
        const flipX = random() < 0.5, flipY = random() < 0.5;
        const path = fallback.map((i) => cell(flipX ? COLS - 1 - col(i) : col(i), flipY ? ROWS - 1 - row(i) : row(i)));
        return random() < 0.5 ? path.reverse() : path;
      }
      const forward = (i) => near[i].filter((j) => j > i);
      function newMap(random) {
        const path = route(random), stats = mapStats(path), { edge, road } = stats, open = Array(FIELD).fill(false);
        const starts = pick(openingPairs(path, stats), random).slice();
        const available = (i) => !starts.includes(i) && !near[i].some((j) => starts.includes(j));
        const first = shuffle(edge.filter((i) => near[i].some((j) => road.has(j) && path.indexOf(j) < path.length * 0.58)), random);
        const want = random() < 0.5 ? 6 : 7;
        for (const i of [...first.slice(0, 5), ...shuffle(edge.slice(), random)]) {
          if (starts.length === want) break;
          if (available(i)) starts.push(i);
        }
        starts.forEach((i) => open[i] = true);
        return { path, open, starts };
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
        newMap
      };
      if (typeof module !== "undefined" && module.exports) module.exports = field;
      else root.Changban = field;
    })(globalThis);
  }
});

// src/units.js
var require_units = __commonJS({
  "src/units.js"(exports, module) {
    (function(root) {
      "use strict";
      const soldiers = {
        \u5200: {
          title: "\u5200\u5175",
          style: "whirl",
          tag: "\u8FD1\u8EAB\u6E05\u7FA4",
          atk: 18,
          cd: 0.86,
          range: 1.43,
          color: "#a73c26",
          desc: "\u6A2A\u626B\u76EE\u6807\u5468\u56F4 1.15 \u683C\u3002\u6BCF\u7B2C 3 \u6B21\u653B\u51FB\u6269\u5927\u81F3 1.6 \u683C\uFF0C\u5E76\u4F7F\u654C\u4EBA\u6D41\u8840 3 \u79D2\uFF0C\u671F\u95F4\u65E0\u6CD5\u63A5\u53D7\u519B\u533B\u6CBB\u7597\u3002"
        },
        \u67AA: {
          title: "\u67AA\u5175",
          style: "pierce",
          tag: "\u8D2F\u7A7F\u7834\u7532",
          atk: 14,
          cd: 1.04,
          range: 2.05,
          color: "#225e86",
          desc: "\u6CBF\u8DEF\u8D2F\u7A7F\u6700\u591A 4 \u4EBA\uFF0C\u65E0\u89C6\u62A4\u7532\u5E76\u4F7F\u62A4\u7532\u5931\u6548 2.4 \u79D2\u3002\u6253\u62A4\u76FE\u9020\u6210\u53CC\u500D\u4F24\u5BB3\u3002"
        },
        \u5F13: {
          title: "\u5F13\u5175",
          style: "execute",
          tag: "\u8FDC\u7A0B\u6536\u5272",
          atk: 9,
          cd: 0.64,
          range: 3.25,
          color: "#14654d",
          desc: "\u4F18\u5148\u5C04\u51FB\u79BB\u57CE\u95E8\u6700\u8FD1\u7684\u654C\u4EBA\u3002\u5BF9\u751F\u547D\u4F4E\u4E8E 35% \u7684\u76EE\u6807\u9020\u6210 2.4 \u500D\u4F24\u5BB3\u3002\u6807\u8BB0\u76EE\u6807 2 \u79D2\uFF0C\u540E\u7EED\u53CB\u519B\u4F24\u5BB3\u63D0\u9AD8 15%\u3002"
        },
        \u9A91: {
          title: "\u9A91\u5175",
          style: "charge",
          tag: "\u62E6\u622A\u5FEB\u9A6C",
          atk: 12,
          cd: 1.18,
          range: 2.12,
          color: "#735584",
          desc: "\u4F18\u5148\u62E6\u622A\u75BE\u5175\u3002\u51B2\u51FB\u524D\u540E 3 \u4EBA\uFF0C\u51CF\u901F 45% \u6301\u7EED 1.8 \u79D2\uFF0C\u51FB\u9000 0.24 \u683C\uFF0C\u6253\u65AD\u75BE\u9A70\u3002"
        },
        \u7D22: {
          title: "\u7ECA\u9A6C\u7D22",
          style: "rope",
          tag: "\u5939\u9053\u5E03\u7D22",
          atk: 0,
          cd: 0,
          range: 4,
          support: true,
          color: "#a06828",
          desc: "\u9694\u7740\u9053\u8DEF\u4E0E\u540C\u4E00\u884C\u6216\u5217\u7684\u53E6\u4E00\u540D\u5175\u76F8\u8FDE\uFF0C\u6700\u8FDC 4 \u683C\u3002\u8FC7\u7D22\u7684\u654C\u4EBA\u51CF\u901F\u81F3\u5C11 55%\uFF0C\u6301\u7EED 2.4 \u79D2\u3002\u53EA\u62E6\u622A\uFF0C\u4E0D\u653B\u51FB\u3002"
        },
        \u8C0B: {
          title: "\u8C0B\u58EB",
          style: "advisor",
          tag: "\u534F\u540C\u589E\u76CA",
          atk: 0,
          cd: 0,
          range: 1.95,
          support: true,
          color: "#40599a",
          desc: "\u5468\u56F4 1.95 \u683C\u5185\u7684\u5175\u5C06\u589E\u52A0 20% \u653B\u51FB\u548C 15% \u653B\u901F\u3002\u5347\u661F\u5F3A\u5316\u5149\u73AF\uFF0C\u53EA\u53D6\u6700\u9AD8\u661F\u3002\u81EA\u8EAB\u4E0D\u653B\u51FB\u3002"
        }
      };
      function hero(style, atk, cd, range, skillName, skillCd, skillStyle, color, role, desc) {
        return { style, atk, cd, range, skillName, skillCd, skillStyle, color, role, desc };
      }
      const heroes = {
        \u8D75\u4E91: hero(
          "spear",
          20,
          0.65,
          2.52,
          "\u4E03\u8FDB\u4E03\u51FA",
          7,
          "dash",
          "#207694",
          "\u8D8A\u6218\u8D8A\u5FEB\u7684\u6E38\u9F99",
          "\u8D2F\u7A7F\u4E24\u4EBA\u3002\u6BCF\u6B21\u666E\u653B\u53E0\u4E00\u5C42\u9F99\u80C6\uFF0C\u653B\u901F +5%\uFF0C\u4E0A\u9650 10 \u5C42\u3002\u505C\u653B 2 \u79D2\u540E\u9010\u5C42\u6D88\u9000\u3002\u4E03\u8FDB\u4E03\u51FA\u8FFD\u523A\u6700\u524D\u654C\u519B\u4E03\u6B21\uFF0C\u6BCF\u523A 1.45 \u500D\u7A7F\u7532\u4F24\u5BB3\uFF0C\u8865\u6EE1\u9F99\u80C6\u3002"
        ),
        \u5CB3\u4E91: hero(
          "smash",
          33,
          1.02,
          1.95,
          "\u91D1\u9524\u7834\u9635",
          7.3,
          "hammer",
          "#aa5c12",
          "\u501F\u654C\u519B\u62A4\u76FE\u70B8\u9635",
          "\u6E85\u5C04\u91CD\u9524\u5BF9\u62A4\u76FE\u9020\u6210\u4E09\u500D\u4F24\u5BB3\u3002\u7838\u788E\u6700\u5BC6\u96C6\u5904 1.6 \u683C\u5185\u7684\u5168\u90E8\u62A4\u76FE\uFF0C\u9707\u6655 1.4 \u79D2\u3002\u6BCF\u4E2A\u76EE\u6807\u53D7\u5230 3 \u500D\u4F24\u5BB3\u548C\u7B49\u540C\u788E\u76FE\u603B\u91CF\u7684\u9707\u7206\u3002"
        ),
        \u5CB3\u98DE: hero(
          "hunt",
          24,
          0.78,
          2.62,
          "\u76F4\u6363\u9EC4\u9F99",
          8.4,
          "pillar",
          "#157467",
          "\u9501\u5B9A\u654C\u5C06\u6301\u7EED\u53E0\u4F24",
          "\u4F18\u5148\u653B\u51FB\u654C\u5C06\u3002\u8FDE\u51FB\u540C\u4E00\u76EE\u6807\u53E0\u7834\u654C\uFF0C\u6BCF\u5C42\u63D0\u9AD8\u672C\u5C06\u4F24\u5BB3 12%\uFF0C\u4E0A\u9650 10 \u5C42\uFF0C\u6362\u76EE\u6807\u91CD\u7B97\u3002\u76F4\u6363\u9EC4\u9F99\u9020\u6210 6 \u500D\u7A7F\u7532\u91CD\u51FB\uFF0C\u53E6\u6263\u76EE\u6807\u5DF2\u635F\u751F\u547D\u7684 12%\u3002"
        ),
        \u5F20\u98DE: hero(
          "roar",
          25,
          1.02,
          1.92,
          "\u5F53\u9633\u65AD\u6865",
          8.4,
          "roar",
          "#ad3926",
          "\u5C06\u6563\u5175\u805A\u5230\u4E00\u5904",
          "\u8FD1\u8EAB\u6247\u626B\u4F7F\u654C\u4EBA\u50F5\u76F4 0.16 \u79D2\u3002\u5F53\u9633\u65AD\u6865\u628A\u5468\u56F4\u654C\u519B\u62E2\u5230\u4E00\u70B9\uFF0C\u9020\u6210 2.8 \u500D\u4F24\u5BB3\uFF0C\u9707\u6655 2.4 \u79D2\u3001\u7834\u7532 4 \u79D2\u3002"
        ),
        \u5F20\u8FBD: hero(
          "charge",
          23,
          0.92,
          2.12,
          "\u5A01\u9707\u900D\u9065\u6D25",
          8.5,
          "raid",
          "#ab5d23",
          "\u8D8A\u62E5\u6324\u8D8A\u80FD\u62E6\u622A",
          "\u4F18\u5148\u62E6\u622A\u75BE\u5175\u3002\u5C04\u7A0B\u5185\u6BCF\u540D\u654C\u4EBA\u4F7F\u653B\u901F +12%\uFF0C\u6700\u591A +100%\u3002\u7A81\u88AD\u5168\u8DEF\u6700\u524D 4 \u654C\uFF0C\u9020\u6210 3.2 \u500D\u4F24\u5BB3\uFF0C\u51FB\u9000 2.4 \u683C\u3002\u80C6\u5BD2 4 \u79D2\u5185\u51CF\u901F 45%\uFF0C\u6682\u505C\u654C\u5C06\u6280\u80FD\u51B7\u5374\u3002"
        ),
        \u5F20\u826F: hero(
          "net",
          17,
          0.86,
          2.58,
          "\u8FD0\u7B79\u5E37\u5E44",
          8.6,
          "order",
          "#366880",
          "\u8C03\u5EA6\u53CB\u519B\u96C6\u4E2D\u9F50\u5C04",
          "\u7275\u5236\u4E24\u4EBA\u5E76\u6807\u8BB0 2 \u79D2\uFF0C\u53CB\u519B\u547D\u4E2D\u589E\u4F24 15%\u3002\u53F7\u4EE4 2.6 \u683C\u5185\u5175\u5C06\uFF0C\u653B\u51FB\u95F4\u9694\u7F29\u77ED 35%\uFF0C\u6301\u7EED 4 \u79D2\uFF0C\u5176\u4ED6\u6B66\u5C06\u6280\u80FD\u7ACB\u5373\u63A8\u8FDB 1.5 \u79D2\u3002"
        ),
        \u5F20\u89D2: hero(
          "arc",
          20,
          0.88,
          2.45,
          "\u5929\u516C\u96F7\u6CD5",
          8.2,
          "thunder",
          "#7650aa",
          "\u8FDE\u9501\u843D\u96F7\u53CD\u5236\u8BFB\u6761",
          "\u666E\u653B\u7535\u5F27\u5F39\u5C04\u4E09\u4EBA\u3002\u5929\u96F7\u81F3\u591A 7 \u5F39\uFF0C\u9996\u51FB 2.1 \u500D\u7A7F\u7532\u4F24\u5BB3\uFF0C\u6BCF\u8DF3\u9012\u589E 15%\u3002\u6253\u65AD\u654C\u5C06\u84C4\u529B\u65F6\u5929\u7F5A\u8FFD\u52A0 10% \u6700\u5927\u751F\u547D\u4F24\u5BB3\u3002"
        ),
        \u674E\u767D: hero(
          "sweep",
          22,
          0.81,
          2.15,
          "\u9752\u83B2\u5251\u6B4C",
          7.6,
          "poem",
          "#237b83",
          "\u6512\u9152\u610F\u518D\u9189\u5251\u7206\u53D1",
          "\u6A2A\u626B\u6512\u9152\u610F\uFF0C\u6700\u591A 5 \u5C42\u3002\u9752\u83B2\u5251\u6B4C\u8FDB\u5165\u9189\u5251 3.5 \u79D2\uFF0C\u653B\u901F\u7FFB\u500D\u3002\u6BCF\u6B21\u666E\u653B\u9644\u5E26\u7A7F\u7532\u5251\u6C14\uFF0C\u57FA\u7840 65% \u653B\u51FB\uFF0C\u6BCF\u5C42\u9152\u610F\u518D\u52A0 10%\uFF0C\u65BD\u653E\u65F6\u8017\u5C3D\u9152\u610F\u3002"
        ),
        \u767D\u8D77: hero(
          "hunt",
          24,
          0.91,
          2.2,
          "\u957F\u5E73\u6740\u9635",
          7.8,
          "reap",
          "#993045",
          "\u8D8A\u6740\u8D8A\u5F3A\u7684\u5B88\u7EBF\u4E3B\u5C06",
          "\u666E\u653B\u5BF9\u534A\u8840\u4EE5\u4E0B\u654C\u4EBA\u589E\u4F24 40%\u3002\u6740\u9635\u9020\u6210 3.5 \u500D\u4F24\u5BB3\uFF0C\u65A9\u6740\u4F59\u8840\u4E0D\u8D85\u8FC7 35% \u7684\u666E\u901A\u654C\u4EBA\u548C 12% \u7684\u654C\u5C06\u3002\u672C\u5C06\u6BCF\u51FB\u7834\u4E00\u654C\u6C38\u4E45\u79EF\u4E00\u5C42\u6740\u610F\uFF0C\u6BCF 10 \u5C42\u653B\u51FB +6%\uFF0C\u6700\u9AD8 +120%\u3002"
        ),
        \u674E\u5E7F: hero(
          "arrow",
          24,
          0.86,
          4.1,
          "\u767E\u6B65\u7A7F\u6768",
          7.2,
          "volley",
          "#94631d",
          "\u79BB\u76EE\u6807\u8D8A\u8FDC\u8D8A\u75DB",
          "\u6309\u76F4\u7EBF\u8DDD\u79BB\u589E\u4F24\uFF0C4.1 \u683C\u65F6\u8FBE\u5230 +80%\u3002\u767E\u6B65\u7A7F\u6768\u5411\u6700\u524D\u65B9\u76EE\u6807\u5C04\u51FA\u4E00\u652F\u8D2F\u7A7F\u6218\u573A\u7684\u76F4\u7EBF\u5DE8\u7BAD\uFF0C\u9020\u6210 5 \u500D\u4F24\u5BB3\u3002"
        ),
        \u674E\u7267: hero(
          "pierce",
          21,
          0.9,
          2.27,
          "\u96C1\u95E8\u7BAD\u9635",
          8.3,
          "rain",
          "#206b52",
          "\u4EE5\u6218\u517B\u6218\u7684\u7BAD\u96E8",
          "\u8D2F\u7A7F\u56DB\u4EBA\u5E76\u7834\u7532\u3002\u5BC6\u96C6\u5904\u843D\u4E0B 4 \u79D2\u7BAD\u96E8\uFF0C\u6BCF\u534A\u79D2\u9020\u6210 0.72 \u500D\u7A7F\u7532\u4F24\u5BB3\uFF0C\u53E0\u4E00\u5C42\u7BAD\u521B\u3002\u6BCF\u5C42\u4EE4\u6240\u53D7\u4F24\u5BB3 +6%\uFF0C\u6700\u591A 6 \u5C42\uFF0C\u6301\u7EED 3 \u79D2\u3002\u9635\u5185\u6BCF\u6B7B\u4E24\u654C\u7EED\u9635 0.6 \u79D2\u3002"
        ),
        \u674E\u4FE1: hero(
          "spear",
          28,
          0.84,
          2.3,
          "\u8F7B\u9A91\u7834\u88AD",
          7.2,
          "rush",
          "#8e4c23",
          "\u9010\u6279\u8FFD\u523A\u6B8B\u654C",
          "\u53CC\u523A\u4F18\u5148\u8865\u5200\u4F4E\u8840\u654C\u519B\u3002\u7834\u88AD\u6CBF\u8DEF\u8FDE\u523A 5 \u654C\uFF0C\u9020\u6210 3.4 \u500D\u7A7F\u7532\u4F24\u5BB3\u3002\u8BE5\u8F6E\u6709\u51FB\u7834\u5C31\u8FFD\u51FB\u4E0B\u4E00\u6279\uFF0C\u6700\u591A 3 \u8F6E\u3002"
        ),
        \u674E\u9756: hero(
          "pierce",
          21,
          0.91,
          2.52,
          "\u591C\u88AD\u9634\u5C71",
          8.6,
          "breach",
          "#365681",
          "\u4E13\u7834\u6CBB\u7597\u4E0E\u53F7\u4EE4",
          "\u8D2F\u7A7F\u7834\u7532\uFF0C\u7981\u7597 2 \u79D2\u3002\u591C\u88AD\u788E\u76FE\u5E76\u9020\u6210 2.5 \u500D\u4F24\u5BB3\uFF0C\u654C\u519B\u6E83\u4E71 5 \u79D2\u3002\u671F\u95F4\u62A4\u7532\u5F52\u96F6\u3001\u6613\u4F24 40%\uFF0C\u5C01\u7981\u519B\u533B\u6CBB\u7597\u3001\u75BE\u5175\u52A0\u901F\u548C\u5B34\u653F\u51CF\u4F24\u5149\u73AF\u3002"
        ),
        \u97E9\u4FE1: hero(
          "net",
          18,
          0.87,
          2.61,
          "\u5341\u9762\u57CB\u4F0F",
          6.8,
          "ambush",
          "#256c63",
          "\u5728\u8DEF\u4E0A\u50A8\u5907\u4F0F\u5175",
          "\u53CC\u76EE\u6807\u51CF\u901F\u3002\u5E73\u65F6\u4E5F\u5728\u5C04\u7A0B\u5185\u8DEF\u9762\u57CB\u4F0F\uFF0C\u6700\u591A\u7559 4 \u9635\u3002\u8E29\u4E2D\u540E\u5728 1.55 \u683C\u5185\u9020\u6210 5 \u500D\u4F24\u5BB3\uFF0C\u51CF\u901F 65%\u3001\u6613\u4F24 30%\uFF0C\u6301\u7EED 3 \u79D2\u3002"
        ),
        \u675C\u7267: hero(
          "arc",
          18,
          0.94,
          2.5,
          "\u8D64\u58C1\u4E1C\u98CE",
          8.2,
          "fire",
          "#ae4721",
          "\u4EBA\u8D8A\u591A\u706B\u52BF\u8D8A\u65FA",
          "\u706B\u6247\u5F39\u5C04\u4E09\u4EBA\u3002\u70B9\u71C3\u5468\u56F4\u654C\u519B 5 \u79D2\uFF0C\u6BCF\u79D2\u9020\u6210 1.25 \u500D\u4F24\u5BB3\u5E76\u5411 1.2 \u683C\u5185\u4F20\u706B\u3002\u7740\u706B\u654C\u519B\u9635\u4EA1\u65F6\u5728 2 \u683C\u5185\u5F15\u7206\u4E00\u6B21\uFF0C\u5C06\u4F59\u706B\u4F20\u7ED9\u90BB\u654C\u3002"
        ),
        \u675C\u752B: hero(
          "arrow",
          16,
          0.75,
          2.93,
          "\u6625\u591C\u559C\u96E8",
          9.3,
          "spring",
          "#366f94",
          "\u6625\u96E8\u89E3\u51BB\uFF0C\u8BD7\u97F5\u50AC\u62DB",
          "\u666E\u653B\u51CF\u7597 35%\u3001\u51CF\u901F 20%\uFF0C\u6301\u7EED 2 \u79D2\u3002\u6625\u96E8\u89E3\u9664\u5168\u573A\u5C01\u51BB\uFF0C\u5176\u4ED6\u6B66\u5C06\u6280\u80FD\u63A8\u8FDB 2.5 \u79D2\uFF0C\u90BB\u683C\u6B66\u5C06\u83B7\u5F97\u8BD7\u97F5\uFF0C\u4E0B\u4E00\u62DB\u4F24\u5BB3 +25%\u3002\u540C\u540D\u4E0D\u4E92\u76F8\u50AC\u62DB\u3002"
        ),
        \u5173\u7FBD: hero(
          "sweep",
          36,
          1.08,
          2.03,
          "\u8FC7\u5173\u65A9\u5C06",
          8.4,
          "crescent",
          "#14614a",
          "\u6325\u5200\u6536\u6843\uFF0C\u51FB\u7834\u518D\u65A9",
          "\u5927\u5F27\u6A2A\u65A9\u3002\u8FC7\u5173\u65A9\u5C06\u5BF9\u5468\u56F4\u9020\u6210 4.2 \u500D\u4F24\u5BB3\uFF0C\u6BCF\u65A9\u4E00\u654C\u591A\u5F97 1 \u6843\u3002\u6709\u51FB\u7834\u5C31\u8FD4\u8FD8\u672C\u6B21 40% \u51B7\u5374\uFF0C\u6700\u591A\u8FDE\u7EED\u8FD4\u8FD8 3 \u6B21\u3002"
        ),
        \u9879\u7FBD: hero(
          "smash",
          50,
          1.53,
          1.96,
          "\u529B\u62D4\u5C71\u516E",
          8.6,
          "quake",
          "#953728",
          "\u5931\u5B88\u8D8A\u591A\u53CD\u51FB\u8D8A\u731B",
          "\u6162\u9524\u6E85\u5C04\u3002\u738B\u57CE\u6BCF\u7F3A\u4E00\u70B9\u4F53\u529B\uFF0C\u5168\u90E8\u4F24\u5BB3 +25%\u3002\u529B\u62D4\u5C71\u516E\u9020\u6210 4 \u500D\u4F24\u5BB3\uFF0C\u6380\u98DE 2.5 \u683C\uFF0C\u843D\u5730\u4E92\u649E\u5F15\u53D1\u4E8C\u6B21\u6E85\u5C04\u3002"
        )
      };
      const basics = Object.keys(soldiers), frontline = basics.filter((k) => !soldiers[k].support), names = Object.keys(heroes);
      const glyphs = [...new Set(names.join(""))];
      const partners = Object.fromEntries(glyphs.map((k) => [k, names.filter((n) => n.includes(k))]));
      const foes = {
        \u5352: { name: "\u6B65\u5352", hp: 38, speed: 0.99, armor: 0, tenacity: 0, drop: 2, harm: 1, color: "#9b3a28", desc: "\u6210\u7FA4\u884C\u8FDB\uFF0C\u9002\u5408\u7528\u8303\u56F4\u653B\u51FB\u3002" },
        \u75BE: { name: "\u75BE\u5175", hp: 26, speed: 1.48, armor: 0, tenacity: 0.1, drop: 2, harm: 1, color: "#b55617", desc: "\u6BCF 5 \u79D2\u75BE\u9A70 1.3 \u79D2\uFF0C\u63D0\u901F 45%\u3002" },
        \u76FE: { name: "\u76FE\u5175", hp: 53, speed: 0.78, armor: 65, tenacity: 0.35, drop: 3, harm: 1, color: "#5c5044", desc: "\u643A\u5E26\u989D\u5916 20% \u751F\u547D\u7684\u62A4\u76FE\uFF0C\u7834\u7532\u53EF\u4EE5\u8BA9\u53CB\u519B\u96C6\u706B\u3002" },
        \u533B: { name: "\u519B\u533B", hp: 33, speed: 0.9, armor: 8, tenacity: 0, drop: 4, harm: 1, color: "#547535", desc: "\u6BCF 4 \u79D2\u4E3A\u5468\u56F4 2 \u683C\u7684\u53CB\u519B\u6062\u590D 8% \u751F\u547D\u3002" },
        \u5C06: { name: "\u654C\u5C06", hp: 440, speed: 0.86, armor: 22, tenacity: 0.6, drop: 18, harm: 3, color: "#8f1f2e", desc: "\u51FB\u7834\u540E\u53EF\u4E3A\u56FD\u541B\u6062\u590D 1 \u70B9\u4F53\u529B\u3002" }
      };
      const bosses = [
        {
          name: "\u9646\u900A",
          skill: "blaze",
          tag: "\u706B\u70E7\u8FDE\u8425",
          cd: 10.5,
          wind: 2.4,
          hp: 1.05,
          speed: 0.95,
          armor: 14,
          desc: "\u4F18\u5148\u5708\u5B9A\u5171\u4EAB\u6B66\u5C06\u6700\u591A\u7684\u683C\u5B50\uFF0C\u8BFB\u6761\u540E\u711A\u6BC1\u8BE5\u683C\u5185\u7684\u724C\u3002\u628A\u724C\u79FB\u5230\u7A7A\u4F4D\u6216\u4ECE\u7EA2\u5708\u5185\u62D6\u51FA\u53BB\u5347\u661F\u3002"
        },
        {
          name: "\u5415\u5E03",
          skill: "lubu",
          tag: "\u65E0\u53CC\u51B2\u950B",
          cd: 6.8,
          wind: 1.4,
          hp: 1,
          speed: 1.07,
          armor: 12,
          desc: "\u84C4\u529B\u540E\u51B2\u8FC7 3.3 \u683C\uFF0C\u514D\u63A7 2 \u79D2\u3002\u534A\u8840\u540E\u884C\u519B\u52A0\u901F 35%\u3002"
        },
        {
          name: "\u8463\u5353",
          skill: "dongzhuo",
          tag: "\u94C1\u58C1",
          cd: 8.2,
          wind: 1.45,
          hp: 1.06,
          speed: 0.89,
          armor: 65,
          desc: "\u91CD\u7532\u62A4\u4F53\uFF0C\u5468\u671F\u83B7\u5F97 21% \u6700\u5927\u751F\u547D\u7684\u62A4\u76FE\u3002\u62A4\u76FE\u5B58\u5728\u65F6\u52A0\u901F 30%\u3002"
        },
        {
          name: "\u66F9\u64CD",
          skill: "caocao",
          tag: "\u864E\u8C79\u6765\u63F4",
          cd: 7.6,
          wind: 1.7,
          hp: 0.94,
          speed: 0.98,
          armor: 15,
          desc: "\u53EC\u6765\u4E24\u540D\u75BE\u5175\u4E0E\u4E00\u540D\u76FE\u5175\uFF0C\u9644\u8FD1\u519B\u961F\u884C\u519B\u901F\u5EA6\u63D0\u9AD8 40%\uFF0C\u6301\u7EED 4 \u79D2\u3002"
        },
        {
          name: "\u53F8\u9A6C\u61FF",
          skill: "sima",
          tag: "\u971C\u5C01",
          cd: 8.5,
          wind: 1.8,
          hp: 1,
          speed: 0.96,
          armor: 20,
          desc: "\u9501\u5B9A\u4E24\u4E2A\u51FA\u6218\u4F4D\u7F6E\uFF0C\u84C4\u529B\u540E\u51BB\u7ED3\u5730\u683C 4.5 \u79D2\u3002\u9884\u8B66\u65F6\u53EF\u79FB\u724C\u907F\u5F00\u3002"
        },
        {
          name: "\u9EC4\u5DE2",
          skill: "riot",
          tag: "\u51B2\u6563\u9635\u5F62",
          cd: 11.2,
          wind: 2.6,
          hp: 1,
          speed: 1.03,
          armor: 20,
          desc: "\u5708\u51FA\u81F3\u591A\u56DB\u4E2A\u51FA\u6218\u683C\uFF0C\u8BFB\u6761\u540E\u8BA9\u5708\u5185\u7684\u724C\u8F6E\u6362\u4F4D\u7F6E\u3002\u79FB\u51FA\u7EA2\u5708\u80FD\u9003\u8131\uFF0C\u7A7A\u4F4D\u4E0D\u53C2\u4E0E\u3002"
        },
        {
          name: "\u86A9\u5C24",
          skill: "howl",
          tag: "\u9707\u6151",
          cd: 10,
          wind: 2.5,
          hp: 1.14,
          speed: 0.92,
          armor: 25,
          desc: "\u5708\u51FA\u81F3\u591A\u4E00\u534A\u9AD8\u661F\u9635\u4F4D\uFF0C\u6700\u591A\u56DB\u683C\u3002\u8BFB\u6761\u540E\u5708\u5185\u7684\u724C\u4E0B\u964D\u4E00\u661F\uFF0C\u6700\u4F4E\u4E00\u661F\u3002\u53CA\u65F6\u79FB\u51FA\u9AD8\u661F\u724C\u3002"
        },
        {
          name: "\u5B34\u653F",
          skill: "qin",
          tag: "\u4E00\u7EDF\u516D\u5408",
          cd: 7.5,
          wind: 1.5,
          hp: 1.13,
          speed: 0.91,
          armor: 28,
          desc: "\u5468\u56F4\u5C0F\u5175\u51CF\u4F24 30%\u3002\u5438\u6536\u81F3\u591A\u4E09\u540D\u90E8\u4E0B\uFF0C\u6BCF\u540D\u6062\u590D 7% \u6700\u5927\u751F\u547D\u5E76\u6C38\u4E45\u52A0\u901F 12%\u3002"
        }
      ];
      const data = { frontline, soldiers, heroes, basics, names, glyphs, partners, foes, bosses };
      if (typeof module !== "undefined" && module.exports) module.exports = data;
      else Object.assign(root.Changban, data);
    })(globalThis);
  }
});

// src/camps.js
var require_camps = __commonJS({
  "src/camps.js"(exports, module) {
    (function(root) {
      "use strict";
      const common = typeof module !== "undefined" && module.exports;
      const F = common ? require_field() : root.Changban;
      const { FIELD, COLS, MAX_STAR, point, near, row, pick, shuffle, mapStats, dist2 } = F;
      const HUB_STAR = 3;
      const terrain = {
        high: { mark: "\u9AD8", title: "\u9AD8\u53F0", desc: "\u5728\u8FD9\u91CC\u7684\u5175\u5C06\u5C04\u7A0B\u589E\u52A0 0.65 \u683C\u3002\u6B66\u5C06\u6709\u4E00\u5B57\u843D\u5728\u8FD9\u91CC\u5373\u53EF\u3002" },
        focus: { mark: "\u7075", title: "\u805A\u7075", desc: "\u653B\u51FB\u901F\u5EA6\u63D0\u9AD8 35%\uFF0C\u6280\u80FD\u5145\u80FD\u901F\u5EA6\u63D0\u9AD8 20%\u3002\u516B\u5366\u9635\u4E2D\u653B\u51FB\u901F\u5EA6\u6539\u4E3A\u7FFB\u500D\u3002" },
        rock: { mark: "\u5C71", title: "\u5C71\u77F3", desc: "\u65E0\u6CD5\u5F00\u6316\u6216\u5E03\u9635\uFF0C\u4E5F\u4F1A\u6321\u4F4F\u7ECA\u9A6C\u7D22\u3002" },
        chest: { mark: "\u5B9D", title: "\u85CF\u5B9D\u683C", desc: "\u5F00\u6316\u540E\u83B7\u5F97\u5F53\u524D\u6362\u724C\u4EF7\u683C\u4E00\u534A\u7684\u6843\u5B50\uFF0C\u5E76\u51CF\u5C11 8 \u79D2\u6218\u6CD5\u51B7\u5374\u3002\u6B64\u540E\u53EF\u6B63\u5E38\u5E03\u9635\u3002" }
      };
      const battlefields = {
        \u5B98\u6E21: { name: "\u706B\u653B", cd: 42, passive: "\u6BCF\u51FB\u7834 10 \u540D\u654C\u519B\uFF0C\u518D\u5F97 2 \u4E2A\u6843\u5B50\u3002", effect: "\u70B9\u71C3\u6574\u6761\u8DEF\u7EBF\uFF0C\u5728 4 \u79D2\u5185\u70E7\u6389\u666E\u901A\u654C\u4EBA\u6700\u5927\u751F\u547D\u7684 75%\uFF0C\u654C\u5C06\u4E3A 14%\u3002" },
        \u516B\u5366\u9635: { name: "\u5B9A\u519B", cd: 39, passive: "\u805A\u7075\u683C\u4E0A\u7684\u5175\u5C06\u653B\u901F\u7FFB\u500D\u3002", effect: "\u89E3\u9664\u5C01\u51BB\u3001\u6253\u65AD\u6240\u6709\u654C\u5C06\u8BFB\u6761\uFF0C\u5E76\u4F7F\u5168\u4F53\u654C\u4EBA\u505C\u6B65 3 \u79D2\u3002" },
        \u864E\u7262\u5173: { name: "\u843D\u77F3", cd: 45, passive: "\u5175\u5C06\u5BF9\u654C\u5C06\u9020\u6210\u7684\u4F24\u5BB3\u63D0\u9AD8 25%\u3002", effect: "\u51FB\u6E83\u6700\u9760\u524D\u7684 7 \u540D\u666E\u901A\u654C\u4EBA\uFF0C\u53E6\u5BF9\u573A\u4E0A\u6BCF\u4F4D\u654C\u5C06\u9020\u6210 18% \u6700\u5927\u751F\u547D\u7684\u4F24\u5BB3\u3002" }
      };
      const bonds = [
        ["\u8700\u6C49\u53CC\u96C4", "\u8D75\u4E91", "\u5F20\u98DE", "\u4E24\u4EBA\u653B\u901F\u63D0\u9AD8 25%", (t) => t.cd /= 1.25],
        ["\u5CB3\u5BB6\u7236\u5B50", "\u5CB3\u98DE", "\u5CB3\u4E91", "\u4E24\u4EBA\u5BF9\u654C\u5C06\u589E\u4F24 50%", (t) => t.vsBoss *= 1.5],
        ["\u8BD7\u5251\u53CC\u7EDD", "\u674E\u767D", "\u767D\u8D77", "\u4E24\u4EBA\u653B\u51FB\u65E0\u89C6\u62A4\u7532", (t) => t.piercing = true],
        ["\u8BD7\u9152\u77E5\u4EA4", "\u674E\u767D", "\u675C\u752B", "\u4E24\u4EBA\u6280\u80FD\u51B7\u5374\u7F29\u77ED 28%", (t) => t.skillCd *= 0.72],
        ["\u6843\u56ED\u7ED3\u4E49", "\u5173\u7FBD", "\u5F20\u98DE", "\u4E24\u4EBA\u5BF9\u53D7\u63A7\u654C\u4EBA\u589E\u4F24 55%", (t) => t.hunter = true],
        ["\u6C49\u521D\u8C0B\u65AD", "\u97E9\u4FE1", "\u5F20\u826F", "\u4E24\u4EBA\u5C04\u7A0B\u589E\u52A0 0.55 \u683C", (t) => t.range += 0.55],
        ["\u695A\u6C49\u4E89\u96C4", "\u9879\u7FBD", "\u97E9\u4FE1", "\u4E24\u4EBA\u653B\u51FB\u63D0\u9AD8 32%", (t) => t.damage *= 1.32],
        ["\u8FB9\u5173\u98DE\u5C06", "\u674E\u7267", "\u674E\u5E7F", "\u4E24\u4EBA\u666E\u653B\u5C04\u7A0B\u589E\u52A0 0.6 \u683C", (t) => t.range += 0.6],
        ["\u884C\u519B\u7834\u88AD", "\u674E\u4FE1", "\u674E\u9756", "\u4E24\u4EBA\u6280\u80FD\u51B7\u5374\u7F29\u77ED 25%", (t) => t.skillCd *= 0.75],
        ["\u98CE\u96F7\u5E76\u8D77", "\u675C\u7267", "\u5F20\u89D2", "\u4E24\u4EBA\u653B\u51FB\u63D0\u9AD8 30%", (t) => t.damage *= 1.3],
        ["\u5A01\u9707\u534E\u590F", "\u5173\u7FBD", "\u5F20\u8FBD", "\u4E24\u4EBA\u653B\u51FB\u901F\u5EA6\u63D0\u9AD8 22%", (t) => t.cd /= 1.22]
      ].map(([name, a, b, desc, apply]) => ({ name, a, b, desc, apply }));
      const awakenings = {
        \u8D75\u4E91: ["\u5E38\u80DC\u5C06\u519B", "\u6CBF\u5168\u8DEF\u5F80\u8FD4\u8D2F\u7A7F\u4E03\u67AA\u3002\u9F99\u80C6\u4FDD\u7559\u81F3\u672C\u5C06\u79BB\u9635\u3002", "path"],
        \u5CB3\u4E91: ["\u53CC\u9524\u9547\u5CB3", "\u540C\u65F6\u7834\u7532 5 \u79D2\uFF0C\u9707\u788E\u7684\u62A4\u7532\u503C\u4E5F\u8BA1\u5165\u9707\u7206\u4F24\u5BB3\u3002", "shatter"],
        \u5CB3\u98DE: ["\u6B66\u7A46", "\u8DE8\u5168\u56FE\u8FFD\u51FB\u654C\u5C06\u3002\u76F4\u6363\u9EC4\u9F99\u5F15\u7206\u7834\u654C\uFF0C\u6BCF\u5C42\u53E6\u6263 1.2% \u6700\u5927\u751F\u547D\u3002", "falcon"],
        \u5F20\u98DE: ["\u4E07\u4EBA\u654C", "\u65AD\u6865\u805A\u62E2\u534A\u5F84\u6269\u5927 50%\uFF0C\u5B9A\u8EAB\u7ED3\u675F\u540E 3 \u79D2\u5185\u654C\u4EBA\u65E0\u6CD5\u52A0\u901F\u6216\u75BE\u9A70\u3002", "bridge"],
        \u5F20\u8FBD: ["\u53E4\u4E4B\u53EC\u864E", "\u7A81\u88AD\u589E\u81F3 6 \u4EBA\u3002\u6280\u80FD\u540E 3 \u79D2\u4FDD\u6301\u6EE1\u5C42\u653B\u901F\u3002", "vanguard"],
        \u5F20\u826F: ["\u7559\u4FAF", "\u53F7\u4EE4\u8986\u76D6\u5168\u573A\u3002\u6240\u6709\u80FD\u653B\u51FB\u4E14\u6709\u76EE\u6807\u7684\u53D7\u4EE4\u5175\u5C06\u7ACB\u5373\u9F50\u5C04\u4E00\u6B21\uFF0C\u4E0D\u6D88\u8017\u666E\u653B\u8FDB\u5EA6\u3002", "guide"],
        \u5F20\u89D2: ["\u82CD\u5929\u5DF2\u6B7B", "\u5929\u96F7\u589E\u81F3 12 \u5F39\uFF0C\u5141\u8BB8\u6298\u8FD4\u3002\u5373\u4F7F\u53EA\u6709\u4E00\u4E2A\u76EE\u6807\u4E5F\u53EF\u843D\u6EE1\u5341\u4E8C\u9053\u3002", "storm"],
        \u674E\u767D: ["\u8C2A\u4ED9", "\u9189\u5251\u4E2D\u7684\u7A7F\u7532\u5251\u6C14\u8986\u76D6\u5168\u56FE\u3002\u9189\u5251\u6BCF\u51FB\u7834 3 \u654C\u5EF6\u957F 0.5 \u79D2\uFF0C\u6700\u591A\u5EF6\u957F 2 \u79D2\u3002", "poet"],
        \u767D\u8D77: ["\u6740\u795E", "\u6BCF 10 \u5C42\u6740\u610F\u653B\u51FB +12%\uFF0C\u4E0A\u9650 +240%\u3002\u6BCF\u6B21\u547D\u4E2D\u65A9\u6740\u4F59\u8840\u4E0D\u8D85\u8FC7 40% \u7684\u666E\u901A\u654C\u4EBA\u548C 20% \u7684\u654C\u5C06\u3002", "execute"],
        \u674E\u5E7F: ["\u98DE\u5C06\u519B", "\u666E\u653B\u5FFD\u7565\u4E00\u534A\u62A4\u7532\u3002\u8D2F\u65E5\u7BAD\u65E0\u89C6\u62A4\u7532\uFF0C\u547D\u4E2D\u9996\u654C\u540E\u6298\u5411\u6765\u8DEF\uFF0C\u6CBF\u8DEF\u518D\u8D2F\u7A7F\u4E00\u6B21\u3002", "sun"],
        \u674E\u7267: ["\u9547\u5317\u826F\u5C06", "\u7BAD\u9635\u534A\u5F84\u4ECE 1.8 \u6269\u81F3 2.4 \u683C\uFF0C\u9635\u5185\u654C\u519B\u53D7\u5230\u7684\u63A7\u5236\u65F6\u957F\u589E\u52A0 35%\u3002", "frontier"],
        \u674E\u4FE1: ["\u9510\u58EB\u5954\u88AD", "\u7834\u88AD\u81F3\u591A\u8FDE\u8FFD 6 \u8F6E\uFF0C\u6BCF\u591A\u4E00\u8F6E\u4F24\u5BB3\u518D\u52A0 20%\u3002", "pursuit"],
        \u674E\u9756: ["\u536B\u516C\u5175\u6CD5", "\u6E83\u4E71\u81F3\u5C11\u8986\u76D6\u534A\u573A\u654C\u519B\u3002\u6E83\u4E71\u8005\u9635\u4EA1\u65F6\uFF0C\u5468\u56F4 2.6 \u683C\u5175\u5C06\u52A0\u901F 2 \u79D2\u3002", "stratagem"],
        \u97E9\u4FE1: ["\u5175\u4ED9", "\u6BCF\u8F6E\u57CB\u4E24\u9635\uFF0C\u6700\u591A\u50A8\u5907 6 \u9635\uFF0C\u5F15\u7206\u65F6\u989D\u5916\u51FB\u9000 1 \u683C\u3002", "mines"],
        \u675C\u7267: ["\u4E1C\u98CE\u7834", "\u4F20\u67D3\u7684\u771F\u706B\u65E0\u89C6\u62A4\u7532\uFF0C\u9635\u4EA1\u65F6\u7684\u706B\u7206\u4F24\u5BB3\u7FFB\u500D\u3002", "blaze"],
        \u675C\u752B: ["\u8BD7\u5723", "\u6625\u96E8\u8986\u76D6\u5168\u56FE\uFF0C\u5168\u519B\u52A0\u901F 3 \u79D2\uFF0C\u6218\u573A\u6218\u6CD5\u51B7\u5374\u51CF\u5C11 3 \u79D2\u3002", "spring"],
        \u5173\u7FBD: ["\u6B66\u5723", "\u6BCF\u65A9\u4E00\u654C\u591A\u5F97 2 \u6843\u3002\u65A9\u6740\u654C\u5C06\u518D\u5F97 15 \u6843\uFF0C\u7ACB\u5373\u5237\u65B0\u8FC7\u5173\u65A9\u5C06\u3002", "saint"],
        \u9879\u7FBD: ["\u897F\u695A\u9738\u738B", "\u5BF9\u8DEF\u7EBF\u540E\u534A\u7A0B\u7684\u654C\u4EBA\u72C2\u6012\u589E\u4F24 40%\u3002\u6380\u98DE\u5FFD\u7565\u4E00\u534A\u97E7\u6027\u3002", "overlord"]
      };
      const awakening = (t) => awakenings[t.k];
      function generate(map, random) {
        const { open, path } = map, { land, gold, edge } = mapStats(path);
        const ground = Array(FIELD).fill("");
        function place(type, preferred) {
          const free = (i2) => !open[i2] && !ground[i2];
          let pool = preferred.filter(free);
          if (!pool.length && type === "rock") {
            const pair = map.starts?.slice(0, 2) || [];
            pool = land.filter((i2) => free(i2) && !gold.includes(i2) && !near[i2].some((j) => open[j]));
            if (!pool.length) pool = land.filter((i2) => free(i2) && !gold.includes(i2) && !near[i2].some((j) => pair.includes(j)));
          } else if (!pool.length) pool = land.filter(free);
          const i = pick(pool, random);
          if (i !== void 0) ground[i] = type;
        }
        place("focus", gold);
        place("high", edge.filter((i) => !gold.includes(i) && near[i].some((j) => !path.includes(j))));
        place("rock", land.filter((i) => !gold.includes(i) && !near[i].some((j) => open[j]) && !edge.includes(i)));
        place("chest", edge.filter((i) => !gold.includes(i)));
        return { ground, field: pick(Object.keys(battlefields), random), tactic: 16 };
      }
      function components(towers, byCell, slots, hubStar) {
        let longest = 0;
        const seen = /* @__PURE__ */ new Set(), groups = [];
        for (const t of towers) {
          if (!t.hero || t.disabled || seen.has(t)) continue;
          const team = [t];
          seen.add(t);
          for (let q = 0; q < team.length; q++) {
            const h = team[q];
            for (const i of [h.left, h.right]) for (const u of byCell[i]) {
              if (u.hero && !u.disabled && !seen.has(u)) {
                seen.add(u);
                team.push(u);
              }
            }
          }
          const mult = 1.28 ** (team.length - 1);
          groups.push(team);
          longest = Math.max(longest, team.length);
          for (const v of team) {
            v.camp = team.length;
            v.mult = mult;
            v.damage *= mult;
            const ends = [v.left, v.right];
            v.hubs = ends.filter((i) => new Set(byCell[i].filter((u) => u.hero && !u.disabled).map((u) => u.k)).size >= 2);
            if (v.hubs.some((i) => slots[i].lv >= hubStar) || ends.every((i) => slots[i].lv === MAX_STAR)) {
              v.awake = awakening(v);
              v.skillCd *= 0.8;
            }
          }
        }
        return { groups, longest };
      }
      function tethers(towers, byCell, path, ground, slots) {
        const edges = /* @__PURE__ */ new Map(), road = new Set(path);
        for (const t of towers.filter((v) => v.def.style === "rope" && !v.disabled)) {
          const start = t.left;
          for (const delta of [-COLS, COLS, -1, 1]) {
            const crossing = [];
            for (let d = 1; d <= t.range; d++) {
              const end = start + d * delta;
              if (end < 0 || end >= FIELD || Math.abs(delta) === 1 && row(end) !== row(start) || ground[end] === "rock") break;
              if (road.has(end)) {
                crossing.push(path.indexOf(end));
                continue;
              }
              if (!slots[end]) continue;
              const anchor = byCell[end].find((v) => !v.hero && !v.disabled);
              if (crossing.length && anchor) {
                const key = [Math.min(start, end), Math.max(start, end)].join(".");
                const slow = 0.55 + 0.04 * (slots[start].lv - 1);
                if (!edges.has(key) || edges.get(key).slow < slow) edges.set(key, { start, end, crossing, slow });
              }
              break;
            }
          }
        }
        return [...edges.values()];
      }
      function evaluate(towers, byCell, slots, path, state = {}, terms = {}) {
        const { ground = [], frozen = [], field } = state;
        const live = /* @__PURE__ */ new Set(), buffs = [], advisors = [];
        for (const t of towers) {
          t.disabled = !!(frozen[t.left] || frozen[t.right]);
          t.bonds = [];
          t.hubs = [];
          t.camp = 1;
          t.mult = 1;
          t.vsBoss = field === "\u864E\u7262\u5173" ? 1.25 : 1;
          t.ground = [...new Set([ground[t.left], ground[t.right]].filter(Boolean))];
          if (terms.join && t.ground.some((k) => k === "high" || k === "focus")) {
            t.ground = ["high", "focus"];
            t.royal = "\u69AB\u536F";
          }
          if (t.ground.includes("high")) t.range += 0.65;
          if (t.ground.includes("focus")) {
            t.cd /= field === "\u516B\u5366\u9635" ? 2 : 1.35;
            t.skillCd /= 1.2;
          }
          if (t.disabled) continue;
          if (t.hero) live.add(t.k);
          if (t.def.style === "advisor") advisors.push(t);
        }
        const camps2 = components(towers, byCell, slots, terms.hubStar || HUB_STAR);
        for (const bond of bonds) {
          if (!live.has(bond.a) || !live.has(bond.b)) continue;
          const half = towers.filter((t) => !t.disabled && (t.k === bond.a || t.k === bond.b));
          buffs.push({ bond, from: half.find((t) => t.k === bond.a), to: half.find((t) => t.k === bond.b) });
          for (const t of half) {
            t.bonds.push(bond);
            bond.apply(t);
          }
        }
        for (const t of towers) {
          if (!t.disabled && !t.def.support) {
            if (terms.couplet && t.camp > 1) {
              t.cd /= 1.25;
              t.range += 0.4;
              t.royal = "\u5BF9\u53E5";
            }
            if (terms.escort && !t.hero && state.life < terms.life) {
              t.cd /= 1 + 0.25 * (terms.life - state.life);
              t.royal = "\u62A4\u9A7E";
            }
            const levels = advisors.filter((a) => dist2(a, t) <= a.range ** 2).map((a) => slots[a.left].lv);
            t.advice = Math.max(0, ...levels);
            if (t.advice) {
              t.damage *= 1.2 + 0.06 * (t.advice - 1);
              t.cd /= 1.15 + 0.04 * (t.advice - 1);
            }
          }
          t.coverage = path.filter((i) => dist2(t, point(i)) <= t.range * t.range);
        }
        const ropes = tethers(towers, byCell, path, ground, slots);
        return { towers, byCell, ...camps2, buffs, ropes };
      }
      function furyBonus(t) {
        return t.k === "\u767D\u8D77" ? Math.min(20, Math.floor((t.clock?.fury || 0) / 10)) * (t.awake ? 0.12 : 0.06) : 0;
      }
      function attackRate(t) {
        const c = t.clock;
        if (!c) return 1;
        const personal = t.k === "\u8D75\u4E91" ? 1 + 0.05 * (c.dragon || 0) : t.k === "\u5F20\u8FBD" ? 1 + (c.rapidMax ? 1 : Math.min(1, 0.12 * (c.crowd || 0))) : c.drunk ? 2 : 1;
        return personal * (c.rapid ? 1 / 0.65 : 1);
      }
      function bonuses(t) {
        if (t.disabled) return [];
        const b = t.base, items = [];
        function gain(icon, label, ratio) {
          if (ratio > 1.001) items.push({ icon, label, value: "+" + Math.round(100 * (ratio - 1)) + "%" });
        }
        if (!t.def.support) {
          gain("power", "\u653B\u51FB", t.damage * (1 + furyBonus(t)) / b.damage);
          gain("swift", "\u653B\u901F", b.cd / t.cd * attackRate(t));
          if (t.skillCd < b.skillCd) items.push({ icon: "clock", label: "\u6280\u80FD\u51B7\u5374", value: "\u2212" + Math.round(100 * (1 - t.skillCd / b.skillCd)) + "%" });
          if (t.piercing) items.push({ icon: "sword", label: "\u65E0\u89C6\u62A4\u7532", value: "" });
          if (t.hunter) items.push({ icon: "sword", label: "\u5BF9\u53D7\u63A7\u654C\u519B", value: "+55%" });
          gain("flag", "\u5BF9\u654C\u5C06", t.vsBoss);
        }
        if (t.range > b.range) items.push({ icon: "sight", label: t.def.support ? "\u8303\u56F4" : "\u5C04\u7A0B", value: "+" + +(t.range - b.range).toFixed(2) + " \u683C" });
        return items;
      }
      function targetCells(game, skill) {
        const active = game.byCell.flatMap((ts, i) => ts.some((t) => !t.disabled) && (skill === "sima" || !game.s.slots[i]?.stele) ? [i] : []);
        const cells = shuffle(active, () => game.traffic());
        if (skill === "blaze") {
          const rank = (i) => game.byCell[i].length * 10 + game.s.slots[i].lv;
          return cells.sort((a, b) => rank(b) - rank(a)).slice(0, 1);
        }
        if (skill === "riot") return cells.slice(0, 4);
        if (skill === "howl") {
          const high = cells.filter((i) => game.s.slots[i].lv > 1);
          return high.slice(0, Math.min(4, Math.ceil(high.length / 2)));
        }
        return skill === "sima" ? cells.slice(0, 2) : [];
      }
      function atRisk(slots, skill, targets) {
        const occupied = targets.filter((i) => slots[i] && (skill === "sima" || !slots[i].stele) && (skill !== "howl" || slots[i].lv > 1));
        return skill === "riot" && occupied.length < 2 ? [] : occupied;
      }
      function disrupt(game, skill, targets) {
        const s = game.s, cells = atRisk(s.slots, skill, targets);
        if (skill === "blaze") {
          for (const i of cells) s.slots[i] = null;
        } else if (skill === "riot" && cells.length > 1) {
          const cards = cells.map((i) => s.slots[i]);
          cells.forEach((i, n) => s.slots[i] = cards[(n + 1) % cells.length]);
        } else if (skill === "howl") {
          for (const i of cells) s.slots[i].lv = Math.max(1, s.slots[i].lv - 1);
        } else if (skill === "sima") {
          for (const i of targets) s.frozen[i] = 4.5;
        } else return;
        game.refreshField();
      }
      function useTactic(game) {
        const s = game.s, def = game.terms.tactic;
        if (s.phase !== "fight" || s.tactic > 0) return false;
        const targets = s.mobs.filter((m) => m.hp > 0);
        if (!targets.length) return false;
        s.tactic = def.cd;
        if (s.field === "\u5B98\u6E21") {
          for (const m of targets) game.burn(m, 4, m.max * (m.k === "\u5C06" ? 0.14 : 0.75) / 4, true);
        } else if (s.field === "\u516B\u5366\u9635") {
          s.frozen.fill(0);
          for (const m of targets) {
            if (m.k === "\u5C06" && m.prep) {
              m.prep = 0;
              m.cells = [];
              m.bossCd = game.bossDelay(game.bossDef(m));
            }
            m.rage = 0;
            m.stun = Math.max(game.duration(m, 3), m.stun);
          }
          game.refreshField();
        } else {
          let left = 7;
          for (const m of targets) {
            if (m.k === "\u5C06") game.damageByLife(m, m.max * 0.18);
            else if (left > 0) {
              left--;
              game.damageMob(m, 0, null, true, 1, true);
            }
          }
          s.mobs = s.mobs.filter((m) => m.hp > 0);
        }
        if (game.terms.edict) {
          for (const m of targets) if (m.hp > 0) m.weaken = Math.max(m.weaken, 6);
          let ready = 0, orders = 0;
          if (game.terms.order) {
            for (const t of game.towers) if (t.hero && !t.disabled) {
              if (t.clock.skill > 0) ready++;
              if (!t.clock.order) orders++;
              t.clock.skill = 0;
              t.clock.order = true;
            }
          }
          game.emit("perk", { key: "edict", ready, orders });
        }
        game.emit("tactic", { targets, name: def.name, field: s.field });
        return true;
      }
      const camps = { HUB_STAR, terrain, battlefields, generate, evaluate, attackRate, furyBonus, bonuses, targetCells, atRisk, disrupt, useTactic, bonds, awakening };
      if (common) module.exports = camps;
      else Object.assign(root.Changban, camps);
    })(globalThis);
  }
});

// src/court.js
var require_court = __commonJS({
  "src/court.js"(exports, module) {
    (function(root) {
      "use strict";
      const common = typeof module !== "undefined" && module.exports;
      const { has, foes, bosses, atRisk, dist2 } = common ? { ...require_field(), ...require_units(), ...require_camps() } : root.Changban;
      const rulers = {
        han: {
          name: "\u963F\u6597",
          title: "\u8700\u540E\u4E3B",
          crest: "\u8700",
          price: 0,
          style: "\u5B88\u57CE",
          icon: "guard",
          desc: "\u6BCF\u5931\u53BB 1 \u70B9\u4F53\u529B\uFF0C\u83B7\u5F97\u6362\u724C\u4EF7\u4E09\u5206\u4E4B\u4E00\u7684\u6843\u5B50\u3002\u5176\u4ED6\u56FD\u541B\u4E3A\u56DB\u5206\u4E4B\u4E00\u3002",
          third: ["\u7F13\u5175", "\u9760\u8FD1\u738B\u57CE\u7684\u9752\u8272\u8DEF\u6BB5\uFF0C\u5175\u5C06\u76F4\u63A5\u4F24\u5BB3 +45%\u3002\u53D7\u4F24\u5B58\u6D3B\u65F6\uFF0C\u4F59\u654C\u505C\u6B65 3 \u79D2\u3002"],
          fifth: ["\u62A4\u9A7E", "\u6BCF\u7F3A 1 \u70B9\u4F53\u529B\uFF0C\u5200\u3001\u67AA\u3001\u5F13\u3001\u9A91\u653B\u901F\u63D0\u9AD8 25%\u3002\u4F53\u529B\u6062\u590D\u65F6\u540C\u6B65\u56DE\u843D\u3002"]
        },
        shu: {
          name: "\u674E\u715C",
          title: "\u5357\u5510\u540E\u4E3B",
          crest: "\u8BCD",
          price: 90,
          style: "\u8FDE\u8425",
          icon: "knot",
          desc: "\u5F00\u5C40\u7559\u724C\u4F4D\u6709\u4E00\u5F20\u300C\u5F71\u300D\uFF0C\u80FD\u590D\u5236\u540C\u661F\u5175\u724C\u6216\u5C06\u5B57\u3002",
          third: ["\u5BF9\u53E5", "\u8FDE\u8425\u6B66\u5C06\u653B\u901F +25%\uFF0C\u5C04\u7A0B +0.4 \u683C\u3002\u65AD\u5F00\u5373\u5931\u6548\u3002"],
          fifth: ["\u53E0\u97F5", "\u4E24\u4F4D\u4E0D\u540C\u6B66\u5C06\u5171\u7528\u4E00\u4E2A 2 \u661F\u5B57\uFF0C\u5C31\u80FD\u4E00\u8D77\u89C9\u9192\u3002"]
        },
        wei: {
          name: "\u5218\u6052",
          title: "\u6C49\u6587\u5E1D",
          crest: "\u6C49",
          price: 130,
          style: "\u5F81\u5175",
          icon: "camp",
          desc: "\u57FA\u7840\u4F53\u529B 4 \u70B9\u3002\u524D 10 \u6279\u56FA\u5B9A 20 \u6843\uFF0C\u4E4B\u540E\u6BCF\u6279\u6DA8 4 \u6843\uFF0C\u76F4\u81F3\u5E38\u4EF7\u3002",
          third: ["\u8F7B\u5FAD", "\u6BCF\u6362 3 \u6279\uFF0C\u8FD4\u8FD8\u5F53\u6279\u4E00\u534A\u6843\u5B50\uFF0C\u5411\u4E0B\u53D6\u6574\u3002"],
          fifth: ["\u7CBE\u7EC3", "\u8FD4\u6843\u65F6\u6700\u591A\u4E24\u5F20\u724C\u989D\u5916\u5347 1 \u661F\u3002\u4F18\u5148\u94A6\u70B9\u724C\uFF0C\u8DF3\u8FC7\u94F2\u4E0E\u5F71\u3002"]
        },
        wu: {
          name: "\u6731\u7531\u6821",
          title: "\u660E\u71B9\u5B97",
          crest: "\u5DE5",
          price: 150,
          style: "\u8425\u9020",
          icon: "shovel",
          desc: "\u5F00\u5C40\u7559\u724C\u4F4D\u6709\u4E00\u628A\u94F2\u3002\u9053\u8DEF\u65C1\u591A\u4E00\u5904\u9AD8\u53F0\u6216\u805A\u7075\u683C\u3002",
          third: ["\u7B51\u53F0", "\u4EB2\u624B\u6316\u5F00\u7684\u524D\u4E24\u5757\u666E\u901A\u5730\u53D8\u6210\u9AD8\u53F0\u3002\u7279\u6B8A\u5730\u5F62\u4E0D\u5360\u6B21\u6570\u3002"],
          fifth: ["\u69AB\u536F", "\u9AD8\u53F0\u548C\u805A\u7075\u683C\u540C\u65F6\u63D0\u4F9B\u4E24\u79CD\u589E\u76CA\u3002\u540C\u4E00\u6B66\u5C06\u7684\u540C\u7C7B\u6548\u679C\u4E0D\u53E0\u52A0\u3002"]
        },
        wuhou: {
          name: "\u6B66\u66CC",
          title: "\u6B66\u5468\u5973\u7687",
          crest: "\u8BCF",
          price: 180,
          style: "\u6218\u6CD5",
          icon: "fan",
          desc: "\u5F00\u6218\u5373\u53EF\u65BD\u6CD5\u3002\u6BCF\u51FB\u9000\u4E00\u540D\u654C\u5C06\uFF0C\u5F53\u524D\u6218\u6CD5\u51B7\u5374\u51CF 15 \u79D2\u3002",
          third: ["\u6025\u8BCF", "\u6218\u6CD5\u51B7\u5374\u518D\u7F29\u77ED 25%\u3002\u65BD\u6CD5\u540E\u573A\u4E0A\u4F59\u654C\u53D7\u5230\u7684\u5175\u5C06\u4F24\u5BB3\u63D0\u9AD8 40%\uFF0C\u6301\u7EED 6 \u79D2\u3002"],
          fifth: ["\u6555\u4EE4", "\u65BD\u6CD5\u540E\uFF0C\u51FA\u6218\u6B66\u5C06\u6280\u80FD\u7ACB\u523B\u5C31\u7EEA\uFF0C\u4E0B\u6B21\u51FA\u62DB\u514D\u51B7\u5374\u3002\u6BCF\u5C06\u6700\u591A\u5B58\u4E00\u9053\u4EE4\u3002"]
        }
      };
      const startFood = (level) => level >= 4 ? 30 : level >= 2 ? 24 : 22;
      function promotion(id, level) {
        const r = rulers[id];
        return [
          null,
          [r.style, r.desc],
          ["\u5907\u7CAE", "\u5F00\u5C40\u6843\u5B50\u4ECE 22 \u589E\u81F3 24 \u679A\u3002"],
          r.third,
          ["\u589E\u63F4", "\u5F00\u5C40\u6843\u5B50\u4ECE 24 \u589E\u81F3 30 \u679A\u3002\u6BCF\u5931\u53BB 1 \u70B9\u4F53\u529B\uFF0C\u9A70\u63F4\u989D\u5916\u7ED9 2 \u6843\u3002"],
          r.fifth
        ][level];
      }
      function talents(run) {
        const level = run && !run.pure ? run.rank : 1, id = run?.ruler;
        const third = level >= 3, fifth = level >= 5;
        return {
          hold: third && id === "han",
          escort: fifth && id === "han",
          couplet: third && id === "shu",
          rhyme: fifth && id === "shu",
          rebate: third && id === "wei",
          drill: fifth && id === "wei",
          build: third && id === "wu",
          join: fifth && id === "wu",
          edict: third && id === "wuhou",
          order: fifth && id === "wuhou"
        };
      }
      const GUARD_TIME = 3.6;
      function newCourt() {
        return { ruler: "han", aid: 0, used: false, line: null, routed: 0 };
      }
      function validCourt(c, last) {
        const count = (n) => Number.isSafeInteger(n) && n >= 0;
        return !!c && typeof c.ruler === "string" && has(rulers, c.ruler) && count(c.aid) && count(c.routed) && typeof c.used === "boolean" && (c.used || c.routed === 0) && (c.line === null || c.used && Number.isFinite(c.line) && c.line > 0 && c.line <= last);
      }
      const reliefPerLife = (price, ruler = "han", rank = 1) => Math.ceil(price / (ruler === "han" ? 3 : 4)) + (rank >= 4 ? 2 : 0);
      function defend(game, dt) {
        const { s } = game, c = s.court, last = s.path.length - 1;
        if (c.line !== null) c.line = Math.max(0, c.line - last * dt / GUARD_TIME);
        const routed = [], before = s.life;
        s.mobs = s.mobs.filter((m) => {
          if (m.hp <= 0) return false;
          if (c.line !== null && m.d >= c.line) {
            routed.push(m);
            return false;
          }
          if (m.d < last) return true;
          if (!s.life) return false;
          const harm = Math.min(s.life, foes[m.k].harm);
          if (harm === s.life && !c.used && game.terms.guard) {
            c.used = true;
            c.line = last;
            routed.push(m);
            game.emit("guard", {});
            return false;
          }
          const aid = harm * reliefPerLife(game.cost, c.ruler, s.run?.rank);
          s.life -= harm;
          s.food += aid;
          c.aid += aid;
          game.emit("leak", { m, harm, aid });
          return false;
        });
        if (s.life && s.life < before && game.terms.hold) {
          for (const m of s.mobs) m.stun = Math.max(game.duration(m, 3), m.stun);
          if (game.terms.escort) game.refreshField();
          game.emit("perk", { key: "hold" });
        }
        if (routed.length) {
          c.routed += routed.length;
          game.emit("rout", { targets: routed });
        }
        if (c.line === 0) {
          c.line = null;
          game.emit("guardEnd", { count: c.routed });
        }
      }
      function marchSpeed(s, m) {
        const skill = bosses[m.boss]?.skill;
        let speed = m.speed;
        if (!m.blocked && skill === "lubu" && m.hp <= m.max * 0.5) speed *= 1.35;
        if (!m.blocked && skill === "dongzhuo" && m.shield) speed *= 1.3;
        if (m.haste && !m.blocked && !m.chaos) speed *= m.k === "\u75BE" ? 1.45 : 1.4;
        if (!m.rage) {
          const trap = s.zones.some((z) => z.style === "ambush" && dist2(m, z) <= z.r * z.r);
          speed *= 1 - Math.max(m.ropeSlow, trap ? 0.6 : 0, m.exposed ? 0.65 : m.slow || m.dread ? 0.45 : m.chill ? 0.2 : 0) * (1 - m.tenacity);
        }
        return speed;
      }
      function tacticHint(game, approaching = false) {
        const s = game.s;
        if (s.phase !== "fight" || s.tactic > 0 || s.court.line !== null || !s.mobs.length) return "";
        const hold = s.field === "\u516B\u5366\u9635", fire = s.field === "\u5B98\u6E21", last = s.path.length - 1;
        const seconds = (fire ? 6.5 : 3.8) + (s.life <= 2 ? 1 : 0);
        for (const m of s.mobs) {
          if (m.hp <= 0) continue;
          const skill = bosses[m.boss]?.skill;
          if (hold && m.prep && atRisk(s.slots, skill, m.cells).length) return "\u6253\u65AD\u654C\u5C06";
          const lane = Math.min(m.d, m.returnLane ?? m.d);
          if (last - lane > seconds * m.speed * 2 + 3.3) continue;
          const jump = skill === "lubu" && m.prep && !m.blocked ? 3.3 : 0;
          const left = Math.max(0, last - lane - jump), wait = m.stun + m.prep;
          const speed = marchSpeed(s, m);
          const base = m.haste && !m.blocked && !m.chaos ? speed / (m.k === "\u75BE" ? 1.45 : 1.4) : speed;
          const fast = Math.max(0, m.haste - wait), sprint = Math.min(fast, left / speed);
          const eta = wait + sprint + Math.max(0, left - sprint * speed) / base;
          if (eta <= seconds || approaching && wait + left / m.speed <= seconds + 1.6) return "\u654C\u519B\u903C\u57CE";
        }
        return "";
      }
      const court = { rulers, promotion, startFood, talents, newCourt, validCourt, GUARD_TIME, reliefPerLife, defend, marchSpeed, tacticHint };
      if (common) module.exports = court;
      else Object.assign(root.Changban, court);
    })(globalThis);
  }
});

// src/war.js
var require_war = __commonJS({
  "src/war.js"(exports, module) {
    (function(root) {
      "use strict";
      const common = typeof module !== "undefined" && module.exports;
      const C = common ? { ...require_field(), ...require_units() } : root.Changban;
      const { glyphs, FIELD, near, mapStats, pick, stepRandom } = C;
      const sources = [...C.names, ...C.basics, "\u6218\u6CD5"];
      const featLabels = {
        \u767D\u8D77: "\u6740\u610F\u5CF0\u503C",
        \u9879\u7FBD: "\u649E\u51FB\u547D\u4E2D",
        \u8D75\u4E91: "\u9F99\u80C6\u5CF0\u503C",
        \u674E\u5E7F: "\u8D2F\u65E5\u547D\u4E2D",
        \u5CB3\u98DE: "\u5F15\u7206\u7834\u654C",
        \u674E\u767D: "\u9189\u5251\u51FB\u7834",
        \u674E\u4FE1: "\u6700\u957F\u8FDE\u8FFD",
        \u97E9\u4FE1: "\u4F0F\u5175\u5F15\u7206",
        \u674E\u7267: "\u7BAD\u521B\u53E0\u5C42",
        \u675C\u7267: "\u4F20\u706B\u6B21\u6570",
        \u5CB3\u4E91: "\u9707\u788E\u76FE\u503C",
        \u5F20\u98DE: "\u805A\u62E2\u4EBA\u6B21",
        \u5F20\u8FBD: "\u80C6\u5BD2\u4EBA\u6B21",
        \u5F20\u89D2: "\u6253\u65AD\u84C4\u529B",
        \u674E\u9756: "\u6E83\u4E71\u4EBA\u6B21",
        \u5173\u7FBD: "\u989D\u5916\u83B7\u6843",
        \u675C\u752B: "\u8BD7\u97F5\u6388\u4E88",
        \u5F20\u826F: "\u53D7\u4EE4\u4EBA\u6B21"
      };
      function tally(s, key) {
        if (!sources.includes(key)) return;
        const war2 = s.war ??= {};
        return war2[key] ??= { damage: 0, kills: 0, crits: 0, casts: 0, feat: 0 };
      }
      function feat(s, t, n = 1, peak = false) {
        const a = tally(s, t.k);
        a.feat = peak ? Math.max(a.feat, n) : a.feat + n;
      }
      function ranking(s) {
        const list = Object.entries(s.war || {}).map(([name, a]) => ({ name, ...a }));
        return list.sort((a, b) => b.damage - a.damage || b.kills - a.kills || b.casts - a.casts);
      }
      const steleChance = 0.4;
      function placeStele(s) {
        const rng = { v: Math.imul(s.seed ^ 2443324124, 2654435761) >>> 0 }, random = () => stepRandom(rng, "v");
        if (s.seed === 392508 || random() >= steleChance) return;
        const { gold, road } = mapStats(s.path);
        const options = [];
        for (const i2 of gold) {
          if (s.open[i2] || s.ground[i2] || near[i2].some((j) => s.open[j])) continue;
          const land = near[i2].filter((j) => !road.has(j) && s.ground[j] !== "rock");
          const before = land.filter((j) => j < i2).length, after = land.length - before;
          const letters2 = [];
          if (after === 2) letters2.push("\u674E", "\u5F20", "\u5CB3", "\u675C");
          if (before === 2) letters2.push("\u98DE", "\u4E91", "\u4FE1", "\u7FBD", "\u7267");
          if (before && after) letters2.push("\u767D");
          if (letters2.length) options.push({ i: i2, letters: letters2 });
        }
        if (!options.length) return;
        const { i, letters } = pick(options, random);
        s.open[i] = true;
        s.slots[i] = { k: pick(letters, random), lv: 2, id: ++s.id, stele: true };
      }
      const number = (x) => Number.isFinite(x) && x >= 0 && x < 1e90;
      const count = (x) => Number.isSafeInteger(x) && x >= 0;
      const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
      const fields = (o, names) => names.every((k) => o[k] === void 0 || number(o[k]));
      const clockNums = ["fury", "dragon", "idle", "prey", "breaks", "wine", "drunk", "toasts", "extra", "rapidMax", "refunds", "crowd", "versePower"];
      const mobNums = ["chill", "wound", "wounds", "blocked", "dread", "chaos", "noHeal", "exposed", "inspire", "returnLane"];
      function validCombat(s) {
        if (s.war !== void 0) {
          if (!obj(s.war) || !Object.entries(s.war).every(([k, a]) => sources.includes(k) && obj(a) && number(a.damage) && number(a.feat) && count(a.crits) && count(a.casts) && count(a.kills) && a.kills <= s.kills)) return false;
          if (Object.values(s.war).reduce((n, a) => n + a.kills, 0) > s.kills) return false;
        }
        if (s.trackedFrom !== void 0 && (!number(s.trackedFrom) || s.trackedFrom > s.time)) return false;
        if (s.run && s.war && Object.values(s.war).reduce((n, a) => n + a.crits, 0) > s.run.crits) return false;
        let monuments = 0;
        for (const [i, u] of s.slots.entries()) if (u && u.stele !== void 0) {
          if (++monuments > 1 || u.stele !== true || i >= FIELD || u.lv < 2 || !glyphs.includes(u.k) || s.ground[i] || !mapStats(s.path).gold.includes(i)) return false;
        }
        if (!obj(s.clocks) || !Object.values(s.clocks).every((a) => obj(a) && fields(a, clockNums) && ["fury", "dragon", "prey", "breaks", "wine", "toasts", "refunds", "crowd"].every((k) => a[k] === void 0 || count(a[k])) && (a.extra ?? 0) <= 2 && (a.drunk ?? 0) <= 5.5 && (a.rapidMax ?? 0) <= 3 && (!a.drunk || number(a.toasts) && number(a.extra) && number(a.versePower)) && (a.dragon ?? 0) <= 10 && (a.breaks ?? 0) <= 10 && (a.refunds ?? 0) <= 3 && (a.wine ?? 0) <= 5 && (a.verse === void 0 || typeof a.verse === "boolean"))) return false;
        if (!s.mobs.every((m) => m && fields(m, mobNums) && (m.returnLane === void 0 || m.returnLane < s.path.length - 1) && count(m.wounds ?? 0) && (m.wounds ?? 0) <= 6 && (!m.burnOwner || sources.includes(m.burnOwner)) && (m.flame === void 0 || obj(m.flame) && ["left", "tick", "dps"].every((k) => number(m.flame[k])) && typeof m.flame.trueFire === "boolean" && m.flame.left <= 5 && m.flame.tick <= 1 + 1e-8))) return false;
        return true;
      }
      function validZone(z, path) {
        if (!obj(z) || !["x", "y", "r", "dps"].every((k) => number(z[k]))) return false;
        if (z.owner !== void 0 && !C.names.includes(z.owner)) return false;
        if (z.style === "mine") {
          if (z.owner !== "\u97E9\u4FE1" || !count(z.lane) || z.lane >= path.length || typeof z.awake !== "boolean") return false;
          const at = C.point(path[z.lane]);
          return z.x === at.x && z.y === at.y && z.r > 0;
        }
        return ["rain", "ambush"].includes(z.style) && number(z.ttl) && number(z.tick) && (z.awake === void 0 || typeof z.awake === "boolean") && (z.fallen === void 0 || count(z.fallen));
      }
      const war = { tally, feat, ranking, featLabels, placeStele, steleChance, validCombat, validZone };
      if (common) module.exports = war;
      else Object.assign(root.Changban, war);
    })(globalThis);
  }
});

// src/progress.js
var require_progress = __commonJS({
  "src/progress.js"(exports, module) {
    (function(root) {
      "use strict";
      const W = typeof module !== "undefined" && module.exports ? require_war() : root.Changban;
      const common = typeof module !== "undefined" && module.exports;
      const C = common ? { ...require_field(), ...require_units(), ...require_camps(), ...require_court() } : root.Changban;
      const { rulers, battlefields, names, bonds, bosses, glyphs, has } = C;
      const fields = Object.keys(battlefields), lords = Object.keys(rulers);
      const volumes = { heroes: names, bonds: bonds.map((b) => b.name), awake: names, bosses: bosses.map((b) => b.name) };
      const titles = { heroes: "\u540D\u5C06", bonds: "\u7F81\u7ECA", awake: "\u89C9\u9192", bosses: "\u654C\u5C06" };
      const firstMerit = { heroes: 8, bonds: 12, awake: 15, bosses: 6 };
      const ranks = [40, 150, 360, 750, 1350];
      const markTotal = names.length * (2 + ranks.length) + bonds.length;
      const writs = [...glyphs, "\u5F71", "\u8C0B", "\u7D22"];
      const trials = {
        haste: { name: "\u6025\u9F13", unlock: 900, icon: "clock", desc: "\u654C\u5C06\u6280\u80FD\u51B7\u5374\u7F29\u77ED 15%\uFF0C\u9884\u8B66\u65F6\u957F\u4E0D\u53D8\u3002", bonus: 15 },
        rock: { name: "\u9669\u9053", unlock: 450, icon: "rock", desc: "\u591A\u4E00\u5757\u65E0\u6CD5\u5F00\u6316\u7684\u5C71\u77F3\u3002", bonus: 10 },
        frail: { name: "\u5B64\u57CE", unlock: 1350, icon: "guard", desc: "\u56FD\u541B\u4F53\u529B\u4E0A\u9650\u51CF\u5C11 1 \u70B9\u3002", bonus: 20 },
        exile: { name: "\u80CC\u6C34", unlock: 1800, icon: "sword", desc: "\u7981\u7528\u864E\u7B26\uFF0C\u6700\u540E\u4E00\u9053\u9632\u7EBF\u53EA\u80FD\u9760\u81EA\u5DF1\u3002", bonus: 25 }
      };
      const trialKeys = ["haste", "rock", "frail", "exile"], markTime = 180;
      const stages = [...trialKeys].sort((a, b) => trials[a].unlock - trials[b].unlock);
      const trialUnlock = trials[stages[0]].unlock;
      const prices = { rulers: [0, 60, 120, 210, 330], fields: [55, 40, 80, 150, 240], slots: 160 };
      const count = (x) => Number.isSafeInteger(x) && x >= 0;
      const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
      const empty = () => ({ heroes: {}, bonds: {}, awake: {}, bosses: {} });
      const entries = Object.entries;
      const range = (n, lo, hi) => count(n) && lo <= n && n <= hi;
      const level = (n) => range(n, 1, 5);
      const unique = (xs, pool, limit = pool.length) => Array.isArray(xs) && xs.length <= limit && new Set(xs).size === xs.length && xs.every((x) => pool.includes(x));
      function newProfile() {
        return {
          version: 1,
          merit: 0,
          earned: 0,
          book: empty(),
          history: [],
          rulers: Object.fromEntries(lords.map((id) => [id, Number(id === "han")])),
          fields: Object.fromEntries(fields.map((id) => [id, 0])),
          slots: 1,
          plan: { pure: false, ruler: "han", field: "", picks: [], trials: [] },
          records: { normal: 0, pure: 0, marks: {} }
        };
      }
      const xp = (a) => a ? a.games * 20 + a.kills : 0;
      const rank = (a) => ranks.filter((need) => xp(a) >= need).length;
      function critAt(points) {
        const x = points / markTotal, progress = 0.6 * Math.sqrt(x) + 0.4 * x;
        return { points, rate: (5 + 20 * progress) / 100, mult: 1.5 + 1.25 * progress };
      }
      function mastery(p) {
        const b = p.book;
        const seals = Object.values(b.heroes).reduce((n, a) => n + rank(a), 0);
        const collected = (k) => Object.keys(b[k]).length;
        return { ...critAt(seals + collected("heroes") + collected("bonds") + collected("awake")), seals };
      }
      const difficulty = (ids) => ids.reduce((n, k) => n + trials[k].bonus, 100);
      const mask = (ids) => trialKeys.reduce((n, id, i) => ids.includes(id) ? n | 1 << i : n, 0);
      const recordKey = (s) => s.run?.pure === false ? "normal" : "pure";
      function priceFor(p, kind, id) {
        if (kind === "slots") return p.slots === 1 ? prices.slots : null;
        if (!["rulers", "fields"].includes(kind) || !has(p[kind], id)) return null;
        const n = p[kind][id];
        if (n === 5) return null;
        return !n && kind === "rulers" ? rulers[id].price : prices[kind][n];
      }
      function purchase(p, kind, id) {
        const price = priceFor(p, kind, id);
        if (price === null) return "\u5DF2\u6EE1\u7EA7";
        if (p.merit < price) return "\u8FD8\u5DEE " + (price - p.merit) + " \u519B\u529F";
        if (kind === "slots") p.slots++;
        else p[kind][id]++;
        p.merit -= price;
        return "";
      }
      function equip(p, type, id) {
        const plan = p.plan;
        if (type === "pure" && typeof id === "boolean") {
          plan.pure = id;
          return "";
        }
        if (plan.pure) return "\u8BF7\u5148\u5207\u56DE\u517B\u6210\u65E0\u5C3D";
        if (type === "ruler" && lords.includes(id) && p.rulers[id]) plan.ruler = id;
        else if (type === "field" && (id === "" || fields.includes(id) && p.fields[id])) plan.field = id;
        else if (type === "picks" && writs.includes(id)) {
          if (plan.picks.includes(id)) plan.picks = plan.picks.filter((k) => k !== id);
          else if (plan.picks.length < p.slots) plan.picks.push(id);
          else return "\u8BF7\u5148\u70B9\u9009\u5DF2\u94A6\u70B9\u7684\u5B57\u64A4\u4E0B";
        } else if (type === "trials" && trialKeys.includes(id)) {
          if (p.earned < trials[id].unlock) return "\u518D\u83B7 " + (trials[id].unlock - p.earned) + " \u519B\u529F\u5F00\u542F" + trials[id].name;
          plan.trials = trialKeys.filter((k) => plan.trials.includes(k) !== (k === id));
        } else return "\u5C1A\u672A\u89E3\u9501";
        return "";
      }
      function noteCards(run, cards) {
        if (!run) return;
        const seen = run.seen ??= [];
        for (const u of cards) if (u && glyphs.includes(u.k) && !seen.includes(u.k)) seen.push(u.k);
      }
      function seenGlyphs(p, s) {
        const known = /* @__PURE__ */ new Set([...p.seen || [], ...Object.keys(p.book.heroes).join(""), ...s?.run?.seen || []]);
        for (const u of s?.slots || []) if (u && glyphs.includes(u.k)) known.add(u.k);
        return known;
      }
      function clue(name, seen) {
        if (seen.has(name[0])) return name[0] + "\xB7\u25A1";
        if (seen.has(name[1])) return "\u25A1\xB7" + name[1];
        return "";
      }
      function validProfile(p) {
        if (!obj(p) || p.version !== 1 || !obj(p.plan) || !obj(p.book) || !obj(p.records) || !obj(p.records.marks)) return false;
        if (p.seen !== void 0 && !unique(p.seen, glyphs)) return false;
        if (!count(p.merit) || !count(p.earned) || !range(p.slots, 1, 2) || !Array.isArray(p.history) || !p.history.every((n) => range(n, 1, 4294967295)) || new Set(p.history).size !== p.history.length) return false;
        const a = p.plan, r = p.records;
        if (!count(r.normal) || !count(r.pure) || !entries(r.marks).every(([k, n]) => String(+k) === k && range(+k, 1, 15) && count(n))) return false;
        let spent = p.slots === 2 ? prices.slots : 0;
        for (const [kind, allowed] of [["rulers", lords], ["fields", fields]]) {
          const table = p[kind];
          if (!obj(table) || Object.keys(table).length !== allowed.length) return false;
          for (const key of allowed) {
            const n = table[key];
            if (!range(n, 0, 5)) return false;
            if (n && kind === "rulers") spent += rulers[key].price;
            for (let i = 0; i < n; i++) spent += prices[kind][i];
          }
        }
        if (p.earned - p.merit !== spent || !p.rulers.han || typeof a.pure !== "boolean" || !lords.includes(a.ruler) || !p.rulers[a.ruler] || a.field !== "" && (!fields.includes(a.field) || !p.fields[a.field]) || !unique(a.picks, writs, p.slots) || !unique(a.trials, trialKeys) || a.trials.some((id) => p.earned < trials[id].unlock)) return false;
        const first = (n) => range(n, 1, p.history.length);
        for (const [section, keys] of entries(volumes)) {
          const list = p.book[section];
          if (!obj(list) || !entries(list).every(([k, v]) => keys.includes(k) && (section === "heroes" ? obj(v) && first(v.first) && range(v.games, 1, p.history.length) && count(v.kills) : first(v)))) return false;
        }
        for (const b of bonds) if (p.book.bonds[b.name] && (!p.book.heroes[b.a] || !p.book.heroes[b.b])) return false;
        return Object.keys(p.book.awake).every((n) => p.book.heroes[n]);
      }
      function noteFormation(game) {
        const log = game.s.run?.log;
        const s = game.s;
        for (const t of game.towers) if (!t.disabled && !s.war[t.k]) W.tally(s, t.k);
        if (!log) return;
        let found = false;
        for (const t of game.towers) if (t.hero && !t.disabled) {
          if (!has(log.heroes, t.k)) {
            log.heroes[t.k] = 0;
            found = true;
          }
          if (t.awake && !log.awake[t.k]) {
            log.awake[t.k] = 1;
            found = true;
          }
        }
        for (const { bond } of game.buffs) if (!log.bonds[bond.name]) {
          log.bonds[bond.name] = 1;
          found = true;
        }
        if (found) game.emit("discovery", {});
      }
      function noteKill(s, m, name) {
        const log = s.run?.log;
        if (!log) return;
        if (name && names.includes(name)) log.heroes[name] = (log.heroes[name] || 0) + 1;
        if (m.k === "\u5C06") log.bosses[bosses[m.boss].name] = 1;
      }
      function firstFinds(p, log) {
        return Object.fromEntries(Object.keys(volumes).map((k) => [k, Object.keys(log[k]).filter((n) => !has(p.book[k], n))]));
      }
      const totalFinds = (finds) => Object.values(finds).reduce((n, a) => n + a.length, 0);
      const baseLabels = { time: "\u575A\u5B88", boss: "\u51FB\u9000\u654C\u5C06", camp: "\u6700\u957F\u8FDE\u8425", awake: "\u89C9\u9192\u540D\u5C06" };
      const retireAt = 60;
      function estimate(p, s) {
        if (!s.run || s.phase === "setup") return null;
        const { trials: trials2, log } = s.run, finds = firstFinds(p, log);
        const parts = {
          time: Math.floor((s.time + 1e-7) / 10),
          boss: 4 * s.defeated,
          camp: 4 * Math.max(0, (s.peakCamp || 0) - 1),
          awake: 8 * Object.keys(log.awake).length
        };
        const base = Object.values(parts).reduce((n, a) => n + a, 0);
        const first = entries(finds).reduce((n, [k, a]) => n + firstMerit[k] * a.length, 0);
        const percent = difficulty(trials2);
        const bonus = Math.floor(base * (percent - 100) / 100);
        return { finds, parts, first, base, bonus, percent, total: base + bonus + first };
      }
      function settle(p, s, retreat = false) {
        if (!s.run || s.phase !== "ended" && !(retreat && s.phase === "fight" && s.time + 1e-7 >= retireAt)) return null;
        if (p.history.includes(s.seed)) return null;
        const bill = estimate(p, s), start = mastery(p), up = [], unlocked = [];
        const { log, trials: ids } = s.run, seconds = Math.floor(s.time + 1e-7);
        const number = p.history.push(s.seed);
        p.seen = [...seenGlyphs(p, s)];
        for (const [name, kills] of entries(log.heroes)) {
          const hero = p.book.heroes[name] ??= { first: number, games: 0, kills: 0 };
          const prev = rank(hero);
          hero.games++;
          hero.kills += kills;
          if (rank(hero) > prev) up.push({ name, before: prev, now: rank(hero) });
        }
        for (const k of ["bonds", "awake", "bosses"]) for (const name of bill.finds[k]) p.book[k][name] = number;
        const old = p.earned;
        p.merit += bill.total;
        p.earned += bill.total;
        const record = recordKey(s);
        p.records[record] = Math.max(p.records[record], seconds);
        const marks = p.records.marks;
        if (ids.length) {
          const key = mask(ids);
          for (const id of ids) if (seconds >= markTime && !hasMark(p, id)) unlocked.push(id);
          marks[key] = Math.max(marks[key] || 0, seconds);
        }
        const opened = stages.filter((k) => old < trials[k].unlock && p.earned >= trials[k].unlock);
        return { ...bill, start, after: mastery(p), up, unlocked, opened };
      }
      function hasMark(p, id) {
        const bit = mask([id]);
        return entries(p.records.marks).some(([k, t]) => (+k & bit) !== 0 && t >= markTime);
      }
      const data = {
        volumes,
        titles,
        ranks,
        markTotal,
        writs,
        trials,
        trialKeys,
        stages,
        fields,
        lords,
        prices,
        firstMerit,
        markTime,
        trialUnlock,
        baseLabels,
        retireAt,
        emptyLog: empty,
        newProfile,
        validProfile,
        unique,
        rank,
        xp,
        level,
        mastery,
        critAt,
        mask,
        hasMark,
        difficulty,
        recordKey,
        priceFor,
        purchase,
        equip,
        noteFormation,
        noteKill,
        firstFinds,
        totalFinds,
        estimate,
        settle,
        noteCards,
        seenGlyphs,
        clue
      };
      if (common) module.exports = data;
      else Object.assign(root.Changban, data);
    })(globalThis);
  }
});

// src/expedition.js
var require_expedition = __commonJS({
  "src/expedition.js"(exports, module) {
    (function(root) {
      "use strict";
      const common = typeof module !== "undefined" && module.exports;
      const C = common ? {
        ...require_field(),
        ...require_units(),
        ...require_camps(),
        ...require_court(),
        ...require_progress()
      } : root.Changban;
      const { unique, level, has, markTotal, writs, trialKeys, volumes, stepRandom, battlefields, LIFE } = C;
      function planFor(p, field, pure = p.plan.pure) {
        const a = p.plan, ruler = pure ? "han" : a.ruler;
        return {
          pure,
          ruler,
          fixed: !pure && !!a.field,
          rank: pure ? 1 : p.rulers[ruler],
          fieldLevel: pure ? 1 : p.fields[field] || 1,
          picks: pure ? [] : [...a.picks],
          trials: pure ? [] : [...a.trials],
          points: pure ? 0 : C.mastery(p).points
        };
      }
      const tactics = Object.fromEntries(Object.entries(battlefields).map(([key, source]) => [key, Array.from({ length: 5 }, (_, i) => ({ ...source, cd: source.cd - 1.5 * i }))]));
      function tacticFor(field, level2, edict = false) {
        const base = tactics[field][level2 - 1];
        return edict ? { ...base, cd: base.cd * 0.75 } : base;
      }
      function termsFor(s) {
        const r = s.run, ids = r?.trials || [], lord = s.court?.ruler || "han";
        const powers = C.talents(r);
        return {
          ...powers,
          hubStar: powers.rhyme ? 2 : C.HUB_STAR,
          life: LIFE - Number(lord === "wei") - Number(ids.includes("frail")),
          guard: !ids.includes("exile"),
          bossRate: ids.includes("haste") ? 0.85 : 1,
          cut: lord === "wuhou" ? 15 : 0,
          crit: r && !r.pure ? C.critAt(r.points) : { rate: 0, mult: 1, points: 0 },
          get tactic() {
            return tacticFor(s.field, r?.fieldLevel || 1, powers.edict);
          }
        };
      }
      function extraTerrain(s) {
        const { land, gold, edge } = C.mapStats(s.path);
        const rng = { v: s.seed ^ 1659983160 }, random = () => stepRandom(rng, "v");
        const free = (i) => !s.open[i] && !s.ground[i];
        if (s.run.trials.includes("rock")) {
          const safe = land.filter((i2) => free(i2) && !gold.includes(i2) && !C.near[i2].some((j) => s.slots[j]?.stele));
          const away = safe.filter((i2) => !C.near[i2].some((j) => s.open[j]));
          const pool = away.length ? away : safe;
          const far = pool.filter((i2) => !edge.includes(i2));
          const i = C.pick(far.length ? far : pool, random);
          if (i !== void 0) s.ground[i] = "rock";
        }
        if (s.court.ruler === "wu") {
          const i = C.pick(edge.filter(free), random);
          if (i !== void 0) s.ground[i] = random() < 0.5 ? "focus" : "high";
        }
      }
      function embark(s, p, legacy = false) {
        if (s.run) return s;
        const pure = legacy || p.plan.pure;
        if (!pure && p.plan.field) s.field = p.plan.field;
        const config = planFor(p, s.field, pure);
        s.run = { ...config, log: C.emptyLog(), critRng: (s.seed ^ 2769414579) >>> 0, crits: 0 };
        C.noteCards(s.run, s.slots);
        if (pure) return s;
        s.court.ruler = config.ruler;
        const terms = termsFor(s);
        s.food = C.startFood(config.rank);
        s.life = terms.life;
        if (config.ruler === "wu" || config.trials.includes("rock")) extraTerrain(s);
        const gift = config.ruler === "wu" ? C.TOOL : config.ruler === "shu" ? C.SHADOW : "";
        if (gift) s.slots[C.STASH] = { k: gift, lv: 1, id: ++s.id };
        if (terms.cut) s.tactic = 0;
        return s;
      }
      function validRun(s) {
        const r = s.run;
        if (!r) return r === void 0 && (!s.court || s.court.ruler === "han");
        if (!s.court || !r.log || typeof r.pure !== "boolean" || r.ruler !== s.court.ruler || !level(r.rank) || !level(r.fieldLevel) || !unique(r.trials, trialKeys) || !unique(r.picks, writs, 2) || !Number.isInteger(r.points) || r.points < 0 || r.points > markTotal || !Number.isInteger(r.critRng) || r.critRng < 0 || r.critRng > 4294967295 || !Number.isSafeInteger(r.crits) || r.crits < 0) return false;
        if (r.seen !== void 0 && !unique(r.seen, C.glyphs)) return false;
        if (r.hits !== void 0 && (!Number.isSafeInteger(r.hits) || r.hits < 0 || r.hits > s.draws * C.PACK || !r.picks.length && r.hits)) return false;
        if (r.built !== void 0 && (!C.talents(r).build || !Number.isInteger(r.built) || r.built < 0 || r.built > Math.min(2, s.dug))) return false;
        if (r.fixed !== void 0 && typeof r.fixed !== "boolean") return false;
        if (r.pure && (r.fixed || r.rank !== 1 || r.ruler !== "han" || r.fieldLevel !== 1 || r.points || r.trials.length || r.picks.length || r.crits)) return false;
        const terms = termsFor(s);
        if (s.life > terms.life || !terms.guard && s.court.used) return false;
        let kills = 0;
        for (const [k, allowed] of Object.entries(volumes)) {
          const log = r.log[k];
          if (!log || typeof log !== "object" || Array.isArray(log)) return false;
          for (const [name, v] of Object.entries(log)) {
            if (!allowed.includes(name)) return false;
            if (k === "heroes") {
              if (!Number.isSafeInteger(v) || v < 0) return false;
              kills += v;
            } else if (v !== 1) return false;
          }
        }
        if (kills > s.kills || Object.keys(r.log.bosses).length > s.defeated) return false;
        if (C.bonds.some((b) => r.log.bonds[b.name] && (!has(r.log.heroes, b.a) || !has(r.log.heroes, b.b)))) return false;
        return Object.keys(r.log.awake).every((n) => has(r.log.heroes, n));
      }
      function planChanged(s, p) {
        const intended = planFor(p, s.field);
        if (intended.fixed && s.field !== p.plan.field) return true;
        return Object.keys(intended).some((k) => k === "fixed" ? !!s.run.fixed !== intended.fixed : JSON.stringify(intended[k]) !== JSON.stringify(s.run[k]));
      }
      const weight = 3;
      function pickLetter(pool, picks, random) {
        if (!picks?.length) return C.pick(pool, random);
        let total = 0;
        for (const k of pool) total += picks.includes(k) ? weight : 1;
        let roll = random() * total;
        for (const k of pool) if ((roll -= picks.includes(k) ? weight : 1) < 0) return k;
        return pool.at(-1);
      }
      function drawSoldier(picks, random) {
        if (!picks?.includes("\u8C0B") && !picks?.includes("\u7D22")) return C.pick(random() < 0.17 ? ["\u8C0B", "\u7D22"] : C.frontline, random);
        const a = picks.includes("\u8C0B") ? weight : 1, b = picks.includes("\u7D22") ? weight : 1;
        const support = 0.085 * (a + b);
        if (random() < support / (0.83 + support)) return random() < a / (a + b) ? "\u8C0B" : "\u7D22";
        return C.pick(C.frontline, random);
      }
      const shadowChance = (picks) => picks?.includes("\u5F71") ? 0.013 * weight / (0.987 + 0.013 * weight) : 0.013;
      const data = { planFor, planChanged, tacticFor, termsFor, embark, validRun, pickLetter, drawSoldier, shadowChance, weight };
      if (common) module.exports = data;
      else Object.assign(root.Changban, data);
    })(globalThis);
  }
});

// src/generals.js
var require_generals = __commonJS({
  "src/generals.js"(exports, module) {
    (function(root) {
      "use strict";
      const common = typeof module !== "undefined" && module.exports;
      const C = common ? { ...require_field(), ...require_war() } : root.Changban;
      const { point, dist2, pathAt, near, feat } = C;
      const alive = (m) => m.hp > 0;
      const inside = (a, b, r) => dist2(a, b) <= r * r;
      const ahead = (a, b) => b.d - a.d || a.id - b.id;
      const blood = (a, b) => a.hp / a.max - b.hp / b.max || ahead(a, b);
      const around = (g, p, r) => g.s.mobs.filter((m) => alive(m) && inside(p, m, r));
      const line = (g, first, n, r) => [first, ...g.s.mobs.filter((m) => m !== first && alive(m) && Math.abs(m.d - first.d) < r)].slice(0, n);
      const crowd = (g, list, r) => list.reduce((a, b) => around(g, a, r).length >= around(g, b, r).length ? a : b);
      const closest = (center, targets) => targets.reduce((a, b) => !a || dist2(center, b) < dist2(center, a) ? b : a, null);
      const neighbors = (a, b) => [a.left, a.right].some((i) => [b.left, b.right].some((j) => i === j || near[i].includes(j)));
      const front = (xs) => xs.reduce((a, b) => a.d >= b.d ? a : b);
      const heroOf = (xs) => xs.find((m) => m.k === "\u5C06") || xs[0];
      function arc(t, first, targets, cos) {
        const vx = first.x - t.x, vy = first.y - t.y, n = Math.hypot(vx, vy);
        return targets.filter((m) => m === first || (m.x - t.x) * vx + (m.y - t.y) * vy >= cos * n * Math.sqrt(dist2(m, t)));
      }
      function* bounce(g, first, n, repeat = false) {
        const hits = /* @__PURE__ */ new Set();
        let last = first;
        for (let i = 0; last && i < n; i++) {
          hits.add(last);
          yield last;
          const open = g.s.mobs.filter((m) => m !== last && alive(m) && inside(last, m, 3.1));
          const fresh = open.filter((m) => !hits.has(m));
          last = closest(last, fresh) || repeat && (closest(last, open) || alive(last) && last);
        }
      }
      function pierced(g, t, first) {
        const dx = first.x - t.x, dy = first.y - t.y, len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const along = (m) => (m.x - t.x) * ux + (m.y - t.y) * uy;
        return g.s.mobs.filter((m) => alive(m) && along(m) > 0 && Math.abs((m.x - t.x) * uy - (m.y - t.y) * ux) <= 0.44).sort((a, b) => along(a) - along(b));
      }
      const distance = (t, m) => 1 + 0.8 * Math.min(1, Math.sqrt(dist2(t, m)) / 4.1);
      function breakHit(c, m) {
        if (c.prey !== m.id) {
          c.prey = m.id;
          c.breaks = 0;
        }
        const power = 1 + 0.12 * c.breaks;
        c.breaks = Math.min(10, c.breaks + 1);
        return power;
      }
      function heroStrike(g, t, list) {
        const { s } = g, c = t.clock, d = t.def.style;
        let first = list[0], targets = [first], factor = 1, pierce = false;
        switch (t.k) {
          case "\u8D75\u4E91":
            targets = line(g, first, 2, 1.95);
            pierce = true;
            c.dragon = Math.min(10, (c.dragon || 0) + 1);
            c.idle = 0;
            feat(s, t, c.dragon, true);
            break;
          case "\u5F20\u98DE":
            targets = arc(t, first, list, 0.2);
            break;
          case "\u5173\u7FBD":
            targets = arc(t, first, list, -0.35);
            break;
          case "\u674E\u767D":
            targets = inside(t, first, t.range) ? around(g, first, 1.13) : [];
            if (!c.drunk) c.wine = Math.min(5, (c.wine || 0) + 1);
            break;
          case "\u674E\u4FE1":
            targets = list.slice().sort(blood).slice(0, 2);
            break;
          case "\u5CB3\u98DE":
            first = heroOf(list);
            targets = [first];
            factor = breakHit(c, first);
            break;
          case "\u767D\u8D77":
            if (first.hp <= first.max * 0.5) factor = 1.4;
            break;
          case "\u674E\u5E7F":
            factor = distance(t, first);
            pierce = t.awake ? 0.5 : false;
            break;
          case "\u5F20\u8FBD":
            first = list.find((m) => m.k === "\u75BE") || first;
            targets = line(g, first, 3, 2);
            break;
          case "\u5CB3\u4E91":
          case "\u9879\u7FBD":
            targets = around(g, first, 0.91);
            break;
          case "\u97E9\u4FE1":
          case "\u5F20\u826F":
            targets = list.slice(0, 2);
            break;
          case "\u674E\u7267":
          case "\u674E\u9756":
            targets = line(g, first, 4, 2.7);
            pierce = true;
            break;
          case "\u5F20\u89D2":
          case "\u675C\u7267":
            targets = [...bounce(g, first, 3)];
            break;
        }
        if (targets.length) g.emit("attack", { t, targets, special: factor > 1.6 });
        for (const m of targets) {
          if (!alive(m)) continue;
          if (d === "pierce") m.armorBreak = Math.max(m.armorBreak, 2.4);
          if (t.k === "\u674E\u9756") m.noHeal = 2;
          if (t.k === "\u675C\u752B") m.chill = g.duration(m, 2);
          if (t.k === "\u5F20\u98DE") g.stun(m, 0.16);
          if (d === "net" || d === "charge") m.slow = Math.max(m.slow, g.duration(m, 1.3));
          if (t.k === "\u5F20\u8FBD" && m.k === "\u75BE") m.haste = 0;
          g.damageMob(m, t.damage, t, pierce, factor, false, "", false, t.k === "\u5CB3\u4E91" ? 3 : 1);
          if (t.k === "\u5F20\u826F") m.mark = 2;
        }
        if (t.k === "\u674E\u767D" && c.drunk) {
          const wave = t.awake ? s.mobs.filter(alive) : arc(t, first, around(g, t, t.range + 0.5), -0.1);
          g.emit("swordWave", { t, targets: wave, first });
          for (const m of wave) g.damageMob(m, t.damage, t, true, c.versePower || 0.65);
        }
      }
      const moves = {
        \u8D75\u4E91({ g, t, c, list, p, hit }) {
          c.dragon = 10;
          c.idle = 0;
          feat(g.s, t, 10, true);
          p.targets = [];
          p.points = [];
          if (t.awake) {
            p.points = g.s.path.map(point);
            p.targets = g.s.mobs.filter(alive);
            for (let i = 0; i < 7; i++) for (const m of p.targets) if (alive(m)) hit(m, 0.96, true);
          } else {
            const leading = list.slice().sort(ahead);
            for (let i = 0; i < 7; i++) {
              const m = leading.find(alive);
              if (!m) break;
              p.targets.push(m);
              p.points.push(pathAt(g.s.path, m.d + (i % 2 ? -0.54 : 0.54)));
              hit(m, 1.45, true);
            }
          }
        },
        \u5CB3\u4E91({ g, t, list, p, hit }) {
          p.center = crowd(g, list, 1.6);
          p.targets = around(g, p.center, 1.6);
          let shock = 0;
          for (const m of p.targets) {
            shock += m.shield;
            feat(g.s, t, m.shield);
            g.shatter(m, t);
            if (t.awake) {
              if (!m.armorBreak) shock += m.armor;
              m.armorBreak = Math.max(5, m.armorBreak);
            }
            g.stun(m, 1.4);
          }
          p.shock = shock;
          for (const m of p.targets) {
            hit(m, 3);
            if (shock && alive(m)) g.damageMob(m, shock, t, true, p.power);
          }
        },
        \u5CB3\u98DE({ g, t, c, list, p, hit }) {
          const m = list.find((m2) => m2.k === "\u5C06") || list.reduce((a, b) => a.hp >= b.hp ? a : b);
          const factor = breakHit(c, m);
          const stacks = t.awake ? c.breaks : 0;
          const loss = (m.max - m.hp) * 0.12 + m.max * 0.012 * stacks;
          p.targets = [m];
          if (stacks) {
            feat(g.s, t, stacks);
            c.breaks = 0;
            p.stacks = stacks;
          }
          hit(m, 6 * factor, true);
          if (alive(m) && loss) g.damageByLife(m, loss * p.power, t.k);
        },
        \u5F20\u98DE({ g, t, list, p, hit }) {
          const r = (t.range + 0.35) * (t.awake ? 1.5 : 1);
          p.targets = around(g, t, r);
          p.r = r;
          const middle = crowd(g, list, 1.4);
          const dest = Math.min(g.s.path.length - 1.05, Math.round(middle.d));
          p.center = pathAt(g.s.path, dest);
          p.from = p.targets.map((m) => ({ x: m.x, y: m.y }));
          for (const m of p.targets) {
            if (!m.rage) {
              if (Math.abs(m.d - dest) > 0.01) feat(g.s, t);
              if (Math.abs(dest - m.d) > 2 * r && m.d < g.s.path.length - 1) m.returnLane ??= m.d;
              m.d = dest;
              Object.assign(m, pathAt(g.s.path, m.d));
            }
            g.stun(m, 2.4);
            m.armorBreak = Math.max(4, m.armorBreak);
            if (t.awake) {
              m.blocked = m.stun + 3;
              m.haste = 0;
            }
            hit(m, 2.8);
          }
        },
        \u5F20\u8FBD({ g, t, c, p, hit }) {
          p.targets = g.s.mobs.filter(alive).sort(ahead).slice(0, t.awake ? 6 : 4);
          p.points = p.targets.map((m) => ({ x: m.x, y: m.y }));
          for (const m of p.targets) {
            m.dread = g.duration(m, 4);
            g.displace(m, 2.4);
            hit(m, 3.2);
          }
          feat(g.s, t, p.targets.length);
          if (t.awake) c.rapidMax = 3;
        },
        \u5F20\u826F({ g, t, p }) {
          const allies = g.towers.filter((a) => !a.disabled && !a.def.support && (t.awake || inside(t, a, 2.6)));
          p.targets = allies;
          feat(g.s, t, allies.length);
          for (const a of allies) {
            a.clock.rapid = Math.max(a.clock.rapid, 4);
            if (a.hero && a.k !== t.k) a.clock.skill = Math.max(0, a.clock.skill - 1.5);
          }
          if (t.awake) for (const a of allies) {
            const victims = g.targets(a);
            if (victims.length) g.attack(a, victims, true);
          }
        },
        \u5F20\u89D2({ g, t, list, p, hit }) {
          const start = list.find((m) => m.prep > 0) || list[0];
          const route = bounce(g, start, t.awake ? 12 : 7, !!t.awake);
          p.targets = [];
          for (const m of route) {
            const i = p.targets.length;
            p.targets.push(m);
            if (m.k === "\u5C06" && m.prep > 0) {
              m.prep = 0;
              m.cells = [];
              m.bossCd = g.bossDelay(g.bossDef(m));
              g.damageByLife(m, m.max * 0.1 * p.power, t.k);
              p.punished = m;
              feat(g.s, t);
            }
            hit(m, 2.1 * (1 + 0.15 * i), true);
          }
        },
        \u674E\u767D({ t, c, p }) {
          c.versePower = Math.max(c.drunk ? c.versePower : 0, (0.65 + 0.1 * (c.wine || 0)) * p.power);
          c.drunk = Math.max(c.drunk || 0, 3.5);
          c.extra = c.drunk - 3.5;
          c.toasts = 0;
          c.wine = 0;
          p.targets = [t];
        },
        \u767D\u8D77({ g, t, p, hit }) {
          p.targets = around(g, t, t.range + 0.32);
          for (const m of p.targets) {
            hit(m, 3.5);
            if (alive(m) && m.hp / m.max <= (m.k === "\u5C06" ? 0.12 : 0.35)) {
              g.damageMob(m, 0, t, true, 1, true);
              p.execute = true;
            }
          }
        },
        \u674E\u5E7F({ g, t, list, p, hit }) {
          const first = front(list);
          p.targets = pierced(g, t, first);
          p.target = first;
          for (const m of p.targets) hit(m, 5 * distance(t, m), !!t.awake);
          feat(g.s, t, p.targets.length);
          if (t.awake && p.targets.length) {
            const at = p.targets[0].d;
            p.turn = [pathAt(g.s.path, at), ...g.s.path.slice(0, Math.ceil(at)).reverse().map(point)];
            for (const m of g.s.mobs) if (alive(m) && m.d < at) {
              hit(m, 2.4 * distance(t, m), true);
              feat(g.s, t);
            }
          }
        },
        \u674E\u7267({ g, t, list, p }) {
          const r = t.awake ? 2.4 : 1.8, center = crowd(g, list, r);
          const z = {
            style: "rain",
            x: center.x,
            y: center.y,
            r,
            ttl: 4,
            tick: 0.5,
            dps: t.damage * 1.44 * p.power,
            fallen: 0,
            owner: t.k,
            awake: !!t.awake
          };
          g.addZone(z);
          p.zone = z;
          p.targets = around(g, z, r);
          g.rain(z, t, p.targets);
        },
        \u674E\u4FE1({ g, t, list, p, hit }) {
          const start = front(list).d;
          const road = g.s.mobs.filter((m) => alive(m) && m.d <= start).sort(ahead);
          p.targets = [];
          p.rounds = 0;
          for (let i = 0; i < (t.awake ? 6 : 3); i++) {
            const batch = [];
            while (road.length && batch.length < 5) {
              const m = road.shift();
              if (alive(m)) batch.push(m);
            }
            if (!batch.length) break;
            p.targets.push(...batch);
            p.rounds++;
            let kills = 0;
            for (const m of batch) if (hit(m, 3.4 * (t.awake ? 1 + i * 0.2 : 1), true)) kills++;
            if (!kills) break;
          }
          feat(g.s, t, p.rounds, true);
          p.points = p.targets;
        },
        \u674E\u9756({ g, t, list, p, hit }) {
          const army = g.s.mobs.filter(alive);
          p.targets = list.slice();
          if (t.awake) {
            const more = army.filter((m) => !list.includes(m)).sort((a, b) => dist2(t, a) - dist2(t, b));
            p.targets.push(...more.slice(0, Math.max(0, Math.ceil(army.length / 2) - list.length)));
          }
          feat(g.s, t, p.targets.length);
          for (const m of p.targets) {
            g.shatter(m, t);
            m.armorBreak = Math.max(5, m.armorBreak);
            m.chaos = 5;
            m.weaken = Math.max(5, m.weaken);
            m.aura = "";
            m.haste = 0;
            if (t.awake) m.inspire = 5;
          }
          g.wards();
          for (const m of p.targets) hit(m, 2.5);
        },
        \u97E9\u4FE1({ g, t, p }) {
          p.zones = g.layMines(t, p.power);
          p.zone = p.zones[0];
          p.targets = [];
        },
        \u675C\u7267({ g, t, p }) {
          p.targets = around(g, t, t.range + 0.35);
          for (const m of p.targets) g.ignite(m, 5, t.damage * 1.25 * p.power, !!t.awake, t);
        },
        \u675C\u752B({ g, t, p }) {
          const s = g.s;
          if (s.frozen.some(Boolean)) {
            s.frozen.fill(0);
            g.pendingRefresh = true;
          }
          p.targets = [];
          for (const ally of g.towers) {
            if (t.awake && !ally.def.support) ally.clock.rapid = Math.max(ally.clock.rapid, 3);
            if (!ally.hero || ally.k === t.k) continue;
            ally.clock.skill = Math.max(0, ally.clock.skill - 2.5);
            if (t.awake || neighbors(t, ally)) {
              if (!ally.clock.verse) feat(s, t);
              ally.clock.verse = true;
              p.targets.push(ally);
            }
          }
          if (t.awake) s.tactic = Math.max(0, s.tactic - 3);
        },
        \u5173\u7FBD({ g, t, c, p, hit }) {
          p.targets = around(g, t, t.range + 0.45);
          let bonus = 0, boss = false;
          for (const m of p.targets) if (hit(m, 4.2)) {
            bonus += t.awake ? 2 : 1;
            if (t.awake && m.k === "\u5C06") {
              bonus += 15;
              boss = true;
            }
          }
          g.s.food += bonus;
          p.bonus = bonus;
          feat(g.s, t, bonus);
          if (boss) {
            c.skill = 0;
            c.refunds = 0;
          } else if (bonus && (c.refunds || 0) < 3) {
            c.refunds = (c.refunds || 0) + 1;
            c.skill *= 0.6;
          } else c.refunds = 0;
        },
        \u9879\u7FBD({ g, t, p, hit }) {
          p.targets = around(g, t, t.range + 0.3);
          p.from = p.targets.map((m) => ({ x: m.x, y: m.y }));
          for (const m of p.targets) {
            hit(m, 4);
            if (alive(m)) g.displace(m, 2.5, t.awake ? 0.5 : 1);
          }
          const splashed = /* @__PURE__ */ new Set();
          for (const m of p.targets) if (alive(m)) {
            const group = around(g, m, 1.1);
            if (group.length > 1) for (const other of group) splashed.add(other);
          }
          for (const m of splashed) hit(m, 1.65);
          feat(g.s, t, splashed.size);
          p.collisions = [...splashed];
        }
      };
      function cast(g, t, list) {
        const c = t.clock, d = t.def, ordered = !!c.order;
        c.skill = ordered ? 0 : t.skillCd;
        if (ordered) delete c.order;
        const power = c.verse ? 1.25 : 1;
        delete c.verse;
        const p = { t, targets: [], ordered, power, skillName: t.awake?.[0] || d.skillName, skillStyle: d.skillStyle };
        const hit = (m, n, pierce = false) => g.damageMob(m, t.damage, t, pierce, n * power);
        moves[t.k]({ g, t, c, list, p, hit });
        C.tally(g.s, t.k).casts++;
        g.emit("skill", p);
      }
      const api = { heroStrike, cast };
      if (common) module.exports = api;
      else Object.assign(root.Changban, api);
    })(globalThis);
  }
});

// src/battle.js
var require_battle = __commonJS({
  "src/battle.js"(exports, module) {
    (function(root) {
      "use strict";
      const common = typeof module !== "undefined" && module.exports;
      const C = common ? {
        ...require_field(),
        ...require_units(),
        ...require_camps(),
        ...require_progress(),
        ...require_war(),
        ...require_generals()
      } : root.Changban;
      const { point, dist2, pathAt, stepRandom, tally, feat, foes, bosses } = C;
      const alive = (m) => m.hp > 0;
      const inside = (a, b, r) => dist2(a, b) <= r * r;
      const veteran = (time) => Math.min(1, Math.max(0, (time - 720) / 600));
      const falling = (c, k, dt) => {
        if (c[k]) c[k] = Math.max(0, c[k] - dt);
      };
      class Battle {
        displace(m, amount, resist = 1) {
          if (m.rage) return;
          const push = amount * (1 - m.tenacity * resist);
          if (m.returnLane !== void 0) m.returnLane = Math.max(0, m.returnLane - push);
          m.d = Math.max(0, m.d - push);
          Object.assign(m, pathAt(this.s.path, m.d));
        }
        duration(m, seconds) {
          return seconds * (this.s.zones.some((z) => z.style === "rain" && z.awake && inside(m, z, z.r)) ? 1.35 : 1);
        }
        stun(m, seconds) {
          if (m.rage) return;
          m.stun = Math.max(m.stun, this.duration(m, seconds) * (1 - m.tenacity));
          if (m.blocked) m.blocked = Math.max(m.blocked, m.stun + 3);
        }
        rollCrit() {
          const { rate } = this.terms.crit;
          if (!rate || stepRandom(this.s.run, "critRng") >= rate) return false;
          this.s.run.crits++;
          return true;
        }
        burn(m, seconds, dps, trueFire = false, t = null) {
          if (trueFire) {
            m.fireLeft = seconds;
            m.fireRate = dps;
            return;
          }
          m.burn = Math.max(m.burn, seconds);
          if (dps >= m.burnDps) {
            if (t && this.rollCrit()) {
              dps *= this.terms.crit.mult;
              tally(this.s, t.k).crits++;
              this.emit("critical", { m, damage: 0 });
            }
            m.burnDps = dps;
            if (t?.hero) m.burnOwner = t.k;
            else delete m.burnOwner;
          }
        }
        ignite(m, left, dps, trueFire, t = null) {
          if (!alive(m) || left <= 1e-8) return false;
          const prev = m.flame;
          if (prev && prev.dps >= dps && prev.left >= left - 1e-7) return false;
          if (t && this.rollCrit()) {
            dps *= this.terms.crit.mult;
            tally(this.s, t.k).crits++;
            this.emit("critical", { m, damage: 0 });
          }
          const stronger = !prev || dps >= prev.dps;
          m.flame = {
            left: Math.max(left, prev?.left || 0),
            tick: prev?.tick ?? 1,
            dps: stronger ? dps : prev.dps,
            trueFire: stronger ? trueFire : prev.trueFire
          };
          return !prev;
        }
        spread(m, death = false) {
          const f = m.flame;
          if (!f) return;
          const friends = this.s.mobs.filter((v) => v !== m && alive(v) && inside(m, v, death ? 2 : 1.2));
          const passed = [];
          for (const v of friends) if (!v.flame && this.ignite(v, f.left, f.dps, f.trueFire)) passed.push(v);
          if (passed.length) tally(this.s, "\u675C\u7267").feat += passed.length;
          if (death || passed.length) this.emit("spread", { m, death, targets: passed });
          if (death) for (const v of friends) this.damageMob(v, f.dps * (f.trueFire ? 2 : 1), null, f.trueFire, 1, false, "\u675C\u7267");
        }
        flames(m, dt) {
          const f = m.flame;
          if (!f) return;
          const step = Math.min(dt, f.left);
          f.left = Math.max(0, f.left - step);
          f.tick -= step;
          this.damageMob(m, f.dps * step, null, f.trueFire, 1, false, "\u675C\u7267");
          if (!alive(m)) return;
          if (f.left < 1e-8) delete m.flame;
          else if (f.tick < 1e-8) {
            f.tick += 1;
            this.spread(m);
          }
        }
        shatter(m, t) {
          if (m.shield > 0) {
            tally(this.s, t.k).damage += m.shield;
            m.shield = 0;
            this.emit("shieldBreak", { m });
          }
        }
        damageMob(m, raw, t, pierce = false, bonus = 1, execute = false, owner = "", periodic = false, shieldMult = 1) {
          if (!alive(m)) return false;
          const isBoss = m.k === "\u5C06";
          const crit = !!(!execute && raw > 0 && (t || periodic) && this.rollCrit());
          let amount = raw * bonus;
          if (crit) amount *= this.terms.crit.mult;
          if (t) {
            if (this.terms.hold && m.d >= this.guardStart) amount *= 1.45;
            if (isBoss) amount *= t.vsBoss;
            if (t.hunter && (m.stun || m.slow || m.snare || m.exposed || m.dread || m.chill)) amount *= 1.55;
            if (t.piercing) pierce = true;
            if (t.k === "\u767D\u8D77") amount *= 1 + C.furyBonus(t);
            if (t.k === "\u9879\u7FBD") {
              amount *= 1 + 0.25 * (C.LIFE - this.s.life);
              if (t.awake && m.d >= (this.s.path.length - 1) * 0.5) amount *= 1.4;
            }
            if (m.mark) amount *= 1.15;
          }
          if (pierce !== true && !m.armorBreak && !m.chaos) amount *= 100 / (100 + m.armor * (pierce === 0.5 ? 0.5 : 1));
          if (m.weaken || m.chaos) amount *= 1.4;
          if (m.wounds) amount *= 1 + 0.06 * m.wounds;
          if (m.exposed) amount *= 1.3;
          if (m.aura === "ward") amount *= 0.7;
          if (this.s.zones.some((z) => z.style === "ambush" && inside(m, z, z.r))) amount *= 1.25;
          if (shieldMult > 1 && m.shield) amount += Math.min(amount * (shieldMult - 1), m.shield * (1 - 1 / shieldMult));
          if (execute) amount = m.hp + m.shield;
          return this.applyDamage(m, amount, t, bonus, t?.k || owner || "\u6218\u6CD5", crit, execute);
        }
        damageByLife(m, amount, owner = "\u6218\u6CD5") {
          if (!alive(m)) return false;
          if (owner === "\u6218\u6CD5") amount *= (m.aura === "ward" ? 0.7 : 1) * (1 - 0.5 * veteran(this.s.time));
          return this.applyDamage(m, amount, null, 1, owner);
        }
        applyDamage(m, amount, t = null, bonus = 1, owner = "", crit = false, execute = false) {
          if (!alive(m)) return false;
          const s = this.s, isBoss = m.k === "\u5C06", before = m.hp + m.shield, hadShield = m.shield > 0;
          const key = t?.k || owner || "\u6218\u6CD5", row = tally(s, key);
          const absorbed = Math.min(m.shield, amount);
          m.shield -= absorbed;
          m.hp = Math.max(0, m.hp - (amount - absorbed));
          if (t?.k === "\u767D\u8D77" && t.awake && m.hp / m.max <= (isBoss ? 0.2 : 0.4)) {
            execute = execute || m.hp > 0;
            m.hp = 0;
            m.shield = 0;
          }
          if (hadShield && m.shield === 0) this.emit("shieldBreak", { m });
          const dealt = Math.max(0, before - (m.hp + m.shield));
          row.damage += dealt;
          if (crit) {
            row.crits++;
            this.emit("critical", { m, damage: dealt });
          } else if (t) this.emit("hit", { t, m, damage: dealt, special: bonus >= 2 });
          if (m.hp > 0) return false;
          s.kills++;
          row.kills++;
          if (t?.k === "\u767D\u8D77") {
            const c = t.clock;
            c.fury = (c.fury || 0) + 1;
            feat(s, t, c.fury, true);
            if (c.fury <= 200 && c.fury % 10 === 0) this.emit("charge", { t, text: "\u6740\u610F " + c.fury });
          }
          if (t?.k === "\u674E\u767D" && t.clock.drunk) {
            const c = t.clock;
            feat(s, t);
            c.toasts++;
            if (t.awake && c.toasts % 3 === 0 && c.extra <= 1.5) {
              c.extra += 0.5;
              c.drunk += 0.5;
              this.emit("charge", { t, text: "\u9189\u5251 +0.5" });
            }
          }
          for (const z of s.zones) if (z.style === "rain" && z.fallen !== void 0 && inside(m, z, z.r)) {
            if (++z.fallen % 2 === 0) z.ttl += 0.6;
          }
          if (m.inspire) {
            for (const a of this.towers) if (!a.disabled && !a.def.support && inside(m, a, 2.6)) a.clock.rapid = Math.max(a.clock.rapid, 2);
          }
          const gain = foes[m.k].drop + (s.field === "\u5B98\u6E21" && s.kills % 10 === 0 ? 2 : 0);
          s.food += gain;
          const recover = isBoss && s.life < this.terms.life;
          if (isBoss) {
            s.defeated++;
            if (recover) {
              s.life++;
              if (this.terms.escort) this.pendingRefresh = true;
            }
            if (this.terms.cut) s.tactic = Math.max(0, s.tactic - this.terms.cut);
          }
          C.noteKill(s, m, key);
          this.emit("kill", { m, gain, recover, cut: !!(crit || execute), source: key });
          if (m.flame) {
            if (this.detonations) this.detonations.push(m);
            else {
              this.detonations = [m];
              for (const v of this.detonations) this.spread(v, true);
              this.detonations = null;
            }
          }
          return true;
        }
        attack(t, list, extra = false) {
          if (!list.length || t.disabled || t.def.support) return;
          const s = this.s, d = t.def, c = t.clock;
          if (!extra) c.wait = t.cd;
          c.strikes++;
          if (t.hero) {
            C.heroStrike(this, t, list);
            return;
          }
          const first = d.style === "charge" && list.find((m) => m.k === "\u75BE") || list[0];
          const line = (n, r) => [first, ...s.mobs.filter((m) => m !== first && alive(m) && Math.abs(m.d - first.d) < r)].slice(0, n);
          let targets = [first], mult = 1;
          if (d.style === "whirl") targets = s.mobs.filter((m) => alive(m) && inside(first, m, c.strikes % 3 ? 1.15 : 1.6));
          if (d.style === "pierce") targets = line(4, 2.7);
          if (d.style === "execute" && first.hp / first.max < 0.35) mult = 2.4;
          if (d.style === "charge") targets = line(3, 2);
          this.emit("attack", { t, targets, special: mult > 1.6 });
          for (const m of targets) {
            if (!alive(m)) continue;
            if (d.style === "charge") {
              if (m.k === "\u75BE") m.haste = 0;
              m.slow = Math.max(m.slow, this.duration(m, 1.8));
              this.displace(m, 0.24);
            }
            if (d.style === "whirl" && c.strikes % 3 === 0) this.burn(m, 3, t.damage * 0.35, false, t);
            if (d.style === "pierce") {
              m.armorBreak = Math.max(m.armorBreak, 2.4);
              const broken = Math.min(t.damage, m.shield * 0.5);
              if (broken) {
                m.shield -= broken;
                tally(s, t.k).damage += broken;
              }
            }
            this.damageMob(m, t.damage, t, d.style === "pierce", mult);
            if (d.style === "execute") m.mark = 2;
          }
        }
        castSkill(t, list) {
          if (t.disabled || !t.hero) return;
          if (t.k === "\u97E9\u4FE1") {
            if (!this.mineSpace(t)) return;
          } else if (!list.length && !(t.k === "\u675C\u752B" && this.s.frozen.some(Boolean))) return;
          C.cast(this, t, list);
        }
        addZone(z) {
          const zones = this.s.zones;
          if (zones.length >= 38) zones.splice(zones.findIndex((a) => a.style !== "mine"), 1);
          zones.push(z);
        }
        mineSpace(t) {
          return t.coverage.length && this.s.zones.filter((z) => z.style === "mine").length < (t.awake ? 6 : 4);
        }
        layMines(t, power) {
          const s = this.s, added = [];
          const lanes = t.coverage.map((cell) => s.path.indexOf(cell));
          for (let i = 0; i < (t.awake ? 2 : 1) && this.mineSpace(t); i++) {
            const mines = s.zones.filter((z2) => z2.style === "mine");
            const free = lanes.filter((d) => !mines.some((z2) => z2.lane === d));
            const lead = s.mobs.find((m) => alive(m) && inside(m, t, t.range));
            const aim = lead ? lead.d + 0.35 : lanes[Math.floor(lanes.length / 2)];
            const pool = free.length ? free : lanes;
            const lane = pool.reduce((a, b) => Math.abs(a - aim) <= Math.abs(b - aim) ? a : b);
            const z = { style: "mine", lane, ...point(s.path[lane]), r: 1.55, dps: t.damage * 5 * power, owner: t.k, awake: !!t.awake };
            this.addZone(z);
            added.push(z);
          }
          return added;
        }
        rain(z, t = null, targets = null) {
          const victims = targets || this.s.mobs.filter((m) => alive(m) && inside(m, z, z.r));
          for (const m of victims) if (alive(m)) {
            if (z.fallen !== void 0) {
              if ((m.wounds || 0) < 6) tally(this.s, "\u674E\u7267").feat++;
              m.wounds = Math.min(6, (m.wounds || 0) + 1);
              m.wound = 3;
            }
            this.damageMob(m, z.dps * 0.5, t, true, 1, false, z.owner, true);
          }
        }
        zones(dt) {
          const s = this.s;
          for (const z of s.zones) {
            if (z.style === "mine") {
              if (!s.mobs.some((m) => alive(m) && Math.abs(m.d - z.lane) <= 0.55)) continue;
              z.spent = true;
              tally(s, "\u97E9\u4FE1").feat++;
              this.emit("mine", { z });
              for (const m of s.mobs) if (alive(m) && inside(m, z, z.r)) {
                this.damageMob(m, z.dps, null, false, 1, false, z.owner, true);
                m.exposed = this.duration(m, 3);
                if (z.awake) this.displace(m, 1);
              }
              continue;
            }
            z.ttl = Math.max(0, z.ttl - dt);
            z.tick = Math.max(0, z.tick - dt);
            if (z.tick < 1e-8 && z.ttl > 1e-8) {
              z.tick = 0.5;
              if (z.style === "rain") this.rain(z);
              else for (const m of s.mobs) if (alive(m) && inside(m, z, z.r)) this.damageMob(m, z.dps * 0.5, null, false, 1, false, z.owner, true);
            }
          }
          s.zones = s.zones.filter((z) => z.style === "mine" ? !z.spent : z.ttl > 1e-8);
        }
        wards() {
          const army = this.s.mobs;
          const wards = army.filter((m) => alive(m) && !m.chaos && bosses[m.boss]?.skill === "qin");
          for (const m of army) if (alive(m)) {
            m.aura = m.k !== "\u5C06" && !m.chaos && wards.some((q) => inside(q, m, 2.6)) ? "ward" : m.haste && !m.blocked && !m.chaos ? "haste" : "";
          }
        }
        targets(t) {
          const chase = t.k === "\u5CB3\u98DE" && t.awake, poet = t.k === "\u674E\u767D" && t.awake && t.clock.drunk;
          const list = this.s.mobs.filter((m) => alive(m) && (inside(t, m, t.range) || chase && m.k === "\u5C06"));
          if (!list.length && poet) {
            const first = this.s.mobs.find(alive);
            if (first) list.push(first);
          }
          return list;
        }
        fight(dt) {
          const s = this.s;
          for (const t of this.towers) {
            if (t.disabled || t.def.support) continue;
            const c = t.clock;
            if (t.k === "\u5F20\u8FBD") {
              c.crowd = 0;
              for (const m of s.mobs) if (alive(m) && inside(m, t, t.range)) c.crowd++;
              falling(c, "rapidMax", dt);
            }
            if (t.k === "\u8D75\u4E91" && c.dragon && !t.awake) {
              c.idle = (c.idle || 0) + dt;
              if (c.idle >= 2) {
                c.dragon--;
                c.idle -= 0.5;
              }
            }
            const rate = C.attackRate(t);
            falling(c, "drunk", dt);
            falling(c, "rapid", dt);
            falling(c, "wait", dt * rate);
            falling(c, "skill", dt);
            if (c.wait > 0 && (!t.hero || c.skill > 0)) continue;
            const cast = t.hero && !c.skill;
            const list = this.targets(t);
            if (cast) {
              const global = t.k === "\u5F20\u8FBD" || t.k === "\u675C\u752B" || t.awake && ["\u8D75\u4E91", "\u674E\u767D", "\u5F20\u826F"].includes(t.k);
              let scope = global ? s.mobs.filter(alive) : list;
              if (t.k === "\u5F20\u98DE" && !list.length) {
                const radius = (t.range + 0.35) * (t.awake ? 1.5 : 1);
                scope = s.mobs.filter((m) => alive(m) && inside(m, t, radius));
              }
              if (t.k === "\u5F20\u826F" && !scope.length && !t.awake && s.mobs.length) {
                for (const ally of this.towers) if (ally !== t && !ally.disabled && !ally.def.support && inside(t, ally, 2.6)) {
                  scope = this.targets(ally);
                  if (scope.length) break;
                }
              }
              if (scope.length || t.k === "\u97E9\u4FE1" || t.k === "\u675C\u752B" && s.frozen.some(Boolean)) this.castSkill(t, scope);
            }
            if (!c.wait) this.attack(t, cast ? this.targets(t) : list);
          }
        }
      }
      if (common) module.exports = { Battle };
      else Object.assign(root.Changban, { Battle });
    })(globalThis);
  }
});

// src/rules.js
var require_rules = __commonJS({
  "src/rules.js"(exports, module) {
    (function(root) {
      "use strict";
      const common = typeof module !== "undefined" && module.exports;
      const C = common ? {
        ...require_field(),
        ...require_units(),
        ...require_camps(),
        ...require_court(),
        ...require_progress(),
        ...require_expedition(),
        ...require_war(),
        ...require_battle()
      } : root.Changban;
      const {
        FIELD,
        SIZE,
        PACK,
        STASH,
        SHADOW,
        STEP,
        VERSION,
        LIFE,
        TOOL,
        MAX_STAR,
        point,
        forward,
        dist2,
        has,
        pick,
        shuffle,
        stepRandom,
        pathAt,
        connected,
        newMap,
        soldiers,
        heroes,
        frontline,
        glyphs,
        partners,
        foes,
        bosses
      } = C;
      const kind = (k) => k === TOOL ? "tool" : k === SHADOW ? "shadow" : has(soldiers, k) ? "soldier" : has(partners, k) ? "glyph" : "";
      const levelCost = (n) => 20 + 2 * n + Math.floor(n / 5) - Math.floor(Math.max(0, n - 10) / 2);
      const ramp = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
      const veteran = (t) => ramp(t, 720, 1320);
      function growthAt(t, boss = false) {
        const base = (1 + t / 170) ** 1.5 * Math.exp(Math.min(110, t / 285));
        const middle = ramp(t, 60, 210) * (1 - ramp(t, 210, 420));
        return base * (1 + 0.16 * middle) * (1 - 0.38 * ramp(t, 360, 700)) * (boss ? 1 - 0.08 * ramp(t, 100, 360) : 1) * (1 + 0.65 * ramp(t, 780, 1080));
      }
      const power = [0, 1, 1.77, 3.1, 5.35, 9.1, 15.45, 26];
      const token = (k, id, lv = 1) => ({ k, id, lv });
      const mergeable = (a, b) => !!a && !!b && a.k !== TOOL && a.k === b.k && a.lv === b.lv && a.lv < MAX_STAR;
      const alive = (m) => m.hp > 0;
      const inside = (a, b, r) => dist2(a, b) <= r * r;
      function fresh(seed, profile = null) {
        seed = seed >>> 0 || 1;
        const bag = { v: seed }, random = () => stepRandom(bag, "v");
        for (let i = 0; i < 6; i++) random();
        const map = newMap(random), { path, open, starts } = map;
        const battlefield = C.generate(map, random);
        const slots = Array(SIZE).fill(null);
        let id = 0;
        const give = (i, k) => {
          slots[i] = token(k, ++id);
        };
        const first = pick(["\u8D75\u4E91", "\u5CB3\u98DE", "\u5F20\u98DE", "\u5CB3\u4E91", "\u5173\u7FBD", "\u9879\u7FBD", "\u674E\u767D", "\u767D\u8D77", "\u97E9\u4FE1", "\u674E\u7267"], random);
        const which = random() < 0.5 ? 0 : 1;
        give(starts[which], first[which]);
        give(starts[2], pick(["\u5200", "\u67AA", "\u9A91"], random));
        give(starts[3], "\u5F13");
        const hand = [
          "\u5F13",
          pick(frontline, random),
          pick(frontline, random),
          random() < 0.36 ? first[1 - which] : pick(glyphs, random),
          random() < 0.44 ? TOOL : pick(frontline, random)
        ];
        shuffle(hand, random).forEach((k, i) => give(FIELD + i, k));
        const s = {
          ...battlefield,
          court: C.newCourt(),
          war: {},
          ver: VERSION,
          seed,
          phase: "setup",
          path,
          open,
          slots,
          id,
          clocks: {},
          drawRng: bag.v,
          enemyRng: (seed ^ 324704285) >>> 0,
          food: 22,
          draws: 0,
          dry: 0,
          dug: 0,
          merges: 0,
          time: 0,
          life: LIFE,
          kills: 0,
          defeated: 0,
          peakCamp: 0,
          peakAwake: 0,
          mobs: [],
          zones: [],
          frozen: Array(FIELD).fill(0),
          spawnIn: 0,
          freeIn: 5,
          nextId: 0,
          bossAt: 54 + Math.floor(random() * 9),
          bossId: Math.floor(random() * bosses.length)
        };
        C.placeStele(s);
        return profile ? C.embark(s, profile) : s;
      }
      function formation(slots, path, state = {}) {
        const towers = [], byCell = Array.from({ length: FIELD }, () => []);
        function add(i, j) {
          const a = slots[i], b = slots[j], hero = i !== j, k = hero ? a.k + b.k : a.k;
          const def = hero ? heroes[k] : soldiers[k];
          if (!def) return;
          const p = point(i), q = point(j);
          const avg = (a.lv + b.lv) / 2;
          const t = {
            left: i,
            right: j,
            k,
            hero,
            def,
            key: hero ? a.id + "." + b.id : String(a.id),
            x: (p.x + q.x) / 2,
            y: (p.y + q.y) / 2,
            vertical: p.x === q.x && hero,
            range: def.range,
            damage: def.atk * (power[a.lv] + power[b.lv]) / 2,
            cd: def.cd / (1 + 0.053 * (avg - 1)),
            skillCd: hero ? def.skillCd / (1 + 0.052 * (Math.min(a.lv, b.lv) - 1)) : 0
          };
          t.base = { damage: t.damage, range: t.range, cd: t.cd, skillCd: t.skillCd };
          towers.push(t);
          byCell[i].push(t);
          if (i !== j) byCell[j].push(t);
        }
        for (let i = 0; i < FIELD; i++) {
          const a = slots[i];
          if (!a) continue;
          if (has(soldiers, a.k)) add(i, i);
          else if (has(partners, a.k)) for (const j of forward(i)) {
            if (slots[j] && has(heroes, a.k + slots[j].k)) add(i, j);
          }
        }
        return C.evaluate(towers, byCell, slots, path, state, C.termsFor(state));
      }
      function validate(s) {
        if (!s || s.ver !== VERSION || !["setup", "fight", "ended"].includes(s.phase)) return false;
        const uint = (x) => Number.isSafeInteger(x) && x >= 0;
        const nums = (o, keys) => o && keys.every((k) => Number.isFinite(o[k]) && o[k] >= 0 && o[k] < 1e90);
        if (!["seed", "drawRng", "enemyRng", "id", "food", "draws", "dry", "dug", "merges", "life", "kills", "defeated", "nextId", "bossId"].every((k) => uint(s[k]))) return false;
        if ([s.peakCamp, s.peakAwake].some((v) => v !== void 0 && (!uint(v) || v > FIELD * 2))) return false;
        if (!s.seed || s.seed > 4294967295 || s.life > LIFE || s.life === 0 !== (s.phase === "ended") || s.bossId >= bosses.length) return false;
        if (!nums(s, ["time", "spawnIn", "freeIn", "bossAt"]) || !connected(s.path) || s.path.length < 20) return false;
        if (s.court !== void 0 && !C.validCourt(s.court, s.path.length - 1)) return false;
        if (!C.validRun(s)) return false;
        const array = (v, n) => Array.isArray(v) && v.length === n;
        if (!array(s.open, FIELD) || !s.open.every((v) => typeof v === "boolean") || s.path.some((i) => s.open[i])) return false;
        if (!has(C.battlefields, s.field) || typeof s.field !== "string" || !nums(s, ["tactic"])) return false;
        if (!array(s.ground, FIELD) || !s.ground.every((v, i) => typeof v === "string" && (!v || has(C.terrain, v) && !s.path.includes(i) && (!s.open[i] || !["rock", "chest"].includes(v))))) return false;
        if (!array(s.frozen, FIELD) || !s.frozen.every((v) => Number.isFinite(v) && v >= 0)) return false;
        if (!array(s.slots, SIZE) || !s.clocks || typeof s.clocks !== "object") return false;
        const ids = /* @__PURE__ */ new Set();
        for (const [i, u] of s.slots.entries()) {
          if (u === null) continue;
          if (!u || typeof u.k !== "string" || !kind(u.k) || !uint(u.id) || u.id < 1 || u.id > s.id || ids.has(u.id)) return false;
          if (!uint(u.lv) || u.lv < 1 || u.lv > MAX_STAR || u.k === TOOL && u.lv !== 1) return false;
          if (u.writ !== void 0 && (u.writ !== u.k || !s.run?.picks.includes(u.writ))) return false;
          if (i < FIELD && (!s.open[i] || u.k === TOOL)) return false;
          ids.add(u.id);
        }
        if (!Object.values(s.clocks).every((c) => nums(c, ["wait", "skill", "rapid"]) && uint(c.strikes) && (c.order === void 0 || c.order === true && C.talents(s.run).order && c.skill === 0))) return false;
        if (!Array.isArray(s.zones) || s.zones.length > 40 || !s.zones.every((z) => C.validZone(z, s.path)) || s.zones.filter((z) => z.style === "mine").length > 6) return false;
        if (!Array.isArray(s.mobs) || s.mobs.length > 512 || !C.validCombat(s)) return false;
        return s.mobs.every((m) => m && typeof m.k === "string" && has(foes, m.k) && nums(m, [
          "id",
          "hp",
          "max",
          "d",
          "speed",
          "slow",
          "stun",
          "shield",
          "armorBreak",
          "bossCd",
          "rage",
          "prep",
          "haste",
          "burn",
          "burnDps",
          "weaken",
          "armor",
          "tenacity",
          "pulse",
          "snare",
          "ropeSlow",
          "mark",
          "fireLeft",
          "fireRate"
        ]) && m.tenacity <= 1 && m.hp > 0 && m.hp <= m.max && m.d < s.path.length - 1 && m.speed > 0 && Array.isArray(m.cells) && m.cells.every((i) => uint(i) && i < FIELD) && (m.k === "\u5C06" ? uint(m.boss) && m.boss < bosses.length : m.boss === -1));
      }
      function loadSave(s) {
        if (validate(s)) return s;
        if (s?.ver !== 4 || VERSION !== 5 || !Array.isArray(s.slots) || s.slots.length !== STASH || !Array.isArray(s.mobs) || s.mobs.length > 512) return null;
        const oldBosses = ["lubu", "dongzhuo", "caocao", "sima", "qin"];
        const remap = (i) => Number.isInteger(i) ? bosses.findIndex((b) => b.skill === oldBosses[i]) : -1;
        const next = {
          ...s,
          ver: VERSION,
          slots: [...s.slots, null],
          ground: Array(FIELD).fill(""),
          field: "\u5B98\u6E21",
          tactic: 16,
          bossId: remap(s.bossId),
          mobs: s.mobs.map((m) => ({
            ...m,
            boss: m?.k === "\u5C06" ? remap(m.boss) : m?.boss,
            snare: 0,
            ropeSlow: 0,
            mark: 0,
            fireLeft: 0,
            fireRate: 0
          }))
        };
        if (!validate(next)) return null;
        const rng = { v: s.seed };
        return { ...next, ...C.generate(next, () => stepRandom(rng, "v")) };
      }
      class Game extends C.Battle {
        constructor(seed = Date.now(), emit = () => {
        }, state = null, profile = null) {
          super();
          this.s = validate(state) ? state : fresh(seed, profile);
          this.s.court ??= C.newCourt();
          if (!this.s.war) {
            this.s.war = {};
            if (this.s.phase === "fight") this.s.trackedFrom = this.s.time;
          }
          if (profile && !this.s.run) C.embark(this.s, profile, true);
          this.terms = C.termsFor(this.s);
          this.emit = emit;
          this.road = new Set(this.s.path);
          this.rebuild();
          for (const m of this.s.mobs) Object.assign(m, pathAt(this.s.path, m.d));
        }
        rebuild(after = formation(this.s.slots, this.s.path, this.s)) {
          Object.assign(this, after);
          const s = this.s, prev = s.clocks;
          s.clocks = {};
          for (const t of this.towers) {
            t.clock = s.clocks[t.key] = prev[t.key] || { wait: s.phase === "fight" ? 0.28 : 0, skill: t.skillCd * 0.55, rapid: 0, strikes: 0 };
          }
          for (const [key, old] of Object.entries(prev)) if (old.fury && !s.clocks[key]) {
            const [a, b] = key.split(".").map(Number);
            if (s.slots.some((u) => u?.id === a && u.k === "\u767D") && s.slots.some((u) => u?.id === b && u.k === "\u8D77"))
              s.clocks[key] = old;
          }
          this.checkLog = true;
          this.awakeCount = this.towers.filter((t) => t.awake).length;
          this.locked = s.open.filter((v, i) => !v && this.onLand(i)).length;
        }
        refreshField() {
          this.rebuild();
          this.emit("fieldChanged", {});
        }
        get telegraph() {
          return this.s.mobs.find((m) => m.hp > 0 && m.prep > 0 && m.cells.length);
        }
        bossDef(m) {
          return bosses[m.boss];
        }
        useTactic() {
          const cast = C.useTactic(this);
          if (cast && this.pendingRefresh) {
            this.pendingRefresh = false;
            this.refreshField();
          }
          return cast;
        }
        get guardStart() {
          return this.terms.hold ? Math.ceil((this.s.path.length - 1) * 0.75) : Infinity;
        }
        get buildsLeft() {
          return this.terms.build ? 2 - (this.s.run.built || 0) : 0;
        }
        get rebateDue() {
          return this.terms.rebate && (this.s.draws + 1) % 3 === 0;
        }
        get ruler() {
          return C.rulers[this.s.court.ruler];
        }
        get cost() {
          const n = this.s.draws, price = levelCost(n);
          if (this.s.court.ruler !== "wei") return price;
          return n < 10 ? 20 : Math.min(price, 20 + 4 * (n - 9));
        }
        bossDelay(def) {
          return def.cd * this.terms.bossRate;
        }
        get active() {
          return this.s.phase !== "ended";
        }
        get boss() {
          return this.s.mobs.find((m) => m.k === "\u5C06" && alive(m));
        }
        get risk() {
          return Math.max(0, this.s.bossAt - this.s.time);
        }
        get ready() {
          return this.towers.some((t) => !t.def.support && !t.disabled && t.coverage.length);
        }
        onLand(i) {
          return Number.isInteger(i) && i >= 0 && i < FIELD && !this.road.has(i) && this.s.ground[i] !== "rock";
        }
        available(i) {
          return Number.isInteger(i) && i >= 0 && i < SIZE && (i >= FIELD || this.s.open[i]);
        }
        random() {
          return stepRandom(this.s, "drawRng");
        }
        traffic() {
          return stepRandom(this.s, "enemyRng");
        }
        drawType(tools = 0) {
          const s = this.s;
          if (this.locked > tools && (s.dry >= 11 || this.random() < 0.115)) {
            s.dry = 0;
            return TOOL;
          }
          s.dry++;
          const picks = s.run?.picks;
          if (this.random() < C.shadowChance(picks)) return SHADOW;
          if (this.random() >= 0.185) return C.drawSoldier(picks, () => this.random());
          const phase = ramp(s.time, 90, 360);
          if (phase > 0 && this.random() < 0.32 * phase) {
            const choices = [];
            for (const t of this.towers) if (t.hero && !t.disabled) {
              for (const i of [t.left, t.right]) {
                const u = s.slots[i];
                if (t.hubs.includes(i) && u.lv < this.terms.hubStar) choices.push(u.k, u.k, u.k);
                else for (const name of partners[u.k]) if (name !== t.k) choices.push(name.replace(u.k, ""));
              }
            }
            if (choices.length) return C.pickLetter(choices, picks, () => this.random());
          }
          const pool = this.random() < 0.22 + 0.1 * phase ? ["\u5F20", "\u674E", "\u5CB3", "\u98DE", "\u4E91", "\u767D", "\u7FBD", "\u4FE1", "\u7267"] : glyphs;
          return C.pickLetter(pool, picks, () => this.random());
        }
        recruit() {
          const s = this.s;
          if (!this.active) return "\u672C\u5C40\u5DF2\u7ED3\u675F";
          if (s.food < this.cost) return "\u6843\u5B50\u4E0D\u8DB3\uFF0C\u51FB\u7834\u654C\u519B\u53EF\u83B7\u5F97\u8865\u7ED9";
          const price = this.cost;
          let tools = Number(s.slots[STASH]?.k === TOOL);
          const cards = [], twoStar = 0.27 * ramp(s.time, 150, 480);
          for (let i = 0; i < PACK; i++) {
            const k = this.drawType(tools);
            if (k === TOOL) tools++;
            const lv = twoStar > 0 && has(partners, k) && this.random() < twoStar ? 2 : 1;
            cards.push(token(k, ++s.id, lv));
          }
          const due = this.rebateDue, refund = due ? Math.floor(price / 2) : 0;
          const chosen = (u) => s.run?.picks.includes(u.k);
          const hits = cards.filter(chosen);
          const trained = [];
          if (due && this.terms.drill) {
            for (const u of [...hits, ...cards.filter((u2) => !chosen(u2))]) {
              if (u.k === TOOL || u.k === SHADOW || u.lv >= MAX_STAR) continue;
              u.lv++;
              trained.push(u);
              if (trained.length === 2) break;
            }
          }
          s.slots.splice(FIELD, PACK, ...cards);
          s.food += refund - price;
          s.draws++;
          for (const u of hits) u.writ = u.k;
          if (hits.length) s.run.hits = (s.run.hits || 0) + hits.length;
          C.noteCards(s.run, cards);
          this.emit("draw", { price, cards, refund, hits, trained });
          if (due) this.emit("perk", { key: "rebate", refund, trained });
          return "";
        }
        probe(a, b) {
          const s = this.s, from = s.slots[a], to = s.slots[b];
          if (!this.active || !this.available(a) || !from || !Number.isInteger(b) || b < 0 || b >= SIZE || a === b) return { error: "\u8BF7\u9009\u62E9\u53E6\u4E00\u683C" };
          if (from.stele) return { error: "\u53E4\u7891\u56FA\u5B9A\u5728\u6B64\uFF0C\u53EF\u5411\u7891\u4E0A\u5408\u661F" };
          if (to?.stele && from.k !== SHADOW && !mergeable(from, to)) return { error: "\u53E4\u7891\u4E0D\u53EF\u6362\u4F4D\uFF0C\u4EC5\u6536\u540C\u5B57\u540C\u661F\u724C" };
          if (this.road.has(b)) return { error: "\u884C\u519B\u9053\u8DEF\u4E0D\u80FD\u5E03\u9635" };
          if (s.ground[b] === "rock") return { error: "\u5C71\u77F3\u65E0\u6CD5\u5F00\u6316" };
          if (from.k === TOOL && b < FIELD) {
            if (s.open[b]) return { error: "\u8FD9\u4E2A\u9635\u4F4D\u5DF2\u7ECF\u5F00\u653E" };
            const dig = { type: "dig", a, b };
            if (this.buildsLeft && !s.ground[b]) dig.built = true;
            return dig;
          }
          if (!this.available(b)) return { error: "\u5148\u7528\u94F2\u5B50\u5F00\u683C" };
          if (a < FIELD && to?.k === TOOL) return { error: "\u94F2\u5B50\u53EA\u80FD\u7528\u6765\u5F00\u5730" };
          const slots = s.slots.slice();
          let type = to ? "swap" : "move";
          if (from.k === SHADOW && to && to.k !== SHADOW && to.k !== TOOL) {
            if (from.lv !== to.lv) return { error: "\u5F71\u53EA\u80FD\u590D\u5236\u540C\u661F\u724C" };
            type = "copy";
            slots[a] = token(to.k, from.id, from.lv);
          } else if (mergeable(from, to)) {
            type = "merge";
            slots[a] = null;
            slots[b] = { ...to, lv: to.lv + 1 };
          } else {
            slots[a] = to;
            slots[b] = from;
          }
          const after = formation(slots, s.path, s);
          const missing = (t, arr) => t.hero && !arr.some((u) => u.key === t.key);
          const formed = after.towers.filter((t) => missing(t, this.towers));
          const lost = this.towers.filter((t) => missing(t, after.towers));
          return { type, a, b, slots, after, formed, lost };
        }
        put(a, b) {
          const r = this.probe(a, b);
          if (r.error) return r;
          const s = this.s, source = s.slots[a];
          const previous = {
            camps: new Map(this.towers.filter((t) => t.hero).map((t) => [t.key, t.camp])),
            bonds: this.buffs.map((p) => p.bond.name),
            awake: this.towers.filter((t) => t.awake).map((t) => t.key)
          };
          if (r.type === "dig") {
            s.slots[a] = null;
            s.open[b] = true;
            s.dug++;
            if (r.built) {
              s.ground[b] = "high";
              s.run.built = (s.run.built || 0) + 1;
              this.emit("perk", { key: "build", cell: b });
            }
            if (s.ground[b] === "chest") {
              r.treasure = Math.floor(this.cost / 2);
              s.food += r.treasure;
              s.tactic = Math.max(0, s.tactic - 8);
              s.ground[b] = "";
            }
          } else {
            s.slots = r.slots;
            if (r.type === "merge") {
              s.merges++;
              const keep = s.slots[b];
              if (keep.k === "\u767D" || keep.k === "\u8D77") {
                const part = keep.k === "\u767D" ? 0 : 1;
                for (const [key, c] of Object.entries(s.clocks)) if (c.fury) {
                  const ids = key.split(".").map(Number);
                  if (ids[part] !== source.id) continue;
                  ids[part] = keep.id;
                  const moved = ids.join(".");
                  if (s.clocks[moved]) s.clocks[moved].fury = Math.max(s.clocks[moved].fury || 0, c.fury);
                  else s.clocks[moved] = c;
                  delete s.clocks[key];
                }
              }
            }
          }
          this.rebuild(r.after);
          this.emit(r.type, r);
          const newBonds = this.buffs.filter((p) => !previous.bonds.includes(p.bond.name));
          const awakened = this.towers.filter((t) => t.awake && !previous.awake.includes(t.key));
          const group = this.groups.find((team) => team.length > 1 && team.some((t) => (previous.camps.get(t.key) || 1) < team.length));
          if (group || newBonds.length || awakened.length) this.emit("formation", { newBonds, awakened, group });
          return r;
        }
        start() {
          if (this.s.phase !== "setup" || !this.ready) return false;
          this.s.phase = "fight";
          this.spawn();
          this.emit("start", {});
          return true;
        }
        spawn(boss = false, forced = null, atDist = 0) {
          const s = this.s, t = s.time, roll = this.traffic();
          const k = forced || (boss ? "\u5C06" : t > 83 && roll < 0.09 ? "\u533B" : t > 33 && roll < 0.28 ? "\u76FE" : t > 15 && roll < 0.5 ? "\u75BE" : "\u5352");
          const def = foes[k], idx = boss ? s.bossId : -1, leader = bosses[idx];
          const growth = growthAt(t, boss);
          const hp = Math.round(growth * def.hp * (leader?.hp ?? 1));
          const speed = def.speed * (leader?.speed ?? 1) * (1 + 0.36 * (1 - Math.exp(-t / 315))) * (s.path.length / 39) ** 0.41;
          const d = Math.max(0, Math.min(s.path.length - 1.5, atDist));
          const m = {
            k,
            id: ++s.nextId,
            boss: idx,
            d,
            hp,
            max: hp,
            speed,
            armor: leader?.armor ?? def.armor,
            tenacity: def.tenacity + (1 - def.tenacity) * 0.4 * veteran(t),
            slow: 0,
            stun: 0,
            shield: k === "\u76FE" ? Math.round(hp * 0.2) : 0,
            armorBreak: 0,
            haste: 0,
            rage: 0,
            aura: "",
            burn: 0,
            burnDps: 0,
            fireLeft: 0,
            fireRate: 0,
            weaken: 0,
            mark: 0,
            snare: 0,
            ropeSlow: 0,
            pulse: k === "\u533B" ? 4 : 5,
            bossCd: boss ? this.bossDelay(leader) * 0.64 : 0,
            prep: 0,
            cells: [],
            ...pathAt(s.path, d)
          };
          s.mobs.push(m);
          if (boss) {
            s.bossAt = t + 56 + Math.floor(this.traffic() * 13);
            s.bossId = (idx + 1 + Math.floor(this.traffic() * (bosses.length - 1))) % bosses.length;
            this.emit("boss", { mob: m });
          }
          if (!forced) s.spawnIn = (0.6 + 1.18 * Math.exp(-t / 260)) * (0.82 + 0.36 * this.traffic()) * (boss ? 1.45 : 1);
          return m;
        }
        windUp(boss, def) {
          boss.prep = def.wind;
          boss.cells = C.targetCells(this, def.skill);
          this.emit("warning", { boss, name: def.tag, cells: boss.cells });
        }
        triggerBossSkill(boss, dt) {
          const s = this.s, def = bosses[boss.boss], skill = def.skill;
          if (boss.prep <= 0) {
            boss.bossCd = Math.max(0, boss.bossCd - dt);
            if (!boss.bossCd) this.windUp(boss, def);
            return;
          }
          boss.prep = Math.max(0, boss.prep - dt);
          if (boss.prep > 0) return;
          boss.bossCd = this.bossDelay(def);
          const p = { boss, skill, name: def.tag, cells: boss.cells, hitCells: C.atRisk(s.slots, skill, boss.cells) };
          if (skill === "lubu") {
            p.from = { x: boss.x, y: boss.y };
            if (!boss.blocked) {
              boss.d = Math.min(s.path.length - 1, boss.d + 3.3);
              boss.rage = 2;
            }
            boss.stun = boss.slow = 0;
            p.to = pathAt(s.path, boss.d);
            Object.assign(boss, p.to);
          } else if (skill === "dongzhuo") {
            boss.shield = Math.min(boss.max * 0.5, boss.shield + Math.ceil(boss.max * 0.21));
          } else if (skill === "caocao") {
            for (const [i, k] of ["\u75BE", "\u75BE", "\u76FE"].entries()) this.spawn(false, k, boss.d + 0.6 - i * 0.66);
            for (const m of s.mobs) if (inside(boss, m, 3.1) && !m.chaos && !m.blocked) m.haste = 4;
          } else if (["sima", "riot", "blaze", "howl"].includes(skill)) {
            C.disrupt(this, skill, boss.cells);
          } else if (skill === "qin") {
            const victims = s.mobs.filter((m) => m.k !== "\u5C06" && alive(m) && inside(boss, m, 3.4)).slice(0, 3);
            p.lines = victims;
            for (const m of victims) {
              m.hp = 0;
              boss.hp = Math.min(boss.max, boss.hp + boss.max * 0.07);
              boss.speed *= 1.12;
            }
          }
          boss.cells = [];
          this.emit("bossSkill", p);
        }
        march(dt) {
          const s = this.s;
          if (s.mobs.some((m) => m.flame)) {
            const burning = s.mobs.filter((m) => m.flame);
            for (const m of burning) if (alive(m)) this.flames(m, dt);
          }
          for (const m of s.mobs) {
            if (!alive(m)) continue;
            if (m.fireLeft > 0) {
              this.damageByLife(m, m.fireRate * Math.min(dt, m.fireLeft));
              m.fireLeft = Math.max(0, m.fireLeft - dt);
            }
            if (m.burn > 0) {
              this.damageMob(m, m.burnDps * Math.min(dt, m.burn), null, false, 1, false, m.burnOwner || "\u5200");
              m.burn = Math.max(0, m.burn - dt);
              if (!m.burn) {
                m.burnDps = 0;
                delete m.burnOwner;
              }
            }
            if (!alive(m)) continue;
            if (m.k === "\u5C06" && !m.stun && (!m.dread || m.prep)) this.triggerBossSkill(m, dt);
            if (m.k === "\u533B" || m.k === "\u75BE") {
              m.pulse = Math.max(0, m.pulse - dt);
              if (!m.pulse) {
                if (m.k === "\u533B") {
                  m.pulse = 4;
                  if (m.chaos) continue;
                  for (const other of s.mobs) if (other !== m && alive(other) && !other.burn && !other.fireLeft && !other.flame && !other.noHeal && !other.chaos && inside(m, other, 2))
                    other.hp = Math.min(other.max, other.hp + other.max * 0.08 * (other.chill ? 0.65 : 1));
                  this.emit("heal", { m });
                } else {
                  m.pulse = 5;
                  if (!m.blocked && !m.chaos) m.haste = 1.3;
                }
              }
            }
          }
          this.wards();
          for (const m of s.mobs) {
            if (!alive(m)) continue;
            for (const rope of this.ropes) if (rope.crossing.some((n) => Math.abs(m.d - n) < 0.48)) {
              if (!m.snare) this.emit("snare", { m });
              m.snare = this.duration(m, 2.4);
              m.ropeSlow = Math.max(m.ropeSlow, rope.slow);
            }
            if (!m.snare) m.ropeSlow = 0;
            if (!m.stun && !m.prep) m.d += dt * C.marchSpeed(s, m);
            for (const k of [
              "slow",
              "stun",
              "haste",
              "rage",
              "armorBreak",
              "weaken",
              "mark",
              "snare",
              "chill",
              "wound",
              "dread",
              "blocked",
              "noHeal",
              "exposed",
              "chaos",
              "inspire"
            ]) if (m[k]) m[k] = Math.max(0, m[k] - dt);
            if (!m.stun && m.returnLane !== void 0) {
              m.d = m.returnLane;
              delete m.returnLane;
            }
            if (!m.wound && m.wounds) m.wounds = 0;
            Object.assign(m, pathAt(s.path, m.d));
          }
          s.mobs.sort((a, b) => b.d - a.d);
        }
        tick(dt = STEP) {
          const s = this.s;
          if (s.phase !== "fight") return;
          if (this.checkLog) {
            C.noteFormation(this);
            this.checkLog = false;
          }
          if (this.longest > 1 && this.longest > (s.peakCamp || 0)) s.peakCamp = this.longest;
          if (this.awakeCount > (s.peakAwake || 0)) s.peakAwake = this.awakeCount;
          s.time += dt;
          s.tactic = Math.max(0, s.tactic - dt);
          s.freeIn -= dt;
          if (s.freeIn <= 0) {
            s.food++;
            s.freeIn += 5;
          }
          s.spawnIn -= dt;
          if (s.time >= s.bossAt) this.spawn(true);
          else if (s.spawnIn <= 0) this.spawn();
          for (let i = 0; i < FIELD; i++) if (s.frozen[i]) {
            s.frozen[i] = Math.max(0, s.frozen[i] - dt);
            if (!s.frozen[i]) this.pendingRefresh = true;
          }
          if (this.pendingRefresh) {
            this.pendingRefresh = false;
            this.refreshField();
          }
          this.zones(dt);
          this.march(dt);
          if (this.checkLog) {
            C.noteFormation(this);
            this.checkLog = false;
          }
          this.fight(dt);
          if (this.pendingRefresh) {
            this.pendingRefresh = false;
            this.refreshField();
          }
          C.defend(this, dt);
          if (!s.life) {
            s.phase = "ended";
            this.emit("lost", {});
          }
        }
      }
      Object.assign(C, { kind, levelCost, growthAt, token, mergeable, formation, validate, loadSave, fresh, Game });
      if (common) module.exports = C;
    })(globalThis);
  }
});
export default require_rules();
