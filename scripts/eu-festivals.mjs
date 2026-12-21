// Rygtebørsen (spec 011 v4): big names on other European festivals near our festivals' dates, from MusicBrainz
// (open data, CC0, no key – at most one request a second). Wikidata (one batched SPARQL query per 150 artists) gives
// how widely known each artist is (Wikipedia language editions) and their genres. Only big names are kept.
// MusicBrainz lists performers on a festival's day or stage events; those are grouped under the festival's name.
// Caches (cache/musicbrainz.json) keep the weekly run short. Knows no festival by name (constitution I).
// Usage: node scripts/eu-festivals.mjs [--today YYYY-MM-DD] [--force]
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadFestivals, readJson } from './lib.mjs';
import { festivalTerms } from './rumour-feeds.mjs';
import { normalize } from '../app/js/search.js';
import { BIG_NAME } from '../app/js/rumours.js';

export const UA = 'festival-platform-bot/0.3 (festival rumours, weekly; https://github.com/Jaisper/Festival)';
export const OUT = join(ROOT, 'app', 'data', 'rumours', 'europe.json');
export const CACHE = join(ROOT, 'cache', 'musicbrainz.json');
const MB = 'https://musicbrainz.org/ws/2';
const DAY = 864e5;
const EVENT_DAYS = 7; // an event's performers are looked up again after a week
const REACH_DAYS = 30;
const EVERY_DAYS = 6; // the daily workflow runs this once a week
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The festival a day/stage event belongs to: »Graspop Metal Meeting 2027, Friday: North Stage« → »Graspop Metal Meeting 2027«
export const parentName = (name) => name.replace(/\s*[,:–-]\s*(day|dag|tag|jour|friday|saturday|sunday|thursday|wednesday|monday|tuesday|fredag|lørdag|søndag|torsdag|onsdag|freitag|samstag|sonntag|donnerstag|mittwoch|vendredi|samedi|dimanche|jeudi|vrijdag|zaterdag|zondag|donderdag)\b.*$/i, '').replace(/:\s.*$/, '').trim();

export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// The period to search: from `around` days before the first of our editions to `around` days after the last.
export function searchWindow(festivals, around, today) {
  const starts = festivals.map((f) => Date.parse(f.edition.start));
  const ends = festivals.map((f) => Date.parse(f.edition.end));
  const from = Math.max(Math.min(...starts) - around * DAY, Date.parse(today));
  return { from: iso(from), to: iso(Math.max(...ends) + around * DAY) };
}

async function getJson(url, { fetchImpl, init = {}, tries = 5, wait = sleep }) {
  for (let i = 0; ; i++) {
    const res = await fetchImpl(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(30000) });
    if ((res.status === 503 || res.status === 429) && i < tries - 1) {
      await wait(5000 * (i + 1)); // MusicBrainz/Wikidata ask us to slow down
      continue;
    }
    if (!res.ok) throw new Error(`${new URL(url).hostname}: HTTP ${res.status}`);
    return res.json();
  }
}

// Festival events in the window (all pages).
export async function searchFestivals({ from, to }, { fetchImpl, pause, wait }) {
  const out = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const q = encodeURIComponent(`type:Festival AND begin:[${from} TO ${to}]`);
    const j = await getJson(`${MB}/event?query=${q}&limit=100&offset=${offset}&fmt=json`, { fetchImpl, wait });
    out.push(...(j.events ?? []));
    await pause();
    if (out.length >= (j.count ?? 0) || !(j.events ?? []).length) break;
  }
  return out;
}

const placeOf = (e) => (e.relations ?? []).find((r) => r.place)?.place?.id ?? null;
const artistsOf = (j) => (j.relations ?? []).filter((r) => r['target-type'] === 'artist' && r.artist).map((r) => ({ id: r.artist.id, name: r.artist.name }));

// Wikipedia language editions and genres per MusicBrainz artist id (Wikidata P434), in batches.
export function reachQuery(ids) {
  return `SELECT ?mbid (COUNT(DISTINCT ?wiki) AS ?n) (GROUP_CONCAT(DISTINCT ?g; separator="|") AS ?genres) WHERE {
  VALUES ?mbid { ${ids.map((i) => `"${i}"`).join(' ')} }
  ?item wdt:P434 ?mbid .
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf ?wiki . ?wiki wikibase:wikiGroup "wikipedia" . }
  OPTIONAL { ?item wdt:P136 ?genre . ?genre rdfs:label ?g . FILTER(LANG(?g) = "en") }
} GROUP BY ?mbid`;
}

async function fetchReach(ids, { fetchImpl, wait }) {
  const out = {};
  for (let i = 0; i < ids.length; i += 150) {
    const batch = ids.slice(i, i + 150);
    const j = await getJson('https://query.wikidata.org/sparql', {
      fetchImpl, wait,
      init: { method: 'POST', headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query: reachQuery(batch) }) },
    });
    for (const id of batch) out[id] = { n: 0, genres: [] }; // not on Wikidata = not big
    for (const b of j.results?.bindings ?? []) {
      out[b.mbid.value] = { n: Number(b.n.value), genres: (b.genres?.value ?? '').split('|').filter(Boolean).map((g) => g.toLowerCase()).slice(0, 4) };
    }
  }
  return out;
}

