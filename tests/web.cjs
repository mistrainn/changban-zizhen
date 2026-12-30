// 独立浏览器上下文，不使用玩家的 Chrome 档案。用可控时钟推进真实动画帧和战斗。
'use strict';
const assert = require('node:assert/strict');
const { test: browserTest, before, afterEach, after } = require('node:test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium, webkit } = require('playwright-core');
const C = require('../src/rules.js'),
  A = require('../src/archive.js'),
  T = require('../src/tutorial.js');
const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const slot = (i) => '[data-index="' + i + '"]';
const tap = (page, sel) => page.locator(sel).tap();
const text = (page, sel) => page.locator(sel).textContent();
const box = (page, sel) => page.locator(sel).boundingBox();
const archive = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), A.archiveKey);
const errors = [];
let browser;
before(async () => {
  browser = process.env.WEBKIT
    ? await webkit.launch()
    : await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
});
afterEach(async () => {
  for (const context of browser?.contexts() ?? []) await context.close();
  assert.deepEqual(errors.splice(0), [], '页面抛出未捕获异常');
});
after(async () => browser?.close());
const test = (name, run) => browserTest(name, () => run(browser));

function setup(wave = 1, merit = 0, seed = T.seed) {
  const profile = C.newProfile();
  profile.earned = profile.merit = merit;
  const state = C.fresh(seed, profile);
  for (let i = 2; i <= wave; i++) C.prepareWave(state, i);
  // 手动跳波不会触发 Game.checkClear，补上真实破波存档中的休整标记。
  if (wave > 1) state.breathWave = wave;
  state.time = (wave - 1) * 27;
  const game = new C.Game(seed, () => {}, state, profile);
  return { game, state, profile };
}

function locked(skill = 'blaze') {
  const f = setup(9),
    s = f.state;
  s.bossId = C.bosses.findIndex((b) => b.skill === skill);
  s.phase = 'fight';
  s.waveTime = 13.2;
  const boss = f.game.spawn(true);
  boss.prep = 2.5;
  boss.cells = [44];
  boss.bossCd = 0;
  for (const [i, k] of [
    [16, '白'],
    [65, '骑'],
    [81, '刀'],
  ])
    s.slots[i] = C.token(k, ++s.id);
  f.game.rebuild();
  return f;
}
async function press(page, sel) {
  const { x, y, width, height } = await box(page, sel);
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
}

async function open(browser, fixture = setup(), width = 390, height = 844, preferences = {}) {
  const { profile, state, lesson } = fixture;
  assert.ok(C.validate(state) && C.validProfile(profile), '无效测试档案');
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T12:00:05Z'));
  await page.addInitScript(
    ({ key, data, options, version }) => {
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, data);
        localStorage.setItem('changban.options.' + version, JSON.stringify(options));
      }
      const write = Storage.prototype.setItem;
      window.writes = 0;
      Storage.prototype.setItem = function (...args) {
        window.writes++;
        return write.apply(this, args);
      };
    },
    {
      key: A.archiveKey,
      data: A.encode(profile, state, lesson),
      version: C.VERSION,
      options: { sound: false, quietFX: true, ...preferences },
    }
  );
  await page.goto(url);
  await page.waitForSelector('body.ready');
  return page;
}

test('只有首波等开战，战法在呼吸中和波内无敌时不亮可释放', async (b) => {
  const f = setup();
  f.state.tactic = 0;
  const p = await open(b, f);
  await p.clock.runFor(6100);
  assert.equal(await text(p, '#command'), '开战');
  assert.equal((await archive(p)).state.phase, 'prep');
  await tap(p, '#primary');
  assert.equal(await p.locator('#primary.cast:not(.charging)').count(), 1);
  await tap(p, '#primary');
  assert.equal(await p.locator('#primary.charging:not(.cast)').count(), 1);
  await p.context().close();
  for (const phase of ['prep', 'fight']) {
    const f = setup(2);
    f.state.phase = phase;
    f.state.tactic = 0;
    const page = await open(b, f, 320, 568);
    assert.equal(await text(page, '#command'), '落石');
    assert.equal(await text(page, '#commandHint'), '待敌');
    assert.equal(await page.locator('#primary.cast,#primary.charging').count(), 0);
    assert.equal(await page.locator('#primary').getAttribute('aria-disabled'), 'true');
    if (phase === 'prep') {
      await tap(page, '#alarm');
    } else {
      // 波内空档的存档已处理 0 秒的敌军，推进到下一名入场。
      const next = f.game.wave.events.find((event) => event.at > f.state.waveTime);
      await page.clock.runFor(Math.ceil((next.at + 3 * C.STEP) * 1000));
    }
    assert.equal(await page.locator('#primary.cast:not(.charging)').count(), 1, phase);
    assert.equal(await page.locator('#primary').getAttribute('aria-disabled'), 'false');
    await page.context().close();
  }
});

