import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateText, enrichLineup, prompt } from '../scripts/enrich.mjs';
import { pageText, wikidataArtist, artistSource } from '../scripts/artist-sources.mjs';
import { newItems } from '../scripts/news.mjs';
import { sourceParts } from '../app/js/news.js';

const BIO = 'Volbeat is a Danish rock band formed in Copenhagen in 2001. They play a fusion of rock and roll, heavy metal '
  + 'and rockabilly. Their albums have topped the Danish charts.';
const keys = { groq: 'g' };

// A tiny fake web: Wikidata entities, Wikipedia intros, MusicBrainz genres, festival pages and Groq.
function fakeWeb({ entities = {}, intros = {}, mb = {}, pages = {}, groq = ['{"text":"Dansk rockband fra København, dannet i 2001, der blander rock, heavy metal og rockabilly."}'], down = null } = {}) {
  const calls = [];
  const answers = [...groq];
  const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => body });
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(String(url));
    calls.push(u.hostname + (u.searchParams.get('action') ? `:${u.searchParams.get('action')}` : ''));
    if (down && u.hostname.includes(down)) return json({}, 503);
    if (u.hostname === 'www.wikidata.org') {
      if (u.searchParams.get('action') === 'wbsearchentities') {
        const q = u.searchParams.get('search').toLowerCase();
        return json({ search: Object.entries(entities).filter(([, e]) => Object.values(e.labels).some((l) => l.value.toLowerCase() === q)).map(([id]) => ({ id })) });
      }
      const ids = u.searchParams.get('ids').split('|');
      return json({ entities: Object.fromEntries(ids.filter((id) => entities[id]).map((id) => [id, { id, ...entities[id] }])) });
    }
    if (u.hostname.endsWith('.wikipedia.org')) {
      const key = `${u.hostname.split('.')[0]}:${u.searchParams.get('titles')}`;
      return json({ query: { pages: [intros[key] ? { title: u.searchParams.get('titles'), extract: intros[key] } : { missing: true }] } });
    }
    if (u.hostname === 'musicbrainz.org') return json({ genres: mb[u.pathname.split('/').pop()] ?? [] });
    if (u.hostname === 'api.groq.com') {
      calls.push(`model:${JSON.parse(opts.body).model}`);
      const a = answers.length > 1 ? answers.shift() : answers[0];
      return a === 429 ? json({}, 429) : json({ choices: [{ message: { content: a } }] });
    }
    if (pages[u.href] !== undefined) return pages[u.href] === 403 ? json('', 403) : json(pages[u.href]);
    return json('', 404);
  };
  return { fetchImpl, calls };
}

const item = (id) => ({ datavalue: { value: { id } } });
const ext = (v) => ({ datavalue: { value: v } });
const band = (label, more = {}) => ({
  labels: { en: { value: label } },
  claims: { P31: [{ mainsnak: item('Q5741069') }], P136: [{ mainsnak: item('Q38848') }, { mainsnak: item('Q83270') }], ...(more.claims ?? {}) },
  sitelinks: more.sitelinks ?? { enwiki: { title: label } },
});
const GENRES = { Q38848: { labels: { en: { value: 'Heavy metal' } } }, Q83270: { labels: { en: { value: 'Rockabilly' } } } };

test('Wikidata: kun præcis én musiker med navnet; ikke-musikere tæller ikke; flere = tvetydig', async () => {
  const web = fakeWeb({ entities: {
    Q1: band('Volbeat'),
    Q2: { labels: { en: { value: 'Ghost' } }, claims: { P434: [{ mainsnak: ext('mb-1') }] } },
    Q3: { labels: { en: { value: 'Ghost' } }, claims: { P1953: [{ mainsnak: ext('d-2') }] } },
    Q4: { labels: { en: { value: 'Ghost' } }, claims: { P31: [{ mainsnak: item('Q11424') }] } }, // a film
    Q5: { labels: { en: { value: 'Clutch' } }, claims: { P31: [{ mainsnak: item('Q11424') }] } },
  } });
  assert.equal((await wikidataArtist('VOLBEAT', web)).entity.id, 'Q1');
  assert.deepEqual(await wikidataArtist('Ghost', web), { ambiguous: true });
  assert.equal(await wikidataArtist('Clutch', web), null);
  assert.equal(await wikidataArtist('Ukendt', web), null);
});

