// 由 npm version 调用。存档协议版本由 field.js 维护，与发行版本无关。
import { readFile, writeFile } from 'node:fs/promises';

const page = new URL('../index.html', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const html = await readFile(page, 'utf8');
const tag = /<meta name="application-version" content="[^"]+">/;
if (!tag.test(html)) throw new Error('缺少首页版本标记');
const updated = html.replace(tag, '<meta name="application-version" content="' + manifest.version + '">');
if (html !== updated) await writeFile(page, updated);
