import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wikipediaCount } from '../scripts/artist-sources.mjs';
import { reachLineup } from '../scripts/reach.mjs';

test('Wikipedia-sprog: kun sprogudgaver af Wikipedia tæller', () => {
  const sitelinks = { enwiki: {}, dawiki: {}, zh_yuewiki: {}, commonswiki: {}, enwikiquote: {}, specieswiki: {} };
  assert.equal(wikipediaCount({ sitelinks }), 3);
  assert.equal(wikipediaCount(null), 0);
});

// Wikidata efterlignet: »Stort Band« findes én gang, »Fælles Navn« to gange (tvetydigt), resten ikke.
const entity = (id, label, sitelinks) => ({ id, labels: { en: { value: label } }, claims: { P434: [{ mainsnak: { datavalue: { value: 'mbid' } } }] }, sitelinks });
function fakeWikidata(calls) {
  return async (url) => {
    const u = new URL(url);
    calls.push(u.searchParams.get('action'));
    const json = (body) => ({ ok: true, status: 200, json: async () => body });
    if (u.searchParams.get('action') === 'wbsearchentities') {
      const q = u.searchParams.get('search');
      return json({ search: q === 'Stort Band' ? [{ id: 'Q1' }] : q === 'Fælles Navn' ? [{ id: 'Q2' }, { id: 'Q3' }] : [] });
    }
    const ids = u.searchParams.get('ids').split('|');
    const all = {
      Q1: entity('Q1', 'Stort Band', Object.fromEntries(Array.from({ length: 42 }, (_, i) => [`${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + (i % 26))}wiki`, {}]))),
      Q2: entity('Q2', 'Fælles Navn', { enwiki: {} }),
      Q3: entity('Q3', 'Fælles Navn', { dawiki: {} }),
    };
    return json({ entities: Object.fromEntries(ids.map((id) => [id, all[id]])) });
  };
}

test('reach: udfylder antal sprog, markerer navne uden entydigt match og venter 30 dage med dem', async () => {
  const lineup = {
    artists: [
      { id: 'a', name: 'Stort Band' }, { id: 'b', name: 'Fælles Navn' }, { id: 'c', name: 'Ukendt' },
      { id: 'd', name: 'Kendt', wikipedias: 5 }, { id: 'e', name: 'Aflyst' }, { id: 'f', name: 'Tjekket', reachChecked: '2026-12-10' },
    ],
    performances: ['a', 'b', 'c', 'd', 'f'].map((id) => ({ id, artistId: id, status: 'announced' }))
      .concat({ id: 'e', artistId: 'e', status: 'cancelled' }),
  };
  const calls = [];
  const r = await reachLineup(lineup, { today: '2026-12-20', fetchImpl: fakeWikidata(calls), pause: 0 });
  assert.deepEqual(r, { checked: 4, changed: 4, failed: false }); // »Kendt« mangler genrer og slås også op
  const by = Object.fromEntries(lineup.artists.map((a) => [a.id, a]));
  assert.equal(by.a.wikipedias, 42);
  assert.equal(by.b.wikipedias, undefined);
  assert.equal(by.b.reachChecked, '2026-12-20');
  assert.equal(by.c.reachChecked, '2026-12-20');
  assert.equal(by.d.wikipedias, 5);
  assert.equal(by.d.genresChecked, '2026-12-20'); // ikke fundet: prøv igen om 30 dage
  assert.equal(by.e.reachChecked, undefined);
  assert.equal(by.f.reachChecked, '2026-12-10');
});

test('reach: stopper efter tre fejl i træk', async () => {
  const lineup = { artists: ['x', 'y', 'z', 'w'].map((id) => ({ id, name: id })), performances: ['x', 'y', 'z', 'w'].map((id) => ({ id, artistId: id })) };
  const down = async () => ({ ok: false, status: 503 });
  const r = await reachLineup(lineup, { today: '2026-12-20', fetchImpl: down, pause: 0, wait: async () => {} });
  assert.equal(r.failed, true);
  assert.ok(lineup.artists.every((a) => a.reachChecked == null));
});

