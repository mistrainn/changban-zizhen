// 本地预览和浏览器回归共用入口。只提供两页使用的静态资源，不暴露工作树和存档。
import { isMain } from './shared/entry.js';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
const allowed =
  /^\/(index\.html|demo\.(?:html|js)|[\w-]+\.css|src\/[\w-]+\.js|assets\/[\w-]+\.(?:woff2|svg)|assets\/art\/[\w-]+\.webp)$/;

export async function preview(port = 0) {
  const server = createServer(async (request, response) => {
    const route = request.url.split('?')[0];
    const path = route === '/' ? '/index.html' : route;
    if (!allowed.test(path)) return response.writeHead(404).end();
    try {
      const contents = await readFile(new URL('..' + path, import.meta.url));
      response.writeHead(200, { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-store' });
      response.end(contents);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  return { url, close: () => server.close() };
}

if (isMain(import.meta)) {
  const { url } = await preview(Number(process.env.PORT || 8787));
  console.log('游戏 ' + url + '/');
  console.log('演示 ' + url + '/demo.html');
}
