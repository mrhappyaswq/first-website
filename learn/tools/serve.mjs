// A plain static server that behaves like GitHub Pages: no special headers. For local testing only.
// Usage: node serve.mjs [port]     then open http://localhost:8080/learn/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8', png: 'image/png', woff2: 'font/woff2', wasm: 'application/wasm', gz: 'application/gzip', zip: 'application/zip', webmanifest: 'application/manifest+json' };

export function serve(port = 0, { onRequest } = {}) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const server = http.createServer((req, res) => {
    if (onRequest?.(req, res)) return;
    let file = path.join(root, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!req.url.split('?')[0].endsWith('/')) { res.writeHead(301, { location: req.url + '/' }).end(); return; }
      file = path.join(file, 'index.html');
    }
    if (!fs.existsSync(file)) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream', 'content-length': fs.statSync(file).size, 'cache-control': 'max-age=600' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(ok => server.listen(port, () => ok({ server, port: server.address().port, url: `http://localhost:${server.address().port}/learn/` })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) serve(Number(process.argv[2] ?? 8080)).then(s => console.log(s.url));
