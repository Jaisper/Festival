import { test } from 'node:test';
import assert from 'node:assert/strict';
import { families, gapDays, profile, rumoursFor } from '../app/js/rumours.js';

const fest = (id, start, end) => ({ id, shortName: id.toUpperCase(), path: `f/${id}/`, edition: { year: 2027, start, end } });
const lineup = (acts) => ({
  year: 2027,
  days: [{ key: 'fre', date: '2027-06-18' }],
  artists: acts.map(([name, genres, extra = {}], i) => ({ id: `a${i}`, name, genres, wikipedias: extra.wikipedias ?? 30 })),
  performances: acts.map(([, , { wikipedias: _w, ...extra } = {}], i) => ({ id: `p${i}`, artistId: `a${i}`, day: 'fre', ...extra })),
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

test('kun store navne; aflyste, »?«-navne og fjerne festivaler tæller ikke; nærmeste festival først', () => {
  const lineups = new Map([
    ['aaa', lineup([['Egen', []]])],
    ['bbb', lineup([['Stort Navn', [], { wikipedias: 64 }], ['Lokalt Navn', [], { wikipedias: 3 }], ['Ukendt', [], { wikipedias: null }],
      ['Aflyst', [], { status: 'cancelled' }], ['Usikker', [], { unconfirmed: true }]])],
    ['ccc', lineup([['Stort Navn', [], { wikipedias: 64 }], ['Lokalt Navn', [], { wikipedias: 3 }]])],
    ['far', lineup([['Langt Væk', []]])],
  ]);
  const out = rumoursFor(A, [A, B, C, FAR], lineups);
  assert.deepEqual(out.map((r) => r.name), ['Stort Navn']);
  assert.deepEqual(out[0].appearances.map((a) => a.festival.id), ['ccc', 'bbb']);
  assert.equal(out[0].wikipedias, 64);
  assert.equal(out[0].strength, 3);
});

test('ét stort navn på én festival i nærheden er nok', () => {
  const lineups = new Map([['aaa', lineup([['Egen', []]])], ['ccc', lineup([['Turnénavn', []]])]]);
  assert.deepEqual(rumoursFor(A, [A, C], lineups).map((r) => r.name), ['Turnénavn']);
});

test('ingen rygter uden eget program, og et andet års program bruges ikke', () => {
  assert.deepEqual(rumoursFor(A, [A, B], new Map([['bbb', lineup([['X', []]])]])), []);
  const old = { ...lineup([['Gammel', []]]), year: 2026 };
  assert.deepEqual(rumoursFor(A, [A, B, C], new Map([['aaa', lineup([])], ['bbb', old], ['ccc', old]])), []);
});

test('citerede overskrifter: »Nævnt af« styrker et rygte og kan skabe et for et stort navn; eget program springes over', () => {
  const lineups = new Map([
    ['aaa', lineup([...filler(16, 'heavy metal'), ['Spiller Her', []]])],
    ['far', lineup([['Popnavn', ['pop'], { wikipedias: 70 }], ['Lille', ['pop'], { wikipedias: 2 }]])],
  ]);
  const h = (names) => ({ title: `Rygte: ${names.join(' og ')} til AAA`, url: `https://m/${names.join('-')}`, source: 'Medie', date: '2026-12-18', names });
  const out = rumoursFor(A, [A, FAR], lineups, { headlines: [h(['Popnavn']), h(['Lille']), h(['Spiller Her'])] });
  assert.deepEqual(out.map((r) => r.name), ['Popnavn']); // smal metalfestival, men citeret – og fjern festival tæller ikke
  assert.deepEqual(out[0].mentions.map((m) => m.source), ['Medie']);
  assert.deepEqual(out[0].appearances, []);
  assert.deepEqual(rumoursFor(A, [A, FAR], lineups), []); // uden overskrift intet rygte
});

test('europæiske festivaler (MusicBrainz): store navne tæt på; hul i turnéen giver mest', async () => {
  const { tourHole } = await import('../app/js/rumours.js');
  const lineups = new Map([['aaa', lineup([['Egen', []]])]]);
  const europe = [
    { name: 'Turnéband', wikipedias: 40, genres: ['rock'], shows: [
      { festival: 'Fest Før 2027', city: 'Før', date: '2027-06-15', url: 'https://musicbrainz.org/event/1' },
      { festival: 'Fest Efter 2027', city: 'Efter', date: '2027-06-23', url: 'https://musicbrainz.org/event/2' }] },
    { name: 'Én Gang', wikipedias: 30, genres: [], shows: [{ festival: 'Fjern Fest', city: 'X', date: '2027-06-10', url: 'https://musicbrainz.org/event/3' }] },
    { name: 'Lille Band', wikipedias: 4, shows: [{ festival: 'Fest Før 2027', date: '2027-06-15', url: 'https://musicbrainz.org/event/1' }] },
    { name: 'Egen', wikipedias: 90, shows: [{ festival: 'Fest Før 2027', date: '2027-06-15', url: 'https://musicbrainz.org/event/1' }] },
  ];
  const out = rumoursFor(A, [A], lineups, { europe });
  assert.deepEqual(out.map((r) => [r.name, r.hole]), [['Turnéband', true]]); // én koncert en uge væk er ikke nok
  assert.equal(out[0].strength, 3);
  assert.equal(out[0].appearances[0].festival.url, 'https://musicbrainz.org/event/1');
  assert.equal(out[0].appearances[0].external, true); // visningen skal vide, at linket er eksternt
  assert.equal(tourHole([{ date: '2027-06-15' }, { date: '2027-06-18' }, { date: '2027-06-23' }], A.edition), false); // spiller under festivalen
});
