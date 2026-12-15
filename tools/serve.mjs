#!/usr/bin/env node
// 零依赖静态服务器：只服务 dist/，用于本机预览。
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(dirname(fileURLToPath(import.meta.url))), 'dist');
const PORT = +(process.env.PORT || 8087);
const HOST = process.env.HOST || '127.0.0.1';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8', '.ico': 'image/x-icon',
};

const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  let p = normalize(join(ROOT, url === '/' ? '/index.html' : url));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404); return res.end('404 ' + url); }
  const body = readFileSync(p);
  res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
});
server.listen(PORT, HOST, () => {
  console.log(`preview: http://${HOST}:${PORT}/  (index)  http://${HOST}:${PORT}/play.html  (game)`);
});
