import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parentName, distanceKm, searchWindow, collect, reachQuery } from '../scripts/eu-festivals.mjs';

test('festivalnavn fra dag- og scenebegivenheder', () => {
  assert.equal(parentName('Graspop Metal Meeting 2027, Friday: North Stage'), 'Graspop Metal Meeting 2027');
  assert.equal(parentName('Nova Rock 2027, Day 1'), 'Nova Rock 2027');
  assert.equal(parentName('Hellfest 2027'), 'Hellfest 2027');
  assert.equal(parentName('Rock-am-See 2027'), 'Rock-am-See 2027');
});

test('afstand og søgevindue', () => {
  const km = distanceKm({ lat: 56, lon: 10.5 }, { lat: 47.09, lon: -1.27 });
  assert.ok(km > 1200 && km < 1400, String(km));
  const f = (start, end) => ({ edition: { start, end } });
  assert.deepEqual(searchWindow([f('2027-06-10', '2027-06-12'), f('2027-08-01', '2027-08-08')], 14, '2026-12-20'), { from: '2027-05-27', to: '2027-08-22' });
  assert.match(reachQuery(['a-b']), /VALUES \?mbid \{ "a-b" \}/);
});

// MusicBrainz og Wikidata efterlignet (formen som rigtige svar fra 20/12 2026).
const SEARCH = { count: 4, events: [
  { id: 'p1', name: 'Nær Fest 2027', 'life-span': { begin: '2027-06-17', end: '2027-06-20' }, relations: [{ type: 'held at', place: { id: 'pl1' } }] },
  { id: 'd1', name: 'Nær Fest 2027, Friday: Main Stage', 'life-span': { begin: '2027-06-18' } },
  { id: 'f1', name: 'Fjern Fest 2027', 'life-span': { begin: '2027-06-18' }, relations: [{ type: 'held at', place: { id: 'pl2' } }] },
  { id: 'o1', name: 'Nordfest 2027', 'life-span': { begin: '2027-06-18' }, relations: [{ type: 'held at', place: { id: 'pl1' } }] },
] };
const rel = (id, name) => ({ 'target-type': 'artist', type: 'main performer', artist: { id, name } });
function fake(calls) {
  const json = (b) => ({ ok: true, status: 200, json: async () => b });
  return async (url, init) => {
    calls.push(url);
    if (url.includes('/event?query=')) return json(SEARCH);
    if (url.includes('/place/pl1')) return json({ coordinates: { latitude: '55.6', longitude: '12.5' }, area: { name: 'Nærby' } });
    if (url.includes('/place/pl2')) return json({ coordinates: { latitude: '40.4', longitude: '-3.7' }, area: { name: 'Langtvæk' } });
    if (url.includes('/event/d1')) return json({ relations: [rel('a1', 'Stort Band'), rel('a2', 'Lille Band')] });
    if (url.includes('/event/p1')) return json({ relations: [] });
    if (url.includes('sparql')) {
      const q = new URLSearchParams(init.body).get('query');
      const b = [];
      if (q.includes('"a1"')) b.push({ mbid: { value: 'a1' }, n: { value: '42' }, genres: { value: 'Hard Rock|Heavy Metal' } });
      if (q.includes('"a2"')) b.push({ mbid: { value: 'a2' }, n: { value: '3' } });
      return json({ results: { bindings: b } });
    }
    throw new Error(`uventet: ${url}`);
  };
}

test('indsamling: kun nære festivaler, ikke vores egne, kun store navne; cache sparer kald næste gang', async () => {
  const festivals = [{ id: 'nord', name: 'Nordfest', shortName: 'Nordfest', edition: { start: '2027-06-24', end: '2027-06-26' } }];
  const settings = { center: { lat: 56, lon: 10.5 }, km: 1500, daysAround: 14 };
  const calls = [];
  const { result, cache } = await collect({ festivals, settings, today: '2026-12-20', fetchImpl: fake(calls), pause: async () => {}, wait: async () => {} });
  assert.deepEqual(result.artists.map((a) => [a.name, a.wikipedias, a.genres, a.shows.map((s) => [s.festival, s.date, s.city])]),
    [['Stort Band', 42, ['hard rock', 'heavy metal'], [['Nær Fest 2027', '2027-06-18', 'Nærby']]]]);
  assert.ok(!calls.some((u) => u.includes('/event/f1') || u.includes('/event/o1')));
  const again = [];
  await collect({ festivals, settings, today: '2026-12-22', cache, fetchImpl: fake(again), pause: async () => {}, wait: async () => {} });
  assert.deepEqual(again.filter((u) => !u.includes('/event?query=')), []); // steder, kunstnere og rækkevidde fra cache
});
