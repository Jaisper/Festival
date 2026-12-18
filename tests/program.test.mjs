import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJson, validate, loadFestivals } from '../scripts/lib.mjs';
import { minutes, buildProgram, timeline, planText, planKey, spotifySearch } from '../app/js/schedule.js';
import { parseCachedLineup, convert, slugify } from '../scripts/convert_cached_lineup.mjs';
import { mergeLineup } from '../scripts/lineup.mjs';

const schema = readJson(join(ROOT, 'schemas', 'lineup.schema.json'));

const lineup = {
  festival: 'demo', year: 2026, source: 'test', baseline: '2026-12-18',
  days: [{ key: 'fre', label: 'Fredag', date: '2026-06-26' }, { key: 'lor', label: 'Lørdag', date: '2026-06-27' }],
  stages: [{ id: 'main', name: 'Main', order: 1, defaultDuration: 90 }, { id: 'tent', name: 'Tent', order: 2 }],
  artists: [
    { id: 'late', name: 'Late Night' }, { id: 'early', name: 'Early' }, { id: 'mid', name: 'Mid' },
    { id: 'zed', name: 'Zed' }, { id: 'abe', name: 'Abe' }, { id: 'gone', name: 'Gone' }, { id: 'tba', name: 'TBA Band' },
    { id: 'nostage', name: 'No Stage' },
  ],
  performances: [
    { id: 'p-late', artistId: 'late', stageId: 'tent', day: 'fre', start: '01:00', status: 'scheduled', firstSeen: '2026-12-18', url: 'https://x.test/late' },
    { id: 'p-early', artistId: 'early', stageId: 'main', day: 'fre', start: '16:00', status: 'scheduled', firstSeen: '2026-12-18', url: 'https://x.test/early' },
    { id: 'p-mid', artistId: 'mid', stageId: 'tent', day: 'fre', start: '22:30', end: '23:15', status: 'scheduled', firstSeen: '2026-12-18', url: 'https://x.test/mid' },
    { id: 'p-zed', artistId: 'zed', stageId: 'main', day: 'lor', status: 'scheduled', firstSeen: '2026-12-18', url: 'https://x.test/zed' },
    { id: 'p-abe', artistId: 'abe', stageId: 'main', day: 'lor', status: 'scheduled', firstSeen: '2026-12-18', url: 'https://x.test/abe' },
    { id: 'p-gone', artistId: 'gone', stageId: 'main', day: 'lor', status: 'cancelled', firstSeen: '2026-12-18', url: 'https://x.test/gone' },
    { id: 'p-tba', artistId: 'tba', status: 'announced', firstSeen: '2026-12-18', url: 'https://x.test/tba' },
    { id: 'p-nostage', artistId: 'nostage', day: 'lor', status: 'scheduled', firstSeen: '2026-12-18', url: 'https://x.test/nostage' },
  ],
};

test('testdata overholder lineup-schema', () => {
  assert.deepEqual(validate(schema, lineup), []);
});

test('natlige optrædener hører til festivaldagen og sorteres efter 23:59 (001 FR-007)', () => {
  assert.ok(minutes('01:00') > minutes('23:59'));
  assert.ok(minutes('06:00') < minutes('12:00'));
  const fre = buildProgram(lineup).days.find((d) => d.key === 'fre');
  assert.deepEqual(fre.stages.find((s) => s.stage.id === 'tent').items.map((i) => i.name), ['Mid', 'Late Night']);
});

test('program: dage i rækkefølge, kolonner pr. scene, aflyste skjult, alfabetisk uden tider', () => {
  const p = buildProgram(lineup);
  assert.deepEqual(p.days.map((d) => d.key), ['fre', 'lor']);
  const lor = p.days[1];
  assert.equal(lor.sortedByTime, false);
  assert.deepEqual(lor.stages[0].items.map((i) => i.name), ['Abe', 'Zed']);
  assert.deepEqual(lor.unstaged.map((i) => i.name), ['No Stage']);
  assert.deepEqual(p.undated.map((i) => i.name), ['TBA Band']);
  assert.ok(!JSON.stringify(p).includes('Gone'));
});

test('tidslinje: varighed fra data eller scenens standard; kræver mindst to tider', () => {
  const p = buildProgram(lineup);
  const t = timeline(p.days[0]);
  assert.equal(t.start, 16 * 60);
  const byName = Object.fromEntries(t.items.map((i) => [i.name, i]));
  assert.equal(byName.Early.span, 6); // 90 min (Main default) / 15
  assert.equal(byName.Mid.span, 3); // 22:30–23:15
  assert.equal(byName['Late Night'].row, (25 * 60 - 16 * 60) / 15);
  assert.equal(t.rows, (26 * 60 - 16 * 60) / 15);
  assert.equal(timeline(p.days[1]), null);
});