test('敌将波后续档仍留六秒，最后一刻选牌再取消也留足 1.5 秒', async (b) => {
  const p = await open(b, setup(4), 320, 568, { speed: 3 });
  await p.clock.runFor(5800);
  assert.equal((await archive(p)).state.phase, 'prep');
  await tap(p, slot(91));
  await p.clock.runFor(800);
  assert.equal(await text(p, '#eta'), '');
  await tap(p, '#undo');
  await p.clock.runFor(1400);
  assert.equal((await archive(p)).state.phase, 'prep');
  await p.clock.runFor(200);
  assert.equal((await archive(p)).state.phase, 'fight');
});

test('速开缺火力时等待布阵，补上后自动开战，等待期间不反复写盘', async (b) => {
  const f = setup(2);
  f.state.slots[44] = f.state.slots[52] = null;
  const p = await open(b, f);
  await tap(p, '#alarm');
  assert.equal((await archive(p)).state.phase, 'prep');
  const writes = await p.evaluate(() => window.writes);
  await p.clock.runFor(5500);
  assert.equal(await p.evaluate(() => window.writes), writes);
  assert.equal((await archive(p)).state.phase, 'prep');
  assert.equal(await text(p, '#eta'), '');
  await tap(p, slot(91));
  await tap(p, slot(44));
  await p.clock.runFor(1350);
  assert.equal((await archive(p)).state.phase, 'prep');
  await p.clock.runFor(300);
  assert.equal((await archive(p)).state.phase, 'fight');
});

test('破波前开始拖牌，跨波松手后只等 1.5 秒', async (b) => {
  const f = setup(3),
    s = f.state;
  s.phase = 'fight';
  s.waveTime = 23;
  // 已出完的最后一个步卒即将抵城，命中后真实触发破波。
  f.game.spawn(false, '卒', s.path.length - 1.1).hp = 1;
  const p = await open(b, f);
  await press(p, slot(91));
  const target = await box(p, slot(44));
  await p.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 3 });
  await p.clock.runFor(6800);
  assert.equal((await archive(p)).state.wave, 4);
  assert.equal((await archive(p)).state.phase, 'prep');
  assert.equal(await text(p, '#tempo'), '布阵中');
  await p.mouse.up();
  assert.equal((await archive(p)).state.slots[44].lv, 2);
  await p.clock.runFor(1400);
  assert.equal((await archive(p)).state.phase, 'prep');
  await p.clock.runFor(200);
  assert.equal((await archive(p)).state.phase, 'fight');
});

