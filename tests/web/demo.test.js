import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDemo, tap, text } from './browser.js';

test('演示可暂停、单步和切换战场，播放到底能重播', async () => {
  const page = await openDemo();
  const state = () => text(page, '#demoState');
  const motion = page.locator('#motion');
  const initial = await motion.getAttribute('aria-pressed');
  await tap(page, '#motion');
  assert.equal(await motion.getAttribute('aria-pressed'), String(initial !== 'true'));
  await tap(page, '#play');
  await tap(page, '#play');
  await page.clock.runFor(900);
  await tap(page, '#pause');
  const paused = await state();
  await page.clock.runFor(1200);
  assert.equal(await state(), paused);
  await tap(page, '#step');
  const step = await state();
  assert.notEqual(step, paused);
  await page.clock.runFor(800);
  assert.equal(await state(), step);
  await tap(page, '#step');
  assert.notEqual(await state(), step);
  const field = page.locator('#field');
  for (const name of ['八卦阵', '虎牢关', '官渡']) {
    await tap(page, '#play');
    await field.selectOption(name);
    const loaded = await state();
    assert.ok(loaded.includes(name));
    await page.clock.runFor(1000);
    assert.equal(await state(), loaded);
  }
  await tap(page, '#play');
  await page.clock.runFor(15000);
  assert.match(await state(), /已完成/);
  await tap(page, '#play');
  await page.clock.runFor(1000);
  assert.doesNotMatch(await state(), /已完成/);
});
