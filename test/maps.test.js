// Mọi bản đồ phải chơi được như bản đồ gốc: chạy lại bộ test trận đấu, nhiệm vụ chiến tranh và hạ cánh trên
// từng bản đồ (đảo địch đủ, chỗ đặt mục tiêu bằng phẳng, đường trượt hạ cánh không vướng núi...).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { MAPS, MAP_ORDER } from '../src/maps.js';
import { CITY, ISLANDS, groundHeight, setMap } from '../src/islands.js';
import { enemyIslands } from '../src/war.js';

const root = join(import.meta.dirname, '..');

test('mỗi bản đồ có đảo căn cứ ở gốc, thành phố thấp và đủ đảo địch', () => {
  for (const id of MAP_ORDER) {
    setMap(id);
    assert.equal(ISLANDS.length, 11, id);
    assert.ok(ISLANDS[0].base && ISLANDS[0].x === 0 && ISLANDS[0].z === 0, id);
    let top = 0;
    for (let i = 0; i < 200; i++) top = Math.max(top, groundHeight(CITY.x + (Math.random() - 0.5) * CITY.R, CITY.z + (Math.random() - 0.5) * CITY.R));
    assert.ok(top < 260, `${id}: đảo thành phố quá cao (${Math.round(top)} m)`);
    assert.ok(enemyIslands().length >= 3, `${id}: thiếu đảo địch`);
    assert.ok(MAPS[id].name && MAPS[id].desc, id);
  }
  setMap('lamhai');
});

for (const id of MAP_ORDER.filter((m) => m !== 'lamhai')) {
  test(`bộ test trận đấu, chiến tranh, hạ cánh đều qua trên bản đồ ${id}`, () => {
    const r = spawnSync(process.execPath, ['--import', './test/helpers/map.mjs', '--test', 'test/war.test.js', 'test/landing.test.js', 'test/game.test.js'], {
      cwd: root, env: { ...process.env, NODE_TEST_CONTEXT: '', SG_MAP: id }, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stdout.split('\n').filter((l) => /✖|vướng|Error|expected|actual/.test(l)).slice(0, 30).join('\n'));
  });
}