test('两拍切换棋盘与兵营不动，常规军情、冷却和兵种可见', async (b) => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [844, 390],
  ]) {
    const fixture = setup(2),
      p = await open(b, fixture, w, h);
    const layout = () => Promise.all(['#board', '#lineup', '#bench', '#speed'].map((sel) => box(p, sel)));
    const before = await layout();
    const expectedTroops = fixture.game.wave.kinds.filter((k) => k !== '将').map((k) => C.foes[k].name);
    assert.deepEqual(await p.locator('#troops b').allTextContents(), expectedTroops);
    assert.match(await p.locator('#alarm').getAttribute('aria-label'), /点此速开/);
    await tap(p, '#alarm');
    assert.equal((await archive(p)).state.phase, 'fight');
    await tap(p, '#alarm');
    assert.equal(await text(p, '#dlgTitle'), '本波军情');
    assert.ok((await text(p, '#sheet')).includes(fixture.game.wave.hint));
    assert.equal(await p.locator('#sheet .boss-portrait').count(), 0);
    await tap(p, '#sheet .close');
    assert.deepEqual(await layout(), before);
    assert.equal(await p.locator('#primary.charging i').count(), 1);
    assert.equal(await text(p, '#command'), '落石');
    const fill = () => p.locator('#primary i').evaluate((el) => getComputedStyle(el).transform);
    const first = await fill();
    await p.clock.runFor(300);
    assert.notEqual(await fill(), first);
    assert.ok((await box(p, '#speed')).y < h);
    await p.context().close();
  }
});

test('火压断封各自倒数，过期清除；逼城急令和战法施放同步', async (b) => {
  const f = setup(9),
    { game: g, state: s } = f;
  for (const [i, k, skill] of [
    [15, '李', 'howl'],
    [16, '白', 'riot'],
    [44, '弓', 'blaze'],
    [52, '枪', 'sima'],
  ]) {
    s.slots[i] = C.token(k, ++s.id, 5);
    s.open[i] = true;
    s.hexes[i] = { skill, left: 1.35 };
  }
  s.phase = 'fight';
  s.tactic = 0;
  g.spawn(false, '卒', s.path.length - 1.45).speed = 0.18;
  const p = await open(b, f, 320, 568);
  assert.equal(await p.locator('[data-hex]').count(), 4);
  assert.equal(await p.locator('#bench [data-hex]').count(), 0);
  assert.equal(await text(p, '[data-hex=howl] small'), '5→4');
  assert.equal(await p.locator('#capital.peril').count(), 1);
  assert.equal(await p.locator('#primary.cast.urgent').count(), 1);
  assert.equal(await text(p, '#squadHint'), '敌军逼城');
  for (const [skill, title] of Object.entries({ blaze: '火', howl: '压', riot: '断', sima: '封' })) {
    const sel = '[data-hex=' + skill + '] .hex ';
    assert.equal(await text(p, sel + 'b'), title);
    assert.equal(await text(p, sel + 'i'), '2');
    const label = await box(p, sel + 'b'),
      timer = await box(p, sel + 'i');
    assert.ok(label.x < timer.x && timer.x + timer.width > label.x + label.width);
  }
  const gradients = () =>
    p.locator('.hex i').evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundImage));
  const before = await gradients();
  assert.equal(new Set(before).size, 4);
  await p.clock.runFor(500);
  assert.notDeepEqual(await gradients(), before);
  assert.equal(await text(p, '[data-hex=blaze] i'), '1');
  await tap(p, '#primary');
  assert.equal(await p.locator('.urgent,#capital.peril').count(), 0);
  await p.clock.runFor(1000);
  assert.equal(await p.locator('.hex,[data-hex]').count(), 0);
});

test('第六波后军府预估、红点和主动重开入账，刷新不重发', async (b) => {
  const f = setup(7);
  f.state.run.log.heroes.李白 = 0;
  const amount = C.estimate(f.profile, f.state).total;
  const p = await open(b, f);
  assert.equal(await text(p, '#record'), '6 波');
  assert.equal(await p.locator('#office.new-find').count(), 1);
  await tap(p, '#office');
  assert.ok((await text(p, '.hall-foot')).includes('本局预计 +' + amount));
  await tap(p, '.wallet');
  assert.match(await text(p, '.inset-dialog'), /现在收兵/);
  await tap(p, '[data-h=dismiss]');
  await tap(p, '.exit-hall');
  await tap(p, '#menu');
  await tap(p, '[data-do=reset]');
  assert.ok((await text(p, '#sheet')).includes(amount + ' 军功'));
  await tap(p, '[data-do=fresh]');
  const a = await archive(p);
  assert.equal(a.profile.merit, amount);
  assert.equal(a.profile.book.heroes.李白.games, 1);
  assert.equal(a.state.wave, 1);
  assert.equal(a.profile.records.waves.normal, 6);
  await p.reload();
  await p.waitForSelector('body.ready');
  assert.deepEqual((await archive(p)).profile, a.profile);
});

