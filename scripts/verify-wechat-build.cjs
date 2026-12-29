/*
 * 微信小游戏构建前检查。
 * Cocos Creator 和微信开发者工具属于外部 GUI 工具，本脚本不伪造二者的编译结果。
 * 它验证 Creator 会读取的场景、构建模板、规则 bundle 和 portrait 配置。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const deepMerge = (base, overlay) => {
  const result = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    result[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? deepMerge(result[key] && typeof result[key] === 'object' ? result[key] : {}, value)
      : value;
  }
  return result;
};

const project = readJson('cocos/project.json');
const settings = readJson('cocos/settings/v2/packages/project.json');
const gameTemplate = readJson('cocos/build-templates/wechatgame/game.json');
const projectTemplate = readJson('cocos/build-templates/wechatgame/project.config.json');
const scene = readJson('cocos/assets/main.scene');

assert.equal(project.startScene, 'db://assets/main.scene');
assert.equal(project.engine, '3.8.8');
assert.equal(settings.general.orientation.portrait, true);
assert.equal(gameTemplate.deviceOrientation, 'portrait');
assert.equal(projectTemplate.compileType, 'game');
assert.equal(Object.hasOwn(projectTemplate, 'appid'), false, 'AppID must be supplied in Creator build panel');
const resolve = (ref) => scene[ref?.__id__];
const canvas = scene.find((item) => item.__type__ === 'cc.Canvas');
const canvasNode = resolve(canvas?.node);
const camera = resolve(canvas?._cameraComponent);
assert.ok(canvas?._enabled && canvasNode?._active, 'scene must have an active Canvas');
assert.ok(camera?.__type__ === 'cc.Camera' && camera._enabled, 'Canvas needs an enabled camera');
assert.ok(canvasNode._children.some((ref) => resolve(ref) === resolve(camera.node) && resolve(ref)?._active),
  'Canvas camera node must be active and attached');
assert.ok(camera._visibility & canvasNode._layer, 'Canvas layer must be visible to the UI camera');
const customScriptComponent = scene.find((item) => item.__type__ === '9b3f5kXT59Lh58YayCw2MIB');
assert.ok(customScriptComponent?._enabled && resolve(customScriptComponent.node) === canvasNode &&
  canvasNode._components.some((ref) => resolve(ref) === customScriptComponent), 'ChangbanMain must run on Canvas');
assert.match(customScriptComponent.__type__, /^[0-9a-zA-Z+/]{22,23}$/);

const generatedGame = deepMerge({ deviceOrientation: 'landscape', networkTimeout: {} }, gameTemplate);
const generatedProject = deepMerge({ compileType: 'game', setting: {} }, projectTemplate);
assert.equal(generatedGame.deviceOrientation, 'portrait');
assert.equal(generatedProject.compileType, 'game');

const bundleOut = '/tmp/changban-wechat-preflight.js';
esbuild.buildSync({
  entryPoints: [path.join(root, 'cocos/assets/scripts/Main.ts')],
  bundle: true,
  format: 'esm',
  external: ['cc'],
  outfile: bundleOut,
});
assert.ok(fs.statSync(bundleOut).size > 100000, 'full rules bundle should be included');
const legacyRules = fs.readFileSync(path.join(root, 'cocos/assets/scripts/core/LegacyRules.ts'), 'utf8');
assert.equal(legacyRules.includes('require('), false, 'Cocos rules module must not contain CommonJS require');
assert.equal(legacyRules.includes('module.exports'), false, 'Cocos rules module must not contain CommonJS module.exports');
assert.equal(fs.existsSync(path.join(root, 'cocos/assets/scripts/core/LegacyRules.js')), false, 'stale CommonJS rules bundle must be removed');
const legacyModel = fs.readFileSync(path.join(root, 'cocos/assets/scripts/core/LegacyGameModel.ts'), 'utf8');
assert.equal(legacyModel.includes("from './LegacyRules.js'"), false, 'Cocos import must not force a .js extension for a TypeScript asset');
fs.unlinkSync(bundleOut);
console.log('通过 · 微信模板、portrait 配置、场景相机和完整 bundle 构建前检查');

