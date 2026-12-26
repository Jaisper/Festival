// Band network (spec 022, v2): relations, identity, last known good, genre taxonomy, layout, labels, discovery –
// and regression checks on the real Copenhell and Roskilde 2027 data (tests/fixtures/network/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { layout3d, readLinks, neighbours, project, CUBE_EDGES, bubbleRadius, placeLabels, discover, strengthTiers, clusterAnchors } from '../app/js/network.js';
import { relate, mergeWindows, chooseIdentity, resolveIdentity, similarFor, genreWeights, genreContext, run } from '../scripts/related.mjs';
import { nodesOf, membership, genreSimilarity, chooseClusters, primary } from '../app/js/genre-taxonomy.js';
import { buildModel, coverage } from '../app/js/net-model.js';
import { genreLayout, artistLayout } from '../app/js/net-views.js';
import * as M from '../scripts/network-metrics.mjs';

const L = (a, b, w, kind = 'direct', extra = {}) => ({ a, b, w, kind, d: kind === 'direct' ? w : 0, s: 0, n: 0, conf: 1, ab: null, ba: null, ...extra });
const links = [L('a', 'b', 0.9), L('b', 'c', 0.5, 'inferred'), L('a', 'c', 0.3, 'inferred'), L('d', 'e', 0.8)];
const noWait = async () => {};

// ---------- Relations (FR-014) ----------
test('relate: direct strength is symmetric and corrected for popularity, not max of two directions', () => {
  const l = relate([
    { id: 'a', mbid: 'A', similar: [{ mbid: 'B', score: 100 }, { mbid: 'X', score: 80 }] }, // A is big (top 100)
    { id: 'b', mbid: 'B', similar: [{ mbid: 'A', score: 100 }, { mbid: 'X', score: 10 }] }, // B: A is its top too
    { id: 'c', mbid: 'C', similar: [{ mbid: 'A', score: 20 }] }, // C is small: A is its top (old model: weight 1)
  ]);
  const ab = l.find((x) => x.a === 'a' && x.b === 'b');
  const ac = l.find((x) => x.a === 'a' && x.b === 'c');
  assert.equal(ab.d, 1); assert.equal(ab.ab, 100); assert.equal(ab.ba, 100); assert.equal(ab.conf, 1);
  assert.equal(ac.d, Math.round((20 / Math.sqrt(100 * 20)) * 1000) / 1000, 'raw / √(topA·topC)');
  assert.ok(ac.d < 1, 'a small artist whose top is A is not a perfect link');
  assert.equal(ac.ab, 0, 'A\u2019s list is known and C is not on it');
  assert.equal(ac.conf, 0.6, 'seen one way, absent the other: lower confidence');
});

test('relate: asymmetric observations – unknown list is null, not zero; shared neighbours leave the pair out', () => {
  const l = relate([
    { id: 'a', mbid: 'A', similar: [{ mbid: 'B', score: 50 }, { mbid: 'X', score: 40 }, { mbid: 'Y', score: 30 }, { mbid: 'Z', score: 20 }] },
    { id: 'b', mbid: 'B', similar: null }, // failed / unknown
    { id: 'c', mbid: 'C', similar: [{ mbid: 'X', score: 40 }, { mbid: 'Y', score: 30 }, { mbid: 'Z', score: 20 }] },
  ]);
  const ab = l.find((x) => x.a === 'a' && x.b === 'b');
  assert.equal(ab.ba, null); assert.equal(ab.ab, 50); assert.equal(ab.conf, 0.8); assert.equal(ab.kind, 'direct');
  const ac = l.find((x) => x.a === 'a' && x.b === 'c');
  assert.equal(ac.kind, 'inferred'); assert.equal(ac.d, 0); assert.equal(ac.n, 3);
  assert.equal(ac.s, Math.round((1.45 / Math.sqrt(2.16 * 1.8125)) * 1000) / 1000, 'cosine of the lists (B counts for A only)');
  assert.ok(ac.w < ac.s, 'inferred counts half in the combined weight');
  const both = relate([
    { id: 'a', mbid: 'A', similar: [{ mbid: 'C', score: 50 }, { mbid: 'X', score: 40 }, { mbid: 'Y', score: 20 }] },
    { id: 'c', mbid: 'C', similar: [{ mbid: 'A', score: 50 }, { mbid: 'X', score: 40 }, { mbid: 'Y', score: 20 }] },
  ])[0];
  assert.equal(both.s, 1, 'the pair itself is left out of the shared-neighbour similarity');
  assert.equal(both.kind, 'direct');
});

