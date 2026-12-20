import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadFestivals } from '../scripts/lib.mjs';
import { extractArtists, decodeEntities } from '../scripts/adapters/links.mjs';
import { parseManual } from '../scripts/adapters/manual.mjs';
import { playlistId } from '../scripts/adapters/spotify.mjs';
import { mergeLineup, inWindow } from '../scripts/lineup.mjs';

const source = { url: 'https://example.test/program/', artistPath: '^https://example\\.test/artist/([a-z0-9-]+)/?$' };
const html = readFileSync(join(ROOT, 'tests', 'fixtures', 'synthetic', 'program.html'), 'utf8');
const festival = { id: 'demo', edition: { year: 2027, end: '2027-06-26' }, lineup: { url: source.url } };

test('links: finder kunstnerlinks, én pr. slug, i sideorden', () => {
  assert.deepEqual(extractArtists(html, source), [
    { slug: 'ghost', name: 'GHOST', url: 'https://example.test/artist/ghost/' },
    { slug: 'motorhead-tribute', name: 'Motörhead & Friends', url: 'https://example.test/artist/motorhead-tribute/' },
    { slug: 'sigur-ros', name: 'Sigur Rós', url: 'https://example.test/artist/sigur-ros/' },
    { slug: 'kaizers-orchestra', name: 'Kaizers Orchestra', url: 'https://example.test/artist/Kaizers-Orchestra/' },
  ]);
});

test('links: gætter aldrig et navn ud fra slug (constitution II)', () => {
  assert.ok(!extractArtists(html, source).some((a) => a.slug === 'no-name'));
});

test('links: ignorerer scripts, kommentarer og andre stier', () => {
  const slugs = extractArtists(html, source).map((a) => a.slug);
  for (const s of ['not-real', 'commented', 'fake']) assert.ok(!slugs.includes(s), s);
});

test('decodeEntities', () => {
  assert.equal(decodeEntities('R&oslash;yksopp &#38; &#x41;'), 'Røyksopp & A');
  assert.equal(decodeEntities('&ukendt;'), '&ukendt;');
});

const found = (...slugs) => slugs.map((s) => ({ slug: s, name: s.toUpperCase(), url: `https://example.test/artist/${s}/` }));

test('merge: første kørsel er baseline', () => {
  const { lineup, changes } = mergeLineup(null, found('a', 'b'), { festival, today: '2027-01-01' });
  assert.equal(lineup.baseline, '2027-01-01');
  assert.deepEqual(changes.added, ['a', 'b']);
  assert.deepEqual(lineup.performances[0], {
    id: 'demo-2027-a', artistId: 'a', status: 'announced', firstSeen: '2027-01-01', url: 'https://example.test/artist/a/',
  });
});

test('merge: firstSeen bevares, nye får dagens dato, forsvundne bliver cancelled', () => {
  const first = mergeLineup(null, found('a', 'b', 'c', 'd', 'e', 'f'), { festival, today: '2027-01-01' }).lineup;
  const { lineup, changes } = mergeLineup(first, found('a', 'b', 'c', 'd', 'e', 'g'), { festival, today: '2027-01-08' });
  const p = Object.fromEntries(lineup.performances.map((x) => [x.artistId, x]));
  assert.equal(p.a.firstSeen, '2027-01-01');
  assert.equal(p.g.firstSeen, '2027-01-08');
  assert.equal(p.f.status, 'cancelled');
  assert.equal(lineup.baseline, '2027-01-01');
  assert.deepEqual(changes, { added: ['g'], cancelled: ['f'], returned: [], scheduled: 0 });

  const again = mergeLineup(lineup, found('a', 'b', 'c', 'd', 'e', 'f', 'g'), { festival, today: '2027-01-15' });
  assert.deepEqual(again.changes.returned, ['f']);
  assert.equal(again.lineup.performances.find((x) => x.artistId === 'f').firstSeen, '2027-01-01');
});

test('merge: sikkerhedsnet ved > 20 % forsvundne navne og ved tom side', () => {
  const first = mergeLineup(null, found('a', 'b', 'c', 'd', 'e'), { festival, today: '2027-01-01' }).lineup;
  assert.throws(() => mergeLineup(first, found('a', 'b', 'c'), { festival, today: '2027-01-08' }), /sikkerhedsnet/);
  assert.doesNotThrow(() => mergeLineup(first, found('a', 'b', 'c', 'd'), { festival, today: '2027-01-08' }));
  assert.throws(() => mergeLineup(first, [], { festival, today: '2027-01-08' }), /ingen kunstnere/);
});

