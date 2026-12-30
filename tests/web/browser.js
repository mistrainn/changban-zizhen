// 每个用例使用独立浏览器上下文，时钟只在测试要求时推进。
import assert from 'node:assert/strict';
import { before, afterEach, after } from 'node:test';
import { chromium, webkit } from 'playwright-core';
import { preview } from '../../scripts/preview.js';
import * as C from '../../src/rules.js';
import * as A from '../../src/archive.js';
import { atWave } from '../fixtures.js';

const slot = (i) => '[data-index="' + i + '"]';
const tap = (page, sel) => page.locator(sel).tap();
const text = (page, sel) => page.locator(sel).textContent();
const box = (page, sel) => page.locator(sel).boundingBox();
const archive = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), A.archiveKey);
const errors = [];
let browser, site;
before(async () => {
  site = await preview();
  browser = process.env.WEBKIT
    ? await webkit.launch()
    : await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
});
afterEach(async () => {
  for (const context of browser?.contexts() ?? []) await context.close();
  assert.deepEqual(errors.splice(0), [], '页面抛出未捕获异常');
});
after(async () => {
  await browser?.close();
  site?.close();
});

function setup(wave = 1, merit = 0, seed) {
  const profile = C.newProfile();
  profile.earned = profile.merit = merit;
  const game = atWave(wave, profile, seed);
  return { game, state: game.s, profile };
}

async function newPage(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.stack || error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  page.setDefaultTimeout(5000);
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T12:00:05Z'));
  return page;
}
async function openDemo() {
  const page = await newPage(980, 860);
  await page.goto(site.url + '/demo.html');
  return page;
}

async function open(fixture = setup(), width = 390, height = 844, preferences = {}) {
  let data = null;
  if (fixture) {
    const { profile, state, lesson } = fixture;
    assert.ok(C.validate(state) && C.validProfile(profile), '无效测试档案');
    data = A.encode(profile, state, lesson);
  }
  const page = await newPage(width, height);
  await page.addInitScript(
    ({ key, data, options, version }) => {
      if (localStorage.getItem(key) === null) {
        if (data !== null) localStorage.setItem(key, data);
        localStorage.setItem('changban.options.' + version, JSON.stringify(options));
      }
      const write = Storage.prototype.setItem;
      window.writes = 0;
      Storage.prototype.setItem = function (...args) {
        window.writes++;
        return write.apply(this, args);
      };
    },
    { key: A.archiveKey, data, version: C.VERSION, options: { sound: false, quietFX: true, ...preferences } }
  );
  await page.goto(site.url);
  await page.waitForSelector('body.ready');
  return page;
}

export { slot, tap, text, box, archive, setup, open, openDemo };
