// Rygtebørsen v3 (spec 011): headlines that mention a festival, from the official RSS feeds of music media
// (site.json → rumours.feeds). Only title, date, link and source are kept – never the article text (constitution
// VII, v1.2.0) – and the app shows them as quoted, unconfirmed rumours (constitution II). No AI.
// Once a day, robots.txt respected, conditional requests (ETag/Last-Modified). Headlines are kept for MAX_AGE_DAYS,
// since a feed only lists its newest items. Knows no festival by name (constitution I).
// Usage: node scripts/rumour-feeds.mjs [--today YYYY-MM-DD]
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadFestivals, readJson } from './lib.mjs';
import { readLineup } from './lineup.mjs';
import { normalize } from '../app/js/search.js';
import { BIG_NAME } from '../app/js/rumours.js';

export const UA = 'festival-platform-bot/0.3 (rumour headlines, once a day)';
export const MAX_AGE_DAYS = 180;
export const MAX_PER_FESTIVAL = 20;
const MIN_NAME = 4; // shorter names give false hits in headlines
export const OUT = join(ROOT, 'app', 'data', 'rumours', 'feeds.json');

const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export const decode = (s) => s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#'
  ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
  : ENT[e.toLowerCase()] ?? m));
const text = (s) => decode((s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const tag = (block, name) => block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i'))?.[1];

function isoDate(s) {
  const t = Date.parse(text(s));
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

// RSS 2.0 <item> and Atom <entry> → [{ title, url, date }]
export function parseFeed(xml) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  return blocks.map((b) => {
    const href = b.match(/<link\b[^>]*\bhref=["']([^"']+)["']/i)?.[1];
    const url = text(href ?? tag(b, 'link') ?? tag(b, 'guid') ?? '');
    const date = isoDate(tag(b, 'pubDate') ?? tag(b, 'published') ?? tag(b, 'updated') ?? tag(b, 'dc:date') ?? '');
    return { title: text(tag(b, 'title')), url, date };
  }).filter((i) => i.title && /^https:\/\//.test(i.url));
}

// Longest matching rule wins (Allow on a tie); the group for our bot name, else '*'.
export function robotsAllows(robots, path, bot = 'festival-platform-bot') {
  const groups = [];
  let cur = null;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const [k, ...rest] = line.split(':');
    const key = k?.trim().toLowerCase();
    const val = rest.join(':').trim();
    if (key === 'user-agent') {
      if (!cur || cur.rules.length) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(val.toLowerCase());
    } else if ((key === 'allow' || key === 'disallow') && cur) {
      cur.rules.push({ allow: key === 'allow', path: val });
    }
  }
  const group = groups.find((g) => g.agents.some((a) => a !== '*' && bot.toLowerCase().includes(a)))
    ?? groups.find((g) => g.agents.includes('*'));
  let best = null;
  for (const r of group?.rules ?? []) {
    if (!r.path || !path.startsWith(r.path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

// Only headlines that speculate (rumours, guesses, wish lists, leaks) – plain news about a festival is not a rumour.
// Danish, English and Dutch (Festileaks), matched on the normalized title.
export const RUMOUR_WORDS = /\b(rygte\w*|gaet\w*|gaette\w*|spekul\w*|bud pa|onske\w*|book de her|kunne|kan erstatte|erstatte|laek\w*|leak\w*|rumou?r\w*|gerucht\w*|voorspel\w*|predict\w*|speculat\w*)\b/;
export const isRumour = (title) => RUMOUR_WORDS.test(normalize(title)) || /\?\s*$/.test(title);

const padded = (s) => ` ${normalize(s)} `;
const mentions = (title, term) => term.length > 1 && padded(title).includes(` ${term} `);

// The festival's own words for itself: its name and short name, normalized.
export const festivalTerms = (f) => [...new Set([f.name, f.shortName].filter(Boolean).map(normalize))];

// Big names (spec 011 rev. 1) from all the app's line-ups that a headline can mention.
export function bigNames(lineups) {
  const out = new Map();
  for (const l of lineups) for (const a of l?.artists ?? []) {
    const key = normalize(a.name);
    if (a.wikipedias >= BIG_NAME && key.replace(/ /g, '').length >= MIN_NAME) out.set(key, a.name);
  }
  return out;
}

// Headlines per festival: those whose title names the festival, with the big names they mention.
export function matchHeadlines(items, festivals, names) {
  const out = {};
  for (const f of festivals) {
    const terms = festivalTerms(f);
    const hits = items.filter((i) => isRumour(i.title) && terms.some((t) => mentions(i.title, t)));
    if (hits.length) out[f.id] = hits.map((i) => ({ ...i, names: [...names].filter(([k]) => mentions(i.title, k)).map(([, n]) => n) }));
  }
  return out;
}

// Old and new headlines together: by url, newest first, none older than MAX_AGE_DAYS, at most MAX_PER_FESTIVAL.
export function mergeHeadlines(prev = {}, fresh = {}, today) {
  const cutoff = Date.parse(today) - MAX_AGE_DAYS * 864e5;
  const out = {};
  for (const id of new Set([...Object.keys(prev), ...Object.keys(fresh)])) {
    const byUrl = new Map();
    for (const h of [...(prev[id] ?? []), ...(fresh[id] ?? [])]) byUrl.set(h.url, { ...byUrl.get(h.url), ...h });
    const list = [...byUrl.values()]
      .filter((h) => Date.parse(h.date ?? today) >= cutoff)
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.title.localeCompare(b.title))
      .slice(0, MAX_PER_FESTIVAL);
    if (list.length) out[id] = list;
  }
  return out;
}

async function fetchFeed(feed, meta, fetchImpl) {
  const u = new URL(feed.url);
  const robots = await fetchImpl(`${u.origin}/robots.txt`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
  if (robots.ok && !robotsAllows(await robots.text(), u.pathname + u.search)) return { skipped: 'robots.txt' };
  const headers = { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' };
  if (meta?.etag) headers['If-None-Match'] = meta.etag;
  if (meta?.lastModified) headers['If-Modified-Since'] = meta.lastModified;
  const res = await fetchImpl(feed.url, { headers, signal: AbortSignal.timeout(30000) });
  if (res.status === 304) return { unchanged: true };
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { items: parseFeed(await res.text()), etag: res.headers.get('etag') ?? undefined, lastModified: res.headers.get('last-modified') ?? undefined };
}

// → the new file content; one feed failing leaves its old headlines and the other feeds untouched.
export async function updateFeeds({ feeds, festivals, lineups, prev = {}, today, fetchImpl = fetch, log = () => {} }) {
  const names = bigNames(lineups);
  const meta = { ...(prev.feeds ?? {}) };
  let fresh = {};
  for (const feed of feeds) {
    try {
      const r = await fetchFeed(feed, meta[feed.label], fetchImpl);
      if (r.skipped) {
        log(`${feed.label}: springes over (${r.skipped})`);
        continue;
      }
      if (r.unchanged) {
        log(`${feed.label}: uændret`);
        continue;
      }
      meta[feed.label] = { etag: r.etag, lastModified: r.lastModified };
      const found = matchHeadlines(r.items.map((i) => ({ ...i, date: i.date ?? today, source: feed.label })), festivals, names);
      fresh = mergeHeadlines(fresh, found, today);
      log(`${feed.label}: ${r.items.length} overskrifter, ${Object.values(found).flat().length} om festivalerne`);
    } catch (err) {
      log(`${feed.label}: ${err.message} – beholder de gamle overskrifter`);
    }
  }
  // Old headlines pass the same test again, so a stricter filter also cleans what is already saved.
  const kept = Object.fromEntries(Object.entries(prev.festivals ?? {}).map(([id, l]) => [id, l.filter((h) => isRumour(h.title))]));
  return { checked: today, feeds: meta, festivals: mergeHeadlines(kept, fresh, today) };
}

async function main(args) {
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const feeds = readJson(join(ROOT, 'site.json')).rumours?.feeds ?? [];
  const festivals = loadFestivals();
  const lineups = festivals.map((f) => readLineup(f)).filter(Boolean);
  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
  const next = await updateFeeds({ feeds, festivals, lineups, prev, today, log: (m) => console.log(m) });
  const strip = ({ checked, ...rest }) => JSON.stringify(rest);
  if (strip(next) === strip(prev)) {
    console.log('Ingen nye overskrifter');
    return;
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(next, null, 2) + '\n');
  for (const [id, list] of Object.entries(next.festivals)) console.log(`${id}: ${list.length} overskrifter`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