test('festivalvindue: ingen hentning efter sidste festivaldag (constitution VII)', () => {
  assert.ok(inWindow(festival, '2027-06-26'));
  assert.ok(!inWindow(festival, '2027-06-27'));
});

test('lineup-kilder: artistPath er gyldig regex med en gruppe til slug (links); manuel liste findes (manual)', () => {
  for (const f of loadFestivals().filter((x) => x.lineup)) {
    if (f.lineup.adapter === 'manual') {
      assert.ok(f.lineup.file && existsSync(join(ROOT, 'festivals', f.id, f.lineup.file)), `${f.id}: ${f.lineup.file} mangler`);
      parseManual(readFileSync(join(ROOT, 'festivals', f.id, f.lineup.file), 'utf8'), f.lineup);
      continue;
    }
    if (f.lineup.adapter === 'spotify') {
      assert.ok(playlistId(f.lineup.url), `${f.id}: lineup.url skal være en Spotify-playliste`);
      if (f.lineup.file) parseManual(readFileSync(join(ROOT, 'festivals', f.id, f.lineup.file), 'utf8'), f.lineup);
      for (const [from, to] of Object.entries(f.lineup.program?.aliases ?? {})) {
        assert.match(from, /^[a-z0-9-]+$/, `${f.id}: alias ${from}`);
        assert.match(to, /^[a-z0-9-]+$/, `${f.id}: alias → ${to}`);
      }
      continue;
    }
    if (f.lineup.adapter === 'json') {
      // Another project's file in our lineup format (spec 010) – https, a .json file, no hand list beside it.
      assert.match(f.lineup.url, /^https:\/\/.+\.json$/, `${f.id}: json-kilden skal være en https-URL til en .json-fil`);
      assert.ok(!f.lineup.file, `${f.id}: json-kilden er master – ingen håndliste ved siden af`);
      continue;
    }
    assert.ok(f.lineup.url.startsWith(new URL(f.website).origin), `${f.id}: kilden skal være festivalens egen side`);
    if (f.lineup.adapter === 'embedded') {
      assert.ok(Object.keys(f.lineup.match).some((k) => !k.includes('.')), `${f.id}: match mangler nøgle uden punktum`);
      continue;
    }
    const re = new RegExp(f.lineup.artistPath);
    assert.ok(new RegExp(`${re.source}|`).exec('').length >= 2, `${f.id}: artistPath mangler gruppe`);
    assert.ok(f.lineup.url.startsWith(new URL(f.website).origin), `${f.id}: kilden skal være festivalens egen side`);
  }
});

test('ingen festival-ID\'er hardcodet i scripts/ (constitution I)', () => {
  const dirs = [join(ROOT, 'scripts'), join(ROOT, 'scripts', 'adapters')];
  const ids = loadFestivals().map((f) => f.id);
  for (const dir of dirs) {
    for (const file of readdirSync(dir).filter((n) => n.endsWith('.mjs'))) {
      const src = readFileSync(join(dir, file), 'utf8').toLowerCase();
      for (const id of ids) assert.ok(!src.includes(id), `${file} nævner ${id}`);
    }
  }
});

test('adapter: dag, dato og tid i linket er ikke en del af navnet', async () => {
  const { linkName } = await import('../scripts/adapters/links.mjs');
  assert.equal(linkName('Ons AMON AMARTH'), 'AMON AMARTH');
  assert.equal(linkName('<span>Fredag</span><h3>Clutch</h3><time>21:00</time>'), 'Clutch');
  assert.equal(linkName('<span class="d">Lør</span> <span>24/6</span> Babe Haven'), 'Babe Haven');
  assert.equal(linkName('Sun Kil Moon'), 'Sun Kil Moon');
  assert.equal(linkName('Tor Miller'), 'Tor Miller');
  assert.equal(linkName('<b>Fri</b>'), 'Fri');
});

