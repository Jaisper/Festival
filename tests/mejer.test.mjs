import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roll, value, rank, beats, label, bidsAbove, verdict, ORDER, MEJER, LILLE_MEJER } from '../app/js/mejer.js';

test('mejer: værdier – Mejer og Lille Mejer læses lav-høj, resten højeste først', () => {
  assert.equal(value([1, 2]), MEJER);
  assert.equal(value([2, 1]), MEJER);
  assert.equal(value([1, 3]), LILLE_MEJER);
  assert.equal(value([5, 6]), 65);
  assert.equal(value([4, 4]), 44);
  assert.equal(value([2, 3]), 32);
});

test('mejer: rækkefølgen – Mejer > Lille Mejer > par 6…1 > 65 … 32', () => {
  assert.equal(ORDER.length, 21); // alle 21 forskellige kast
  assert.ok(beats(MEJER, LILLE_MEJER));
  assert.ok(beats(LILLE_MEJER, 66));
  assert.ok(beats(11, 65));
  assert.ok(beats(66, 55));
  assert.ok(beats(41, 32));
  assert.ok(!beats(32, 41));
  assert.equal(rank(32), 1);
  assert.equal(rank(MEJER), 21);
});

test('mejer: navne', () => {
  assert.equal(label(21), 'Mejer');
  assert.equal(label(31), 'Lille Mejer');
  assert.equal(label(66), 'Par seksere');
  assert.equal(label(11), 'Par enere');
  assert.equal(label(54), '54');
});

test('mejer: bud skal slå det forrige; intet slår Mejer', () => {
  assert.equal(bidsAbove().length, 21);
  assert.deepEqual(bidsAbove(66), [LILLE_MEJER, MEJER]);
  assert.deepEqual(bidsAbove(MEJER), []);
  assert.equal(bidsAbove(64)[0], 65);
});

test('mejer: løft – passer det, eller er det løgn?', () => {
  assert.equal(verdict(65, 64), true); // havde mere end meldt
  assert.equal(verdict(64, 64), true);
  assert.equal(verdict(43, 64), false);
  assert.equal(verdict(MEJER, 11), true);
});

test('mejer: terningerne er fair og ligger mellem 1 og 6', () => {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 6000; i++) for (const d of roll()) counts[d]++;
  assert.equal(counts[0], 0);
  for (let f = 1; f <= 6; f++) assert.ok(counts[f] > 1700 && counts[f] < 2300, `${f}: ${counts[f]}`);
});
