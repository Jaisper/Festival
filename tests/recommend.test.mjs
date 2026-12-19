import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genreOptions, ownFavorites, buildMessages, parseRecommendations, askGroq, MAX_RECS } from '../app/js/recommend.js';

const lineup = {
  year: 2027,
  artists: [
    { id: 'baest', name: 'Baest', genres: ['death metal', 'metal'] },
    { id: 'clutch', name: 'Clutch', genres: ['stoner rock', 'Metal'] },
    { id: 'ghost', name: 'Ghost', genres: ['heavy metal'] },
    { id: 'gone', name: 'Gone Band', genres: ['polka'] },
  ],
  performances: [
    { id: 'p1', artistId: 'baest', status: 'announced' },
    { id: 'p2', artistId: 'clutch', status: 'announced' },
    { id: 'p3', artistId: 'ghost', status: 'scheduled' },
    { id: 'p4', artistId: 'gone', status: 'cancelled' },
  ],
};
const festival = { id: 'x', name: 'Testfest' };

test('anbefaler: genrer fra festivalens egen lineup, hyppigste først, aflyste tæller ikke', () => {
  assert.deepEqual(genreOptions(lineup), ['metal', 'death metal', 'heavy metal', 'stoner rock']);
});

test('anbefaler: højst tre egne favoritter, uden dubletter', () => {
  assert.deepEqual(ownFavorites(' Metallica, Robyn,,Metallica, Kashmir, Blur'), ['Metallica', 'Robyn', 'Kashmir']);
});

test('anbefaler: prompten har kun lineup (id | navn | genrer), ønskerne og forbud mod opdigtede fakta', () => {
  const [sys, user] = buildMessages({ festival, lineup, liked: ['baest'], genres: ['metal'], own: ['Metallica'] });
  assert.match(sys.content, /KUN blandt kunstnerne på listen/);
  assert.match(sys.content, /Opfind aldrig fakta/);
  assert.match(user.content, /Kan lide \(på festivalen\): Baest/);
  assert.match(user.content, /clutch \| Clutch \| stoner rock, Metal/);
  assert.doesNotMatch(user.content, /baest \| Baest/); // already liked
  assert.doesNotMatch(user.content, /Gone Band/); // cancelled
});

test('anbefaler: kun kunstnere fra lineup, hver én gang, ikke dem man allerede kan lide; links i begrundelse fjernes', () => {
  const content = JSON.stringify({ recommendations: [
    { id: 'clutch', reason: 'Tung, groovy rock.' },
    { id: 'metallica', reason: 'Ikke på plakaten.' },
    { id: 'baest', reason: 'Allerede valgt.' },
    { id: 'Ghost', reason: 'Se https://ghost.se' },
    { id: 'clutch', reason: 'Igen.' },
    { id: 'gone', reason: 'Aflyst.' },
  ] });
  assert.deepEqual(parseRecommendations(content, lineup, ['baest']), [
    { artistId: 'clutch', name: 'Clutch', reason: 'Tung, groovy rock.' },
    { artistId: 'ghost', name: 'Ghost', reason: '' },
  ]);
  assert.deepEqual(parseRecommendations('ikke json', lineup), []);
  const many = { recommendations: Array.from({ length: 30 }, () => ({ id: 'clutch' })) };
  assert.ok(parseRecommendations(JSON.stringify(many), lineup).length <= MAX_RECS);
});

test('anbefaler: 429 → vent én gang, så mindre model; afvist nøgle giver klar besked', async () => {
  const calls = [];
  const answers = [429, 429, 200];
  const fetchImpl = async (url, opts) => {
    calls.push(JSON.parse(opts.body).model);
    const s = answers.shift();
    return { ok: s === 200, status: s, headers: { get: () => '3' }, json: async () => ({ choices: [{ message: { content: '{"recommendations":[]}' } }] }) };
  };
  const waits = [];
  const r = await askGroq([], { key: 'k', fetchImpl, wait: async (ms) => waits.push(ms) });
  assert.deepEqual(calls, ['openai/gpt-oss-120b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  assert.deepEqual(waits, [3000]);
  assert.equal(r.model, 'openai/gpt-oss-20b');
  await assert.rejects(askGroq([], { key: 'k', fetchImpl: async () => ({ ok: false, status: 401 }) }), /afviste nøglen/);
});

test('genreknapper: festivalens egen liste fra config går forud for lineup', () => {
  const lineup = { artists: [{ id: 'a', name: 'A', genres: ['metal'] }], performances: [{ artistId: 'a' }] };
  assert.deepEqual(genreOptions(lineup, 14, ['Pop', 'Rock', 'Pop']), ['Pop', 'Rock']);
  assert.deepEqual(genreOptions(lineup, 14, []), ['metal']);
});
