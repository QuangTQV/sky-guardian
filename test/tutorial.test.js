import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTutorial, updateTutorial, tutorialHint, STEPS } from '../src/tutorial.js';

test('đi qua từng bước theo đúng việc người chơi làm', () => {
  const tu = createTutorial();
  assert.equal(tutorialHint(tu, 'touch', 0).step, 1);
  // lái chưa đủ lâu thì chưa qua
  for (let i = 0; i < 30; i++) updateTutorial(tu, { stickX: 0.8, dt: 0.016, t: i * 0.016 });
  assert.equal(tu.i, 0);
  for (let i = 0; i < 40; i++) updateTutorial(tu, { stickX: -0.8, dt: 0.016, t: 1 });
  assert.equal(tu.i, 1);
  // tên lửa trúng không tính cho bước pháo
  updateTutorial(tu, { events: [{ type: 'enemyHit', by: 'missile' }], t: 2 });
  assert.equal(tu.i, 1);
  updateTutorial(tu, { events: [{ type: 'enemyHit', by: 'gun' }], t: 3 });
  assert.equal(tu.i, 2);
  // phóng khi chưa khoá thì chưa qua
  updateTutorial(tu, { events: [{ type: 'missile', enemy: false }], locked: false, t: 4 });
  assert.equal(tu.i, 2);
  const end = updateTutorial(tu, { events: [{ type: 'missile', enemy: false }], locked: true, t: 5 });
  assert.equal(end, true);
  assert.equal(tu.i, STEPS.length);
  assert.ok(tutorialHint(tu, 'touch', 6).ok);
  assert.equal(tutorialHint(tu, 'touch', 9), null);
});

test('bước mồi nhiệt chen vào khi tên lửa địch bám lần đầu', () => {
  const tu = createTutorial();
  updateTutorial(tu, { warn: true, t: 1 });
  assert.match(tutorialHint(tu, 'keys', 1).lines[1], /F/);
  updateTutorial(tu, { events: [{ type: 'flare', enemy: true }], t: 2 });
  assert.equal(tu.flare, 'show');
  updateTutorial(tu, { events: [{ type: 'flare' }], t: 3 });
  assert.equal(tu.flare, 'done');
  assert.equal(tutorialHint(tu, 'keys', 3).step, 1);
});

test('đã học xong thì không hiện gì', () => {
  const tu = createTutorial(true);
  assert.equal(tutorialHint(tu, 'touch', 0), null);
  updateTutorial(tu, { warn: true });
  assert.equal(tutorialHint(tu, 'touch', 0), null);
});
