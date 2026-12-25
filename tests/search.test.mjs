import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, buildIndex, search, searchYear, appearanceLabel, appearanceHref } from '../app/js/search.js';

const fest = (id, name, city, start, lineupYears = [2027]) => ({
  id, name, shortName: name.split(' ')[0], city, path: `f/${id}/`, lineupYears,
  edition: { year: 2027, start }, theme: {},
});
const alpha = fest('alpha', 'Alpha Fest', 'Aarhus (Skoven)', '2027-06-10');
const beta = fest('beta', 'Beta', 'København', '2027-06-01', [2026]);
const gamma = fest('gamma', 'Gamma', 'Odense', '2027-07-01', []);

const lineup = (year, perfs, extra = {}) => ({
  year,
  artists: perfs.map(([id, name]) => ({ id, name })),
  performances: perfs.map(([id, , status = 'announced', day, stageId, start]) => ({ id: `x-${year}-${id}`, artistId: id, status, day, stageId, start })),
  ...extra,
});
const lineups = new Map([
  ['alpha', lineup(2027, [['ghost', 'Ghost'], ['sigur', 'Sigur Rós'], ['gone', 'Gone Band', 'cancelled']])],
  ['beta', lineup(2026, [['ghost-2', 'GHOST', 'scheduled', 'fre', 'main', '21:00'], ['motor', 'Motörhead & Co']], {
    days: [{ key: 'fre', label: 'Fredag' }], stages: [{ id: 'main', name: 'Hovedscenen', order: 1 }],
  })],
]);
const index = buildIndex([alpha, beta, gamma], lineups);

test('normalisering: store/små bogstaver, accenter og tegn tæller ikke', () => {
  assert.equal(normalize('Sigur Rós'), 'sigur ros');
  assert.equal(normalize('Motörhead & Co'), 'motorhead co');
  assert.equal(normalize('Øresund Æble'), 'oresund aeble');
  assert.equal(normalize('AC/DC'), 'ac dc');
});

test('samme kunstner på flere festivaler er ét resultat, sorteret efter festivaldato', () => {
  const hit = search(index, 'ghost');
  assert.equal(hit.artists.length, 1);
  assert.deepEqual(hit.artists[0].appearances.map((a) => a.festival.id), ['beta', 'alpha']);
});

test('søgning finder uden accenter, midt i navnet og ikke aflyste', () => {
  assert.equal(search(index, 'sigur ros').artists[0].name, 'Sigur Rós');
  assert.equal(search(index, 'motorhead').artists[0].name, 'Motörhead & Co');
  assert.equal(search(index, 'head').artists[0].name, 'Motörhead & Co');
  assert.equal(search(index, 'gone band').artists.length, 0);
  assert.equal(search(index, 'g'), null);
  assert.equal(search(index, ''), null);
});

test('festivaler findes på navn og by', () => {
  assert.deepEqual(search(index, 'aarhus').festivals.map((f) => f.id), ['alpha']);
  assert.deepEqual(search(index, 'odense').festivals.map((f) => f.id), ['gamma']);
  assert.deepEqual(search(index, 'købe').festivals.map((f) => f.id), ['beta']);
});

test('mærkat: år vises, når det ikke er den kommende udgave; dag, tid og scene hvis kendt; link til kortet', () => {
  const [b, a] = search(index, 'ghost').artists[0].appearances;
  assert.equal(appearanceLabel(b), 'Beta 2026 – Fredag · 21:00 · Hovedscenen');
  assert.equal(appearanceLabel(a), 'Alpha');
  assert.equal(appearanceHref(b), 'f/beta/?year=2026#x-2026-ghost-2');
});

test('søgeår: årets udgave, ellers nyeste år, ellers ingen', () => {
  assert.equal(searchYear(alpha), 2027);
  assert.equal(searchYear(beta), 2026);
  assert.equal(searchYear(gamma), null);
});

test('plainName: capitals-only names in ordinary type, initialisms and mixed case kept', async () => {
  const { plainName } = await import('../app/js/search.js');
  assert.equal(plainName('BAD BREEDING'), 'Bad Breeding');
  assert.equal(plainName('THE MAINLINERS'), 'The Mainliners');
  assert.equal(plainName('GUTTURAL DISGORGE'), 'Guttural Disgorge');
  assert.equal(plainName('KRØYER'), 'Krøyer');
  assert.equal(plainName('D-A-D'), 'D-A-D');
  assert.equal(plainName('AC/DC'), 'AC/DC');
  assert.equal(plainName('Amon Amarth'), 'Amon Amarth');
  assert.equal(plainName('MØ'), 'MØ');
});
