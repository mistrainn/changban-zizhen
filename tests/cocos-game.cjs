/* 浏览器完整规则接入 Cocos 适配层的烟测。 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const esbuild = require('esbuild');

const out = '/tmp/changban-cocos-game.cjs';
(async () => {
  await esbuild.build({
    entryPoints: [path.resolve(__dirname, '../cocos/assets/scripts/core/LegacyGameModel.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: out,
  });
  const { GameModel, FIELD_CELLS } = require(out);
  const model = new GameModel(392508);
  assert.equal(model.cards.length, 96, 'full 10x9 field plus bench and stash should be present');
  assert.equal(model.state.path.length >= 35, true, 'legacy random route should be used');
  assert.equal(model.start(), true, 'opening formation should be ready');
  for (let i = 0; i < 180; i += 1) model.update(1 / 60);
  assert.equal(model.time > 2.9, true, 'legacy fixed-step battle should advance');
  assert.equal(model.enemies.length > 0, true, 'legacy spawner should create enemies');
  const { pathAt } = require('../src/field.js');
  for (const { x, y, distance } of model.enemies) {
    assert.deepEqual({ x, y }, pathAt(model.state.path, distance), 'enemy must follow the same path as the board');
  }

  const source = model.cards.findIndex((card, index) => card && index >= FIELD_CELLS && card.kind !== 'tool');
  const target = model.state.open.findIndex((open, index) => open && !model.cards[index]);
  assert.equal(model.moveOrMerge(source, target), true, 'Cocos drag operation should call legacy put/probe');
  assert.equal(model.recruit(), true, 'legacy recruit cost and random stream should be used');

  const save = model.snapshot();
  const resumed = new GameModel(save.state.seed, save);
  assert.equal(resumed.time, model.time, 'full state should resume exact battle time');
  assert.equal(resumed.profile.version, 1, 'military profile should be part of the save envelope');

  const military = new GameModel(11);
  military.profile.merit = 200;
  military.profile.earned = 200;
  assert.equal(military.purchaseRuler('shu'), '', 'ruler purchase should use browser military pricing');
  assert.equal(military.equipRuler('shu'), '', 'ruler equip should use browser plan validation');
  assert.equal(military.purchaseField('官渡'), '', 'field purchase should use browser military pricing');
  assert.equal(military.equipField('官渡'), '', 'field equip should use browser plan validation');
  const summary = military.militarySummary();
  assert.equal(summary.ruler, 'shu');
  assert.equal(summary.field, '官渡');
  assert.equal(summary.merit < 200, true);
  const catalog = military.militaryCatalog();
  assert.equal(catalog.rulers.length, 5, 'all ruler pages should be available');
  assert.equal(catalog.fields.length, 3, 'all battlefield pages should be available');
  assert.equal(catalog.trials.length, 4, 'all destiny pages should be available');
  assert.deepEqual(catalog.picks.map((pick) => pick.id), require('../src/progress.js').writs);
  assert.equal(military.equipPick('赵'), '');
  military.game.s.phase = 'ended';
  military.game.s.time = 60;
  assert.equal(military.settle()?.total > 0, true, 'military settlement should use the full progress rules');
  assert.equal(military.profile.history.includes(11), true, 'settlement should record the seed once');
  const next = military.nextGame();
  assert.equal(next.phase, 'setup');
  assert.deepEqual(next.profile, military.profile);
  assert.deepEqual(next.state.run.picks, ['赵']);
  assert.equal(next.state.court.ruler, 'shu');
  assert.equal(next.state.field, '官渡');
  assert.equal(next.tacticName, '火攻');

  fs.unlinkSync(out);
  console.log('通过 · Cocos 已接入完整地图、战斗、抽牌和军府进度规则');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

