// Band network v4 (spec 022, FR-027…FR-035): identity evidence, genre sources, relations, profiles, quality.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evidenceFor, evidenceScore, verdict, chooseWithEvidence, splitShared, countriesInText } from '../scripts/artist-identity.mjs';
import { genreTermsOf, weighGenres, genreQuality, canonical } from '../scripts/genre-sources.mjs';
import { fromMusicBrainz, textMatches } from '../scripts/artist-profiles.mjs';
import { mergeWindows, mergeLists, musical, relate, resolveIdentity } from '../scripts/related.mjs';
import { quality } from '../scripts/network-quality.mjs';
import { membership, nodesOf, normalizeGenre } from '../app/js/genre-taxonomy.js';

const noWait = async () => {};
const family = (genres) => { const m = membership(genres.map(([g, w]) => [g, w])).mass; return [...m].filter(([k]) => k.split('/').length === 2).sort((a, b) => b[1] - a[1])[0][0]; };
const top = (genres) => { const m = membership(genres.map(([g, w]) => [g, w])).mass; return [...m].filter(([k]) => !k.includes('/')).sort((a, b) => b[1] - a[1])[0][0]; };

// ---------- Genre normalisation and festival texts ----------
test('normalizeGenre: synonyms, typographic hyphens, »… music«, typos', () => {
  assert.equal(normalizeGenre('Neo-Soul'), 'neo soul');
  assert.equal(normalizeGenre('post\u2010hardcore'), 'post-hardcore');
  assert.equal(normalizeGenre('Heavy metal music'), 'heavy metal');
  assert.equal(normalizeGenre('Sluedge Metal'), 'sludge metal');
  assert.deepEqual(nodesOf('queer'), [], 'not a genre');
  assert.equal(canonical('Heartland Rock'), 'roots rock', 'pipeline alias kept as data');
});

test('genreTermsOf: Danish compounds, precise terms consume the broad ones', () => {
  assert.deepEqual(genreTermsOf('En af dansk hiphops mest originale stemmer'), ['hip hop']);
  assert.deepEqual(genreTermsOf('Punkduoen vender tilbage'), ['punk']);
  assert.deepEqual(genreTermsOf('kombinerer post‑hardcore, post‑metal og post‑rock'), ['post-hardcore', 'post-metal', 'post-rock']);
  assert.deepEqual(genreTermsOf('Hardcore-band fra Boston'), ['hardcore punk'], 'hardcore in a festival text = hardcore punk');
  assert.deepEqual(genreTermsOf('har spillet Rock am Ring og Pinkpop – melodisk dødsmetal'), ['melodic death metal'], 'festival names are not genres when a real one is named');
  assert.deepEqual(genreTermsOf('Hypet dansk DJ og producer'), ['electronic']);
  assert.deepEqual(genreTermsOf('en fortælling om kærlighed'), []);
});

// ---------- Genre weighting (the reviewed artists) ----------
test('weighGenres: Thundercat lands in r&b/jazz, not electronic (name-based lineup genres are a fallback only)', () => {
  const g = weighGenres({
    musicbrainz: [{ name: 'jazz fusion', count: 5 }, { name: 'funk', count: 4 }, { name: 'neo soul', count: 3 }, { name: 'electronica', count: 1 }],
    lineup: ['electronic music', 'neo soul'],
  });
  assert.ok(['rnb', 'jazz'].includes(top(g)), JSON.stringify(g));
  assert.ok(g.every(([, , s]) => s === 'mb'), 'lineup not used when MusicBrainz knows');
});

test('weighGenres: I Prevail in metal/core, broad family tags damped below subgenres', () => {
  const g = weighGenres({
    musicbrainz: [{ name: 'metalcore', count: 6 }, { name: 'post-hardcore', count: 3 }, { name: 'rock', count: 1 }],
    tags: [{ name: 'metal', count: 3 }, { name: 'american', count: 5 }],
    lineup: ['post-hardcore', 'pop-punk', 'metalcore'],
  });
  assert.equal(g[0][0], 'metalcore');
  assert.equal(family(g), 'metal/core');
  const rock = g.find(([n]) => n === 'rock'); const metal = g.find(([n]) => n === 'metal');
  assert.ok(!rock || rock[1] < g[0][1] / 4); assert.ok(!metal || metal[1] < g[0][1] / 4, 'damped: a deeper metal genre is named');
  assert.ok(!g.some(([n]) => n === 'american'), 'not a genre');
});

