'use strict';
const assert = require('node:assert/strict');
const C = require('../src/rules.js');
function fieldGame(field, seed = 41) {
  const profile = C.newProfile();
  profile.earned = profile.merit = 180;
  assert.equal(C.purchase(profile, 'fields', field), '');
  assert.equal(C.equip(profile, 'field', field), '');
  return { profile, state: C.fresh(seed, profile) };
}
module.exports = ({ test, open, setup, slot, tap, text, archive }) => {
  test('成将不提前提示。快捷栏只在可升级时出现', async (b) => {
    const f = setup(),
      p = await open(b, f, 390, 844);
    await tap(p, slot(94));
    assert.equal(await p.locator('.hero-tip').count(), 0);
    assert.ok(await p.locator('#quick').isHidden());
    assert.doesNotMatch(await p.locator('#land').innerHTML(), /李白|岳飞|hero-preview/);
    assert.equal(await p.locator('#quickSave').count(), 0);
    assert.equal(await p.locator('#quickInfo').count(), 0);
    await p.context().close();
  });
  test('开局地利不截断，四种路格轻点看说明，选牌时点路仍能取消', async (b) => {
    const kinds = new Set();
    for (const [field, w, h] of [
      ['官渡', 320, 568],
      ['八卦阵', 568, 320],
      ['虎牢关', 390, 844],
    ]) {
      const f = fieldGame(field),
        s = f.state,
        p = await open(b, f, w, h);
      assert.match(await text(p, '#geoHint'), new RegExp(field));
      assert.ok(
        await p.locator('#geoHint').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        '地利提示无截断 ' + field
      );
      for (const k of new Set(s.landform.filter(Boolean))) {
        const i = s.landform.indexOf(k),
          title = C.roadTitle(s, i);
        kinds.add(k);
        assert.ok((await p.locator(slot(i)).getAttribute('aria-label')).includes(title));
        await tap(p, slot(i));
        const sheet = await text(p, '#sheet');
        assert.ok(sheet.includes(title) && sheet.includes(C.landforms[k].desc));
        await tap(p, '#sheet .close');
      }
      await tap(p, slot(90));
      await tap(p, slot(s.landform.findIndex(Boolean)));
      assert.ok(await p.locator('#quick').isHidden());
      assert.ok(await p.locator('#sheet').isHidden());
      assert.deepEqual((await archive(p)).state.slots, s.slots);
      await p.context().close();
    }
    assert.deepEqual(kinds, new Set(['oil', 'gate', 'shoal', 'slope']));
  });
  test('未布牌时军府切换三地会重建路线和地貌，起手与种子保持不变，重载仍是所选战场', async (b) => {
    const f = fieldGame('官渡', 17);
    for (const field of ['八卦阵', '虎牢关']) assert.equal(C.purchase(f.profile, 'fields', field), '');
    const p = await open(b, f, 390, 844);
    await tap(p, '#office');
    await tap(p, '.hall-tabs [data-id=fields]');
    assert.match(await text(p, '.rank-list'), /火油.*残营[\s\S]*墨池[\s\S]*雄关/);
    for (const field of ['八卦阵', '虎牢关', '官渡']) {
      await tap(p, '.choose[data-kind=field][data-id="' + field + '"]');
      const { state, profile } = await archive(p),
        expected = C.fresh(f.state.seed, profile);
      assert.equal(state.field, field);
      assert.equal(state.seed, f.state.seed);
      assert.deepEqual(state.slots.slice(C.FIELD, C.STASH), f.state.slots.slice(C.FIELD, C.STASH));
      for (const key of ['path', 'ground', 'landform', 'drawRng'])
        assert.deepEqual(state[key], expected[key]);
      assert.equal(await p.locator('.road-node').count(), state.landform.filter(Boolean).length);
    }
    await tap(p, '[data-h=apply]');
    await p.reload();
    await p.waitForSelector('body.ready');
    assert.equal((await archive(p)).state.field, '官渡');
    assert.match(await text(p, '#geoHint'), /火油/);
  });
  test('点按残营开三格，撤销恢复铲子和地形，重载后一铲仍开同两格', async (b) => {
    const f = fieldGame('官渡'),
      s = f.state,
      i = s.ground.indexOf('camp');
    s.slots[90] = C.token('铲', ++s.id);
    const extra = C.campNeighbors(s, i),
      p = await open(b, f, 320, 568);
    await tap(p, slot(90));
    assert.match(await text(p, '#hint'), /绿框一并开启/);
    const marked = await p
      .locator('.camp-extra')
      .evaluateAll((nodes) => nodes.map((n) => Number(n.dataset.index)));
    assert.deepEqual(
      marked,
      extra.slice().sort((a, b) => a - b)
    );
    await tap(p, slot(i));
    assert.equal(await p.locator('.camp-extra').count(), 0);
    assert.match(await text(p, '#notice'), /开 3 格/);
    const next = (await archive(p)).state;
    assert.ok([i, ...extra].every((n) => next.open[n]));
    assert.equal(next.dug, 3);
    await tap(p, '#undo');
    const before = (await archive(p)).state;
    assert.deepEqual(before.ground, s.ground);
    assert.deepEqual(before.open, s.open);
    await p.reload();
    await p.waitForSelector('body.ready');
    await tap(p, slot(90));
    await tap(p, slot(i));
    assert.deepEqual((await archive(p)).state, next);
  });
  test('墨池一星枢纽呼吸提示与详情一致，升星觉醒、铭印期间可操作，撤销熄灭', async (b) => {
    const f = fieldGame('八卦阵', 17),
      s = f.state,
      i = s.ground.indexOf('inkwell');
    for (const [j, k] of [
      [i, '岳'],
      [i + 1, '飞'],
      [i + 10, '云'],
      [90, '岳'],
    ]) {
      if (j < C.FIELD) s.open[j] = true;
      s.slots[j] = C.token(k, ++s.id);
    }
    const p = await open(b, f, 390, 844, { quietFX: false });
    assert.ok(await p.locator(slot(i) + '.hub-near').isVisible());
    await tap(p, slot(i));
    assert.match(await text(p, '#hint'), /还差 1 星/);
    assert.ok(await p.locator('#quickGo').isVisible());
    await tap(p, '#quickGo');
    assert.equal((await archive(p)).state.slots[i].lv, 2);
    assert.equal(await p.locator('.hub-near').count(), 0);
    assert.ok(await p.locator(slot(i) + '.divine').isVisible());
    await p.clock.runFor(130);
    await tap(p, slot(i));
    assert.ok(await p.locator('#quick').isHidden());
    await tap(p, '#undo');
    await tap(p, '#undo');
    assert.ok(await p.locator(slot(i) + '.hub-near').isVisible());
    assert.equal((await archive(p)).state.awoke, true);
  });
};