test('relate: no fixed threshold – inferred links only among each artist\u2019s strongest, with ≥ 3 shared', () => {
  const mk = (id, ns) => ({ id, mbid: id.toUpperCase(), similar: ns.map((m, i) => ({ mbid: m, score: 100 - i })) });
  const base = ['P', 'Q', 'R', 'S'];
  const artists = [mk('a', base), mk('b', base), mk('c', ['P', 'Q']), ...Array.from({ length: 9 }, (_, i) => mk(`z${i}`, base))];
  const l = relate(artists, { k: 2 });
  assert.ok(!l.some((x) => [x.a, x.b].includes('c')), 'only 2 shared → not kept');
  for (const id of ['a', 'b']) assert.ok(l.filter((x) => x.a === id || x.b === id).length <= 2 + 9);
  assert.ok(l.every((x) => x.w > 0 && x.w <= 1));
});

test('readLinks reads v1 arrays and v2 objects; neighbours strongest first', () => {
  const v1 = readLinks({ links: [['a', 'b', 0.4, true], ['a', 'c', 0.9, false]] });
  assert.deepEqual(v1.map((l) => l.kind), ['direct', 'inferred']);
  assert.deepEqual(neighbours('a', v1).map((n) => n.id), ['c', 'b']);
  assert.equal(readLinks({ links: [L('x', 'y', 0.2, 'inferred')] })[0].kind, 'inferred');
});

// ---------- Identity (FR-011) and last known good (FR-012/013) ----------
const ctx = new Map([['metal', 0.7], ['punk', 0.3]]);
test('chooseIdentity: unique, clear genre winner, otherwise ambiguous – no lexical guessing', () => {
  assert.equal(chooseIdentity([{ mbid: '1', tags: [] }], ctx).mbid, '1');
  assert.equal(chooseIdentity([], ctx).status, 'no-mbid');
  const pop = { mbid: 'pop', name: 'X', tags: [{ name: 'pop', count: 5 }] };
  const met = { mbid: 'met', name: 'X', tags: [{ name: 'death metal', count: 3 }] };
  assert.equal(chooseIdentity([pop, met], ctx).mbid, 'met');
  const deathRock = { mbid: 'dr', name: 'X', tags: [{ name: 'death rock', count: 9 }] };
  assert.equal(chooseIdentity([deathRock, pop], ctx).status, 'ambiguous', '»death rock« does not fit a metal festival by the word »death«');
  const met2 = { mbid: 'met2', name: 'X', tags: [{ name: 'black metal', count: 3 }] };
  const amb = chooseIdentity([met, met2], ctx);
  assert.equal(amb.status, 'ambiguous'); assert.equal(amb.candidates.length, 2);
});

function fakeFetch(routes, calls = []) {
  return async (url, opts) => {
    calls.push(String(url));
    for (const [re, answer] of routes) {
      if (re.test(String(url))) {
        const a = typeof answer === 'function' ? answer(String(url), opts) : answer;
        if (a instanceof Error) throw a;
        return { ok: a.status ? a.status < 400 : true, status: a.status ?? 200, json: async () => a.body };
      }
    }
    throw new Error(`unexpected ${url}`);
  };
}
const artistBody = (id, name, genres = []) => ({ id, name, 'sort-name': name, aliases: [], genres });

