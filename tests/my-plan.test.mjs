import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProgram, instant, offsetAt, myPlan, planSlots, upNext, overlaps, countdownText, endClock } from '../app/js/schedule.js';

const TZ = 'Europe/Copenhagen';
const iso = (ms) => new Date(ms).toISOString();

test('tid: festivalens lokale tid, sommertid og natten til festivaldagen før (helt frem til 04:00)', () => {
  assert.equal(offsetAt(Date.UTC(2027, 7, 6, 12), TZ), 120); // CEST
  assert.equal(offsetAt(Date.UTC(2027, 0, 6, 12), TZ), 60); // CET
  assert.equal(iso(instant('2027-08-06', '23:30', TZ)), '2027-08-06T21:30:00.000Z');
  assert.equal(iso(instant('2027-08-06', '01:00', TZ)), '2027-08-06T23:00:00.000Z'); // fredag 01:00 = natten til lørdag
  assert.equal(iso(instant('2027-08-06', '04:00', TZ)), '2027-08-07T02:00:00.000Z');
  assert.equal(iso(instant('2027-08-06', '06:00', TZ)), '2027-08-06T04:00:00.000Z'); // kl. 06 er samme dags morgen
  // Sommertid slutter natten til 31/10 2027: 02:30 findes to gange, 03:30 er vintertid.
  assert.equal(iso(instant('2027-10-30', '03:30', TZ)), '2027-10-31T02:30:00.000Z');
});

// Et lille program: fredag med tider (inkl. efter midnat), lørdag uden tider, og et navn uden dag.
const lineup = {
  year: 2027,
  days: [{ key: 'fre', label: 'Fredag', date: '2027-08-06' }, { key: 'lor', label: 'Lørdag', date: '2027-08-07' }],
  stages: [{ id: 's1', name: 'Bøgescenerne', order: 1 }, { id: 's2', name: 'Arena', order: 2 }],
  artists: ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => ({ id: n.toLowerCase(), name: `Band ${n}` })),
  performances: [
    { id: 'pa', artistId: 'a', day: 'fre', stageId: 's1', start: '20:00', end: '21:00' },
    { id: 'pb', artistId: 'b', day: 'fre', stageId: 's2', start: '20:30', end: '21:30' }, // overlapper A
    { id: 'pc', artistId: 'c', day: 'fre', stageId: 's1', start: '23:30', end: '00:45' },
    { id: 'pd', artistId: 'd', day: 'fre', stageId: 's2', start: '03:30', end: '04:30' }, // natten
    { id: 'pe', artistId: 'e', day: 'lor', stageId: 's1' }, // ingen tid endnu
    { id: 'pf', artistId: 'f' }, // ingen dag
  ],
};
const program = buildProgram(lineup);
const all = new Set(['pa', 'pb', 'pc', 'pd', 'pe', 'pf']);
const edition = { start: '2027-08-04', end: '2027-08-07' };
const at = (date, time) => instant(date, time, TZ);

test('min plan: dag for dag efter tid, natten sidst; uden tid og uden dag for sig', () => {
  const mine = myPlan(program, all);
  assert.deepEqual(mine.days.map((d) => [d.key, d.timed.map((i) => i.id), d.untimed.map((i) => i.id)]),
    [['fre', ['pa', 'pb', 'pc', 'pd'], []], ['lor', [], ['pe']]]);
  assert.deepEqual(mine.undated.map((i) => i.id), ['pf']);
  assert.equal(endClock(program.days[0].items.find((i) => i.id === 'pc')), '00:45');
  assert.deepEqual(myPlan(program, new Set(['pe'])).days.map((d) => d.key), ['lor']);
});

