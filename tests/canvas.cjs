// 无浏览器 Canvas 记录器，供渲染冒烟及批量实战共用。
'use strict';
const assert = require('assert/strict');
global.window = global;
const C = (global.Changban = require('../src/rules.js'));
require('../src/plaque.js');
require('../src/landscape.js');
require('../src/pieces.js');
require('../src/ink.js');
require('../src/render.js');
assert.equal(typeof C.Scene, 'function', 'render.js 应挂出 C.Scene');

const fin = (v, k) => assert.ok(Number.isFinite(v), `非有限数值 ${String(k)}: ${v}`);
const ctxs = [];
const gradient = () => ({
  addColorStop(o, c) {
    fin(o, 'colorStop');
    assert.equal(typeof c, 'string');
  },
});
function makeCanvas() {
  let depth = 0,
    calls = 0;
  const canvas = {
    width: 960,
    height: 864,
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    getBoundingClientRect: () => ({ width: 960, height: 864, left: 0, top: 0, right: 960, bottom: 864 }),
    addEventListener() {},
    removeEventListener() {},
    appendChild() {},
    setAttribute() {},
    getAttribute: () => null,
  };
  const base = {
    canvas,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    font: '16px serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    direction: 'ltr',
    lineDash: [],
    lineDashOffset: 0,
    shadowBlur: 0,
    shadowColor: 'transparent',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'low',
    save() {
      depth++;
    },
    restore() {
      depth--;
      assert.ok(depth >= 0, 'restore 多于 save');
    },
    createLinearGradient(...a) {
      a.forEach((v) => fin(v, 'linearGradient'));
      return gradient();
    },
    createRadialGradient(...a) {
      a.forEach((v) => fin(v, 'radialGradient'));
      return gradient();
    },
    createConicGradient(...a) {
      a.forEach((v) => fin(v, 'conicGradient'));
      return gradient();
    },
    createPattern: () => ({}),
    measureText: (t) => ({ width: String(t).length * 12 }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    getLineDash: () => [],
    setLineDash(a) {
      assert.ok(Array.isArray(a));
      a.forEach((v) => fin(v, 'lineDash'));
    },
    getImageData(x, y, w, h) {
      [x, y, w, h].forEach((v) => fin(v, 'getImageData'));
      return { data: new Uint8ClampedArray(4) };
    },
    createImageData(w, h) {
      fin(w, 'createImageData');
      fin(h, 'createImageData');
      return { width: w, height: h, data: new Uint8ClampedArray(4) };
    },
  };
  const ctx = new Proxy(base, {
    get(t, k) {
      if (typeof k !== 'string') return undefined;
      if (k in t) return t[k];
      return (...a) => {
        calls++;
        a.forEach((v) => {
          if (typeof v === 'number') fin(v, k);
        });
      };
    },
    set(t, k, v) {
      if (typeof v === 'number') fin(v, k);
      t[k] = v;
      return true;
    },
  });
  canvas.getContext = (kind) => {
    assert.equal(kind, '2d');
    return ctx;
  };
  ctxs.push({ depth: () => depth, calls: () => calls });
  return canvas;
}

const els = new Map();
global.devicePixelRatio = 2;
global.matchMedia = (q) => ({
  media: q,
  matches: false,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
});
global.requestAnimationFrame = () => 1;
global.cancelAnimationFrame = () => {};
global.addEventListener = () => {};
global.document = {
  getElementById: (id) => els.get(id) || (els.set(id, makeCanvas()), els.get(id)),
  createElement: () => makeCanvas(),
  addEventListener() {},
  removeEventListener() {},
  documentElement: makeCanvas(),
  body: makeCanvas(),
};

module.exports = { C, ctxs, els, makeCanvas };
