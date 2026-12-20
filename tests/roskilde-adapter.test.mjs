import test from 'node:test';
import assert from 'node:assert/strict';
import { _test } from '../scripts/adapters/official.mjs';

test('Official programme adapter extracts artist links from the official programme', () => {
  const html = '<a href="/program/musik/tame-impala">Tame Impala</a><a href="/program/musik/adela">Adéla</a>';
  const artists = _test.collectArtists(html, 'https://www.roskilde-festival.dk/program');
  assert.equal(artists.length, 2);
  assert.equal(artists.find((a) => a.slug === 'tame-impala').name, 'Tame Impala');
  assert.match(artists[0].url, /^https:\/\/www\.roskilde-festival\.dk\/program\/musik\//);
});

test('Roskilde adapter extracts explicit event date, start, end and stage', () => {
  const event = _test.eventRecord({
    '@type': 'MusicEvent',
    name: 'Tame Impala',
    startDate: '2027-07-01T21:30:00+02:00',
    endDate: '2027-07-01T23:00:00+02:00',
    location: { name: 'Orange Scene' },
  });
  assert.deepEqual(event, { name: 'Tame Impala', day: '2027-07-01', start: '21:30', end: '23:00', stage: 'Orange Scene' });
});

test('Roskilde adapter refuses incomplete event records instead of guessing', () => {
  assert.equal(_test.eventRecord({ name: 'Unknown act', startDate: '2027-07-01' }), null);
});
