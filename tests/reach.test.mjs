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
  assert.deepEqual(r, { checked: 3, changed: 3, failed: false });
  const by = Object.fromEntries(lineup.artists.map((a) => [a.id, a]));
  assert.equal(by.a.wikipedias, 42);
  assert.equal(by.b.wikipedias, undefined);
  assert.equal(by.b.reachChecked, '2026-12-20');
  assert.equal(by.c.reachChecked, '2026-12-20');
  assert.equal(by.d.wikipedias, 5);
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