test('weighGenres: Haywire from the festival text (hardcore punk), Angel Du$t from MusicBrainz, Krøyer nothing rather than »portrait«', () => {
  const h = weighGenres({ festival: genreTermsOf('Hardcore-band fra Boston, der blander beatdown og hardcore'), lineup: ['hard rock'] });
  assert.deepEqual(h.map(([n]) => n).sort(), ['beatdown hardcore', 'hardcore punk']); assert.ok(h.every(([, , s]) => s === 'fest'), 'not the Canadian band’s »hard rock«');
  assert.equal(top(h), 'punk');
  const a = weighGenres({ musicbrainz: [{ name: 'hardcore punk', count: 3 }, { name: 'power pop', count: 2 }], lineup: ['heavy metal', 'thrash metal'] });
  assert.ok(!a.some(([n]) => /metal/.test(n)), 'the German Angel Dust\u2019s genres do not leak');
  assert.deepEqual(weighGenres({ lineup: [] }), []);
  assert.deepEqual(weighGenres({ lineup: ['portrait', 'painting'] }), [], 'the painter\u2019s Wikidata »genre« is not music');
  assert.equal(genreQuality([]), 'none');
});

test('genreQuality: curated source or two independent ones', () => {
  assert.equal(genreQuality([['punk', 1, 'fest']]), 'documented');
  assert.equal(genreQuality([['punk', 0.5, 'mbtag'], ['emo', 0.5, 'prog']]), 'documented');
  assert.equal(genreQuality([['punk', 1, 'prog']]), 'weak');
  assert.equal(genreQuality(weighGenres({ wikipedia: genreTermsOf('et mexicansk heavy metal-band') })), 'documented', 'a Wikipedia text checked to be about the artist');
});

// ---------- Identity evidence ----------
const ANGEL_DE = { mbid: 'DE', name: 'Angel Dust', country: 'DE', tags: [{ name: 'thrash metal' }, { name: 'power metal' }] };
const ANGEL_US = { mbid: 'US', name: 'Angel Du$t', country: 'US', tags: [{ name: 'hardcore punk' }] };

test('evidence: country from the festival\u2019s own text, never from Wikipedia', () => {
  assert.deepEqual([...countriesInText('Et band fra Baltimore i USA')], ['US']);
  const own = evidenceFor({ description: 'Amerikansk hardcore fra Baltimore', descriptionUrl: 'https://copenhell.dk/x' }, { genreTermsOf, festivalHosts: ['copenhell.dk'] });
  assert.ok(own.countries.has('US')); assert.deepEqual(own.genres, ['hardcore punk']);
  const wiki = evidenceFor({ description: 'Tysk thrash metal-band', descriptionUrl: 'https://en.wikipedia.org/wiki/Angel_Dust_(German_band)' }, { genreTermsOf });
  assert.equal(wiki.countries.size, 0); assert.deepEqual(wiki.genres, [], 'a name-matched Wikipedia text is no evidence');
});

test('chooseWithEvidence: own evidence beats the festival\u2019s genre mix; context alone = unverified', () => {
  const ev = { countries: new Set(['US']), genres: ['hardcore punk'] };
  const c = chooseWithEvidence([ANGEL_DE, ANGEL_US], ev, () => ({ mbid: 'DE', method: 'genre-context' }));
  assert.equal(c.mbid, 'US'); assert.equal(c.method, 'evidence');
  const none = { countries: new Set(), genres: [] };
  const ctx = chooseWithEvidence([ANGEL_DE, ANGEL_US], none, () => ({ mbid: 'DE', method: 'genre-context' }));
  assert.equal(ctx.method, 'genre-context');
  assert.equal(verdict({ method: 'genre-context', info: ANGEL_DE, ev: none }).verdict, 'unverified');
  assert.equal(chooseWithEvidence([ANGEL_DE, ANGEL_US], none, () => null).status, 'ambiguous');
});

