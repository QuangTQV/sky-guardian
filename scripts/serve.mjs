// Máy chủ tĩnh tối giản để chạy thử trên máy (không cần cài gì thêm).
// Dùng: node scripts/serve.mjs [cổng]   — mặc định 5190, mở cho cả mạng LAN để thử trên điện thoại.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { networkInterfaces } from 'node:os';

const root = join(import.meta.dirname, '..');
const port = Number(process.argv[2] ?? process.env.PORT ?? 5190);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.png': 'image/png',
};

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(root + sep) || file.includes(`${sep}.`)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Không tìm thấy');
  }
}).listen(port, '0.0.0.0', () => {
  console.log(`Sky Guardian: http://localhost:${port}`);
  for (const nets of Object.values(networkInterfaces())) {
    for (const n of nets ?? []) if (n.family === 'IPv4' && !n.internal) console.log(`Trên điện thoại cùng Wi-Fi: http://${n.address}:${port}`);
  }
});
