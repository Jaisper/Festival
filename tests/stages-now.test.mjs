import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProgram, instant, allSlots, stagesNow } from '../app/js/schedule.js';

const TZ = 'Europe/Copenhagen';
const at = (date, time) => instant(date, time, TZ);
const lineup = {
  year: 2027,
  days: [{ key: 'fre', label: 'Fredag', date: '2027-08-06' }],
  stages: [{ id: 'arena', name: 'Arena', order: 2 }, { id: 'store', name: 'Store scene', order: 1 }],
  artists: ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => ({ id: n.toLowerCase(), name: `Band ${n}` })),
  performances: [
    { id: 'pa', artistId: 'a', day: 'fre', stageId: 'store', start: '20:00', end: '21:30' },
    { id: 'pb', artistId: 'b', day: 'fre', stageId: 'store', start: '22:00', end: '23:30' },
    { id: 'pc', artistId: 'c', day: 'fre', stageId: 'arena', start: '23:45', end: '01:00' },
    { id: 'pd', artistId: 'd', day: 'fre', stageId: 'arena', start: '02:00', end: '03:00' },
    { id: 'pe', artistId: 'e', day: 'fre', start: '21:00', end: '22:00' }, // uden scene
    { id: 'pf', artistId: 'f', day: 'fre', stageId: 'arena' }, // uden tid
  ],
};
const slots = allSlots(buildProgram(lineup), TZ);
const view = (now) => stagesNow(slots, now).map((e) => [e.stage?.name ?? null, e.live.map((s) => s.item.id), e.next.map((s) => s.item.id)]);

test('nu på scenerne: alle tidsatte koncerter, uden tid udeladt', () => {
  assert.deepEqual(slots.map((s) => s.item.id), ['pa', 'pe', 'pb', 'pc', 'pd']);
});

test('nu på scenerne: nu og næste pr. scene i festivalens rækkefølge; uden scene sidst', () => {
  assert.deepEqual(view(at('2027-08-06', '21:15')), [
    ['Store scene', ['pa'], ['pb']],
    ['Arena', [], ['pc']],
    [null, ['pe'], []],
  ]);
});

test('nu på scenerne: kun næste inden for 3 timer; skjult før festivalen', () => {
  assert.deepEqual(view(at('2027-08-06', '17:30')), [['Store scene', [], ['pa']]]); // Arena 23:45 er for langt væk
  assert.deepEqual(view(at('2026-12-22', '12:00')), []);
});

test('nu på scenerne: natten efter midnat hører til festivaldagen', () => {
  assert.deepEqual(view(at('2027-08-06', '00:30')), [['Arena', ['pc'], ['pd']]]);
  assert.deepEqual(view(at('2027-08-06', '03:30')), []);
});