test('verdict: country conflict, evidence, override with reason, medium confidence', () => {
  assert.equal(verdict({ method: 'unique', info: ANGEL_DE, ev: { countries: new Set(['US']), genres: [] } }).verdict, 'conflict');
  assert.equal(verdict({ method: 'unique', info: ANGEL_US, ev: { countries: new Set(['US']), genres: [] } }).verdict, 'verified');
  assert.equal(verdict({ method: 'unique', info: ANGEL_US, ev: { countries: new Set(), genres: [] } }).verdict, 'consistent');
  assert.equal(verdict({ method: 'override', override: { mbid: 'US', evidence: 'kilde' } }).verdict, 'verified');
  assert.equal(verdict({ method: 'override', override: { mbid: 'US', evidence: 'kilde', confidence: 'medium' } }).verdict, 'consistent');
  assert.equal(evidenceScore(ANGEL_US, { countries: new Set(), genres: ['heavy metal'] }).score, -1);
});

test('splitShared: only explicit b2b / vs', () => {
  assert.deepEqual(splitShared('G Jones B2B Eprom'), ['G Jones', 'Eprom']);
  assert.deepEqual(splitShared('A vs. B'), ['A', 'B']);
  assert.equal(splitShared('Florence + the Machine'), null);
  assert.equal(splitShared('Simon & Garfunkel'), null);
});

test('identity-overrides.json: every entry has a reason and a date; known corrections', () => {
  const o = JSON.parse(readFileSync('data/identity-overrides.json', 'utf8'));
  for (const [fest, entries] of Object.entries(o)) {
    if (fest.startsWith('$')) continue;
    for (const [name, e] of Object.entries(entries)) {
      assert.ok(e && typeof e === 'object', `${name}: an object`);
      assert.ok(e.evidence?.length > 20 && /^\d{4}-\d{2}-\d{2}$/.test(e.checked), `${name}: evidence and date`);
      assert.ok(e.mbid === null || /^[0-9a-f-]{36}$/.test(e.mbid ?? '') || e.members?.every((m) => /^[0-9a-f-]{36}$/.test(m)), `${name}: MBID`);
    }
  }
  const all = Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('$')).flatMap(([, e]) => Object.entries(e)));
  assert.equal(all['Angel Dust'].mbid, '36c8b01c-cd8b-4ecd-b3fd-9f4f73371d2b');
  assert.equal(all['Atarashii Gakko!'].mbid, '12a43a61-e31a-4cac-92a6-c95ce9cdfe3c');
  assert.equal(all['G Jones B2B Eprom'].members.length, 2);
});

function fakeFetch(routes, calls = []) {
  return async (url) => {
    calls.push(String(url));
    for (const [re, body] of routes) if (re.test(String(url))) return { ok: true, status: 200, json: async () => body };
    throw new Error(`unexpected ${url}`);
  };
}

test('resolveIdentity: composite act looks up each member; medium override = consistent', async () => {
  const cache = {}; const calls = [];
  const f = fakeFetch([[/artist\/M1/, { id: 'M1', name: 'G Jones', aliases: [] }], [/artist\/M2/, { id: 'M2', name: 'Eprom', aliases: [] }], [/artist\/X1/, { id: 'X1', name: 'Ladrones', aliases: [] }]], calls);
  const c = await resolveIdentity({ key: 'f/gj', artist: { id: 'gj', name: 'G Jones B2B Eprom' }, override: { members: ['M1', 'M2'], evidence: 'festivalens tekst: to dj\u2019s' }, cache, day: '2027-01-01', fetchImpl: f, wait: noWait });
  assert.deepEqual(c.members, ['M1', 'M2']); assert.equal(c.method, 'composite'); assert.equal(c.check, 'verified');
  assert.ok(cache.artists.M1 && cache.artists.M2);
  assert.ok(!calls.some((u) => u.includes('query=')), 'no search');
  const m = await resolveIdentity({ key: 'f/l', artist: { id: 'l', name: 'Ladrones' }, override: { mbid: 'X1', evidence: 'Wikipedia-teksten og dens Wikidata-post', confidence: 'medium' }, cache, day: '2027-01-01', fetchImpl: f, wait: noWait });
  assert.equal(m.check, 'consistent');
});