test('军府按标签和条目标记，已读跨刷新保存，迎敌不报解锁', async (b) => {
  const f = setup(1, 180);
  f.profile.seen = [...C.glyphs];
  const p = await open(b, f, 320, 568);
  assert.equal(await p.locator('#office.has-unlock').count(), 1);
  await tap(p, '#office');
  assert.equal(await p.locator('.hall-tabs .has-unlock').count(), 3);
  await tap(p, '.hall-tabs [data-id=fields]');
  assert.equal(await p.locator('.purchase.has-unlock').count(), C.fields.length);
  assert.deepEqual((await archive(p)).profile.viewedUnlocks, ['fields/55']);
  await p.reload();
  await p.waitForSelector('body.ready');
  await tap(p, '#office');
  assert.equal(await p.locator('.hall-tabs .has-unlock').count(), 2);
  await tap(p, '.hall-tabs [data-id=rulers]');
  assert.equal(await p.locator('.purchase.has-unlock').count(), C.lords.length - 1);
  assert.equal(await p.locator('.purchase.has-unlock[data-id=han]').count(), 0);
  await tap(p, '.hall-tabs [data-id=book]');
  assert.equal(await p.locator('.pages .trace').count(), C.names.length);
  assert.doesNotMatch(await text(p, '.pages'), /undefined|赵云|李白/);
  await tap(p, '.exit-hall');
  assert.equal(await p.locator('#office.has-unlock').count(), 1);
  await tap(p, '#primary');
  await tap(p, '#office');
  assert.equal(await p.locator('.has-unlock').count(), 0);
  await tap(p, '.hall-tabs [data-id=picks]');
  assert.ok(!(await archive(p)).profile.viewedUnlocks.includes('picks/160'));
});

test('场上与兵营都标合星，选中只圈匹配牌，受干扰目标恢复后再提示', async (b) => {
  const f = setup(2),
    s = f.state;
  s.slots[92] = C.token('白', ++s.id);
  s.slots[15] = C.token('枪', ++s.id, 2);
  s.phase = 'fight';
  s.hexes[44] = { skill: 'blaze', left: 0.5 };
  const p = await open(b, f, 320, 568);
  const indices = (sel) => p.locator(sel).evaluateAll((els) => els.map((e) => +e.dataset.index));
  assert.ok((await indices('.field-pair')).includes(92));
  assert.ok((await indices('.field-pair')).includes(93));
  assert.deepEqual(await indices('.mergeable'), []);
  assert.ok(
    await p
      .locator('#land .rank')
      .evaluateAll((els) => els.every((el) => parseFloat(getComputedStyle(el).fontSize) >= 11))
  );
  await p.clock.runFor(700);
  assert.ok((await indices('.field-pair')).includes(91));
  assert.ok((await indices('.field-pair')).includes(92));
  await tap(p, slot(91));
  assert.deepEqual(await indices('.field-pair'), []);
  assert.deepEqual(await indices('.mergeable'), [44]);
  await tap(p, slot(91));
  await tap(p, slot(92));
  assert.deepEqual(await indices('.mergeable'), [94]);
  await tap(p, slot(92));
  await tap(p, slot(93));
  assert.deepEqual(await indices('.mergeable'), [52]);
});

async function playLesson(page, cast) {
  const start = setup();
  for (let step; (step = T.task(start.state))?.card;) {
    await tap(page, slot(step.from));
    await tap(page, slot(step.to));
    assert.equal(start.game.put(step.from, step.to).error, undefined);
  }
  await tap(page, '#primary');
  await tap(page, '[data-rate="3"]');
  await page.clock.runFor(Math.ceil((start.state.tactic * 1000) / 3) + 100);
  assert.equal(await page.locator('#primary.cast').count(), 1);
  const writes = await page.evaluate(() => window.writes);
  if (cast) await tap(page, '#primary');
  await page.clock.runFor(1200);
  assert.ok((await page.evaluate(() => window.writes)) - writes <= 2, '战法就绪和破波不应每帧写入');
  await page.clock.runFor((C.breathSeconds(1) + 1) * 1000);
  assert.ok(await page.locator('#coach').isVisible());
  await tap(page, '#recruit');
}