test('resolveIdentity: override wins without a search; null override = not on MusicBrainz', async () => {
  const calls = []; const cache = {};
  const f = fakeFetch([[/ws\/2\/artist\/OVR/, { body: artistBody('OVR', 'Somebody else', [{ name: 'doom metal', count: 2 }]) }]], calls);
  const e = await resolveIdentity({ key: 'f/x', artist: { id: 'x', name: 'X' }, override: 'OVR', cache, day: '2027-01-01', context: ctx, fetchImpl: f, wait: noWait });
  assert.equal(e.mbid, 'OVR'); assert.equal(e.method, 'override');
  assert.ok(!calls.some((c) => c.includes('query=')), 'no search');
  assert.deepEqual(cache.artists.OVR.genres, [{ name: 'doom metal', count: 2 }]);
  const n = await resolveIdentity({ key: 'f/y', artist: { id: 'y', name: 'Y' }, override: null, cache, day: '2027-01-01', context: ctx, fetchImpl: f, wait: noWait });
  assert.equal(n.mbid, null); assert.equal(n.status, 'no-mbid');
});

test('resolveIdentity: keyed per festival artist; validation follows merges and drops a mismatched name', async () => {
  const cache = { identities: { 'f/x': { name: 'X', mbid: 'OLD', status: 'resolved', method: 'unique', checked: '2026-01-01', validated: '2026-01-01' } } };
  const merged = fakeFetch([[/ws\/2\/artist\/OLD/, { body: artistBody('NEW', 'X') }]]);
  const e = await resolveIdentity({ key: 'f/x', artist: { id: 'x', name: 'X' }, cache, day: '2027-01-01', context: ctx, fetchImpl: merged, wait: noWait });
  assert.equal(e.mbid, 'NEW'); assert.equal(e.mergedFrom, 'OLD'); assert.equal(e.validated, '2027-01-01');
  assert.equal(cache.identities['g/x'], undefined, 'another festival\u2019s X is resolved on its own');
  const c2 = { identities: { 'f/x': { name: 'X', mbid: 'WRONG', status: 'resolved', method: 'unique', checked: '2026-01-01' } } };
  const f2 = fakeFetch([
    [/ws\/2\/artist\/WRONG/, { body: artistBody('WRONG', 'Totally Different') }],
    [/query=/, { body: { artists: [{ id: 'RIGHT', name: 'X', score: 100 }] } }],
    [/ws\/2\/artist\/RIGHT/, { body: artistBody('RIGHT', 'X') }],
  ]);
  const r = await resolveIdentity({ key: 'f/x', artist: { id: 'x', name: 'X' }, cache: c2, day: '2027-01-01', context: ctx, fetchImpl: f2, wait: noWait });
  assert.equal(r.mbid, 'RIGHT');
});

test('resolveIdentity: a failed search keeps the last known identity; a renamed artist is resolved again', async () => {
  const cache = { identities: { 'f/x': { name: 'X', mbid: null, status: 'ambiguous', checked: '2020-01-01' } } };
  const down = fakeFetch([[/musicbrainz/, new Error('fetch failed')]]);
  const e = await resolveIdentity({ key: 'f/x', artist: { id: 'x', name: 'X' }, cache, day: '2027-01-01', context: ctx, fetchImpl: down, wait: noWait });
  assert.equal(e.status, 'ambiguous', 'not overwritten by the failure');
  const f = await resolveIdentity({ key: 'f/z', artist: { id: 'z', name: 'Z' }, cache, day: '2027-01-01', context: ctx, fetchImpl: down, wait: noWait });
  assert.equal(f.status, 'failed', 'nothing known → failed, not »not found«');
});

test('similarFor: fresh cache, empty = no relations, failure = stale (last known good) or failed', async () => {
  const day = '2027-02-01';
  const ok = fakeFetch([[/similar-artists/, { body: [] }]]);
  assert.equal((await similarFor('M', { cache: {}, day, fetchImpl: ok, wait: noWait })).status, 'no-relations');
  const down = fakeFetch([[/similar-artists/, { status: 500, body: null }]]);
  const cache = { similar: { M: { checked: '2026-01-01', list: [{ mbid: 'Q', score: 9 }] } } };
  const s = await similarFor('M', { cache, day, fetchImpl: down, wait: noWait });
  assert.equal(s.status, 'stale'); assert.equal(s.list.length, 1); assert.equal(cache.similar.M.checked, '2026-01-01', 'cache untouched');
  assert.equal((await similarFor('N', { cache, day, fetchImpl: down, wait: noWait })).status, 'failed');
});

