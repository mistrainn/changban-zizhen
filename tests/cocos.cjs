/* Cocos 规则和平台适配的离线契约测试。用 esbuild 注入 cc mock，不需要启动编辑器或微信开发者工具。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const out = '/tmp/changban-cocos-adapter.cjs';
const source = `
  export const sys = { localStorage: {
    getItem(key) { return globalThis.__storage.getItem(key); },
    setItem(key, value) { globalThis.__storage.setItem(key, value); },
    removeItem(key) { globalThis.__storage.removeItem(key); }
  }};
`;

(async () => {
  await esbuild.build({
    entryPoints: [path.resolve(__dirname, '../cocos/assets/scripts/platform/PlatformAdapter.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: out,
    plugins: [{
      name: 'cocos-cc-mock',
      setup(build) {
        build.onResolve({ filter: /^cc$/ }, () => ({ path: 'cc-mock', namespace: 'cocos-test' }));
        build.onLoad({ filter: /.*/, namespace: 'cocos-test' }, () => ({ contents: source, loader: 'js' }));
      },
    }],
  });

  const store = new Map();
  globalThis.__storage = {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  const calls = [];
  const wx = {
    shareAppMessage: (payload) => calls.push(['share', payload.title]),
    vibrateShort: () => calls.push(['short']),
    vibrateLong: () => calls.push(['long']),
  };
  const { MiniGamePlatform } = require(out);
  const gameConfig = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../cocos/build-templates/wechatgame/game.json'), 'utf8'));
  const projectConfig = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../cocos/build-templates/wechatgame/project.config.json'), 'utf8'));
  assert.equal(gameConfig.deviceOrientation, 'portrait', 'wechat template should keep portrait orientation');
  assert.equal(projectConfig.compileType, 'game', 'wechat template should target mini games');
  assert.equal(Object.hasOwn(projectConfig, 'appid'), false, 'appid must come from the build panel');
  const platform = new MiniGamePlatform(globalThis.__storage, wx);
  const save = {
    version: 2,
    kind: 'changban-cocos-full',
    state: { seed: 392508, phase: 'setup' },
    profile: { version: 1 },
  };
  platform.save(save);
  assert.deepEqual(platform.load(), save, 'full save should round-trip');
  platform.share('战报');
  platform.vibrate(true);
  platform.vibrate(false);
  assert.deepEqual(calls, [['share', '战报'], ['short'], ['long']], 'wx bridge should call supported APIs');
  platform.clear();
  assert.equal(platform.load(), null, 'clear should remove local save');
  store.set('changban.cocos.save.v1', JSON.stringify({ version: 1, cards: [] }));
  assert.equal(platform.load(), null, 'old simplified save must not be treated as full save');
  fs.unlinkSync(out);
  console.log('通过 · Cocos 平台适配存档、分享、震动与旧档隔离');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

