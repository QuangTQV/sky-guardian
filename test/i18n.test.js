// Kiểm tra bản dịch tiếng Anh đủ cho mọi chữ hiển thị và hàm t() điền tham số đúng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EN } from '../src/lang/en.js';
import { setLang, t } from '../src/i18n.js';
import { AIRCRAFT, ENEMY_FACTION } from '../src/aircraft.js';
import { RANKS } from '../src/career.js';

const VI = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

// Lấy mọi chuỗi '...' và "..." có dấu tiếng Việt trong mã (bỏ chú thích, chuỗi `...` là mã shader).
function viStrings(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2) + 2;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      let v = '';
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') {
          v += src[j + 1];
          j += 2;
          continue;
        }
        v += src[j++];
      }
      const lineStart = src.lastIndexOf('\n', i) + 1;
      const line = src.slice(lineStart, src.indexOf('\n', i));
      if (c !== '`' && VI.test(v) && !line.includes('console.')) out.push(v);
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

test('mọi chuỗi tiếng Việt trong mã đều có bản tiếng Anh', () => {
  const files = [...readdirSync('src').filter((f) => f.endsWith('.js') && f !== 'i18n.js').map((f) => `src/${f}`), ...readdirSync('src/gfx').map((f) => `src/gfx/${f}`)];
  const missing = new Set();
  for (const f of files) for (const s of viStrings(readFileSync(f, 'utf8'))) if (!(s in EN)) missing.add(`${f}: ${s}`);
  assert.deepEqual([...missing], []);
});

test('dữ liệu máy bay và quân hàm có bản tiếng Anh (cả chuỗi không dấu)', () => {
  for (const a of Object.values(AIRCRAFT)) {
    for (const s of [a.origin, a.role, ...a.facts]) assert.ok(s in EN, s);
    if (VI.test(a.maker)) assert.ok(a.maker in EN, a.maker);
  }
  assert.ok(ENEMY_FACTION in EN);
  for (const r of RANKS) assert.ok(r.name in EN, r.name);
});

test('chữ tĩnh trong index.html có bản tiếng Anh', () => {
  const html = readFileSync('index.html', 'utf8').replace(/<head>[\s\S]*?<\/head>/, '');
  const missing = [];
  for (const m of html.matchAll(/>([^<>]+)</g)) {
    const s = m[1].trim();
    if (VI.test(s) && !(s in EN)) missing.push(s);
  }
  for (const m of html.matchAll(/(?:aria-label|title)="([^"]+)"/g)) if (VI.test(m[1]) && !m[1].includes('Language') && !(m[1] in EN)) missing.push(m[1]);
  assert.deepEqual(missing, []);
});

test('bản dịch giữ đủ chỗ điền tham số', () => {
  for (const [k, v] of Object.entries(EN)) {
    const want = [...k.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const got = [...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(got, want, k);
  }
});

test('t() dịch, điền tham số và dịch cả tham số lồng', () => {
  setLang('en');
  assert.equal(t('Hết tên lửa'), 'Out of missiles');
  assert.equal(t('Hạ {label} +{pts}', { label: 'Oanh tạc cơ', pts: 300 }), 'Downed Bomber +300');
  assert.equal(t({ k: 'Hạ {n} địch bằng pháo', p: { n: 3 } }), 'Down 3 enemies with the gun');
  assert.equal(t('Thử thách phụ thất bại: {text}', { text: { k: 'Đạt liên hoàn x{n}', p: { n: 4 } } }), 'Side challenge failed: Reach a x4 streak');
  assert.equal(t('Chuỗi chưa dịch'), 'Chuỗi chưa dịch');
  setLang('vi');
  assert.equal(t('Hạ {label} +{pts}', { label: 'Oanh tạc cơ', pts: 300 }), 'Hạ Oanh tạc cơ +300');
  setLang('xx');
  assert.equal(t('Hết tên lửa'), 'Hết tên lửa');
});