test('run: statuses per artist, popularity failure keeps previous listener counts', async () => {
  const lineupData = { artists: [{ id: 'a', name: 'A', genres: ['death metal'] }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }, { id: 'd', name: 'D' }] };
  const f = fakeFetch([
    [/query=artist%3A%22A/, { body: { artists: [{ id: 'MA', name: 'A', score: 100 }] } }],
    [/query=artist%3A%22B/, { body: { artists: [{ id: 'MB', name: 'B', score: 100 }] } }],
    [/query=artist%3A%22C/, { body: { artists: [{ id: 'C1', name: 'C', score: 100, tags: [] }, { id: 'C2', name: 'C', score: 100, tags: [] }] } }],
    [/query=artist%3A%22D/, { body: { artists: [] } }],
    [/ws\/2\/artist\/MA/, { body: artistBody('MA', 'A', [{ name: 'death metal', count: 4 }]) }],
    [/ws\/2\/artist\/MB/, { body: artistBody('MB', 'B') }],
    [/artist_mbids=MA/, { body: [{ artist_mbid: 'MB', score: 30 }] }],
    [/artist_mbids=MB/, new Error('fetch failed')],
    [/popularity/, { status: 503, body: null }],
  ]);
  const festival = { id: 'f', bandMap: true, edition: { year: 2027 }, lineupData, previous: { artists: { a: { mbid: 'MA', listeners: 42 } } } };
  const out = (await run({ festivals: [festival], fetchImpl: f, wait: noWait, log: () => {}, write: false, cachePath: '/nonexistent/cache.json', overridesPath: '/nonexistent/o.json', day: '2027-03-01', wikidata: false })).f;
  assert.equal(out.schema, 3);
  assert.deepEqual(Object.fromEntries(Object.entries(out.artists).map(([k, v]) => [k, v.status])), { a: 'ok', b: 'failed', c: 'ambiguous', d: 'no-mbid' });
  assert.equal(out.artists.a.listeners, 42); assert.equal(out.artists.a.listenersStale, true);
  assert.equal(out.artists.b.listeners, undefined, 'unknown stays unknown');
  assert.equal(out.links[0].ab, 30); assert.equal(out.links[0].ba, null);
  assert.deepEqual(out.artists.a.genres[0], ['death metal', 1, 'mb'], 'MusicBrainz genres of the identity, with their source');
  assert.equal(out.artists.a.genreQuality, 'documented');
  assert.ok(Array.isArray(out.musical));
});

test('genreWeights: MusicBrainz votes and lineup genres, weighted', () => {
  const g = genreWeights(['metal'], [{ name: 'death metal', count: 3 }, { name: 'black metal', count: 1 }]);
  assert.deepEqual(g.map((x) => x[0]), ['death metal', 'metal', 'black metal']);
  assert.ok(Math.abs(g.reduce((s, x) => s + x[1], 0) - 1) < 0.01);
  assert.ok(genreContext([['death metal'], ['punk']]).get('metal') === 0.5);
});

// ---------- Genre taxonomy (FR-016/017) ----------
test('taxonomy: explicit dictionary – no lexical similarity, unknown names not guessed', () => {
  assert.deepEqual(nodesOf('melodic death metal'), [['metal/extreme/death', 1]]);
  assert.deepEqual(nodesOf('hardcore'), [], '»hardcore« alone is ambiguous (punk/techno): not guessed');
  assert.deepEqual(nodesOf('portrait'), []);
  const dm = membership(['death metal']).mass; const dr = membership(['death rock']).mass;
  assert.equal(genreSimilarity(dm, dr), 0, '»death metal« and »death rock« share nothing');
  assert.equal(genreSimilarity(membership(['dream pop']).mass, membership(['pop punk']).mass), 0);
  const mdm = membership(['melodic death metal']).mass; const bm = membership(['black metal']).mass; const hr = membership(['hard rock']).mass;
  assert.ok(genreSimilarity(dm, mdm) > genreSimilarity(dm, bm) && genreSimilarity(dm, bm) > genreSimilarity(dm, hr));
});