test('kilde: dansk Wikipedia hvis den er lang nok, ellers engelsk; genrer fra Wikidata, ellers MusicBrainz', async () => {
  const web = fakeWeb({
    entities: { Q1: band('Volbeat', { sitelinks: { dawiki: { title: 'Volbeat' }, enwiki: { title: 'Volbeat' } } }), ...GENRES,
      Q9: { labels: { en: { value: 'Baest' } }, claims: { P434: [{ mainsnak: ext('mb-9') }] }, sitelinks: { dawiki: { title: 'Baest (band)' } } } },
    intros: { 'da:Volbeat': 'For kort.', 'en:Volbeat': BIO, 'da:Baest (band)': 'Baest er et dansk dødsmetalband fra Aarhus, dannet i 2015. Bandet spiller old school death metal og har udgivet flere albums på et internationalt pladeselskab.' },
    mb: { 'mb-9': [{ name: 'Death Metal', count: 5 }, { name: 'metal', count: 9 }] },
  });
  const v = await artistSource('Volbeat', { ...web, mbPause: 0 });
  assert.deepEqual([v.label, v.url, v.tags], ['Wikipedia', 'https://en.wikipedia.org/wiki/Volbeat', ['heavy metal', 'rockabilly']]);
  const b = await artistSource('Baest', { ...web, mbPause: 0 });
  assert.deepEqual([b.url, b.tags], ['https://da.wikipedia.org/wiki/Baest_(band)', ['metal', 'death metal']]);
});

test('festivalens side: kun afsnit, der nævner kunstneren, uden menu, scripts og cookietekst', () => {
  const html = `<html><head><meta property="og:description" content="Kort tekst om Ghost."></head><body>
    <nav><p>Program Billetter Nyheder Om festivalen og meget mere menu tekst her</p></nav>
    <p>Vi bruger cookies til at forbedre din oplevelse på siden, læs mere her.</p>
    <article><p>Ghost er et svensk band, der kombinerer klassisk heavy metal med teatralske koncerter.</p>
    <p>Bandet har turneret verden rundt og kommer nu til festivalen med et nyt sceneshow.</p></article>
    <script>var x = "Ghost";</script></body></html>`;
  const text = pageText(html, 'GHOST');
  assert.match(text, /^Ghost er et svensk band.*nyt sceneshow\.$/);
  assert.doesNotMatch(text, /cookies|menu|var x/);
  assert.equal(pageText('<p>En helt anden kunstner spiller lørdag på den store scene.</p>', 'Ghost'), '');
});

test('validering: ingen links, html, overlængde eller årstal, der ikke står i kilden', () => {
  const src = { bio: BIO };
  assert.equal(validateText('  Dansk rockband fra København,\n dannet i 2001. ', src), 'Dansk rockband fra København, dannet i 2001.');
  assert.equal(validateText('Dannet i 1999.', src), '');
  assert.equal(validateText('Se https://volbeat.dk', src), '');
  assert.equal(validateText('<b>Volbeat</b>', src), '');
  assert.equal(validateText('x'.repeat(401), src), '');
  assert.equal(validateText('', src), '');
});

test('prompten bærer kilden og forbyder opdigtede fakta og reklame-ros', () => {
  const [sys, user] = prompt('Volbeat', { bio: BIO, tags: ['rock'], label: 'Wikipedia' });
  assert.match(sys.content, /KUN fakta fra kilden/);
  assert.match(sys.content, /ikke rosen/);
  assert.match(user.content, /Kilde \(Wikipedia\):\nVolbeat is a Danish rock band/);
});

const lineup = () => ({
  baseline: '2027-01-01',
  artists: [
    { id: 'volbeat', name: 'VOLBEAT' },
    { id: 'old', name: 'Old Band' },
    { id: 'done', name: 'Done', description: 'Har allerede tekst.', descriptionSource: 'x' },
    { id: 'ghost', name: 'Ghost' },
  ],
  performances: [
    { id: 'p1', artistId: 'volbeat', firstSeen: '2027-01-12', status: 'announced', url: 'https://fest.test/artist/volbeat/' },
    { id: 'p2', artistId: 'old', firstSeen: '2027-01-02', status: 'announced', url: 'https://fest.test/artist/old/' },
    { id: 'p3', artistId: 'done', firstSeen: '2027-01-12', status: 'announced', url: 'https://fest.test/artist/done/' },
    { id: 'p4', artistId: 'ghost', firstSeen: '2027-01-13', status: 'announced', url: 'https://fest.test/artist/ghost/' },
  ],
});
const GHOSTS = {
  Q2: { labels: { en: { value: 'Ghost' } }, claims: { P434: [{ mainsnak: ext('mb-1') }] } },
  Q3: { labels: { en: { value: 'Ghost' } }, claims: { P1953: [{ mainsnak: ext('d-2') }] } },
};
const GHOST_PAGE = '<p>Ghost er et svensk band, der kombinerer klassisk heavy metal med teatralske koncerter og maskerede musikere.</p><p>Bandet spiller med kostumer og orgel og har en stor fanskare over hele verden.</p>';

