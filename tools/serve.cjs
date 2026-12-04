const fs = require('fs');
const http = require('http');
const path = require('path');
const { root, files, directories, offlineManifest } = require('./build.cjs');

const port = Number(process.argv[2] || 4173);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm'
};

http.createServer((request, response) => {
  let name;
  try {
    name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1) || 'index.html';
  } catch (error) {
    response.writeHead(400).end();
    return;
  }
  if (name === 'data/offline-all.json') {
    const manifest = offlineManifest();
    response.writeHead(200, { 'Content-Type': mime['.json'], 'Cache-Control': 'no-cache' });
    response.end(request.method === 'HEAD' ? undefined : manifest);
    return;
  }
  const first = name.split('/')[0];
  if (name.includes('\\') || name.split('/').includes('..') ||
      (!files.includes(name) && !directories.includes(first))) {
    response.writeHead(404).end();
    return;
  }
  const file = path.join(root, name);
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache'
    });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(file).pipe(response);
  });
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
