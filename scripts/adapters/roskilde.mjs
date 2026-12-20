// Official Roskilde Festival programme adapter.
// Reads the public programme and timetable pages. It deliberately accepts only explicit
// event metadata (JSON-LD / embedded CMS JSON) for schedule fields; it never infers a stage
// or start time from prose. If the site changes or blocks requests, the run fails closed.
import { slugify } from '../convert_cached_lineup.mjs';

const DEFAULT_PROGRAM = 'https://www.roskilde-festival.dk/program';
const DEFAULT_TIMETABLE = 'https://www.roskilde-festival.dk/program/tidsplan';
const HEADERS = {
  'user-agent': 'FestivalProgrammeSync/1.0 (+https://github.com/Jaisper/Festival)',
  accept: 'text/html,application/xhtml+xml,application/ld+json,application/json;q=0.9,*/*;q=0.8',
  'accept-language': 'da-DK,da;q=0.9,en;q=0.8',
};

function decodeHtml(value = '') {
  return String(value).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}
function plain(value = '') {
  return decodeHtml(String(value).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}
function parseJsonBlocks(html) {
  const values = [];
  const re = /<script\b[^>]*type=["']application\/(?:ld\+json|json)["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    try { values.push(JSON.parse(m[1].trim())); } catch { /* malformed block: ignore */ }
  }
  for (const pattern of [
    /<script\b[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
    /<script\b[^>]*id=["']__NUXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
  ]) {
    const m = pattern.exec(html);
    if (m) { try { values.push(JSON.parse(m[1].trim())); } catch { /* ignore */ } }
  }
  return values;
}
function walk(value, visit, seen = new Set()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value); visit(value);
  for (const child of Object.values(value)) {
    if (Array.isArray(child)) child.forEach((v) => walk(v, visit, seen));
    else walk(child, visit, seen);
  }
}
function isoTime(value) {
  if (!value) return null;
  const s = String(value);
  const match = /T(\d{2}:\d{2})/.exec(s);
  if (match) return match[1];
  return /^\d{1,2}:\d{2}$/.test(s) ? s.padStart(5, '0') : null;
}
function datePart(value) {
  if (!value) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(value));
  return m?.[1] ?? null;
}
function eventRecord(obj) {
  const type = Array.isArray(obj['@type']) ? obj['@type'].join(' ') : String(obj['@type'] ?? obj.type ?? '');
  const performer = obj.performer ?? obj.artist ?? obj.act;
  const title = plain(typeof performer === 'string' ? performer : performer?.name ?? obj.name ?? obj.title ?? '');
  const startRaw = obj.startDate ?? obj.start ?? obj.startsAt ?? obj.startTime;
  const location = obj.location;
  const stage = plain(typeof location === 'string' ? location : location?.name ?? obj.stage?.name ?? obj.stage ?? obj.venue?.name ?? '');
  const day = datePart(startRaw) ?? datePart(obj.date);
  const start = isoTime(startRaw);
  const end = isoTime(obj.endDate ?? obj.end ?? obj.endsAt ?? obj.endTime);
  if (!title || !start || !day) return null;
  // Only accept records that look like scheduled events or have an explicit stage.
  if (!/event|performance|music/i.test(type) && !stage) return null;
  return { name: title, day, start, ...(end ? { end } : {}), ...(stage ? { stage } : {}) };
}
function collectEvents(blocks) {
  const out = new Map();
  for (const block of blocks) walk(block, (obj) => {
    const event = eventRecord(obj);
    if (event) out.set([slugify(event.name), event.day, event.start, event.stage].join('|'), event);
  });
  return [...out.values()];
}
function collectArtists(html, baseUrl) {
  const found = new Map();
  const re = /<a\b([^>]*href=["']([^"']*\/program\/musik\/([^"'/?#]+)[^"']*)["'][^>]*)>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(re)) {
    const slug = decodeURIComponent(m[3]);
    const name = plain(m[4]);
    if (!name || !slug || /^(program|musik)$/i.test(slug)) continue;
    const key = slugify(name);
    if (!key) continue;
    found.set(key, { slug: key, name, url: new URL(m[2].replace(/&amp;/g, '&'), baseUrl).href });
  }
  // Structured artist records are useful when the page is rendered without ordinary anchors.
  for (const block of parseJsonBlocks(html)) walk(block, (obj) => {
    const url = typeof obj.url === 'string' ? obj.url : obj.href;
    const name = plain(obj.name ?? obj.title ?? '');
    if (!name || typeof url !== 'string' || !/\/program\/musik\//.test(url)) return;
    const key = slugify(name);
    if (key) found.set(key, { slug: key, name, url: new URL(url, baseUrl).href });
  });
  return [...found.values()];
}
async function getPage(url, fetchImpl) {
  const response = await fetchImpl(url, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(`Roskilde-programmet svarede HTTP ${response.status}: ${url}`);
  const html = await response.text();
  if (!html || html.length < 500) throw new Error(`Roskilde-programmet returnerede en tom/ufuldstændig side: ${url}`);
  if (/cloudflare|verify you are human|access denied/i.test(html.slice(0, 12000))) {
    throw new Error(`Roskildes hjemmeside blokerede programhentningen (bot-beskyttelse): ${url}`);
  }
  return html;
}

export async function fetchLineup(source, { festival, fetchImpl = fetch, log = console.log } = {}) {
  const programUrl = source.url || festival.programUrl || DEFAULT_PROGRAM;
  const timetableUrl = source.timetableUrl || DEFAULT_TIMETABLE;
  const programHtml = await getPage(programUrl, fetchImpl);
  const artists = collectArtists(programHtml, programUrl);
  if (!artists.length) throw new Error('Kunne ikke finde kunstnerlinks på Roskildes officielle programsiden; ingen data blev ændret.');

  let events = [];
  let timetableAvailable = false;
  try {
    const timetableHtml = await getPage(timetableUrl, fetchImpl);
    events = collectEvents(parseJsonBlocks(timetableHtml));
    timetableAvailable = true;
  } catch (error) {
    log(`Roskilde: tidsplanen kunne ikke læses endnu: ${error.message}`);
  }

  const byName = new Map(artists.map((a) => [a.slug, a]));
  let matched = 0;
  for (const event of events) {
    const artist = byName.get(slugify(event.name));
    if (!artist) continue;
    // Multiple performances of the same artist are not expected; retain one explicit schedule record.
    Object.assign(artist, { day: event.day, start: event.start, ...(event.end ? { end: event.end } : {}), ...(event.stage ? { stage: event.stage } : {}) });
    matched++;
  }
  log(`Roskilde RF${String(festival.edition.year).slice(-2)}: ${artists.length} kunstnere fra officiel programside; ${matched} tidsplan-match fra ${timetableAvailable ? 'officiel tidsplan' : 'ingen tidsplan'}.`);
  return artists;
}

export const _test = { collectArtists, collectEvents, eventRecord, isoTime, datePart, plain };