test('beriger ugens nye: Wikipedia med kilde og link; tvetydigt navn → festivalens side; stavemåde fra kilden', async () => {
  const l = lineup();
  const web = fakeWeb({
    entities: { Q1: band('Volbeat'), ...GENRES, ...GHOSTS },
    intros: { 'en:Volbeat': BIO },
    pages: { 'https://fest.test/artist/ghost/': GHOST_PAGE },
    groq: ['{"text":"Dansk rockband fra København, dannet i 2001, der blander rock, heavy metal og rockabilly."}', '{"text":"Svensk band, der blander klassisk heavy metal med teatralske koncerter."}'],
  });
  const r = await enrichLineup(l, { since: '2027-01-08', limit: 40, older: 0, keys, fetchImpl: web.fetchImpl, pause: 0 });
  const [v, , , g] = l.artists;
  assert.equal(v.name, 'Volbeat');
  assert.match(v.description, /^Dansk rockband/);
  assert.equal(v.descriptionSource, 'AI-sammenfattet fra Wikipedia (openai/gpt-oss-120b)');
  assert.equal(v.descriptionUrl, 'https://en.wikipedia.org/wiki/Volbeat');
  assert.deepEqual(v.genres, ['heavy metal', 'rockabilly']);
  assert.equal(g.descriptionSource, 'AI-sammenfattet fra festivalens side (openai/gpt-oss-120b)');
  assert.equal(g.descriptionUrl, 'https://fest.test/artist/ghost/');
  assert.equal(l.artists[1].description, undefined);
  assert.equal(r.checked, 2);

  const it = newItems(l, '2027-01-08').find((i) => i.name === 'Volbeat');
  assert.deepEqual([it.about, it.aboutUrl, it.aboutSource, it.genres], [v.description, v.descriptionUrl, v.descriptionSource, v.genres]);
  assert.deepEqual(sourceParts(it.aboutSource), { lead: 'AI-sammenfattet fra ', name: 'Wikipedia' });
  assert.deepEqual(sourceParts('AI-sammenfattet fra festivalens side (m)'), { lead: 'AI-sammenfattet fra ', name: 'festivalens side' });
});

test('ingen kilde: festivalen svarer 403 → kun navnet, markeret; fallback-model ved 429; opdigtet årstal afvises', async () => {
  let l = lineup();
  let web = fakeWeb({ entities: { ...GHOSTS }, pages: { 'https://fest.test/artist/ghost/': 403 } });
  await enrichLineup(l, { since: '2027-01-12', today: '2027-01-15', limit: 40, older: 0, keys, fetchImpl: web.fetchImpl, pause: 0 });
  assert.equal(l.artists[3].description, undefined);
  assert.equal(l.artists[3].descriptionChecked, '2027-01-15');
  assert.ok(!web.calls.some((c) => c.startsWith('model:')));

  l = lineup();
  const waits = [];
  const wait = async (ms) => waits.push(ms);
  web = fakeWeb({ entities: { Q1: band('Volbeat'), ...GENRES }, intros: { 'en:Volbeat': BIO }, groq: [429, '{"text":"Dansk rockband dannet i 2001."}'] });
  await enrichLineup(l, { since: '2027-01-08', limit: 1, older: 0, keys, fetchImpl: web.fetchImpl, pause: 0, wait });
  assert.deepEqual(web.calls.filter((c) => c.startsWith('model:')), ['model:openai/gpt-oss-120b', 'model:openai/gpt-oss-120b']);
  assert.deepEqual(waits, [20000]);
  assert.match(l.artists[0].descriptionSource, /gpt-oss-120b/);

  // still limited after two waits → the smaller model; a model that is gone (404) → the next one
  l = lineup();
  waits.length = 0;
  web = fakeWeb({ entities: { Q1: band('Volbeat'), ...GENRES }, intros: { 'en:Volbeat': BIO }, groq: [429, 429, 429, '{"text":"Dansk rockband dannet i 2001."}'] });
  await enrichLineup(l, { since: '2027-01-08', limit: 1, older: 0, keys, fetchImpl: web.fetchImpl, pause: 0, wait });
  assert.deepEqual(web.calls.filter((c) => c.startsWith('model:')), ['model:openai/gpt-oss-120b', 'model:openai/gpt-oss-120b', 'model:openai/gpt-oss-120b', 'model:openai/gpt-oss-20b']);
  assert.match(l.artists[0].descriptionSource, /gpt-oss-20b/);

  l = lineup();
  web = fakeWeb({ entities: { Q1: band('Volbeat'), ...GENRES }, intros: { 'en:Volbeat': BIO }, groq: ['{"text":"Dansk rockband dannet i 1995."}'] });
  await enrichLineup(l, { since: '2027-01-08', limit: 1, older: 0, keys, fetchImpl: web.fetchImpl, pause: 0 });
  assert.equal(l.artists[0].description, undefined);
});