test('taxonomy: weighted multi-genre membership', () => {
  const { mass, unmapped } = membership([['nu metal', 0.5], ['alternative rock', 0.3], ['portrait', 0.2]]);
  assert.ok(Math.abs(mass.get('metal') - 0.625) < 1e-9 && Math.abs(mass.get('rock') - 0.375) < 1e-9);
  assert.ok(Math.abs(unmapped - 0.2) < 1e-9);
  assert.equal(membership(['death-doom metal']).mass.get('metal/doom'), 0.5);
});

test('chooseClusters: a dominant family is split into its subgenres; a diverse festival keeps families', () => {
  const metalFest = new Map([
    ...['death metal', 'melodic death metal', 'brutal death metal'].map((g, i) => [`d${i}`, membership([g]).mass]),
    ...['black metal', 'atmospheric black metal'].map((g, i) => [`b${i}`, membership([g]).mass]),
    ...['doom metal', 'sludge metal'].map((g, i) => [`o${i}`, membership([g]).mass]),
    ...['metalcore', 'deathcore'].map((g, i) => [`c${i}`, membership([g]).mass]),
    ['p', membership(['punk']).mass], ['r', membership(['hard rock']).mass],
  ]);
  const { clusters } = chooseClusters(metalFest);
  assert.ok(clusters.filter((c) => c.startsWith('metal/')).length >= 3, clusters.join());
  assert.ok(clusters.includes('punk') && clusters.includes('rock'));
  const mixed = new Map(['indie rock', 'hip hop', 'house', 'pop', 'jazz', 'folk', 'punk', 'death metal'].map((g, i) => [`x${i}`, membership([g]).mass]));
  assert.ok(chooseClusters(mixed).clusters.every((c) => !c.includes('/')));
  assert.equal(primary(chooseClusters(mixed).of(membership(['house']).mass)), 'electronic');
});

// ---------- Layout (FR-019) ----------
test('layout3d: inside the cube, deterministic, unlinked left out, duplicate edges change nothing', () => {
  const p = layout3d(['a', 'b', 'c', 'd', 'e', 'x'], links);
  assert.deepEqual([...p.keys()].sort(), ['a', 'b', 'c', 'd', 'e']);
  for (const v of p.values()) for (const c of v) assert.ok(Math.abs(c) <= 1);
  assert.deepEqual(layout3d(['x', 'e', 'd', 'c', 'b', 'a'], links), p, 'input order does not matter');
  assert.deepEqual(layout3d(['a', 'b', 'c', 'd', 'e', 'x'], [...links, ...links]), p, 'each pair is one spring');
  const dist = (u, v) => Math.hypot(...p.get(u).map((c, i) => c - p.get(v)[i]));
  assert.ok(dist('a', 'b') < dist('a', 'd'));
});

test('layout3d: genre targets place genre-only artists; strong listening ties beat genre pull', () => {
  const anchors = clusterAnchors(['metal', 'pop']);
  const targets = new Map([['m1', anchors.get('metal')], ['m2', anchors.get('metal')], ['p1', anchors.get('pop')], ['p2', anchors.get('pop')], ['g', anchors.get('pop')]]);
  const ls = [L('m1', 'm2', 0.6), L('p1', 'p2', 0.6), L('m1', 'p1', 0.95)];
  const p = layout3d(['m1', 'm2', 'p1', 'p2', 'g'], ls, { targets, genreNeighbours: new Map([['g', [['p2', 0.9]]]]) });
  const dist = (u, v) => Math.hypot(...p.get(u).map((c, i) => c - p.get(v)[i]));
  assert.ok(p.has('g'), 'genre-only artist placed');
  assert.ok(dist('g', 'p2') < dist('g', 'm2'));
  assert.ok(dist('m1', 'p1') < dist('m2', 'p2'), 'a very strong cross-genre tie stays close despite different groups');
});

test('placeLabels: no overlapping labels, the chosen first', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, x: 100 + (i % 3) * 4, y: 100 + i * 3, r: 4, size: 12, text: 'Some Band', priority: i === 7 ? 1000 : i }));
  const shown = placeLabels(items);
  assert.ok(shown.has('n7'));
  assert.equal(M.labelOverlaps(items.filter((x) => shown.has(x.id))), 0);
});

