// Diagnose why a source refuses us (fx HTTP 403) – run from GitHub Actions, where the real fetch runs.
// Asks honestly (our own bot name, never a browser disguise), with and without ordinary request headers, and prints
// status, the response headers that tell who answered (server, CDN, bot protection), the page title and robots.txt.
// Usage: node scripts/probe.mjs <url> [<url> ...]
import { pathToFileURL } from 'node:url';

export const BOT = 'festival-platform-bot/0.3 (weekly lineup check)';
const VARIANTS = {
  'som nu': { 'User-Agent': BOT, Accept: 'text/html' },
  'med almindelige headers': {
    'User-Agent': BOT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'da-DK,da;q=0.9,en;q=0.8',
    'Accept-Encoding': 'gzip, deflate, br',
  },
};
const TELLING = /^(server|via|x-cache|cf-ray|cf-mitigated|x-amz-cf-id|x-served-by|x-vercel-id|x-akamai|akamai|x-sucuri|x-iinfo|x-datadome|retry-after|content-type|location)/i;

export function summarize(status, headers, body) {
  const head = [...headers].filter(([k]) => TELLING.test(k)).map(([k, v]) => `${k}: ${String(v).slice(0, 80)}`);
  const title = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 100) ?? '';
  const hints = ['captcha', 'cloudflare', 'just a moment', 'access denied', 'forbidden', 'bot', 'datadome', 'akamai', 'incapsula']
    .filter((w) => body.toLowerCase().includes(w));
  return { status, head, title, hints, bytes: body.length };
}

export function robotsFor(text, agent = 'festival-platform-bot') {
  // Groups that apply to us or to everyone, with their rules (as written – we only report, never decide here).
  const lines = text.split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
  const out = [];
  let applies = false;
  let inAgents = false;
  for (const l of lines) {
    const [k, ...rest] = l.split(':');
    const v = rest.join(':').trim();
    if (/^user-agent$/i.test(k)) {
      if (!inAgents) applies = false;
      inAgents = true;
      if (v === '*' || agent.toLowerCase().includes(v.toLowerCase())) applies = true;
    } else {
      inAgents = false;
      if (applies && /^(allow|disallow|crawl-delay)$/i.test(k)) out.push(`${k}: ${v}`);
    }
  }
  return out;
}

async function main(urls) {
  for (const url of urls) {
    console.log(`\n=== ${url}`);
    for (const [name, headers] of Object.entries(VARIANTS)) {
      try {
        const res = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(20000) });
        const s = summarize(res.status, res.headers, await res.text());
        console.log(`--- ${name}: HTTP ${s.status} · ${s.bytes} bytes · titel: ${s.title || '(ingen)'}${s.hints.length ? ` · ord: ${s.hints.join(', ')}` : ''}`);
        for (const h of s.head) console.log(`    ${h}`);
      } catch (err) {
        console.log(`--- ${name}: fejl: ${err.message}`);
      }
    }
    const robots = new URL('/robots.txt', url).href;
    try {
      const res = await fetch(robots, { headers: VARIANTS['som nu'], signal: AbortSignal.timeout(20000) });
      const text = await res.text();
      console.log(`--- robots.txt: HTTP ${res.status}`);
      for (const r of res.ok ? robotsFor(text) : []) console.log(`    ${r}`);
    } catch (err) {
      console.log(`--- robots.txt: fejl: ${err.message}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
