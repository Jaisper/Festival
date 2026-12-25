import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout3d, neighbours, project, CUBE_EDGES } from '../app/js/network.js';
import { relate } from '../scripts/related.mjs';

const links = [['a', 'b', 0.9, true], ['b', 'c', 0.5, false], ['a', 'c', 0.3, false], ['d', 'e', 0.8, true]];

test('layout3d: linked artists inside the cube, unlinked left out, same every time', () => {
  const p = layout3d(['a', 'b', 'c', 'd', 'e', 'x'], links);
  assert.deepEqual([...p.keys()].sort(), ['a', 'b', 'c', 'd', 'e']);
  for (const v of p.values()) for (const c of v) assert.ok(Math.abs(c) <= 1);
  assert.deepEqual(layout3d(['a', 'b', 'c', 'd', 'e', 'x'], links), p);
  const dist = (u, v) => Math.hypot(...p.get(u).map((c, i) => c - p.get(v)[i]));
  assert.ok(dist('a', 'b') < dist('a', 'd'), 'strongly linked closer than unlinked');
});

test('neighbours: strongest first, both directions', () => {
  assert.deepEqual(neighbours('c', links).map((n) => n.id), ['b', 'a']);
  assert.equal(neighbours('a', links)[0].direct, true);
});

test('project: centre to the middle, cube has 12 edges', () => {
  const p = project([0, 0, 0], { yaw: 1, pitch: 0.5, zoom: 1, w: 400, h: 300 });
  assert.equal(Math.round(p.x), 200);
  assert.equal(Math.round(p.y), 150);
  assert.equal(CUBE_EDGES.length, 12);
});

test('relate: direct and shared-neighbour links from similar-artist lists', () => {
  const artists = [
    { id: 'a', mbid: 'A', similar: [{ mbid: 'B', score: 100 }, { mbid: 'X', score: 50 }] },
    { id: 'b', mbid: 'B', similar: [{ mbid: 'A', score: 80 }, { mbid: 'X', score: 80 }] },
    { id: 'c', mbid: 'C', similar: [{ mbid: 'X', score: 10 }, { mbid: 'Y', score: 5 }] },
    { id: 'd', mbid: null, similar: [] },
  ];
  const l = relate(artists);
  const ab = l.find((x) => x[0] === 'a' && x[1] === 'b');
  assert.ok(ab && ab[3] === true && ab[2] === 1);
  assert.ok(!l.some((x) => x.includes('d')));
  assert.ok(l.every((x) => x[2] >= 0.08 && x[2] <= 1));
});

test('listeningHints: liked artists → the festival names their fans also hear, strongest first', async () => {
  const { listeningHints, buildMessages } = await import('../app/js/recommend.js');
  const byId = new Map([['a', { name: 'A' }], ['b', { name: 'B' }], ['c', { name: 'C' }]]);
  const related = { links: [['a', 'b', 0.4, true], ['a', 'c', 0.9, false], ['b', 'zz', 0.9, true]] };
  assert.deepEqual(listeningHints(['a'], related, byId), ['Fans af A lytter også til: C, B']);
  assert.deepEqual(listeningHints(['a', 'b'], related, byId), ['Fans af A lytter også til: C']);
  assert.deepEqual(listeningHints(['a'], null, byId), []);
  const lineup = { year: 2027, artists: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], performances: ['a', 'b', 'c'].map((x) => ({ id: `p-${x}`, artistId: x })) };
  const msg = buildMessages({ festival: { name: 'F' }, lineup, liked: ['a'], related });
  assert.match(msg[1].content, /Lyttedata \(ListenBrainz/);
});

test('bubbleRadius: area grows with listeners, smallest without a number', async () => {
  const { bubbleRadius } = await import('../app/js/network.js');
  assert.equal(bubbleRadius(0, 1000), 2.5);
  assert.equal(bubbleRadius(1000, 1000), 18);
  assert.equal(bubbleRadius(250, 1000), 2.5 + 15.5 / 2);
});

test('genreFamily and genreSimilarity: neighbourhoods by genre', async () => {
  const { genreFamily, genreSimilarity, layout3d } = await import('../app/js/network.js');
  assert.equal(genreFamily(['nu metal', 'alternative rock']), 'Metal');
  assert.equal(genreFamily(['hardcore punk']), 'Punk/hardcore');
  assert.equal(genreFamily(['dream pop']), 'Pop/R&B');
  assert.equal(genreFamily(['techno']), 'Elektronisk');
  assert.equal(genreFamily(['southern rock']), 'Rock');
  assert.equal(genreFamily([]), 'Ukendt genre');
  assert.equal(genreFamily(['cumbia']), 'Andet');
  assert.ok(genreSimilarity(['death metal'], ['melodic death metal']) > genreSimilarity(['death metal'], ['southern rock']));
  // Same family closer than other family, even with no listening links between them.
  const g = new Map([['a', ['death metal']], ['b', ['black metal']], ['c', ['southern rock']], ['d', ['blues rock']]]);
  const p = layout3d(['a', 'b', 'c', 'd'], [], { genres: g });
  const dist = (u, v) => Math.hypot(...p.get(u).map((x, i) => x - p.get(v)[i]));
  assert.equal(p.size, 4);
  assert.ok(dist('a', 'b') < dist('a', 'c') && dist('c', 'd') < dist('b', 'd'));
});