test('merge: AI-tekst, genrer og kildens stavemåde bevares ved næste hentning', () => {
  const festival = { id: 'x', edition: { year: 2027 }, lineup: { url: 'https://x.test/program' } };
  const scraped = (name) => [{ slug: 'amon', name, url: 'https://x.test/artist/amon/' }];
  const prev = mergeLineup(null, scraped('AMON AMARTH'), { festival, today: '2027-01-01' }).lineup;
  Object.assign(prev.artists[0], { name: 'Amon Amarth', genres: ['melodic death metal'], description: 'Svensk band.', descriptionSource: 'AI-sammenfattet fra Wikipedia (m)', descriptionUrl: 'https://da.wikipedia.org/wiki/Amon_Amarth' });
  const next = mergeLineup(prev, scraped('AMON AMARTH'), { festival, today: '2027-01-08' }).lineup.artists[0];
  assert.deepEqual(next, prev.artists[0]);
  const renamed = mergeLineup(prev, scraped('Amon Amarth (SE)'), { festival, today: '2027-01-08' }).lineup.artists[0];
  assert.equal(renamed.name, 'Amon Amarth (SE)');
  assert.equal(renamed.description, 'Svensk band.');
});

test('manuel liste: kommentarer og tomme linjer ignoreres; link valgfrit; dubletter én gang; ugyldigt link afvises', () => {
  const source = { url: 'https://fest.test/program', artistUrl: 'https://fest.test/musik/{slug}' };
  const text = '# kommentar\n\nGorillaz\nRøyksopp | https://fest.test/musik/royksopp-2\n  Sigur Rós   # islandsk\ngorillaz\n';
  assert.deepEqual(parseManual(text, source), [
    { slug: 'gorillaz', name: 'Gorillaz', url: 'https://fest.test/musik/gorillaz' },
    { slug: 'royksopp', name: 'Røyksopp', url: 'https://fest.test/musik/royksopp-2' },
    { slug: 'sigur-ros', name: 'Sigur Rós', url: 'https://fest.test/musik/sigur-ros' },
  ]);
  assert.deepEqual(parseManual('Band', { url: 'https://fest.test/program' })[0].url, 'https://fest.test/program');
  assert.throws(() => parseManual('Band | javascript:alert(1)', source), /ugyldigt link/);
  assert.deepEqual(parseManual('# kun kommentarer\n', source), []);
});

test('programkort: navn fra overskrift; dag, scene og tid hvis de står der', async () => {
  const { parseCard } = await import('../scripts/adapters/links.mjs');
  assert.deepEqual(parseCard('<span>Ons</span> – <span>Helvíti</span><h3>AMON AMARTH</h3>'), { name: 'AMON AMARTH', day: 'Ons', stage: 'Helvíti' });
  assert.deepEqual(parseCard('<p>Fri 17:30</p><p>Hades</p><h3>Clutch</h3>'), { name: 'Clutch', day: 'Fri', start: '17:30', stage: 'Hades' });
  assert.deepEqual(parseCard('Ons AMON AMARTH'), { name: 'AMON AMARTH', day: 'Ons' });
  assert.deepEqual(parseCard('<h3>Sun Kil Moon</h3>'), { name: 'Sun Kil Moon' });
  assert.deepEqual(parseCard('Tor Miller'), { name: 'Tor Miller' });
  assert.deepEqual(parseCard('<span>Lør</span><span>9.30</span><h3>Gwar</h3>'), { name: 'Gwar', day: 'Lør', start: '09:30' });
});

test('festivaldag: ugedag → dato kun hvis den findes præcis én gang i festivalens datoer', async () => {
  const { festivalDay } = await import('../scripts/days.mjs');
  const edition = { start: '2027-06-23', end: '2027-06-26' }; // ons–lør
  assert.deepEqual(festivalDay(edition, 'Ons'), { key: 'ons', label: 'Onsdag', date: '2027-06-23' });
  assert.deepEqual(festivalDay(edition, 'saturday'), { key: 'lor', label: 'Lørdag', date: '2027-06-26' });
  assert.equal(festivalDay(edition, 'Man'), null);
  assert.equal(festivalDay({ start: '2027-06-26', end: '2027-07-03' }, 'Lør'), null); // to lørdage → ukendt
  assert.equal(festivalDay(edition, 'Helvíti'), null);
});

