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
  '.mp3': 'audio/mpeg',
};
const allowed =
  /^\/(index\.html|demo\.(?:html|js)|[\w-]+\.css|src\/[\w-]+\.js|assets\/[\w-]+\.(?:woff2|svg)|assets\/art\/[\w-]+\.webp|assets\/audio\/[\w-]+\.mp3)$/;

export async function preview(port = 0) {
  const server = createServer(async (request, response) => {
    const route = request.url.split('?')[0];
    const path = route === '/' ? '/index.html' : route;
    if (!allowed.test(path)) return response.writeHead(404).end();
    try {
      const contents = await readFile(new URL('..' + path, import.meta.url));
      const headers = { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-store' };
      if (path.endsWith('.mp3')) {
        headers['Accept-Ranges'] = 'bytes';
        // Safari 等浏览器会先探测前两个字节，再按播放位置请求音乐片段。
        const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
        if (range && (range[1] || range[2])) {
          const size = contents.length;
          const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
          const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
          if (start > end) return response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
          headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
          headers['Content-Length'] = end - start + 1;
          return response.writeHead(206, headers).end(contents.subarray(start, end + 1));
        }
      }
      headers['Content-Length'] = contents.length;
      response.writeHead(200, headers).end(contents);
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
