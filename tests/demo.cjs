// 用手动推进的帧时钟覆盖演示控制，避免多个循环悄悄叠加。
'use strict';
const assert = require('node:assert/strict');
const { C, makeCanvas } = require('./canvas.cjs');
const $ = document.getElementById;
let now = 0,
  scene,
  id = 0;
const pending = new Map(),
  handlers = new Map();
global.requestAnimationFrame = (callback) => {
  pending.set(++id, callback);
  return id;
};
global.cancelAnimationFrame = (key) => pending.delete(key);
global.addEventListener = (ev, fn) => handlers.set(ev, fn);
for (const key of ['play', 'pause', 'step', 'field', 'motion', 'tilt']) {
  $(key).addEventListener = (ev, fn) => handlers.set(key, fn);
}
const act = (key) => handlers.get(key)({ target: $(key), currentTarget: $(key) });
function frame() {
  assert.equal(pending.size, 1, '播放时应只有一个帧回调');
  const [key, fn] = pending.entries().next().value;
  pending.delete(key);
  fn((now += 40));
}
$('field').value = '官渡';
$('tilt').value = '14';
let lastTilt = '';
$('frame').style = {
  setProperty(k, v) {
    if (k === '--tilt') lastTilt = v;
  },
};
$('links').replaceChildren = $('land').replaceChildren = $('demoCards').replaceChildren = () => {};
$('links').append = $('land').append = $('demoCards').append = () => {};
document.createElement = (tag) =>
  tag === 'canvas'
    ? makeCanvas()
    : { classList: { toggle() {}, add() {} }, dataset: {}, style: { setProperty() {} }, append() {} };
C.Scene = class extends C.Scene {
  constructor(...args) {
    super(...args);
    scene = this;
  }
};
require('../demo.js');
assert.equal(lastTilt, '14deg');
assert.equal(pending.size, 0, '待机不应持续重绘');
for (const field of ['官渡', '八卦阵', '虎牢关']) {
  $('field').value = field;
  act('field');
  assert.equal(scene.game.s.field, field);
  assert.equal(scene.game.towers[0]?.k, '白起');
  act('play');
  act('play');
  frame();
  frame();
  act('pause');
  assert.equal(pending.size, 0);
  act('motion');
  assert.equal(scene.reduced, true);
  act('motion');
  act('play');
  for (let i = 0; i < 380 && pending.size; i++) frame();
  assert.equal(pending.size, 0);
  assert.match($('demoState').textContent, /21\s*\/\s*21/);
  assert.equal(scene.game.s.mobs.length, 3);
  assert.equal(scene.game.s.mobs.find((m) => m.k === '盾').shield, 0);
  assert.equal(scene.fx.length + scene.particles.length + scene.stains.length, 0);
  act('play');
  frame();
}
act('field');
assert.equal(pending.size, 0);
for (let i = 1; i <= 21; i++) {
  act('step');
  assert.equal(pending.size, 0);
  assert.ok($('demoState').textContent.includes(i + ' / 21'));
  if (i >= 14 && i <= 17)
    assert.ok(scene.fx.some((f) => f.type === ['arrow', 'hammer', 'sunArrow', 'toss'][i - 14]));
  if (i === 11) assert.ok(scene.game.boss.cells.length);
  if (i === 12) assert.equal(scene.game.boss.prep, 0);
}
const lastScene = scene;
act('play');
frame();
assert.equal(scene, lastScene, '暂停在最后一幕时继续应播完收尾');
for (let i = 0; i < 100 && pending.size; i++) frame();
assert.equal(pending.size, 0);
assert.match($('demoState').textContent, /已完成/);
$('tilt').value = '16';
act('tilt');
assert.equal(lastTilt, '16deg');
assert.equal($('tiltVal').textContent, '16°');
console.log('通过 · 三战场播放、暂停、重播、换场、低动效、倾角滑块与单步 21 幕');