test('reach: venter og prøver igen ved HTTP 429', async () => {
  const lineup = { artists: [{ id: 'a', name: 'Stort Band' }], performances: [{ id: 'a', artistId: 'a' }] };
  const calls = [];
  const inner = fakeWikidata(calls);
  let first = true;
  const flaky = async (url) => (first ? ((first = false), { ok: false, status: 429 }) : inner(url));
  const waits = [];
  const r = await reachLineup(lineup, { today: '2026-12-20', fetchImpl: flaky, pause: 0, wait: async (ms) => waits.push(ms) });
  assert.equal(r.failed, false);
  assert.equal(lineup.artists[0].wikipedias, 42);
  assert.deepEqual(waits, [30000]);
});

test('reach: henter genrer (Wikidata P136, ellers MusicBrainz) til navne uden; bevarer eksisterende', async () => {
  const withGenre = { ...entity('Q1', 'Rockband', { enwiki: {} }), claims: { ...entity('Q1', '', {}).claims, P136: [{ mainsnak: { datavalue: { value: { id: 'Q11' } } } }] } };
  const viaMb = entity('Q2', 'Popband', { enwiki: {} });
  const all = { Q1: withGenre, Q2: viaMb, Q11: { labels: { en: { value: 'Rock Music' } } } };
  const seen = [];
  const fetchImpl = async (url) => {
    const u = new URL(url);
    seen.push(u.hostname);
    const json = (body) => ({ ok: true, status: 200, json: async () => body });
    if (u.hostname === 'musicbrainz.org') return json({ genres: [{ name: 'Synth-Pop', count: 3 }, { name: 'Pop', count: 9 }] });
    if (u.searchParams.get('action') === 'wbsearchentities') return json({ search: [{ id: u.searchParams.get('search') === 'Rockband' ? 'Q1' : 'Q2' }] });
    return json({ entities: Object.fromEntries(u.searchParams.get('ids').split('|').map((id) => [id, all[id]])) });
  };
  const lineup = {
    artists: [{ id: 'r', name: 'Rockband' }, { id: 'p', name: 'Popband', wikipedias: 30 }, { id: 'g', name: 'Har Genre', wikipedias: 30, genres: ['folk'] }],
    performances: ['r', 'p', 'g'].map((id) => ({ id, artistId: id })),
  };
  const r = await reachLineup(lineup, { today: '2026-12-21', fetchImpl, pause: 0, mbPause: 0 });
  assert.equal(r.checked, 2); // »Har Genre« slås ikke op
  const by = Object.fromEntries(lineup.artists.map((a) => [a.id, a]));
  assert.deepEqual(by.r.genres, ['rock music']);
  assert.deepEqual(by.p.genres, ['pop', 'synth-pop']);
  assert.equal(by.p.wikipedias, 1);
  assert.deepEqual(by.g.genres, ['folk']);
});

test('reach: 429 under genre-opslaget venter og prøver igen; vedvarende fejl stopper ikke det hele', async () => {
  const all = { Q1: entity('Q1', 'Stort Band', { enwiki: {} }) };
  all.Q1.claims.P136 = [{ mainsnak: { datavalue: { value: { id: 'Q11' } } } }];
  all.Q11 = { labels: { en: { value: 'Pop' } } };
  let genreCalls = 0;
  const make = (failGenres) => async (url) => {
    const u = new URL(url);
    const json = (body) => ({ ok: true, status: 200, json: async () => body });
    if (u.searchParams.get('action') === 'wbsearchentities') return json({ search: [{ id: 'Q1' }] });
    const ids = u.searchParams.get('ids').split('|');
    if (ids.includes('Q11') && genreCalls++ < failGenres) return { ok: false, status: 429 };
    return json({ entities: Object.fromEntries(ids.map((id) => [id, all[id]])) });
  };
  const one = () => ({ artists: [{ id: 'a', name: 'Stort Band' }], performances: [{ id: 'a', artistId: 'a' }] });
  const waits = [];
  const l1 = one();
  const r1 = await reachLineup(l1, { today: '2026-12-21', fetchImpl: make(1), pause: 0, wait: async (ms) => waits.push(ms) });
  assert.equal(r1.failed, false);
  assert.deepEqual(l1.artists[0].genres, ['pop']);
  assert.deepEqual(waits, [30000]);
  genreCalls = 0;
  const l2 = one();
  const r2 = await reachLineup(l2, { today: '2026-12-21', fetchImpl: make(9), pause: 0, wait: async () => {} });
  assert.equal(r2.failed, false);
  assert.equal(l2.artists[0].wikipedias, 1); // rækkevidden gemmes
  assert.equal(l2.artists[0].genres, undefined);
  assert.equal(l2.artists[0].genresChecked, undefined); // prøves igen i morgen
});