test('nedtælling: før, under (nu + næste), efter midnat og til sidst', () => {
  const slots = planSlots(program, all, TZ);
  assert.deepEqual(slots.map((s) => s.item.id), ['pa', 'pb', 'pc', 'pd']);

  const before = upNext(slots, at('2026-12-21', '12:00'), { timeZone: TZ, edition });
  assert.equal(before.state, 'upcoming');
  assert.deepEqual(before.next.map((s) => s.item.id), ['pa']);
  assert.equal(countdownText(before.at - at('2026-12-21', '12:00')), 'om 228 dage');

  const during = upNext(slots, at('2027-08-06', '20:45'), { timeZone: TZ, edition });
  assert.equal(during.state, 'live');
  assert.deepEqual(during.live.map((s) => s.item.id), ['pa', 'pb']);
  assert.deepEqual(during.next.map((s) => s.item.id), ['pc']);
  assert.equal(countdownText(during.at - at('2027-08-06', '20:45')), 'om 2 t 45 min');

  const night = upNext(slots, at('2027-08-06', '00:15'), { timeZone: TZ, edition }); // natten til lørdag
  assert.deepEqual(night.live.map((s) => s.item.id), ['pc']);
  assert.deepEqual(night.next.map((s) => s.item.id), ['pd']);
  assert.equal(countdownText(night.at - at('2027-08-06', '00:15')), 'om 3 t 15 min');

  // Alt med tid er spillet, men festivalen er ikke slut endnu: ikke »tak for i år« før sidste nat er ovre.
  assert.equal(upNext(slots, at('2027-08-06', '04:40'), { timeZone: TZ, edition }).state, 'no-more');
  assert.equal(upNext(slots, at('2027-08-07', '05:30'), { timeZone: TZ, edition }).state, 'no-more');
  assert.equal(upNext(slots, at('2027-08-08', '12:00'), { timeZone: TZ, edition }).state, 'done');
});

test('nedtælling: plan uden tider lover ingen tider – kun festivalens første dag', () => {
  const none = upNext(planSlots(program, new Set(['pe', 'pf']), TZ), at('2026-12-21', '12:00'), { timeZone: TZ, edition });
  assert.equal(none.state, 'no-times');
  assert.deepEqual(none.next, []);
  assert.equal(iso(none.festivalStart), '2027-08-04T10:00:00.000Z');
  assert.equal(upNext([], at('2027-08-09', '12:00'), { timeZone: TZ, edition }).state, 'done');
});

test('nedtælling: samtidige næste koncerter vises sammen; overlap markeres begge veje', () => {
  const slots = planSlots(program, new Set(['pa', 'pb']), TZ);
  const clash = overlaps(slots);
  assert.deepEqual(clash.get('pa'), ['Band B']);
  assert.deepEqual(clash.get('pb'), ['Band A']);
  assert.equal(overlaps(planSlots(program, new Set(['pa', 'pc']), TZ)).size, 0);
  const twin = { ...lineup, performances: [...lineup.performances, { id: 'px', artistId: 'f', day: 'fre', stageId: 's2', start: '20:00', end: '20:40' }] };
  const both = upNext(planSlots(buildProgram(twin), new Set(['pa', 'px']), TZ), at('2027-08-06', '19:00'), { timeZone: TZ, edition });
  assert.deepEqual(both.next.map((s) => s.item.id).sort(), ['pa', 'px']);
});

test('nedtællingstekster', () => {
  assert.equal(countdownText(20000), 'starter nu');
  assert.equal(countdownText(14 * 60000), 'om 14 min');
  assert.equal(countdownText(60 * 60000), 'om 1 t');
  assert.equal(countdownText(134 * 60000), 'om 2 t 14 min');
  assert.equal(countdownText(30 * 3600000), 'om 30 t');
  assert.equal(countdownText(49 * 3600000), 'om 2 dage');
  assert.equal(countdownText(36 * 3600000), 'om 36 t');
});

test('site.json: festivalernes tidszone er gyldig', async () => {
  const { readFile } = await import('node:fs/promises');
  const site = JSON.parse(await readFile(new URL('../site.json', import.meta.url), 'utf8'));
  assert.ok(Intl.supportedValuesOf('timeZone').includes(site.timeZone), site.timeZone);
});

test('dage som sider: åbner på i dag (natten hører til dagen før), ellers første dag', async () => {
  const { todayIndex, tabLabel } = await import('../app/js/schedule.js');
  const dates = ['2027-06-23', '2027-06-24', '2027-06-25', '2027-06-26'];
  assert.equal(todayIndex(dates, 'Europe/Copenhagen', new Date('2027-06-25T14:00:00+02:00')), 2);
  assert.equal(todayIndex(dates, 'Europe/Copenhagen', new Date('2027-06-25T02:30:00+02:00')), 1); // nat efter torsdag
  assert.equal(todayIndex(dates, 'Europe/Copenhagen', new Date('2026-12-24T12:00:00+01:00')), 0);
  assert.equal(tabLabel('Onsdag', '2027-06-23'), 'Ons 23/6');
  assert.equal(tabLabel('Dag annonceres senere', null), 'Dag annonceres senere');
});
