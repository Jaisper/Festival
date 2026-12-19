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

// Links on the page grouped by path pattern (first two path segments), so an adapter's artistPath can be chosen:
// [{ pattern, count, examples: [{ href, text }] }], most frequent first. Same-site links only.
export function linkPatterns(html, base) {
  const origin = new URL(base).origin;
  const groups = new Map();
  for (const [, attrs, inner] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    let u;
    try {
      u = new URL(href, base);
    } catch {
      continue;
    }
    if (u.origin !== origin) continue;
    const segs = u.pathname.split('/').filter(Boolean);
    if (!segs.length) continue;
    const pattern = segs.length === 1 ? '/…' : `/${segs[0]}/${segs.length > 2 ? `${segs[1]}/…` : '…'}`;
    const text = inner.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    const g = groups.get(pattern) ?? { pattern, count: 0, examples: [], seen: new Set() };
    if (!g.seen.has(u.pathname)) {
      g.seen.add(u.pathname);
      g.count++;
      if (g.examples.length < 4) g.examples.push({ href: u.pathname, text });
    }
    groups.set(pattern, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count).map(({ seen, ...g }) => g);
}

// Data inside the page (frameworks that build the page in the browser): each inline <script> with id/type and size,
// the most frequent JSON keys, and a few "name"/"title"-like values – enough to choose where an adapter reads.
export function embeddedData(html) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map(([, attrs, body]) => ({
    id: attrs.match(/\bid=["']([^"']+)/i)?.[1] ?? '',
    type: attrs.match(/\btype=["']([^"']+)/i)?.[1] ?? '',
    src: attrs.match(/\bsrc=["']([^"']+)/i)?.[1] ?? '',
    bytes: body.length,
  }));
  const big = scripts.filter((s) => s.bytes > 5000);
  const text = html.replace(/\\"/g, '"');
  const keys = new Map();
  for (const [, k] of text.matchAll(/"([A-Za-z_][\w-]{1,30})"\s*:/g)) keys.set(k, (keys.get(k) ?? 0) + 1);
  const topKeys = [...keys].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => `${k}:${n}`);
  const samples = {};
  for (const k of ['name', 'title', 'slug', 'artist', 'artistName', 'headline', 'url', 'href', 'stage', 'day', 'date', 'category', 'type']) {
    const vals = [...new Set([...text.matchAll(new RegExp(`"${k}"\\s*:\\s*"([^"]{1,80})"`, 'g'))].map((m) => m[1]))];
    if (vals.length) samples[k] = { distinct: vals.length, examples: vals.slice(0, 8) };
  }
  return { scripts: big, topKeys, samples, text };
}

// The smallest JSON object around the first occurrence of needle, so we can see how one entry is built.
export function objectAround(text, needle, max = 2500) {
  const at = text.indexOf(needle);
  if (at < 0) return null;
  let depth = 0;
  let start = -1;
  for (let i = at; i >= 0; i--) {
    if (text[i] === '}') depth++;
    else if (text[i] === '{') {
      if (depth === 0) { start = i; break; }
      depth--;
    }
  }
  if (start < 0) return null;
  depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) {
      const obj = text.slice(start, i + 1);
      return obj.length > max ? `${obj.slice(0, max)} …(${obj.length} tegn)` : obj;
    }
  }
  return null;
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

// Wikipedia through its API (no '&' on the command line): wiki:<lang>:<Title_with_underscores> prints the article's
// sections and wikitext; wikisearch:<lang>:<words_with_underscores> lists matching titles.
export function wikiUrl(arg) {
  const m = /^(wiki|wikisearch):([a-z]{2,3}):(.+)$/.exec(arg);
  if (!m) return null;
  const [, kind, lang, words] = m;
  const text = words.replace(/_/g, ' ');
  const params = kind === 'wiki'
    ? { action: 'parse', page: text, prop: 'sections|wikitext', redirects: '1', format: 'json', formatversion: '2' }
    : { action: 'query', list: 'search', srsearch: text, srlimit: '10', format: 'json', formatversion: '2' };
  return `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams(params)}`;
}

async function wiki(url) {
  console.log(`\n=== ${url}`);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': BOT, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    const data = await res.json();
    if (data.error) return console.log(`--- fejl: ${data.error.info}`);
    if (data.query) return console.log(data.query.search.map((r) => `    ${r.title}`).join('\n') || '    (intet)');
    console.log(`--- ${data.parse.title}: ${data.parse.sections.map((x) => `${'#'.repeat(x.level)} ${x.line}`).join(' | ')}`);
    console.log(data.parse.wikitext.slice(0, 30000));
  } catch (err) {
    console.log(`--- fejl: ${err.message}`);
  }
}

async function main(args) {
  const urls = [];
  for (const a of args) {
    if (wikiUrl(a)) await wiki(wikiUrl(a));
    else urls.push(a);
  }
  for (const url of urls) {
    console.log(`\n=== ${url}`);
    for (const [name, headers] of Object.entries(VARIANTS)) {
      try {
        const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(20000) });
        const body = await res.text();
        const s = summarize(res.status, res.headers, body);
        console.log(`--- ${name}: HTTP ${s.status} · ${s.bytes} bytes · titel: ${s.title || '(ingen)'}${s.hints.length ? ` · ord: ${s.hints.join(', ')}` : ''}`);
        for (const h of s.head) console.log(`    ${h}`);
        if (res.ok && name === 'som nu') {
          const scripts = (body.match(/<script\b/gi) ?? []).length;
          console.log(`    links pr. mønster (${scripts} <script>; få links + mange scripts = siden bygges i browseren):`);
          for (const g of linkPatterns(body, url).slice(0, 12)) {
            console.log(`    ${String(g.count).padStart(4)}  ${g.pattern}   fx ${g.examples.map((e) => `${e.href} »${e.text}«`).join(' · ')}`);
          }
          const data = embeddedData(body);
          console.log('    store inline-scripts:');
          for (const sc of data.scripts) console.log(`      id=${sc.id || '-'} type=${sc.type || '-'} ${sc.bytes} bytes`);
          console.log(`    hyppigste JSON-nøgler: ${data.topKeys.join(' ')}`);
          for (const [k, v] of Object.entries(data.samples)) console.log(`    "${k}" (${v.distinct} forskellige): ${v.examples.map((e) => `»${e}«`).join(' ')}`);
          const slug = data.samples.slug?.examples[1];
          if (slug) {
            const needle = `"slug":"${slug}"`;
            console.log(`    første objekt med ${needle}:`);
            console.log(`      ${objectAround(data.text, needle) ?? '(ikke fundet)'}`);
            const seen = data.text.split(needle).length - 1;
            console.log(`    ${needle} forekommer ${seen} gange`);
          }
        }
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