test('resolveIdentity: a country conflict is not used', async () => {
  const cache = { identities: { 'f/a': { name: 'Angel Dust', mbid: 'DE', status: 'resolved', method: 'genre-context', checked: '2027-01-01', validated: '2027-01-01', v: 4 } }, artists: { DE: { checked: '2027-01-01', ...ANGEL_DE } } };
  const e = await resolveIdentity({ key: 'f/a', artist: { id: 'a', name: 'Angel Dust' }, evidence: { countries: new Set(['US']), genres: [] }, cache, day: '2027-01-02', fetchImpl: fakeFetch([]), wait: noWait });
  assert.equal(e.status, 'conflict'); assert.equal(e.mbid, null);
});

// ---------- Profiles ----------
test('fromMusicBrainz: country, type, external ids from url-rels', () => {
  const p = fromMusicBrainz({
    id: 'M', name: 'X', 'sort-name': 'X', type: 'Group', area: { name: 'Boston', 'iso-3166-1-codes': ['US'] }, 'life-span': { begin: '2023' },
    genres: [{ name: 'Hardcore Punk', count: 2 }, { name: 'x', count: 0 }], tags: [{ name: 'boston', count: 1 }],
    relations: [{ url: { resource: 'https://www.wikidata.org/wiki/Q42' } }, { url: { resource: 'https://www.discogs.com/artist/123-X' } }, { url: { resource: 'https://open.spotify.com/artist/abc' } }],
  });
  assert.equal(p.country, 'US'); assert.equal(p.type, 'Group');
  assert.deepEqual(p.ids, { wikidata: 'Q42', discogs: '123', spotify: 'abc' });
  assert.deepEqual(p.genres, [{ name: 'hardcore punk', count: 2 }]);
});

test('textMatches: a Wikipedia text about someone else is flagged (Krøyer the painter)', () => {
  const items = new Map([['https://da.wikipedia.org/wiki/P.S._Kr%C3%B8yer', { qid: 'Q365068', mbids: ['PAINTER'] }], ['https://en.wikipedia.org/wiki/I_Prevail', { qid: 'Q19286002', mbids: [] }]]);
  assert.equal(textMatches({ descriptionUrl: 'https://da.wikipedia.org/wiki/P.S._Kr%C3%B8yer' }, 'MUSICIAN', null, items), 'other');
  assert.equal(textMatches({ descriptionUrl: 'https://en.wikipedia.org/wiki/I_Prevail' }, 'IP', 'Q19286002', items), 'same');
  assert.equal(textMatches({ descriptionUrl: 'https://copenhell.dk/x' }, 'IP', 'Q1', items), 'unknown');
});

// ---------- Relations ----------
const L = (a, b, w, kind = 'direct', extra = {}) => ({ a, b, w, kind, d: kind === 'direct' ? w : 0, s: kind === 'direct' ? 0 : w, n: 3, conf: 0.8, ab: null, ba: null, ...extra });

test('mergeWindows: both windows count fully, one window half; provenance kept', () => {
  const m = mergeWindows([L('a', 'b', 0.6), L('a', 'c', 0.4)], [L('a', 'b', 0.6), L('b', 'c', 0.5)]);
  const ab = m.find((l) => l.a === 'a' && l.b === 'b'); const ac = m.find((l) => l.b === 'c' && l.a === 'a');
  assert.equal(ab.w, 0.6); assert.deepEqual(ab.win, { h: 0.6, r: 0.6 }); assert.equal(ab.src, 'lb');
  assert.equal(ac.w, 0.2); assert.ok(ac.conf < 0.8, 'one window only: less confident');
  assert.equal(m[0].a + m[0].b, 'ab', 'strongest first');
});