test('bubbleRadius: area linear in listeners from a floor; unknown is not zero', () => {
  assert.equal(bubbleRadius(null, 1000), null);
  assert.equal(bubbleRadius(undefined, 1000), null);
  assert.equal(bubbleRadius(0, 1000), 3);
  assert.equal(bubbleRadius(1000, 1000), 18);
  const area = (l) => bubbleRadius(l, 1000) ** 2;
  assert.ok(Math.abs((area(500) - area(0)) * 2 - (area(1000) - area(0))) < 1e-9);
});

test('discover: suggestions from the chosen, direct evidence first, chosen never suggested', () => {
  const r = discover(['a'], [L('a', 'b', 0.5), L('a', 'c', 0.5, 'inferred'), L('b', 'c', 0.9)]);
  assert.deepEqual(r.map((x) => x.id), ['b', 'c']);
  assert.equal(r[0].via[0].id, 'a');
  assert.deepEqual(discover([], links), []);
});

test('strengthTiers: words, never percentages', () => {
  const t = strengthTiers([L('a', 'b', 0.1), L('a', 'c', 0.5), L('a', 'd', 0.9)]);
  assert.deepEqual([t(0.9), t(0.5), t(0.1)], ['stærk', 'middel', 'svag']);
});

test('project: centre to the middle, cube has 12 edges', () => {
  const p = project([0, 0, 0], { yaw: 1, pitch: 0.5, zoom: 1, w: 400, h: 300 });
  assert.equal(Math.round(p.x), 200); assert.equal(Math.round(p.y), 150);
  assert.equal(CUBE_EDGES.length, 12);
});

test('listeningHints: direct and inferred kept apart in the AI prompt', async () => {
  const { listeningHints, buildMessages } = await import('../app/js/recommend.js');
  const byId = new Map([['a', { name: 'A' }], ['b', { name: 'B' }], ['c', { name: 'C' }]]);
  const related = { links: [L('a', 'b', 0.4), L('a', 'c', 0.9, 'inferred'), L('b', 'zz', 0.9)] };
  assert.deepEqual(listeningHints(['a'], related, byId), ['Fans af A lytter også til – direkte: B; afledt (svagere): C']);
  assert.deepEqual(listeningHints(['a', 'b'], related, byId), ['Fans af A lytter også til – afledt (svagere): C']);
  assert.deepEqual(listeningHints(['a'], { links: [['a', 'b', 0.4, true]] }, byId), ['Fans af A lytter også til – direkte: B'], 'v1 files still work');
  assert.deepEqual(listeningHints(['a'], null, byId), []);
  const lineup = { year: 2027, artists: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], performances: ['a', 'b', 'c'].map((x) => ({ id: `p-${x}`, artistId: x })) };
  const msg = buildMessages({ festival: { name: 'F' }, lineup, liked: ['a'], related });
  assert.match(msg[1].content, /»afledt« = de deler blot lignende kunstnere/);
  assert.match(msg[0].content, /ikke en procent/);
});

// ---------- Regression on the real data (FR-021) ----------
const FX = (id) => `tests/fixtures/network/${id}-2027.json`;
const fixture = (id) => JSON.parse(readFileSync(FX(id), 'utf8'));
const byName = (fx) => new Map(fx.lineup.artists.map((a) => [a.name, a.id]));
const PAIRS = JSON.parse(readFileSync('tests/fixtures/network/pairs.json', 'utf8'));

