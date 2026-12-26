// Band network (spec 022, v4, FR-029/FR-030): one canonical profile per MusicBrainz id, shared by all festivals and
// years (data/artist-profiles.json): name, aliases, country, type, external ids and genres per source with dates.
// Wikidata is read through the verified MBID (P434) – never a name search – in batched SPARQL queries.
// Wikipedia-based lineup texts are checked: is the article's Wikidata item the same as the identity's?
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT } from './lib.mjs';

export const PROFILES = join(ROOT, 'data', 'artist-profiles.json');
const UA = 'festival-platform/0.1 (static festival app; band network)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One polite request: 429/503 → wait (Retry-After up to 2 min, else 10 s, 20 s, …) and try again, at most 5 times.
async function polite(fetchImpl, url, opts, wait) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(url, opts());
    if ((res.status === 429 || res.status === 503) && attempt < 5) {
      const after = Number(res.headers?.get?.('retry-after'));
      await wait(Number.isFinite(after) && after > 0 ? Math.min(after, 120) * 1000 : 10000 * (attempt + 1));
      continue;
    }
    return res;
  }
}

export function loadProfiles(path = PROFILES) {
  try { return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}; } catch { return {}; }
}
export function saveProfiles(profiles, path = PROFILES) {
  mkdirSync(dirname(path), { recursive: true });
  const sorted = Object.fromEntries(Object.keys(profiles).sort().map((k) => [k, profiles[k]]));
  writeFileSync(path, `${JSON.stringify(sorted, null, 1)}\n`);
}

// A MusicBrainz artist lookup (inc=aliases+genres+tags+url-rels) → the MusicBrainz part of a profile.
const URL_IDS = [
  ['wikidata', /wikidata\.org\/wiki\/(Q\d+)/], ['discogs', /discogs\.com\/artist\/(\d+)/],
  ['spotify', /open\.spotify\.com\/artist\/([A-Za-z0-9]+)/], ['bandcamp', /^https?:\/\/([a-z0-9-]+)\.bandcamp\.com/],
];
export function fromMusicBrainz(json) {
  const ids = {};
  for (const r of json.relations ?? []) {
    const u = r.url?.resource ?? '';
    for (const [k, re] of URL_IDS) { const m = u.match(re); if (m && !ids[k]) ids[k] = decodeURIComponent(m[1]); }
  }
  const byCount = (l) => (l ?? []).filter((g) => g.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 10)
    .map((g) => ({ name: g.name.toLowerCase(), count: g.count }));
  return {
    mbid: json.id, name: json.name, 'sort-name': json['sort-name'], disambiguation: json.disambiguation || undefined, type: json.type || undefined,
    country: json.country || json.area?.['iso-3166-1-codes']?.[0] || undefined, area: json.area?.name, begin: json['life-span']?.begin,
    aliases: (json.aliases ?? []).map((a) => ({ name: a.name })), genres: byCount(json.genres), tags: byCount(json.tags), ids,
  };
}

// → Map mbid → { qid, genres: [english labels], countries: [ISO], discogs, spotify }. Throws on failure.
export async function wikidataByMbid(mbids, { fetchImpl = fetch, wait = sleep } = {}) {
  const out = new Map();
  for (let i = 0; i < mbids.length; i += 60) {
    const values = mbids.slice(i, i + 60).map((m) => `"${m}"`).join(' ');
    const q = `SELECT ?mbid ?item ?genreLabel ?cc ?discogs ?spotify WHERE {
      VALUES ?mbid { ${values} } ?item wdt:P434 ?mbid .
      OPTIONAL { ?item wdt:P136 ?genre . ?genre rdfs:label ?genreLabel FILTER(LANG(?genreLabel) = "en") }
      OPTIONAL { ?item wdt:P495|wdt:P27 ?c . ?c wdt:P297 ?cc }
      OPTIONAL { ?item wdt:P1953 ?discogs } OPTIONAL { ?item wdt:P1902 ?spotify } }`;
    const res = await polite(fetchImpl, 'https://query.wikidata.org/sparql', () => ({
      method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ query: q }).toString(), signal: AbortSignal.timeout(60000),
    }), wait);
    if (!res.ok) throw new Error(`query.wikidata.org: HTTP ${res.status}`);
    for (const b of (await res.json()).results.bindings) {
      const m = b.mbid.value;
      const e = out.get(m) ?? { qid: b.item.value.split('/').pop(), genres: [], countries: [] };
      const add = (list, v) => { if (v && !list.includes(v)) list.push(v); };
      add(e.genres, b.genreLabel?.value?.toLowerCase());
      add(e.countries, b.cc?.value);
      for (const k of ['discogs', 'spotify']) if (b[k]?.value && !e[k]) e[k] = b[k].value;
      out.set(m, e);
    }
    await wait(1500);
  }
  return out;
}

// Wikipedia article URLs → Map url → { qid, mbids: [P434] } (the article's Wikidata item and the MusicBrainz ids it
// names), in batches of 50 titles per wiki. Throws on failure.
export async function wikidataForArticles(urls, { fetchImpl = fetch, wait = sleep } = {}) {
  const bySite = new Map();
  for (const u of urls) {
    const m = String(u).match(/^https?:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/(.+)$/);
    if (!m) continue;
    const site = `${m[1].replace(/-/g, '_')}wiki`;
    (bySite.get(site) ?? bySite.set(site, []).get(site)).push([u, decodeURIComponent(m[2]).replace(/_/g, ' ')]);
  }
  const out = new Map();
  for (const [site, list] of bySite) {
    for (let i = 0; i < list.length; i += 50) {
      const part = list.slice(i, i + 50);
      const url = new URL('https://www.wikidata.org/w/api.php');
      url.search = new URLSearchParams({ action: 'wbgetentities', sites: site, titles: part.map(([, t]) => t).join('|'), props: 'sitelinks|claims', sitefilter: site, format: 'json' });
      const res = await polite(fetchImpl, url.href, () => ({ headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }), wait);
      if (!res.ok) throw new Error(`www.wikidata.org: HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(`www.wikidata.org: ${json.error.code}`);
      const ents = Object.values(json.entities ?? {}).filter((e) => e.id && e.sitelinks?.[site]);
      for (const [u, t] of part) {
        const hit = ents.find((e) => e.sitelinks[site].title === t);
        if (hit) out.set(u, { qid: hit.id, mbids: (hit.claims?.P434 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter(Boolean) });
      }
      await wait(2000);
    }
  }
  return out;
}

// Is a lineup text from Wikipedia about this identity? → 'same' | 'other' | 'unknown'. Same Wikidata item, or the
// article's item names this MBID → same; the article's item names other MusicBrainz ids (the painter P.S. Krøyer for
// the musician Krøyer) or is another item than the identity's own → other.
export function textMatches(artist, mbid, ownQid, articleItems) {
  if (!artist?.descriptionUrl || !/wikipedia\.org/.test(artist.descriptionUrl)) return 'unknown';
  const it = articleItems.get(artist.descriptionUrl);
  if (!it) return 'unknown';
  if ((ownQid && it.qid === ownQid) || (mbid && it.mbids.includes(mbid))) return 'same';
  if (ownQid || it.mbids.length) return 'other';
  return 'unknown';
}
