/* 将浏览器版纯规则依赖串联为 Cocos 可加载的 TypeScript 模块。不要手改生成文件。 */
const fs = require('node:fs');
const path = require('node:path');

const sources = ['field.js', 'units.js', 'camps.js', 'court.js', 'war.js', 'progress.js', 'expedition.js', 'generals.js', 'battle.js', 'rules.js'];
let output = '/* GENERATED from src/*.js. Run npm run sync:cocos-rules. */\n';
for (const source of sources) {
  output += `\n/* --- ${source} --- */\n`;
  let contents = fs.readFileSync(path.resolve(__dirname, '../src', source), 'utf8');
  // Cocos loads this file as one browser-style ESM module. Remove the Node/CommonJS branches
  // from the source wrappers so the generated module never asks Cocos to resolve require().
  contents = contents.replace(/const common=typeof module!=='undefined'&&module\.exports;?/g, 'const common=false;');
  contents = contents.replace(/const W=typeof module!=='undefined'&&module\.exports\?require\('\.\/war\.js'\):root\.Changban;/g, 'const W=root.Changban;');
  contents = contents.replace(/const ([A-Z])=common\?[\s\S]*?:root\.Changban;/g, 'const $1=root.Changban;');
  contents = contents.replace(/const (\{[^;]+\})=common\?[\s\S]*?:root\.Changban;/g, 'const $1=root.Changban;');
  contents = contents.replace(/if\(common\)module\.exports=[^;]+;\s*else\s+root\.Changban=([A-Za-z]+);/g, 'root.Changban=$1;');
  contents = contents.replace(/if\(common\)module\.exports=[^;]+;\s*else\s+Object\.assign\(root\.Changban,([^\)]+)\);/g, 'Object.assign(root.Changban,$1);');
  contents = contents.replace(/if\(typeof module!=='undefined'&&module\.exports\)module\.exports=([A-Za-z]+);\s*else\s+root\.Changban=([A-Za-z]+);/g, 'root.Changban=$2;');
  contents = contents.replace(/if\(typeof module!=='undefined'&&module\.exports\)module\.exports=([A-Za-z]+);\s*else\s+Object\.assign\(root\.Changban,([^\)]+)\);/g, 'Object.assign(root.Changban,$2);');
  contents = contents.replace(/if\(common\)module\.exports=[^;]+;/g, '');
  contents = contents.replace(/if\(typeof module!=='undefined'&&module\.exports\)module\.exports=[^;]+;/g, '');
  output += contents;
  output += '\n';
}
output += '\nconst ChangbanRules = (globalThis as any).Changban;\nexport default ChangbanRules;\n';
fs.writeFileSync(path.resolve(__dirname, '../cocos/assets/scripts/core/LegacyRules.ts'), output);
console.log('已同步 Cocos TypeScript 规则模块');