for (const id of ['copenhell', 'roskilde']) {
  test(`${id} 2027: relate() reproduces related.json from the frozen lists`, { skip: !existsSync(FX(id)) }, () => {
    const fx = fixture(id);
    const lists = (field) => fx.artists.map((a) => ({ ...a, similar: a[field] && a[field].map(([mbid, score]) => ({ mbid, score })) }));
    assert.deepEqual(mergeWindows(relate(lists('similar')), relate(lists('recent'))), fx.related.links);
  });

  test(`${id} 2027: model, coverage and layout quality`, { skip: !existsSync(FX(id)) }, () => {
    const fx = fixture(id);
    const m = buildModel({ lineup: fx.lineup, related: fx.related });
    const cov = coverage(m);
    assert.equal(cov.listening + cov.genreOnly + cov.outside, cov.total);
    assert.ok(cov.genreOnly > 0, 'genre-only artists are placed');
    const ref = M.referenceNeighbours(fx.artists);
    assert.ok(M.neighbourhoodPreservation(m.pos, ref) >= 0.35, 'listening neighbourhoods kept');
    assert.ok(M.strengthDistanceCorrelation(m.pos, ref) <= -0.3, 'stronger pairs are nearer');
    assert.ok(M.silhouette(m.pos, m.group) >= -0.05, 'genre groups no worse than mixed (before v2: −0.11)');
    assert.ok(M.groupLift(m.pos, m.group) >= 1.5, 'nearest neighbours share the genre group well above chance');
    const names = new Map(fx.lineup.artists.map((a) => [a.id, a.name]));
    const items = M.screenItems(m.pos, names, (i) => bubbleRadius(m.listeners.get(i), Math.max(...m.listeners.values())) ?? 6);
    const shown = placeLabels(items.map((x) => ({ ...x, priority: x.depth })), { w: 800, h: 700 });
    assert.equal(M.labelOverlaps(items.filter((x) => shown.has(x.id))), 0);
    const st = M.stability(fx.lineup.artists.map((a) => a.id), (ids) => buildModel({ lineup: fx.lineup, related: fx.related, ids }).pos, { trials: 3 });
    assert.ok(st <= 0.75, `more stable than before v2 (0.85–0.88) when artists are added (${st.toFixed(2)})`);
  });

  // What the visitor sees (spec 022 T28): the genre map keeps unrelated artists apart and related ones of one family
  // together; the artist view puts musically plausible pairs among each other's nearest listening neighbours.
  test(`${id} 2027: musically plausible pairs together, implausible apart – in the views that are shown`, { skip: !existsSync(FX(id)) }, () => {
    const fx = fixture(id); const n = byName(fx);
    const m = buildModel({ lineup: fx.lineup, related: fx.related });
    const { pos } = genreLayout(m);
    const near = M.pairPercentiles(m.pos, PAIRS[id].plausible.map(([a, b]) => [n.get(a), n.get(b)]));
    near.forEach((p, i) => assert.ok(p !== null && p <= 0.2, `listening layout: ${PAIRS[id].plausible[i].join(' – ')} at ${p}`));
    const far = M.pairPercentiles(pos, PAIRS[id].implausible.map(([a, b]) => [n.get(a), n.get(b)]));
    far.forEach((p, i) => assert.ok(p !== null && p >= 0.3, `genre map: ${PAIRS[id].implausible[i].join(' – ')} at ${p}`));
    const family = (x) => (m.group.get(n.get(x)) ?? '').split('/')[0];
    for (const [a, b] of PAIRS[id].plausible) {
      if (family(a) === family(b)) {
        const [p] = M.pairPercentiles(pos, [[n.get(a), n.get(b)]]);
        assert.ok(p !== null && p <= 0.2, `genre map: ${a} – ${b} at ${p}`);
      }
      const rank = (x, y) => artistLayout(m, n.get(x)).neighbours.findIndex((v) => v.id === n.get(y));
      assert.ok([rank(a, b), rank(b, a)].some((r) => r >= 0 && r < 3), `artist view: ${a} – ${b} not among the nearest`);
    }
  });
}

test('copenhell 2027 clusters by metal subgenres, roskilde by broad families', { skip: !existsSync(FX('copenhell')) || !existsSync(FX('roskilde')) }, () => {
  const c = buildModel({ lineup: fixture('copenhell').lineup, related: fixture('copenhell').related });
  const r = buildModel({ lineup: fixture('roskilde').lineup, related: fixture('roskilde').related });
  assert.ok(c.clusters.filter((k) => k.startsWith('metal/')).length >= 4, c.clusters.join());
  assert.ok(r.clusters.every((k) => !k.includes('/')), r.clusters.join());
});