test('mergeLists: a shared set\u2019s members, each scaled to its own top', () => {
  assert.deepEqual(mergeLists([[{ mbid: 'x', score: 50 }, { mbid: 'y', score: 25 }], [{ mbid: 'y', score: 10 }]]), [{ mbid: 'x', score: 100 }, { mbid: 'y', score: 100 }]);
  assert.equal(mergeLists([null, null]), null);
});

test('relate: another artist\u2019s list may name any member of a shared set', () => {
  const sim = (...xs) => xs.map(([mbid, score]) => ({ mbid, score }));
  const links = relate([
    { id: 'gj', mbid: null, mbids: ['M1', 'M2'], similar: sim(['MX', 50]) },
    { id: 'x', mbid: 'MX', similar: sim(['M2', 40]) },
  ]);
  assert.equal(links.length, 1); assert.equal(links[0].kind, 'direct');
});

test('musical: genre similarity only, with shared genres as evidence; never for artists without documented genres', () => {
  const art = [
    { id: 'a', genres: [['death metal', 0.7, 'mb'], ['thrash metal', 0.3, 'mb']] },
    { id: 'b', genres: [['death metal', 1, 'fest']] },
    { id: 'c', genres: [['indie pop', 1, 'mb']] },
    { id: 'd', genres: [['death metal', 1, 'prog']] },
    { id: 'e', genres: [] },
  ];
  const m = musical(art);
  const ab = m.find((p) => p.a === 'a' && p.b === 'b');
  assert.ok(ab && ab.m > 0.5); assert.deepEqual(ab.shared, ['death metal']); assert.equal(ab.conf, 0.8); assert.equal(ab.src, 'genre');
  assert.ok(!m.some((p) => [p.a, p.b].includes('c')), 'different family');
  assert.ok(!m.some((p) => [p.a, p.b].includes('e')));
  assert.equal(m.find((p) => p.b === 'd' && p.a === 'a')?.conf, 0.5, 'weakly documented genre → lower confidence');
});

// ---------- Quality targets ----------
test('quality: shares, conflicts and recommendations', () => {
  const lineup = { artists: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] };
  const related = {
    artists: {
      a: { mbid: 'A', check: 'verified', genres: [['punk', 1, 'mb']], genreQuality: 'documented', listeners: 100 },
      b: { mbid: 'B', check: 'consistent', genres: [['punk', 1, 'prog']], genreQuality: 'weak', listeners: 10 },
      c: { mbid: null, status: 'conflict' },
      d: { mbid: 'D', check: 'unverified', genres: [['emo', 1, 'fest']], genreQuality: 'documented' },
    },
    links: [{ a: 'a', b: 'b', w: 0.5, kind: 'direct' }],
    musical: [{ a: 'a', b: 'd', m: 0.4, conf: 0.5 }],
  };
  const q = quality(lineup, related);
  assert.equal(q.represented, 1); assert.equal(q.validated, 0.5); assert.equal(q.genre, 0.5); assert.equal(q.recommended, 0.75);
  assert.deepEqual(q.conflicts, ['c']); assert.deepEqual(q.unvalidated, ['d']); assert.deepEqual(q.noRecommendation, ['c']);
});

test('musicalFor: the panel\u2019s musical list – documented, not already a listening neighbour', async () => {
  const { musicalFor } = await import('../app/js/net-model.js');
  const related = { musical: [{ a: 'a', b: 'b', m: 0.8, shared: ['doom metal'], conf: 0.8 }, { a: 'a', b: 'c', m: 0.9, shared: [], conf: 0.8 }, { a: 'd', b: 'a', m: 0.7, shared: [], conf: 0 }] };
  assert.deepEqual(musicalFor(related, 'a').map((x) => x.id), ['c', 'b']);
  assert.deepEqual(musicalFor(related, 'a', { exclude: ['c'] }).map((x) => x.id), ['b']);
  assert.deepEqual(musicalFor({}, 'a'), [], 'schema 2: nothing');
});