test('merge: dag og scene fra programmet; nye dage og scener tilføjes; tavs side sletter ikke kendt dag', () => {
  const festival = { id: 'x', edition: { year: 2027, start: '2027-06-23', end: '2027-06-26' }, lineup: { url: 'https://x.test/program' } };
  const a = (extra) => [{ slug: 'amon', name: 'AMON AMARTH', url: 'https://x.test/artist/amon/', ...extra }];
  const first = mergeLineup(null, a({ day: 'Ons', stage: 'Helvíti' }), { festival, today: '2027-01-01' });
  assert.deepEqual(first.lineup.days, [{ key: 'ons', label: 'Onsdag', date: '2027-06-23' }]);
  assert.deepEqual(first.lineup.stages, [{ id: 'helviti', name: 'Helvíti', order: 1 }]);
  assert.deepEqual(first.lineup.performances[0], { id: 'x-2027-amon', artistId: 'amon', status: 'announced', firstSeen: '2027-01-01', url: 'https://x.test/artist/amon/', day: 'ons', stageId: 'helviti' });
  assert.equal(first.changes.scheduled, 1);
  const silent = mergeLineup(first.lineup, a({}), { festival, today: '2027-01-08' }).lineup.performances[0];
  assert.equal(silent.day, 'ons');
  const timed = mergeLineup(first.lineup, a({ day: 'Ons', start: '21:00' }), { festival, today: '2027-01-08' }).lineup.performances[0];
  assert.deepEqual([timed.day, timed.start, timed.status], ['ons', '21:00', 'scheduled']);
});

test('adapter embedded: kunstnere fra data i siden – kun dem, config peger på', async () => {
  const { extractEmbedded } = await import('../scripts/adapters/embedded.mjs');
  const html = readFileSync(join(ROOT, 'tests', 'fixtures', 'embedded-program.html'), 'utf8');
  const source = {
    url: 'https://example.org/program',
    match: { modelId: 'artistPage', 'contentType.name': 'Musik 2027' },
    fields: { name: 'title', slug: 'slug', stage: 'location.name', start: 'startTime', path: '_prefix' },
  };
  const found = extractEmbedded(html, source);
  assert.deepEqual(found.map((a) => a.slug).sort(), ['emma-sehested-hoeg', 'hugorm', 'steve-angello', 'tessa']);
  const by = Object.fromEntries(found.map((a) => [a.slug, a]));
  assert.deepEqual(by['steve-angello'], { slug: 'steve-angello', name: 'Steve Angello', url: 'https://example.org/performers/steve-angello', stage: 'EKKO' });
  assert.equal(by['emma-sehested-hoeg'].name, 'Emma Sehested Høeg');
  // efter midnat hører til aftenen før
  assert.deepEqual([by['emma-sehested-hoeg'].day, by['emma-sehested-hoeg'].start], ['2027-08-05', '00:30']);
  assert.deepEqual([by.tessa.day, by.tessa.start, by.tessa.stage], ['2027-08-04', '21:15', 'Bøgescenen']);
  assert.equal(by.hugorm.url, 'https://example.org/performers/hugorm');
  // uden sti-felt: artistUrl, ellers programsiden
  const plain = extractEmbedded(html, { ...source, fields: { name: 'title', slug: 'slug' }, artistUrl: 'https://example.org/a/{slug}' });
  assert.equal(plain.find((a) => a.slug === 'tessa').url, 'https://example.org/a/tessa');
  assert.throws(() => extractEmbedded(html, { ...source, match: { 'contentType.name': 'Musik 2027' } }), /nøgle uden punktum/);
});

test('dage: en dato fra kilden bliver en festivaldag – kun inden for festivalens datoer', async () => {
  const { festivalDay } = await import('../scripts/days.mjs');
  const edition = { start: '2027-08-01', end: '2027-08-08' }; // to søndage
  assert.deepEqual(festivalDay(edition, '2027-08-04'), { key: 'ons', label: 'Onsdag', date: '2027-08-04' });
  assert.deepEqual(festivalDay(edition, '2027-08-08'), { key: 'son_8', label: 'Søndag 8/8', date: '2027-08-08' });
  assert.equal(festivalDay(edition, '2027-08-09'), null);
  assert.equal(festivalDay(edition, 'Søn'), null);
});