test('ældre navne: højst `older` pr. kørsel og ikke igen; nedbrud markerer intet og stopper efter tre', async () => {
  const l = lineup();
  l.artists.push({ id: 'old2', name: 'Old Two' });
  l.performances.push({ id: 'p5', artistId: 'old2', firstSeen: '2027-01-02', status: 'announced', url: 'https://fest.test/artist/old2/' });
  let web = fakeWeb({ entities: { Q1: band('Volbeat'), ...GENRES, ...GHOSTS }, intros: { 'en:Volbeat': BIO }, pages: { 'https://fest.test/artist/ghost/': GHOST_PAGE } });
  await enrichLineup(l, { since: '2027-01-08', today: '2027-01-15', limit: 40, older: 1, keys, fetchImpl: web.fetchImpl, pause: 0 });
  assert.equal(l.artists.find((a) => a.id === 'old').descriptionChecked, '2027-01-15');
  assert.equal(l.artists.find((a) => a.id === 'old2').descriptionChecked, undefined);
  web = fakeWeb({});
  await enrichLineup(l, { since: '2027-01-15', today: '2027-01-22', limit: 40, older: 5, keys, fetchImpl: web.fetchImpl, pause: 0 });
  assert.equal(l.artists.find((a) => a.id === 'old2').descriptionChecked, '2027-01-22');

  const lines = [];
  const down = lineup();
  web = fakeWeb({ down: 'wikidata' });
  await enrichLineup(down, { since: '2027-01-01', today: '2027-01-15', limit: 40, keys, fetchImpl: web.fetchImpl, pause: 0, log: (m) => lines.push(m) });
  assert.equal(down.artists[0].descriptionChecked, undefined);
  assert.equal(lines.filter((m) => /www\.wikidata\.org: HTTP 503/.test(m)).length, 3);
  assert.match(lines.at(-1), /tre gange i træk/);
});

test('MusicBrainz 503 stopper ikke kunstneren – den får bare ingen genrer derfra', async () => {
  const web = fakeWeb({
    entities: { Q9: { labels: { en: { value: 'Baest' } }, claims: { P434: [{ mainsnak: ext('mb-9') }] }, sitelinks: { enwiki: { title: 'Baest' } } } },
    intros: { 'en:Baest': BIO.replace(/Volbeat/g, 'Baest') },
    down: 'musicbrainz',
  });
  const s = await artistSource('Baest', { ...web, mbPause: 0 });
  assert.deepEqual([s.label, s.tags], ['Wikipedia', []]);
});

test('bremser: Groq svarer ikke to gange i træk → stop; tidsloft nået → stop; resten prøves igen næste uge', async () => {
  const names = ['Alpha', 'Beta', 'Gamma'];
  const many = () => ({
    baseline: '2027-01-01',
    artists: names.map((n) => ({ id: n.toLowerCase(), name: n })),
    performances: names.map((n, i) => ({ id: `p${i}`, artistId: n.toLowerCase(), firstSeen: '2027-01-12', status: 'announced', url: `https://fest.test/${n}/` })),
  });
  const entities = Object.fromEntries(names.map((n, i) => [`Q${i + 1}`, band(n)]));
  const intros = Object.fromEntries(names.map((n) => [`en:${n}`, BIO]));
  const logs = [];
  let l = many();
  let web = fakeWeb({ entities: { ...entities, ...GENRES }, intros, groq: [429] });
  const r = await enrichLineup(l, { since: '2027-01-08', today: '2027-01-15', limit: 40, older: 0, keys, fetchImpl: web.fetchImpl, pause: 0, wait: async () => {}, log: (m) => logs.push(m) });
  assert.match(r.stopped, /Groq svarede ikke to gange i træk/);
  assert.equal(web.calls.filter((c) => c.startsWith('model:')).length, 2 * 6); // 2 artists × 2 models × 3 attempts
  assert.ok(l.artists.every((a) => !a.description && !a.descriptionChecked)); // open → next week

  l = many();
  web = fakeWeb({ entities: { ...entities, ...GENRES }, intros });
  let t = 0;
  const r2 = await enrichLineup(l, { since: '2027-01-08', limit: 40, older: 0, keys, fetchImpl: web.fetchImpl, pause: 0, deadline: 1, now: () => t++ });
  assert.match(r2.stopped, /tidsloftet/);
  assert.equal(l.artists.filter((a) => a.description).length, 2); // t=0 and t=1 pass, t=2 > deadline
});
