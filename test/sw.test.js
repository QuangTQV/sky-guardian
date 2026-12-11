// Danh sách file lưu offline trong sw.js phải đủ mọi file game cần, nếu không mất mạng sẽ hỏng trang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const files = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]$/, ']'));

function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(`${dir}/${d.name}`) : d.name.endsWith('.js') ? [`${dir}/${d.name}`] : [],
  );
}

test('sw.js lưu đủ mọi module của game và thư viện', () => {
  for (const f of [...walk('src'), 'vendor/three/three.module.js', 'vendor/three/three.core.js']) assert.ok(files.includes(f), `thiếu ${f} trong FILES của sw.js`);
});

test('sw.js lưu trang, giao diện, biểu tượng trong manifest và mọi file đều tồn tại', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
  for (const f of ['./', 'index.html', 'style.css', 'manifest.webmanifest', ...manifest.icons.map((i) => i.src)]) assert.ok(files.includes(f), `thiếu ${f}`);
  for (const f of files) if (f !== './') assert.ok(existsSync(join(root, f)), `${f} không tồn tại`);
});

test('bước triển khai GitHub Pages chép đủ các file ở thư mục gốc mà sw.js cần', () => {
  const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  const cp = ci.match(/cp -r ([^\n]*) _site\//)[1].split(/\s+/);
  const glob = (p) => new RegExp(`^${p.replace(/[.]/g, '\\.').replace(/\*/g, '.*')}$`);
  for (const f of files) {
    if (f === './' || f.includes('/')) continue;
    assert.ok(cp.some((p) => glob(p).test(f)), `${f} chưa được chép khi triển khai (ci.yml)`);
  }
  for (const d of ['src', 'vendor']) assert.ok(cp.includes(d), `thiếu thư mục ${d} khi triển khai`);
});