test('首战错过落石仍能破波，换牌后读档可继续竖排连营，完成后自动迎敌', async (b) => {
  const f = setup();
  f.lesson = 'board';
  const p = await open(b, f);
  await playLesson(p, false);
  const a = await archive(p);
  assert.equal(a.lesson, 'board');
  assert.equal(a.state.wave, 2);
  assert.equal(a.state.phase, 'prep');
  assert.equal(a.state.draws, 1);
  await p.reload();
  await p.waitForSelector('body.ready');
  assert.ok(await p.locator('#coach').isVisible());
  await tap(p, slot(93));
  await tap(p, slot(26));
  const done = await archive(p);
  assert.equal(done.state.slots[26].k, '起');
  assert.equal(done.lesson, 'first');
  assert.ok(await p.locator('#coach').isHidden());
  await p.clock.runFor((C.breathSeconds(1) + 1) * 1000);
  assert.equal((await archive(p)).state.phase, 'fight');
});

test('重练可放落石、完成连营并查看战报，退出后正式战局和军功保持不变', async (b) => {
  const p = await open(b, setup(4, 123, 314));
  await tap(p, '#menu');
  await tap(p, '[data-do=lessons]');
  await tap(p, '[data-do=practice-board]');
  const before = await archive(p);
  await playLesson(p, true);
  await tap(p, slot(93));
  await tap(p, slot(26));
  await tap(p, '[data-do=leave]');
  assert.deepEqual(await archive(p), before);
  assert.ok(await p.locator('#coach').isHidden());
});

test('快捷栏只在可升级时显示，自动操作只执行合星', async (b) => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
  ]) {
    const f = setup(),
      p = await open(b, f, w, h);
    const initial = await archive(p);
    const position = () => Promise.all(['#board', '#bench', '#speed', '#lineup'].map((sel) => box(p, sel)));
    const layout = await position();
    await tap(p, slot(91));
    assert.deepEqual(await position(), layout);
    assert.equal(await text(p, '#quickVerb'), '合星');
    assert.equal(await text(p, '#quickPlace'), '5行5列');
    assert.equal(await p.locator('#quickSave').count(), 0);
    assert.equal(await p.locator('#quickInfo').count(), 0);
    assert.equal(await p.locator('.suggested.mergeable').getAttribute('data-index'), '44');
    await tap(p, '#quickGo');
    const merged = await archive(p);
    assert.equal(merged.state.slots[44].lv, 2);
    assert.equal(merged.state.slots[91], null);
    assert.ok(await p.locator('#quick').isHidden());
    await tap(p, '#undo');
    assert.deepEqual((await archive(p)).state, initial.state);
    await tap(p, slot(92));
    assert.ok(await p.locator('#quick').isHidden());
    await tap(p, slot(C.STASH));
    assert.deepEqual((await archive(p)).state.slots[C.STASH], initial.state.slots[92]);
    await tap(p, '#undo');
    await tap(p, slot(90));
    assert.ok(await p.locator('#quick').isHidden());
    const chest = f.state.ground.indexOf('chest');
    await tap(p, slot(chest));
    const dug = (await archive(p)).state;
    assert.equal(dug.open[chest], true);
    assert.equal(dug.slots[90], null);
    assert.equal(dug.food, f.state.food + Math.floor(f.game.cost / 2));
    await tap(p, '#undo');
    assert.deepEqual((await archive(p)).state, initial.state);
    assert.deepEqual(await position(), layout);
    await p.context().close();
  }
});

