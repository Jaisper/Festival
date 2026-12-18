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
