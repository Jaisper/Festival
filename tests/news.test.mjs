import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJson } from '../scripts/lib.mjs';
import { newItems, isFirst, buildIssue, updateIndex, alreadyRan, sinceFor, daysBefore } from '../scripts/news.mjs';
import { readFollowed, toggleFollow, sectionsFor, countFor, unread, issueTitle, newsCount, byMonth, pickIssue } from '../app/js/news.js';

const lineup = (perfs, extra = {}) => ({
  year: 2027,
  baseline: '2027-01-01',
  artists: perfs.map(([id, name]) => ({ id, name })),
  days: [{ key: 'fre', label: 'Fredag' }],
  stages: [{ id: 'main', name: 'Main', order: 1 }],
  performances: perfs.map(([id, , firstSeen, status = 'announced', more = {}]) => ({ id: `x-${id}`, artistId: id, firstSeen, status, url: `https://x.test/${id}`, ...more })),
  ...extra,
});
const fest = (id, start) => ({ id, edition: { year: 2027, start } });

test('nye navne: efter sidste udgave, ikke aflyste; dag/tid/scene når kendt; baseline tæller i sin egen uge', () => {
  const l = lineup([
    ['base', 'Base', '2027-01-01'],
    ['old', 'Old', '2027-01-05'],
    ['new', 'Ny', '2027-01-12', 'scheduled', { day: 'fre', start: '21:00', stageId: 'main' }],
    ['gone', 'Gone', '2027-01-12', 'cancelled'],
    ['ae', 'Ærø Band', '2027-01-13'],
  ]);
  assert.deepEqual(newItems(l, '2027-01-08'), [
    { performanceId: 'x-new', name: 'Ny', url: 'https://x.test/new', day: 'Fredag', start: '21:00', stage: 'Main' },
    { performanceId: 'x-ae', name: 'Ærø Band', url: 'https://x.test/ae' },
  ]);
  assert.deepEqual(newItems(l, '2026-12-01').map((i) => i.name), ['Base', 'Ny', 'Old', 'Ærø Band']);
  assert.equal(isFirst(l, '2026-12-01'), true);
  assert.equal(isFirst(l, '2027-01-08'), false);
  assert.deepEqual(newItems(null, '2027-01-01'), []);
});

test('udgave: kun festivaler med nyt; ingen udgave uden nyt (FR-004)', () => {
  const lineups = new Map([
    ['a', lineup([['x', 'X', '2027-01-15']])],
    ['b', lineup([['y', 'Y', '2027-01-01']])],
  ]);
  const issue = buildIssue({ festivals: [fest('a', '2027-06-01'), fest('b', '2027-07-01')], lineups, since: '2027-01-08', today: '2027-01-15' });
  assert.deepEqual(issue.festivals.map((s) => [s.festival, s.year, s.items.length]), [['a', 2027, 1]]);
  assert.equal(buildIssue({ festivals: [fest('b', '2027-07-01')], lineups, since: '2027-01-08', today: '2027-01-15' }), null);
  const fresh = buildIssue({ festivals: [fest('b', '2027-07-01')], lineups, since: '2026-12-25', today: '2027-01-01' });
  assert.deepEqual(fresh.festivals.map((s) => [s.festival, s.first, s.items.length]), [['b', true, 1]]);
});

