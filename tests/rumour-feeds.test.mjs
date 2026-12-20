import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, robotsAllows, matchHeadlines, mergeHeadlines, bigNames, updateFeeds, MAX_PER_FESTIVAL } from '../scripts/rumour-feeds.mjs';

const RSS = `<?xml version="1.0"?><rss><channel><title><![CDATA[ GAFFA ]]></title>
<item><title><![CDATA[ Rygte: Kæmpenavn til Nordfest &amp; venner ]]></title><link>https://medie.example/a</link>
<pubDate>Fri, 18 Dec 2026 10:00:00 +0100</pubDate><description><![CDATA[<p>Brødtekst gemmes aldrig</p>]]></description></item>
<item><title>Uden link</title></item>
<item><title>Andet nyt</title><link>https://medie.example/b</link><pubDate>Thu, 17 Dec 2026 09:00:00 GMT</pubDate></item>
</channel></rss>`;
const ATOM = `<feed><entry><title type="html">Store Band &#8211; til Nordfest?</title><link rel="alternate" href="https://atom.example/x"/><updated>2026-12-19T08:00:00Z</updated></entry></feed>`;

test('feeds: RSS og Atom → titel, link og dato; ingen brødtekst; poster uden https-link droppes', () => {
  assert.deepEqual(parseFeed(RSS), [
    { title: 'Rygte: Kæmpenavn til Nordfest & venner', url: 'https://medie.example/a', date: '2026-12-18' },
    { title: 'Andet nyt', url: 'https://medie.example/b', date: '2026-12-17' },
  ]);
  assert.deepEqual(parseFeed(ATOM), [{ title: 'Store Band – til Nordfest?', url: 'https://atom.example/x', date: '2026-12-19' }]);
});

test('robots.txt: længste regel vinder; egen bot-gruppe før *', () => {
  const r = 'User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n\nUser-agent: festival-platform-bot\nDisallow: /privat/';
  assert.equal(robotsAllows(r, '/feed/'), true);
  assert.equal(robotsAllows(r, '/privat/x'), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /', '/feed'), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php', '/wp-admin/admin-ajax.php'), true);
  assert.equal(robotsAllows('', '/rss'), true);
});

const NORD = { id: 'nord', name: 'Nordfest Festival', shortName: 'Nordfest' };
const SYD = { id: 'syd', name: 'Sydfest', shortName: 'Sydfest' };
const lineups = [{ artists: [{ name: 'Store Band', wikipedias: 40 }, { name: 'Lille Band', wikipedias: 3 }, { name: 'Abc', wikipedias: 90 }] }];

test('overskrifter: kun rygter (ikke nyheder), der nævner festivalen; store navne findes, små og korte ikke', () => {
  const names = bigNames(lineups);
  assert.deepEqual([...names.values()], ['Store Band']);
  const items = [
    { title: 'Rygte: Store Band til Nordfest – Lille Band og Abc også', url: 'https://m/1', date: '2026-12-18', source: 'M' },
    { title: 'Nordfestival-rygter', url: 'https://m/2', date: '2026-12-18', source: 'M' }, // ikke hele ordet
    { title: 'Sydfest annoncerer 20 nye navne', url: 'https://m/3', date: '2026-12-18', source: 'M' }, // nyhed, ikke rygte
    { title: 'Kommer Store Band til Sydfest?', url: 'https://m/4', date: '2026-12-18', source: 'M' },
  ];
  const out = matchHeadlines(items, [NORD, SYD], names);
  assert.deepEqual(out.nord.map((h) => [h.url, h.names]), [['https://m/1', ['Store Band']]]);
  assert.deepEqual(out.syd.map((h) => h.url), ['https://m/4']);
});

test('sammenfletning: samme link én gang, nyeste først, ældre end 180 dage og ud over grænsen droppes', () => {
  const h = (n, date) => ({ title: `T${n}`, url: `https://m/${n}`, date, source: 'M', names: [] });
  const prev = { nord: [h(1, '2026-12-01'), h(2, '2026-01-01')] };
  const fresh = { nord: [h(1, '2026-12-01'), h(3, '2026-12-19')] };
  assert.deepEqual(mergeHeadlines(prev, fresh, '2026-12-20').nord.map((x) => x.url), ['https://m/3', 'https://m/1']);
  const many = { nord: Array.from({ length: 30 }, (_, i) => h(i, '2026-12-10')) };
  assert.equal(mergeHeadlines({}, many, '2026-12-20').nord.length, MAX_PER_FESTIVAL);
});

test('kørsel: robots-nej springes over, 304 og fejl beholder de gamle overskrifter', async () => {
  const feeds = [
    { label: 'Åben', url: 'https://open.example/feed' },
    { label: 'Lukket', url: 'https://closed.example/feed' },
    { label: 'Uændret', url: 'https://same.example/rss' },
    { label: 'Nede', url: 'https://down.example/rss' },
  ];
  const res = (status, body = '', headers = {}) => ({ ok: status < 300, status, text: async () => body, headers: new Headers(headers) });
  const calls = [];
  const fetchImpl = async (url, opt) => {
    calls.push(url);
    const u = new URL(url);
    if (u.pathname === '/robots.txt') return u.host === 'closed.example' ? res(200, 'User-agent: *\nDisallow: /') : res(404);
    if (u.host === 'open.example') return res(200, RSS.replace('Kæmpenavn', 'Store Band'), { etag: '"v2"' });
    if (u.host === 'same.example') return opt.headers['If-None-Match'] === '"s1"' ? res(304) : res(200, '');
    return res(503);
  };
  const old = { title: 'Gammelt rygte om Nordfest', url: 'https://same.example/old', date: '2026-12-01', source: 'Uændret', names: [] };
  const prev = { feeds: { Uændret: { etag: '"s1"' } }, festivals: { nord: [old] } };
  const log = [];
  const next = await updateFeeds({ feeds, festivals: [NORD, SYD], lineups, prev, today: '2026-12-20', fetchImpl, log: (m) => log.push(m) });
  assert.ok(!calls.includes('https://closed.example/feed'));
  assert.deepEqual(next.feeds.Åben, { etag: '"v2"', lastModified: undefined });
  assert.deepEqual(next.feeds.Uændret, { etag: '"s1"' });
  assert.deepEqual(next.festivals.nord.map((h) => [h.source, h.url, h.names]), [
    ['Åben', 'https://medie.example/a', ['Store Band']],
    ['Uændret', 'https://same.example/old', []],
  ]);
  assert.ok(log.some((m) => m.startsWith('Nede: HTTP 503')));
});

test('rygteord: dansk, engelsk og hollandsk; almindelige nyheder er ikke rygter', async () => {
  const { isRumour } = await import('../scripts/rumour-feeds.mjs');
  for (const t of ['Kære Roskilde Festival, book de her 18 navne til 2027', 'De her musikere kan erstatte hende',
    'Vores gæt på plakaten', 'Geruchten: grote namen', 'Line-up leak?', 'Rumours: big names']) assert.ok(isRumour(t), t);
  for (const t of ['Smukfest annoncerer 17 nye navne til 2027', 'Marilyn Manson er fjernet fra Copenhell']) assert.ok(!isRumour(t), t);
});
