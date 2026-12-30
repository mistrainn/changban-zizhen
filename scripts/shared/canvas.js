// 只检查绘图数值和栈平衡。浏览器回归使用真实 Canvas。
import assert from 'node:assert/strict';
import { Scene } from '../../src/render.js';

function finite(...values) {
  for (const value of values)
    if (typeof value === 'number' && !Number.isFinite(value)) throw Error('无效绘图参数 ' + value);
}
function gradient(...values) {
  finite(...values);
  return { addColorStop: finite };
}

function canvas(ownerDocument, stacks) {
  const element = { ownerDocument, width: 960, height: 864, getContext: () => context };
  let state = {
    globalAlpha: 1,
    lineWidth: 1,
    miterLimit: 10,
    lineDashOffset: 0,
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
  };
  const context = {
    canvas: element,
    save() {
      if (!stacks.has(this)) stacks.set(this, []);
      stacks.get(this).push({ ...state });
    },
    restore() {
      const stack = stacks.get(this);
      if (!stack) throw Error('多余的 restore');
      state = stack.pop();
      if (!stack.length) stacks.delete(this);
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    setLineDash: (values) => finite(...values),
  };
  for (const key of Object.keys(state)) {
    Object.defineProperty(context, key, {
      get: () => state[key],
      set(value) {
        if (!Number.isFinite(value)) throw Error(`无效绘图属性 ${key} = ${value}`);
        state[key] = value;
      },
    });
  }
  const methods =
    'arc beginPath bezierCurveTo clearRect clip closePath drawImage ellipse fill fillRect fillText lineTo moveTo quadraticCurveTo rect rotate roundRect scale setTransform stroke strokeRect strokeText translate';
  for (const key of methods.split(' ')) context[key] = finite;
  return element;
}

export function offlineRenderer() {
  const stacks = new Map();
  function createScene(game, reduced = false) {
    const elements = new Map();
    const doc = {
      defaultView: { devicePixelRatio: 2 },
      createElement: () => canvas(doc, stacks),
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, this.createElement());
        return elements.get(id);
      },
    };
    elements.set('board', { ownerDocument: doc, getBoundingClientRect: () => ({ width: 960, height: 864 }) });
    return new Scene(game, reduced, doc);
  }
  function assertBalanced() {
    // 先释放所有未配对的栈，再报告本轮错误，避免影响下一个用例。
    const unbalanced = stacks.size;
    stacks.clear();
    assert.equal(unbalanced, 0, '画布的 save 和 restore 不匹配');
  }
  return { createScene, assertBalanced };
}