test('古碑和场上牌可互相点选，快捷合星优先用兵营闲牌，不移动古碑', async (b) => {
  const f = setup(1, 0, 3407961899),
    s = f.state;
  const stele = s.slots.findIndex((u) => u?.stele);
  assert.ok(stele >= 0);
  const glyph = s.slots[stele].k,
    board = s.open.findIndex((open, i) => open && i !== stele && !s.slots[i]);
  assert.ok(board >= 0);
  s.slots[board] = C.token(glyph, ++s.id, 2);
  s.slots[92] = C.token(glyph, ++s.id, 2);
  const p = await open(b, f, 320, 568);
  await tap(p, slot(stele));
  assert.equal(await p.locator('#quickSave').count(), 0);
  assert.equal(await p.locator('#quickGo.absorb').getAttribute('data-from'), '92');
  assert.equal(await p.locator(slot(92) + '.suggested').count(), 1);
  await tap(p, '#quickGo');
  let a = (await archive(p)).state;
  assert.equal(a.slots[stele].lv, 3);
  assert.equal(a.slots[92], null);
  assert.equal(a.slots[stele].id, s.slots[stele].id);
  assert.deepEqual(a.slots[board], s.slots[board]);
  await tap(p, '#undo');
  await tap(p, slot(board));
  await tap(p, slot(stele));
  a = (await archive(p)).state;
  assert.equal(a.slots[stele].lv, 3);
  assert.equal(a.slots[stele].id, s.slots[stele].id);
  assert.equal(a.slots[board], null);
});

test('主力向兵营同星牌拖放、点按和快捷合星都保留场上的赵云', async (b) => {
  const f = setup(),
    s = f.state;
  for (const [i, k] of [
    [15, '赵'],
    [16, '云'],
    [91, '赵'],
    [65, '赵'],
  ])
    s.slots[i] = C.token(k, ++s.id, 2);
  const p = await open(b, f);
  for (const action of ['drag', 'tap', 'quick']) {
    if (action === 'drag') {
      await press(p, slot(15));
      const r = await box(p, slot(91));
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 4 });
      assert.equal(await text(p, '#dropPlace'), '2行6列');
      assert.ok(await p.locator('#reticle').isVisible());
      assert.equal(await p.locator('#reticle').evaluate((el) => el.style.transform), 'translate(500%, 100%)');
      await p.mouse.up();
    } else {
      await tap(p, slot(15));
      assert.equal(await p.locator('#quickGo.absorb').getAttribute('data-from'), '91');
      await tap(p, action === 'tap' ? slot(91) : '#quickGo');
    }
    const a = (await archive(p)).state;
    assert.equal(a.slots[15].id, s.slots[15].id);
    assert.equal(a.slots[15].lv, 3);
    assert.equal(a.slots[91], null);
    assert.deepEqual(a.slots[65], s.slots[65]);
    assert.ok(new C.Game(1, () => {}, a).towers.some((t) => t.k === '赵云'));
    await tap(p, '#undo');
  }
});

test('点红圈有空位就闪避，满格可换位、合星、撤回，红圈留在原格', async (b) => {
  for (const action of ['free', 'swap', 'merge', 'stash', 'bench']) {
    const f = locked(),
      s = f.state;
    if (action === 'free') s.slots[81] = null;
    if (action === 'merge') s.slots[81] = C.token('弓', ++s.id);
    const p = await open(b, f, action === 'swap' ? 568 : 390, action === 'swap' ? 320 : 844);
    const before = await box(p, '#bench');
    await tap(p, slot(44));
    if (action !== 'free') {
      assert.equal(await p.locator(slot(44) + '.picked.in-danger').count(), 1);
      assert.ok(await p.locator('#march').isVisible());
      assert.equal(await p.locator(slot(52) + '.escape').count(), 1);
      assert.equal(await p.locator(slot(91) + '.escape').count(), 1);
      if (action === 'merge') {
        assert.equal(await p.locator(slot(81) + '.mergeable.suggested').count(), 1);
        assert.equal(await text(p, '#quickVerb'), '合星');
      } else assert.ok(await p.locator('#quick').isHidden());
      assert.equal(await p.locator(slot(90) + '.escape').count(), 0);
      assert.deepEqual(await box(p, '#bench'), before);
      await tap(p, { merge: '#quickGo', swap: slot(52), stash: slot(C.STASH), bench: slot(91) }[action]);
    }
    const a = (await archive(p)).state;
    if (action === 'merge' || action === 'bench') {
      const dest = action === 'merge' ? 81 : 91;
      assert.equal(a.slots[dest].lv, 2);
      assert.equal(a.slots[dest].id, s.slots[dest].id);
      if (action === 'merge') assert.deepEqual(a.slots[91], s.slots[91]);
    } else assert.equal(a.slots[{ free: 81, swap: 52, stash: 95 }[action]].id, s.slots[44].id);
    assert.equal(a.slots[44]?.k, action === 'swap' ? '枪' : undefined);
    assert.equal(await p.locator('.in-danger').count(), Number(action === 'swap'));
    assert.ok(await p.locator('#quick').isHidden());
    assert.deepEqual(await box(p, '#bench'), before);
    await p.context().close();
  }
});

