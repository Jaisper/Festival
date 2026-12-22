import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROWS, row, upperSum, bonus, total, filled, par, winners, initials } from '../app/js/yatzy.js';

const s = (id, dice) => row(id).score(dice);

test('yatzy: 15 rækker i den skandinaviske rækkefølge', () => {
  assert.equal(ROWS.length, 15);
  assert.deepEqual(ROWS.map((r) => r.label).slice(6), ['1 par', '2 par', '3 ens', '4 ens', 'Lille straight', 'Stor straight', 'Hus', 'Chance', 'Yatzy']);
});

test('yatzy: øverste del tæller øjne af den slags', () => {
  assert.equal(s('ones', [1, 1, 3, 4, 1]), 3);
  assert.equal(s('sixes', [6, 6, 6, 2, 6]), 24);
  assert.equal(s('fives', [1, 2, 3, 4, 6]), 0);
});

test('yatzy: par, 2 par, 3 og 4 ens – højeste tæller', () => {
  assert.equal(s('pair', [3, 3, 5, 5, 1]), 10);
  assert.equal(s('pair', [1, 2, 3, 4, 6]), 0);
  assert.equal(s('twoPairs', [3, 3, 5, 5, 1]), 16);
  assert.equal(s('twoPairs', [3, 3, 3, 3, 1]), 0); // fire ens er ikke to forskellige par
  assert.equal(s('twoPairs', [2, 2, 6, 6, 6]), 16);
  assert.equal(s('three', [4, 4, 4, 4, 2]), 12);
  assert.equal(s('four', [4, 4, 4, 4, 2]), 16);
  assert.equal(s('four', [5, 5, 5, 5, 5]), 20);
  assert.equal(s('three', [1, 1, 2, 2, 3]), 0);
});

test('yatzy: straights, hus, chance og yatzy', () => {
  assert.equal(s('small', [5, 3, 1, 2, 4]), 15);
  assert.equal(s('small', [2, 3, 4, 5, 6]), 0);
  assert.equal(s('large', [6, 2, 5, 3, 4]), 20);
  assert.equal(s('house', [2, 2, 5, 5, 5]), 19);
  assert.equal(s('house', [5, 5, 5, 5, 5]), 0); // hus kræver to forskellige
  assert.equal(s('house', [2, 2, 5, 5, 1]), 0);
  assert.equal(s('chance', [6, 5, 4, 1, 1]), 17);
  assert.equal(s('yatzy', [3, 3, 3, 3, 3]), 50);
  assert.equal(s('yatzy', [3, 3, 3, 3, 2]), 0);
});

test('yatzy: sum, bonus ved 63, total og »på plads«', () => {
  const sheet = { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 };
  assert.equal(upperSum(sheet), 63);
  assert.equal(bonus(sheet), 50);
  assert.equal(par(sheet), 0);
  assert.equal(bonus({ ...sheet, sixes: 12 }), 0);
  assert.equal(par({ ones: 4, sixes: 12 }), -5);
  assert.equal(total({ ...sheet, yatzy: 50, chance: 20 }), 63 + 50 + 50 + 20);
  assert.equal(filled(sheet), false);
  assert.equal(filled(Object.fromEntries(ROWS.map((r) => [r.id, 0]))), true);
});

test('yatzy: vinder – uafgjort giver flere', () => {
  const p = (name, chance) => ({ name, sheet: { chance } });
  assert.deepEqual(winners([p('AB', 20), p('CD', 25), p('EF', 25)]).map((x) => x.name), ['CD', 'EF']);
});

test('yatzy: initialer – kun bogstaver/tal, højst 3, store', () => {
  assert.equal(initials('jæl'), 'JÆL');
  assert.equal(initials(' j.l. '), 'JL');
  assert.equal(initials('<b>x'), 'BX');
  assert.equal(initials('anders'), 'AND');
});
