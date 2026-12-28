// Spec 010: line-up from another project's file in our own lineup format – read only the documented fields,
// guess nothing, ask with ETag, keep what we know.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromLineup, fetchLineup } from '../scripts/adapters/json.mjs';
import { mergeLineup } from '../scripts/lineup.mjs';

const festival = { id: 'testfest', edition: { year: 2027, start: '2027-06-26', end: '2027-07-03' }, lineup: { adapter: 'json', url: 'https://example.org/lineup.json' } };
const source = {
  festival: 'testfest', year: 2027, source: 'https://example.org/program', baseline: '2026-12-19',
  days: [{ key: 'ons', label: 'Onsdag', date: '2027-06-30' }],
  stages: [{ id: 'big-stage', name: 'Big Stage', order: 1 }],
  artists: [
    { id: 'alpha', name: 'Alpha', description: 'Officiel tekst', descriptionSource: 'Festivalen', descriptionUrl: 'https://example.org/alpha', genres: ['rock'] },
    { id: 'beta', name: 'Beta' },
    { id: 'gamma', name: 'Gamma' },
    { id: 'delta', name: 'Delta' },
  ],
  performances: [
    { id: 'p-alpha', artistId: 'alpha', status: 'scheduled', day: 'ons', stageId: 'big-stage', start: '21:00', end: '22:30', url: 'https://example.org/alpha' },
    { id: 'p-beta', artistId: 'beta', status: 'announced', url: 'https://example.org/beta' },
    { id: 'p-gamma', artistId: 'gamma', status: 'cancelled', url: 'https://example.org/gamma' },
    { id: 'p-delta', artistId: 'delta', status: 'announced', stageId: 'unknown', start: 'snart', url: 'https://example.org/delta' },
    { id: 'p-ghost', artistId: 'ghost', status: 'announced', url: 'https://example.org/ghost' },
  ],
};

test('json-kilde: dag, scene og tid kun når kilden har dem; aflyste og ukendte kunstnere udelades', () => {
  const found = fromLineup(source, festival);
  assert.deepEqual(found.map((a) => a.slug), ['alpha', 'beta', 'delta']);
  const [alpha, beta, delta] = found;
  assert.deepEqual([alpha.day, alpha.stage, alpha.start, alpha.end], ['2027-06-30', 'Big Stage', '21:00', '22:30']);
  assert.equal(alpha.info.description, 'Officiel tekst');
  assert.equal(beta.day, undefined);
  assert.equal(beta.info, undefined);
  assert.equal(delta.stage, undefined, 'ukendt scene gættes ikke');
  assert.equal(delta.start, undefined, 'ugyldig tid gættes ikke');
});

test('json-kilde: forkert år eller forkert form afvises', () => {
  assert.throws(() => fromLineup({ ...source, year: 2026 }, festival), /2026/);
  assert.throws(() => fromLineup({ year: 2027 }, festival), /artists/);
  assert.throws(() => fromLineup(null, festival), /lineup-fil/);
});

test('json-kilde: ETag sendes, og 304 betyder uændret', async () => {
  let sent;
  const fetch304 = async (url, opts) => { sent = opts.headers['If-None-Match']; return { status: 304, ok: false }; };
  const r = await fetchLineup(festival.lineup, { festival, prev: { sourceEtag: '"abc"' }, fetchImpl: fetch304 });
  assert.equal(sent, '"abc"');
  assert.deepEqual(r, { unchanged: true, etag: '"abc"' });
  const fetch200 = async () => ({ status: 200, ok: true, json: async () => source, headers: new Map([['etag', '"new"']]) });
  const r2 = await fetchLineup(festival.lineup, { festival, fetchImpl: fetch200 });
  assert.equal(r2.etag, '"new"');
  assert.equal(r2.found.length, 3);
  const fetch500 = async () => ({ status: 500, ok: false });
  await assert.rejects(fetchLineup(festival.lineup, { festival, fetchImpl: fetch500 }), /HTTP 500/);
});

test('programfil, der ikke er udgivet endnu: 404 er »mangler« (kun playlisten), ellers en fejl', async () => {
  const fetch404 = async () => ({ status: 404, ok: false });
  assert.deepEqual(await fetchLineup(festival.lineup, { festival, fetchImpl: fetch404, missingOk: true }), { missing: true, found: [] });
  await assert.rejects(fetchLineup(festival.lineup, { festival, fetchImpl: fetch404 }), /HTTP 404/);
});