test('按下合星后优先目标改变，抬手不误合，重新确认才执行', async (b) => {
  const f = setup(2),
    s = f.state;
  s.phase = 'fight';
  s.slots[92] = C.token('弓', ++s.id);
  s.hexes[44] = { skill: 'sima', left: 0.4 };
  const p = await open(b, f);
  await tap(p, slot(91));
  assert.equal(await text(p, '#quickPlace'), '兵营 3');
  await press(p, '#quickGo');
  await p.clock.runFor(600);
  assert.equal(await text(p, '#quickPlace'), '5行5列');
  await p.mouse.up();
  assert.equal(await p.locator('.picked').count(), 1);
  assert.equal((await archive(p)).state.merges, 0);
  await tap(p, '#quickGo');
  assert.equal((await archive(p)).state.slots[44].lv, 2);
});

test('轻点与长按分开，拖动取消长按并缓时，旋转不会误落牌', async (b) => {
  const p = await open(b, setup());
  await press(p, slot(91));
  await p.clock.runFor(480);
  await p.mouse.up();
  assert.ok(await p.locator('#quick').isVisible());
  await tap(p, '#undo');
  await press(p, slot(92));
  await p.clock.runFor(570);
  await p.mouse.up();
  assert.match(await text(p, '#dlgTitle'), /刀/);
  await tap(p, '#sheet .close');
  await tap(p, '#primary');
  await tap(p, '[data-rate="3"]');
  const original = (await archive(p)).state.slots;
  await press(p, slot(93));
  const target = await box(p, slot(65));
  await p.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 3 });
  await p.clock.runFor(650);
  assert.ok(await p.locator('#ghost').isVisible());
  assert.equal(await text(p, '#tempo'), '0.25×');
  assert.equal(await text(p, '#dropPlace'), '7行6列');
  await p.setViewportSize({ width: 844, height: 390 });
  await p.locator('#ghost').waitFor({ state: 'hidden' });
  await p.mouse.up();
  assert.deepEqual((await archive(p)).state.slots, original);
  assert.ok(await p.locator('#quick').isHidden());
  assert.equal(await text(p, '#tempo'), '倍速');
  await press(p, slot(93));
  const next = await box(p, slot(65));
  await p.mouse.move(next.x + next.width / 2, next.y + next.height / 2, { steps: 3 });
  await p.mouse.up();
  assert.deepEqual((await archive(p)).state.slots[65], original[93]);
});

test('破波呼吸选牌暂停，取消后 1.5 秒自动迎敌', async (b) => {
  const p = await open(b, setup(3));
  assert.equal(await p.locator('#auto').count(), 0);
  await p.clock.runFor(1200);
  await tap(p, slot(91));
  assert.equal(await text(p, '#tempo'), '布阵中');
  await p.clock.runFor(3200);
  assert.equal((await archive(p)).state.phase, 'prep');
  await tap(p, '#undo');
  await p.clock.runFor(1100);
  assert.equal((await archive(p)).state.phase, 'prep');
  await p.clock.runFor(500);
  assert.equal((await archive(p)).state.phase, 'fight');
});

require('./terrain-web.cjs')({ test, open, setup, slot, tap, text, archive });