test('indeks: nyeste først, lastRun opdateres også uden udgave; aldrig to kørsler samme dag', () => {
  let index = { lastRun: null, issues: [] };
  assert.equal(sinceFor(index, '2027-01-15'), daysBefore('2027-01-15', 7));
  index = updateIndex(index, { date: '2027-01-08', festivals: [{ festival: 'a', items: [1, 2] }] }, '2027-01-08');
  index = updateIndex(index, null, '2027-01-15');
  index = updateIndex(index, { date: '2027-01-22', festivals: [{ festival: 'b', items: [1] }] }, '2027-01-22');
  assert.deepEqual(index.issues, [{ date: '2027-01-22', counts: { b: 1 } }, { date: '2027-01-08', counts: { a: 2 } }]);
  assert.equal(index.lastRun, '2027-01-22');
  assert.equal(sinceFor(index, '2027-01-29'), '2027-01-22');
  assert.equal(alreadyRan(index, '2027-01-22'), true);
  assert.equal(alreadyRan(index, '2027-01-22', { force: true }), false);
  assert.equal(alreadyRan(index, '2027-01-29'), false);
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('følg: gemmes lokalt, kan slås til og fra, tåler ødelagte data', () => {
  const s = memoryStorage();
  assert.equal(readFollowed(s).size, 0);
  assert.equal(toggleFollow(s, 'a'), true);
  assert.equal(toggleFollow(s, 'b'), true);
  assert.equal(toggleFollow(s, 'a'), false);
  assert.deepEqual([...readFollowed(s)], ['b']);
  s.setItem('follow', '{ødelagt');
  assert.equal(readFollowed(s).size, 0);
});

test('visning: fulgte festivaler, ellers alle (FR-006); ulæst kun med nyt til mig', () => {
  const issue = { festivals: [{ festival: 'a', items: [1] }, { festival: 'b', items: [1, 2] }] };
  assert.deepEqual(sectionsFor(issue, new Set(['b'])).map((s) => s.festival), ['b']);
  assert.deepEqual(sectionsFor(issue, new Set()).map((s) => s.festival), ['a', 'b']);
  const index = { issues: [{ date: '2027-01-22', counts: { b: 2 } }, { date: '2027-01-08', counts: { a: 1 } }] };
  assert.equal(countFor(index.issues[0], new Set(['a'])), 0);
  assert.equal(countFor(index.issues[0], new Set()), 2);
  assert.deepEqual(unread(index, new Set(['a']), '2027-01-01').map((e) => e.date), ['2027-01-08']);
  assert.deepEqual(unread(index, new Set(['a']), '2027-01-08'), []);
  assert.deepEqual(unread(index, new Set(), null).map((e) => e.date), ['2027-01-22', '2027-01-08']);
});

test('titel og antal', () => {
  assert.equal(issueTitle('2027-01-08'), 'Uge 1 · 8. januar');
  assert.equal(issueTitle('2027-06-25'), 'Uge 25 · 25. juni');
  assert.equal(newsCount(1), '1 nyt navn');
  assert.equal(newsCount(4), '4 nye navne');
});

test('ingen mail og ingen e-mailadresser i appen eller site.json (revision 2, constitution IV)', () => {
  assert.ok(!JSON.stringify(readJson(join(ROOT, 'site.json'))).includes('@'));
  for (const f of ['js/app.js', 'js/festival.js', 'js/news.js']) {
    assert.ok(!/mailto:|@[a-z0-9-]+\.[a-z]/i.test(readFileSync(join(ROOT, 'app', f), 'utf8')), f);
  }
});

test('arkiv: nyeste først pr. måned; ?dato= vælger udgaven, ellers den nyeste (FR-011)', () => {
  const issues = [{ date: '2027-01-08' }, { date: '2027-02-05' }, { date: '2026-12-25' }, { date: '2027-01-22' }];
  assert.deepEqual(byMonth(issues).map((g) => [g.month, g.entries.map((e) => e.date)]), [
    ['februar 2027', ['2027-02-05']],
    ['januar 2027', ['2027-01-22', '2027-01-08']],
    ['december 2026', ['2026-12-25']],
  ]);
  const index = { issues: [{ date: '2027-01-22' }, { date: '2027-01-08' }] };
  assert.equal(pickIssue(index, '2027-01-08'), '2027-01-08');
  assert.equal(pickIssue(index, '2099-01-01'), '2027-01-22');
  assert.equal(pickIssue(index, null), '2027-01-22');
  assert.equal(pickIssue({ issues: [] }, null), null);
});

test('genkørsel samme dag: siden sidste udgave før i dag, så dagens udgave får de samme navne', () => {
  const index = { issues: [{ date: '2027-01-22' }, { date: '2027-01-15' }] };
  assert.equal(sinceFor(index, '2027-01-22'), '2027-01-15');
  assert.equal(sinceFor(index, '2027-01-29'), '2027-01-22');
  assert.equal(sinceFor({ issues: [{ date: '2027-01-22' }] }, '2027-01-22'), daysBefore('2027-01-22', 7));
});
