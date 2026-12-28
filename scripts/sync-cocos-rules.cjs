/* 将浏览器版纯规则依赖打包为 Cocos 可加载的 ESM。不要手改生成文件。 */
const path = require('node:path');
const esbuild = require('esbuild');

esbuild.buildSync({
  entryPoints: [path.resolve(__dirname, '../src/rules.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  legalComments: 'none',
  outfile: path.resolve(__dirname, '../cocos/assets/scripts/core/LegacyRules.js'),
});
console.log('已同步 Cocos 规则 bundle');

