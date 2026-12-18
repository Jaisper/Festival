import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLastfm, validateText, enrichLineup, prompt, SOURCE_LABEL } from '../scripts/enrich.mjs';
import { newItems } from '../scripts/news.mjs';

const BIO = 'Volbeat is a Danish rock band formed in Copenhagen in 2001. They play a fusion of rock and roll, heavy metal and rockabilly. '
  + 'Their albums have topped the Danish charts. <a href="https://www.last.fm/music/Volbeat">Read more on Last.fm</a>. '
  + 'User-contributed text is available under the Creative Commons By-SA License; additional terms may apply.';
const lastfm = (name, bio = BIO, tags = ['rock', 'seen live', 'heavy metal', 'rockabilly', 'danish']) => ({
  artist: { name, url: `http://www.last.fm/music/${encodeURIComponent(name)}`, bio: { content: bio }, tags: { tag: tags.map((t) => ({ name: t })) } },
});

test('Last.fm: html, »read more« og licens fjernes; kun rigtige genrer; andet navn → intet', () => {
  const s = parseLastfm(lastfm('Volbeat'), 'volbeat');
  assert.match(s.bio, /^Volbeat is a Danish rock band.*Danish charts\.$/);
  assert.deepEqual(s.tags, ['rock', 'heavy metal', 'rockabilly']);
  assert.equal(s.url, 'https://www.last.fm/music/Volbeat');
  assert.equal(parseLastfm(lastfm('Volbeat Tribute'), 'Volbeat'), null);
  assert.equal(parseLastfm({ error: 6, message: 'not found' }, 'X'), null);
  const many = parseLastfm(lastfm('Ghost', 'There are at least 5 artists with this name: 1) a Swedish band ... 2) a Japanese band ...'), 'Ghost');
  assert.equal(many.ambiguous, true);
  assert.equal(many.bio, '');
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

test('prompten bærer kilden og forbyder opdigtede fakta', () => {
  const [sys, user] = prompt('Volbeat', { bio: BIO, tags: ['rock'] });
  assert.match(sys.content, /KUN fakta fra kilden/);
  assert.match(user.content, /Volbeat is a Danish rock band/);
  assert.match(user.content, /Tags: rock/);
});

function mockFetch({ groq = ['{"text":"Dansk rockband fra København, dannet i 2001, der blander rock, heavy metal og rockabilly."}'], lastfmFor = (n) => lastfm(n) } = {}) {
  const calls = { lastfm: [], groq: [] };
  const answers = [...groq];
  const fetchImpl = async (url, opts) => {
    const u = String(url);
    if (u.startsWith('https://ws.audioscrobbler.com/')) {
      const name = new URL(u).searchParams.get('artist');
      calls.lastfm.push(name);
      return { ok: true, json: async () => lastfmFor(name) };
    }
    calls.groq.push(JSON.parse(opts.body).model);
    const a = answers.length > 1 ? answers.shift() : answers[0];
    if (a === 429) return { ok: false, status: 429 };
    return { ok: true, json: async () => ({ choices: [{ message: { content: a } }] }) };
  };
  return { fetchImpl, calls };
}

const lineup = () => ({
  baseline: '2027-01-01',
  artists: [
    { id: 'volbeat', name: 'Volbeat' },
    { id: 'old', name: 'Old Band' },
    { id: 'done', name: 'Done', description: 'Har allerede tekst.', descriptionSource: 'x' },
    { id: 'ghost', name: 'Ghost' },
  ],
  performances: [
    { id: 'p1', artistId: 'volbeat', firstSeen: '2027-01-12', status: 'announced', url: 'https://x.test/v' },
    { id: 'p2', artistId: 'old', firstSeen: '2027-01-02', status: 'announced', url: 'https://x.test/o' },
    { id: 'p3', artistId: 'done', firstSeen: '2027-01-12', status: 'announced', url: 'https://x.test/d' },
    { id: 'p4', artistId: 'ghost', firstSeen: '2027-01-13', status: 'announced', url: 'https://x.test/g' },
  ],
});
const keys = { groq: 'g', lastfm: 'l' };

test('beriger kun ugens nye uden tekst; tvetydig side → kun ingen tekst; kilde og link gemmes', async () => {
  const l = lineup();
  const { fetchImpl, calls } = mockFetch({
    lastfmFor: (n) => (n === 'Ghost' ? lastfm(n, 'There are multiple artists with this name. 1) Swedish band 2) rapper', ['metal']) : lastfm(n)),
  });
  const r = await enrichLineup(l, { since: '2027-01-08', limit: 40, older: 0, keys, fetchImpl, pause: 0 });
  assert.deepEqual(calls.lastfm, ['Volbeat', 'Ghost']);
  assert.equal(calls.groq.length, 1);
  const v = l.artists[0];
  assert.match(v.description, /^Dansk rockband/);
  assert.equal(v.descriptionSource, `${SOURCE_LABEL} (openai/gpt-oss-120b)`);
  assert.equal(v.descriptionUrl, 'https://www.last.fm/music/Volbeat');
  assert.deepEqual(v.genres, ['rock', 'heavy metal', 'rockabilly']);
  assert.equal(l.artists[3].description, undefined);
  assert.deepEqual(l.artists[3].genres, ['metal']);
  assert.equal(l.artists[1].description, undefined);
  assert.deepEqual(r, { checked: 2, changed: 3 });

  const item = newItems(l, '2027-01-08').find((i) => i.name === 'Volbeat');
  assert.equal(item.about, v.description);
  assert.equal(item.aboutUrl, v.descriptionUrl);
  assert.equal(item.aboutSource, v.descriptionSource);
  assert.deepEqual(item.genres, v.genres);
  assert.equal(newItems(l, '2027-01-08').find((i) => i.name === 'Ghost').about, undefined);
});

test('fallback-model ved 429; opdigtet årstal afvises; grænse pr. kørsel', async () => {
  let l = lineup();
  let m = mockFetch({ groq: [429, '{"text":"Dansk rockband dannet i 2001."}'] });
  await enrichLineup(l, { since: '2027-01-08', limit: 1, keys, fetchImpl: m.fetchImpl, pause: 0 });
  assert.deepEqual(m.calls.groq, ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile']);
  assert.match(l.artists[0].descriptionSource, /llama-3\.3-70b-versatile/);
  assert.deepEqual(m.calls.lastfm, ['Volbeat']);

  l = lineup();
  m = mockFetch({ groq: ['{"text":"Dansk rockband dannet i 1995."}'] });
  await enrichLineup(l, { since: '2027-01-08', limit: 1, keys, fetchImpl: m.fetchImpl, pause: 0 });
  assert.equal(l.artists[0].description, undefined);
});

test('ældre navne: højst `older` pr. kørsel; uden tekst markeres de og prøves ikke igen; nedbrud markerer ikke', async () => {
  const l = lineup();
  l.artists.push({ id: 'old2', name: 'Old Two' });
  l.performances.push({ id: 'p5', artistId: 'old2', firstSeen: '2027-01-02', status: 'announced', url: 'https://x.test/o2' });
  const m = mockFetch({ lastfmFor: (n) => (n.startsWith('Old') ? { error: 6, message: 'not found' } : lastfm(n)) });
  await enrichLineup(l, { since: '2027-01-08', today: '2027-01-15', limit: 40, older: 1, keys, fetchImpl: m.fetchImpl, pause: 0 });
  assert.deepEqual(m.calls.lastfm, ['Volbeat', 'Ghost', 'Old Band']);
  assert.equal(l.artists.find((a) => a.id === 'old').descriptionChecked, '2027-01-15');
  assert.equal(l.artists.find((a) => a.id === 'volbeat').descriptionChecked, undefined);

  m.calls.lastfm.length = 0;
  await enrichLineup(l, { since: '2027-01-15', today: '2027-01-22', limit: 40, older: 5, keys, fetchImpl: m.fetchImpl, pause: 0 });
  assert.deepEqual(m.calls.lastfm, ['Old Two']);

  const down = lineup();
  const fetchImpl = async () => ({ ok: false, status: 503 });
  await enrichLineup(down, { since: '2027-01-08', today: '2027-01-15', limit: 40, keys, fetchImpl, pause: 0 });
  assert.equal(down.artists[0].descriptionChecked, undefined);
});

test('Last.fm-fejl logges med årsag og stopper efter tre i træk; navne med store bogstaver får kildens stavemåde', async () => {
  const lines = [];
  const l = lineup();
  const down = async () => ({ ok: false, status: 403, json: async () => ({ error: 10, message: 'Invalid API key' }) });
  await enrichLineup(l, { since: '2027-01-01', today: '2027-01-15', limit: 40, keys, fetchImpl: down, pause: 0, log: (m) => lines.push(m) });
  assert.match(lines[0], /HTTP 403 \(fejl 10: Invalid API key\)/);
  assert.equal(lines.filter((m) => /HTTP 403/.test(m)).length, 3);
  assert.match(lines.at(-1), /tre gange i træk/);

  const caps = lineup();
  caps.artists[0].name = 'VOLBEAT';
  const m = mockFetch({ lastfmFor: (n) => lastfm(n === 'VOLBEAT' ? 'Volbeat' : n) });
  await enrichLineup(caps, { since: '2027-01-08', limit: 1, older: 0, keys, fetchImpl: m.fetchImpl, pause: 0 });
  assert.equal(caps.artists[0].name, 'Volbeat');
});
