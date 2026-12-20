import { test } from 'node:test';
import assert from 'node:assert/strict';
import { families, gapDays, profile, rumoursFor } from '../app/js/rumours.js';

const fest = (id, start, end) => ({ id, shortName: id.toUpperCase(), path: `f/${id}/`, edition: { year: 2027, start, end } });
const lineup = (acts) => ({
  year: 2027,
  days: [{ key: 'fre', date: '2027-06-18' }],
  artists: acts.map(([name, genres], i) => ({ id: `a${i}`, name, genres })),
  performances: acts.map(([, , extra = {}], i) => ({ id: `p${i}`, artistId: `a${i}`, day: 'fre', ...extra })),
});
const filler = (n, genre) => Array.from({ length: n }, (_, i) => [`${genre} band ${i}`, [genre]]);

const A = fest('aaa', '2027-06-17', '2027-06-20'); // målet
const B = fest('bbb', '2027-06-24', '2027-06-27'); // en uge efter
const C = fest('ccc', '2027-06-21', '2027-06-22'); // dagen efter
const FAR = fest('far', '2027-09-20', '2027-09-22'); // langt væk

test('stilfamilier og afstand mellem festivaler', () => {
  assert.deepEqual([...families(['Death Metal', 'hip hop'])].sort(), ['hiphop', 'metal']);
  assert.equal(gapDays(A.edition, B.edition), 4);
  assert.equal(gapDays(A.edition, A.edition), 0);
  assert.equal(profile(lineup(filler(16, 'heavy metal'))).narrow, 'metal');
  assert.equal(profile(lineup(filler(5, 'heavy metal'))).strong.size, 0); // for få genrer til en profil
});

test('smal festival: kun navne i stilen; navne der allerede spiller springes over', () => {
  const lineups = new Map([
    ['aaa', lineup([...filler(16, 'heavy metal'), ['Allerede Her', ['metal']]])],
    ['bbb', lineup([['Tung Gæst', ['thrash metal']], ['Popstjerne', ['pop']], ['Allerede Her', ['metal']]])],
    ['ccc', lineup([['Popstjerne', ['pop']]])],
  ]);
  const names = rumoursFor(A, [A, B, C], lineups).map((r) => r.name);
  assert.deepEqual(names, ['Tung Gæst']);
  const [r] = rumoursFor(A, [A, B, C], lineups);
  assert.deepEqual(r.fit, ['metal']);
  assert.equal(r.appearances[0].festival.id, 'bbb');
  assert.equal(r.appearances[0].date, '2027-06-18');
});

test('uden stilmatch kræves mindst to andre festivaler; aflyste, »?«-navne og fjerne festivaler tæller ikke', () => {
  const lineups = new Map([
    ['aaa', lineup([['Egen', []]])],
    ['bbb', lineup([['To Steder', []], ['Ét Sted', []], ['Aflyst', [], { status: 'cancelled' }], ['Usikker', [], { unconfirmed: true }]])],
    ['ccc', lineup([['To Steder', []], ['Aflyst', [], { status: 'cancelled' }], ['Usikker', [], { unconfirmed: true }]])],
    ['far', lineup([['Ét Sted', []]])],
  ]);
  const out = rumoursFor(A, [A, B, C, FAR], lineups);
  assert.deepEqual(out.map((r) => r.name), ['To Steder']);
  assert.deepEqual(out[0].appearances.map((a) => a.festival.id), ['ccc', 'bbb']); // nærmeste først
  assert.ok(out[0].strength >= 1 && out[0].strength <= 3);
});

test('ingen rygter uden eget program, og et andet års program bruges ikke', () => {
  assert.deepEqual(rumoursFor(A, [A, B], new Map([['bbb', lineup([['X', []]])]])), []);
  const old = { ...lineup([['Gammel', []]]), year: 2026 };
  assert.deepEqual(rumoursFor(A, [A, B, C], new Map([['aaa', lineup([])], ['bbb', old], ['ccc', old]])), []);
});