test('del plan: dag for dag, efter tid, med scene; dag ukendt til sidst', () => {
  const p = buildProgram(lineup);
  const text = planText(p, new Set(['p-late', 'p-mid', 'p-abe', 'p-tba']), 'Min plan – Demo 2026');
  assert.equal(text, [
    'Min plan – Demo 2026', '',
    'Fredag 26. juni', '  22:30 Mid (Tent)', '  01:00 Late Night (Tent)', '',
    'Lørdag 27. juni', '  --:-- Abe (Main)', '',
    'Dag annonceres senere', '  TBA Band',
  ].join('\n'));
  assert.equal(planKey('demo', 2026), 'plan:demo:2026');
  assert.equal(spotifySearch('(0)'), 'https://open.spotify.com/search/0');
});

test('konvertering af CACHED_LINEUP læser data uden at køre scriptet', () => {
  const html = `<script>
const CACHED_LINEUP = {
  // kommentar
  "ALICE COOPER":{ day:"ons", stage:"Helvíti", time:"21:00", _slug:"alice-cooper-2" },
  "NEW BAND":{ day:"", stage:"", _slug:"new-band-2" },
  "SIDE":{ day:"ons", stage:"Boneyard", _slug:"side-2" },
};
</script>`;
  const archive = {
    year: 2026, source: 'test', urlTemplate: 'https://x.test/artist/{slug}/', stripSlugSuffix: '-2',
    days: [{ key: 'ons', label: 'Onsdag', date: '2026-06-24' }],
    stages: [{ name: 'Helvíti', defaultDuration: 90 }],
  };
  const l = convert(parseCachedLineup(html), archive, { festival: 'demo', today: '2026-12-18' });
  assert.deepEqual(validate(schema, l), []);
  assert.deepEqual(l.stages.map((s) => [s.id, s.order]), [['helviti', 1], ['boneyard', 2]]);
  const alice = l.performances.find((x) => x.artistId === 'alice-cooper');
  assert.deepEqual(alice, { id: 'demo-2026-alice-cooper', artistId: 'alice-cooper', stageId: 'helviti', day: 'ons', start: '21:00', status: 'scheduled', firstSeen: '2026-12-18', url: 'https://x.test/artist/alice-cooper/' });
  assert.equal(l.performances.find((x) => x.artistId === 'new-band').status, 'announced');
  assert.throws(() => convert(parseCachedLineup(html.replace('day:"ons", stage:"Helvíti"', 'day:"son", stage:"Helvíti"')), archive, { festival: 'demo', today: '2026-12-18' }), /ukendt dag son/);
  assert.equal(slugify('Pandæmonium'), 'pandaemonium');
  assert.equal(slugify('Sigur Rós'), 'sigur-ros');
});

test('pipelinen bevarer dage og scener i en eksisterende lineup', () => {
  const festival = { id: 'demo', edition: { year: 2026 }, lineup: { url: 'https://x.test/' } };
  const found = lineup.performances.filter((p) => p.status !== 'cancelled').map((p) => ({ slug: p.artistId, name: p.artistId, url: p.url }));
  const { lineup: merged } = mergeLineup(lineup, found, { festival, today: '2026-12-20' });
  assert.deepEqual(merged.days, lineup.days);
  assert.deepEqual(merged.stages, lineup.stages);
  assert.equal(merged.performances.find((p) => p.artistId === 'late').start, '01:00');
  assert.deepEqual(validate(schema, merged), []);
});

const festivals = loadFestivals();
for (const f of festivals) {
  const dir = join(ROOT, 'app', 'data', f.id);
  const years = existsSync(dir) ? readdirSync(dir).filter((y) => existsSync(join(dir, y, 'lineup.json'))) : [];
  for (const y of years) {
    test(`${f.id} ${y}: lineup.json overholder schema og hænger sammen`, () => {
      const l = readJson(join(dir, y, 'lineup.json'));
      assert.deepEqual(validate(schema, l), []);
      assert.equal(l.festival, f.id);
      assert.equal(String(l.year), y);
      const artists = new Set(l.artists.map((a) => a.id));
      const stages = new Set((l.stages ?? []).map((s) => s.id));
      const days = new Set((l.days ?? []).map((d) => d.key));
      for (const p of l.performances) {
        assert.ok(artists.has(p.artistId), `${p.id}: ukendt kunstner`);
        if (p.stageId) assert.ok(stages.has(p.stageId), `${p.id}: ukendt scene`);
        if (p.day && days.size) assert.ok(days.has(p.day), `${p.id}: ukendt dag`);
      }
      assert.equal(new Set(l.performances.map((p) => p.id)).size, l.performances.length, 'dublet-ID');
    });
  }
}
