import { test } from 'node:test';
import assert from 'node:assert/strict';
import { count, resolve, loseDie, active, winner, onTable, bidLabel, START_DICE } from '../app/js/snyd.js';

const p = (name, dice, left = dice.length) => ({ name, dice, left });

test('snyd: enere er jokere', () => {
  assert.equal(count([4, 1, 4, 2, 6, 1], 4), 4);
  assert.equal(count([2, 3, 5], 6), 0);
  assert.equal(count([1, 1, 1], 5), 3);
});

test('snyd: buddet holder – den, der sagde snyd, taber', () => {
  const players = [p('JL', [4, 4, 2, 6]), p('MK', [1, 3, 4, 5])];
  assert.deepEqual(resolve(players, { n: 4, face: 4, bidder: 'JL', caller: 'MK' }), { actual: 4, holds: true, loser: 'MK' });
});

test('snyd: buddet holder ikke – den, der meldte, taber', () => {
  const players = [p('JL', [4, 4, 2, 6]), p('MK', [1, 3, 4, 5])];
  assert.deepEqual(resolve(players, { n: 5, face: 4, bidder: 'JL', caller: 'MK' }), { actual: 4, holds: false, loser: 'JL' });
});

test('snyd: taberen mister én terning; uden terninger er man ude; sidste vinder', () => {
  let players = [p('JL', [], 1), p('MK', [], 2), p('KB', [], START_DICE)];
  assert.equal(onTable(players), 7);
  players = loseDie(players, 'JL');
  assert.deepEqual(active(players).map((x) => x.name), ['MK', 'KB']);
  assert.equal(winner(players), null);
  players = loseDie(loseDie(players, 'MK'), 'MK');
  assert.equal(winner(players).name, 'KB');
});

test('snyd: bud i ord', () => {
  assert.equal(bidLabel({ n: 5, face: 4 }), "5 × 4'ere");
});