test('json-kilde i pipelinen: dag, scene og sluttid gemmes; egen AI-tekst overskrives ikke; forsvundne bliver aflyst', () => {
  const extra = ['e1', 'e2', 'e3', 'e4'];
  const big = {
    ...source,
    artists: [...source.artists, ...extra.map((id) => ({ id, name: id.toUpperCase() }))],
    performances: [...source.performances, ...extra.map((id) => ({ id: `p-${id}`, artistId: id, status: 'announced', url: `https://example.org/${id}` }))],
  };
  const prev = mergeLineup(null, fromLineup(big, festival), { festival, today: '2026-12-20' }).lineup;
  const alphaPerf = prev.performances.find((p) => p.artistId === 'alpha');
  assert.deepEqual([alphaPerf.day, alphaPerf.stageId, alphaPerf.start, alphaPerf.end, alphaPerf.status], ['ons', 'big-stage', '21:00', '22:30', 'scheduled']);
  assert.equal(prev.artists.find((a) => a.id === 'alpha').description, 'Officiel tekst');
  // Our own text wins over the source's on the next run.
  prev.artists.find((a) => a.id === 'alpha').description = 'Vores AI-tekst';
  const next = mergeLineup(prev, fromLineup(big, festival), { festival, today: '2026-12-21' }).lineup;
  assert.equal(next.artists.find((a) => a.id === 'alpha').description, 'Vores AI-tekst');
  assert.equal(next.performances.find((p) => p.artistId === 'alpha').firstSeen, '2026-12-20');
  // Beta cancelled in the source → cancelled here (separately from ordinary updates).
  const without = { ...big, performances: big.performances.map((p) => (p.artistId === 'beta' ? { ...p, status: 'cancelled' } : p)) };
  const cancelled = mergeLineup(next, fromLineup(without, festival), { festival, today: '2026-12-22' });
  assert.deepEqual(cancelled.changes.cancelled, ['beta']);
});

test('programfil + officiel playliste: playlisten bestemmer hvem; programmet giver dag/scene; ekstra navne får ?', async () => {
  const { withProgram } = await import('../scripts/lineup.mjs');
  const official = [
    { slug: 'alpha', name: 'Alpha', url: 'https://example.org/program' },
    { slug: 'bicep', name: 'Bicep', url: 'https://example.org/program' },
    { slug: 'only-playlist', name: 'Only Playlist', url: 'https://example.org/program' },
  ];
  const program = [
    { slug: 'x1', name: 'ALPHA', url: 'https://example.org/alpha', day: '2027-06-30', stage: 'Big Stage', info: { description: 'Officiel' } },
    { slug: 'x2', name: 'Bicep (Live)', url: 'https://example.org/bicep', day: '2027-07-01' },
    { slug: 'x3', name: 'New Name', url: 'https://example.org/new' },
  ];
  const merged = withProgram(official, program, { 'bicep-live': 'bicep' });
  const by = Object.fromEntries(merged.map((a) => [a.slug, a]));
  assert.deepEqual(Object.keys(by).sort(), ['alpha', 'bicep', 'new-name', 'only-playlist']);
  assert.equal(by.alpha.name, 'Alpha', 'playlistens stavning');
  assert.deepEqual([by.alpha.day, by.alpha.stage, by.alpha.url, by.alpha.info.description], ['2027-06-30', 'Big Stage', 'https://example.org/alpha', 'Officiel']);
  assert.equal(by.bicep.day, '2027-07-01', 'alias');
  assert.equal(by.alpha.unconfirmed, undefined);
  assert.equal(by['only-playlist'].unconfirmed, undefined, 'playlistens navne er bekræftede, også uden programdata');
  assert.equal(by['new-name'].unconfirmed, true);
  // In the pipeline: the flag lands on the performance and goes away once the playlist has the name.
  const first = mergeLineup(null, merged, { festival, today: '2026-12-20' }).lineup;
  assert.equal(first.performances.find((p) => p.artistId === 'new-name').unconfirmed, true);
  const later = mergeLineup(first, withProgram([...official, { slug: 'new-name', name: 'New Name', url: 'https://example.org/program' }], program, { 'bicep-live': 'bicep' }), { festival, today: '2026-12-27' }).lineup;
  assert.equal(later.performances.find((p) => p.artistId === 'new-name').unconfirmed, undefined);
  // lineup.program.confirms (the owner's choice for a festival): the program file is official too – no »?«.
  const trusted = Object.fromEntries(withProgram(official, program, { 'bicep-live': 'bicep' }, { confirms: true }).map((a) => [a.slug, a]));
  assert.equal(trusted['new-name'].unconfirmed, undefined);
  assert.equal(trusted.alpha.day, '2027-06-30');
});
