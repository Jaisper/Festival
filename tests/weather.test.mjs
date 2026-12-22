import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecastUrl, describe, summary } from '../app/js/weather.js';

const answer = (code, isDay, mm, codes) => ({
  current: { time: '2027-08-06T15:30', temperature_2m: 14.4, weather_code: code, is_day: isDay },
  hourly: { time: ['14', '15', '16', '17', '18', '19', '20', '21'].map((h) => `2027-08-06T${h}:00`), precipitation: mm, weather_code: codes ?? mm.map(() => code) },
});

test('vejr: kun festivalens koordinater og DMI-modellen i forespørgslen', () => {
  const url = new URL(forecastUrl({ lat: 56.0333, lon: 9.9333 }));
  assert.equal(url.host, 'api.open-meteo.com');
  assert.equal(url.searchParams.get('latitude'), '56.0333');
  assert.equal(url.searchParams.get('models'), 'dmi_seamless');
  assert.equal(url.searchParams.get('timezone'), 'Europe/Copenhagen');
  assert.deepEqual([...url.searchParams.keys()].sort(), ['current', 'forecast_hours', 'hourly', 'latitude', 'longitude', 'models', 'timezone']);
});

test('vejr: koder → ikon og tekst, også om natten', () => {
  assert.deepEqual(describe(0, true), { icon: '☀️', text: 'Klart' });
  assert.equal(describe(0, false).icon, '🌙');
  assert.equal(describe(2, true).text, 'Delvist skyet');
  assert.equal(describe(63).text, 'Regn');
  assert.equal(describe(81).text, 'Byger');
  assert.equal(describe(95).icon, '⛈️');
});

test('vejr: de næste 6 timer – tørt, regn senere, regn nu, sne', () => {
  assert.deepEqual(summary(answer(2, 1, [5, 0, 0, 0, 0, 0, 0, 0])), { icon: '🌤️', text: 'Delvist skyet', temp: 14, outlook: 'Tørt de næste 6 t' });
  assert.equal(summary(answer(3, 1, [0, 0, 0.1, 0.6, 2, 0, 0, 0])).outlook, 'Regn fra kl. 17');
  assert.equal(summary(answer(61, 1, [0, 1.2, 0, 0, 0, 0, 0, 0])).outlook, 'Regn nu');
  assert.equal(summary(answer(3, 1, [0, 0, 0, 0.4, 0, 0, 0, 0], [3, 3, 3, 73, 3, 3, 3, 3])).outlook, 'Sne fra kl. 17');
  assert.equal(summary(answer(3, 1, [0, 0, 0, 0, 0, 0, 0, 3])).outlook, 'Tørt de næste 6 t'); // kl. 21 er efter de 6 timer
});

test('vejr: et ufuldstændigt svar giver intet felt (ingen gæt)', () => {
  assert.equal(summary(null), null);
  assert.equal(summary({ current: {} }), null);
});