// → { result, cache }. result: { checked, source, artists: [{ name, mbid, wikipedias, genres, shows: [{ festival, date, city, url }] }] }
export async function collect({ festivals, settings, today, cache = {}, fetchImpl = fetch, pause = () => sleep(1100), wait = sleep, log = () => {} }) {
  const events = cache.events ?? {};
  const places = cache.places ?? {};
  const reach = cache.reach ?? {};
  const window = searchWindow(festivals, settings.daysAround, today);
  const found = await searchFestivals(window, { fetchImpl, pause, wait });
  const ours = festivals.flatMap(festivalTerms);
  const isOurs = (name) => ours.some((t) => ` ${normalize(name)} `.includes(` ${t} `));
  const list = found.filter((e) => e['life-span']?.begin && !isOurs(e.name));
  log(`MusicBrainz: ${found.length} festivalbegivenheder ${window.from}–${window.to}, ${list.length} andre end vores`);

  // Place per festival: the event's own, else one from another event of the same festival.
  const placeByParent = new Map();
  for (const e of list) if (placeOf(e)) placeByParent.set(parentName(e.name), placeOf(e));
  for (const id of new Set(placeByParent.values())) {
    if (places[id]) continue;
    const p = await getJson(`${MB}/place/${id}?fmt=json`, { fetchImpl, wait });
    places[id] = { lat: Number(p.coordinates?.latitude), lon: Number(p.coordinates?.longitude), city: p.area?.name ?? p.name };
    await pause();
  }
  const near = list.filter((e) => {
    const p = places[placeOf(e) ?? placeByParent.get(parentName(e.name))];
    return p && Number.isFinite(p.lat) && distanceKm(settings.center, p) <= settings.km;
  });
  log(`${near.length} inden for ${settings.km} km`);

  for (const e of near) {
    if (events[e.id] && days(events[e.id].checked, today) < EVENT_DAYS) continue;
    const j = await getJson(`${MB}/event/${e.id}?inc=artist-rels&fmt=json`, { fetchImpl, wait });
    events[e.id] = { checked: today, artists: artistsOf(j) };
    await pause();
  }

  const ids = [...new Set(near.flatMap((e) => events[e.id]?.artists ?? []).map((a) => a.id))];
  const stale = ids.filter((id) => !reach[id] || days(reach[id].checked, today) >= REACH_DAYS);
  const fresh = stale.length ? await fetchReach(stale, { fetchImpl, wait }) : {};
  for (const [id, r] of Object.entries(fresh)) reach[id] = { ...r, checked: today };

  const byArtist = new Map();
  for (const e of near) {
    const parent = parentName(e.name);
    const place = places[placeOf(e) ?? placeByParent.get(parent)];
    for (const a of events[e.id]?.artists ?? []) {
      const r = reach[a.id];
      if (!(r?.n >= BIG_NAME)) continue;
      const x = byArtist.get(a.id) ?? { name: a.name, mbid: a.id, wikipedias: r.n, genres: r.genres, shows: [] };
      const show = { festival: parent, date: e['life-span'].begin, city: place.city, url: `https://musicbrainz.org/event/${e.id}` };
      if (!x.shows.some((s) => s.festival === show.festival && s.date === show.date)) x.shows.push(show);
      byArtist.set(a.id, x);
    }
  }
  const artists = [...byArtist.values()]
    .map((a) => ({ ...a, shows: a.shows.sort((x, y) => x.date.localeCompare(y.date)) }))
    .sort((x, y) => y.wikipedias - x.wikipedias || x.name.localeCompare(y.name));
  log(`${artists.length} store navne (≥ ${BIG_NAME} Wikipedia-sprog)`);
  // Only what the current events need stays in the cache.
  const keep = new Set(near.map((e) => e.id));
  return {
    result: { checked: today, source: 'MusicBrainz', window, artists },
    cache: { events: Object.fromEntries(Object.entries(events).filter(([id]) => keep.has(id))), places, reach },
  };
}

async function main(args) {
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const settings = readJson(join(ROOT, 'site.json')).rumours?.europe;
  if (!settings) return console.log('site.json: rumours.europe mangler – springer over');
  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  if (prev && days(prev.checked, today) < EVERY_DAYS && !args.includes('--force')) return console.log(`Tjekket ${prev.checked} – næste gang om en uge`);
  const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
  const festivals = loadFestivals();
  const { result, cache: next } = await collect({ festivals, settings, today, cache, log: (m) => console.log(m) });
  for (const [file, data] of [[OUT, result], [CACHE, next]]) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