// Adapter "spotify" (festival's own playlist via the official Web API) – mocked Spotify.
test('spotify: festivalens playliste – første kunstner pr. nummer, én gang, kun fra festivalens konto', async () => {
  const { fetchLineup, playlistId: pid } = await import('../scripts/adapters/spotify.mjs');
  const id = '37i9dQZF1DXcBWIGoYBM5M';
  assert.equal(pid(`https://open.spotify.com/playlist/${id}?si=abc`), id);
  assert.equal(pid(`https://open.spotify.com/intl-da/playlist/${id}`), id);
  assert.equal(pid('https://example.com/x'), null);
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url).includes('accounts.spotify.com')) return Response.json({ access_token: 't' });
    if (String(url).includes('/items?')) return Response.json({ items: [
      { track: { artists: [{ id: '1', name: 'Alpha' }, { id: '9', name: 'Featured Guest' }] } },
      { track: { artists: [{ id: '2', name: 'Beta Band' }] } },
      { track: { artists: [{ id: '1', name: 'Alpha' }] } },
      { track: null },
    ], next: null });
    return Response.json({ name: 'Fest 2027', owner: { id: 'festofficial', display_name: 'Fest' } });
  };
  const festival = { id: 'nofile', edition: { year: 2027 } };
  const source = { url: `https://open.spotify.com/playlist/${id}`, artistUrl: 'https://fest.test/a/{slug}', owner: 'festofficial' };
  const env = { SPOTIFY_CLIENT_ID: 'x', SPOTIFY_CLIENT_SECRET: 'y' };
  const found = await fetchLineup(source, { festival, env, fetchImpl, log: () => {} });
  assert.deepEqual(found, [
    { slug: 'alpha', name: 'Alpha', url: 'https://fest.test/a/alpha' },
    { slug: 'beta-band', name: 'Beta Band', url: 'https://fest.test/a/beta-band' },
  ]);
  await assert.rejects(fetchLineup({ ...source, owner: 'someoneelse' }, { festival, env, fetchImpl, log: () => {} }), /ikke festivalens konto/);
  await assert.rejects(fetchLineup({ ...source, owner: undefined }, { festival, env, fetchImpl, log: () => {} }), /sæt lineup.owner til "festofficial"/);
  assert.deepEqual(await fetchLineup(source, { festival, env: {}, fetchImpl, log: () => {} }), [], 'uden nøgler: kun manuel liste');
  await assert.rejects(fetchLineup(source, { festival: { ...festival, edition: { year: 2028 } }, env, fetchImpl, log: () => {} }), /nævner ikke 2028/);
});

test('håndholdt liste flettes ind for alle kilder; kontrol-playlisten tilføjer intet, den melder kun', async () => {
  const { withHandList, checkAgainstPlaylist } = await import('../scripts/lineup.mjs');
  const copenhell = loadFestivals().find((f) => f.lineup?.check && f.lineup?.file);
  assert.ok(copenhell, 'mindst én festival med kontrol og håndholdt liste');
  const merged = withHandList([{ slug: 'x-band', name: 'X Band', url: 'https://x' }], copenhell);
  const hand = parseManual(readFileSync(join(ROOT, 'festivals', copenhell.id, copenhell.lineup.file), 'utf8'), copenhell.lineup);
  assert.equal(merged.length, 1 + hand.length);
  assert.equal(merged[0].slug, 'x-band');

  const fetchImpl = async (url) => {
    if (String(url).includes('accounts.spotify.com')) return Response.json({ access_token: 't' });
    if (String(url).includes('/items?')) return Response.json({ items: [{ track: { artists: [{ name: 'X Band' }] } }, { track: { artists: [{ name: 'Wrong Rapper' }] } }], next: null });
    return Response.json({ name: 'Fan list', owner: { id: 'fan' } });
  };
  const env = { SPOTIFY_CLIENT_ID: 'a', SPOTIFY_CLIENT_SECRET: 'b' };
  assert.deepEqual(await checkAgainstPlaylist(copenhell, merged, { env, fetchImpl }), ['Wrong Rapper']);
  assert.deepEqual(await checkAgainstPlaylist(copenhell, merged, { env: {}, fetchImpl }), [], 'uden nøgler: ingen kontrol');
});
