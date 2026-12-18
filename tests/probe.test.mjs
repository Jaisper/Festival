import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, robotsFor, BOT } from '../scripts/probe.mjs';

test('probe: ærligt bot-navn; viser hvem der svarede og ord, der tyder på robotblokering', () => {
  assert.match(BOT, /^festival-platform-bot\//);
  const s = summarize(403, new Map([['server', 'cloudflare'], ['cf-ray', 'abc'], ['set-cookie', 'x']]), '<title>Just a moment...</title> captcha');
  assert.deepEqual(s.head, ['server: cloudflare', 'cf-ray: abc']);
  assert.equal(s.title, 'Just a moment...');
  assert.deepEqual(s.hints, ['captcha', 'just a moment']);
});

test('probe: robots.txt – regler for alle og for vores bot', () => {
  const txt = 'User-agent: Googlebot\nDisallow: /g\n\nUser-agent: *\nDisallow: /admin # nej\nAllow: /program\nCrawl-delay: 5\n';
  assert.deepEqual(robotsFor(txt), ['Disallow: /admin', 'Allow: /program', 'Crawl-delay: 5']);
});

test('probe: links grupperet efter mønster, kun samme site, flest først', async () => {
  const { linkPatterns } = await import('../scripts/probe.mjs');
  const html = '<a href="/program/musik/a-band">A Band</a><a href="/program/musik/b">B</a><a href="/program/musik/b">B igen</a>'
    + '<a href="/info/faq">FAQ</a><a href="https://other.test/x/y">ude</a><a href="/">forside</a>';
  assert.deepEqual(linkPatterns(html, 'https://fest.test/program'), [
    { pattern: '/program/musik/…', count: 2, examples: [{ href: '/program/musik/a-band', text: 'A Band' }, { href: '/program/musik/b', text: 'B' }] },
    { pattern: '/info/…', count: 1, examples: [{ href: '/info/faq', text: 'FAQ' }] },
  ]);
});

test('probe: data i siden – store scripts, hyppige nøgler og eksempler på navne', async () => {
  const { embeddedData } = await import('../scripts/probe.mjs');
  const blob = JSON.stringify({ items: Array.from({ length: 200 }, (_, i) => ({ name: `Band ${i}`, slug: `band-${i}`, stage: 'Bøgescenerne' })) });
  const d = embeddedData(`<script id="__DATA__" type="application/json">${blob}</script><script>small()</script>`);
  assert.deepEqual(d.scripts.map((s) => s.id), ['__DATA__']);
  assert.ok(d.topKeys.includes('name:200'));
  assert.deepEqual(d.samples.stage, { distinct: 1, examples: ['Bøgescenerne'] });
  assert.equal(d.samples.name.distinct, 200);
});

test('objectAround finds the smallest object holding the needle', async () => {
  const { objectAround } = await import('../scripts/probe.mjs');
  const text = '{"items":[{"id":"1","slug":"a","stage":{"name":"X"}},{"id":"2","slug":"b"}]}';
  assert.equal(objectAround(text, '"slug":"b"'), '{"id":"2","slug":"b"}');
  assert.equal(objectAround(text, '"slug":"a"'), '{"id":"1","slug":"a","stage":{"name":"X"}}');
  assert.equal(objectAround(text, '"slug":"z"'), null);
});
