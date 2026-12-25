// Band network (spec 022): how closely the festival's own artists are related by what people actually listen to.
// Source: ListenBrainz »similar artists« (open data from real listening sessions, key-less), found by the artist's
// MusicBrainz ID from a MusicBrainz name search: an exact name (or alias) match; when several artists share the name,
// the one whose MusicBrainz tags fit the festival's own genres, else none (constitution II).
// Two artists are linked when one is among the other's similar artists (direct), or when their lists of similar
// artists overlap (shared neighbours, cosine). Nothing is guessed: an artist with no ID or no data stays unlinked.
// Writes app/data/<id>/<year>/related.json for festivals with `bandMap: true`. Knows no festival by name (constitution I).
// Usage: node scripts/related.mjs [--only <id>]   (one request a second; MBIDs cached in cache/listenbrainz.json)
import { writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadFestivals, ROOT } from './lib.mjs';
import { readLineup, lineupPath } from './lineup.mjs';
import { normalize } from '../app/js/search.js';

export const ALGORITHM = 'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';
const UA = 'festival-platform/0.1 (static festival app; band network)';
const CACHE = join(ROOT, 'cache', 'listenbrainz.json');
const RECHECK_DAYS = 30;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);

async function getJson(url, fetchImpl = fetch) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if ((res.status === 429 || res.status === 503) && attempt < 3) { await sleep(5000 * (attempt + 1)); continue; }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${new URL(url).hostname}: HTTP ${res.status}`);
    return res.json();
  }
}

// → [{ mbid, score }] – the artist's similar artists, strongest first.
export async function similarArtists(mbid, fetchImpl) {
  const url = new URL('https://labs.api.listenbrainz.org/similar-artists/json');
  url.search = new URLSearchParams({ artist_mbids: mbid, algorithm: ALGORITHM });
  const rows = (await getJson(url.href, fetchImpl)) ?? [];
  return rows.filter((r) => r.artist_mbid && r.artist_mbid !== mbid).map((r) => ({ mbid: r.artist_mbid, score: r.score }));
}

// → { mbid } | { ambiguous: true } | null. words: genre words of the festival (»metal«, »punk«, …) to tell namesakes apart.
export async function findMbid(name, words, fetchImpl) {
  const url = new URL('https://musicbrainz.org/ws/2/artist/');
  url.search = new URLSearchParams({ query: `artist:"${name.replace(/"/g, '')}"`, limit: '15', fmt: 'json' });
  const found = (await getJson(url.href, fetchImpl))?.artists ?? [];
  const want = normalize(name);
  const same = found.filter((a) => a.score >= 85
    && [a.name, a['sort-name'], ...(a.aliases ?? []).map((x) => x.name)].some((n) => n && normalize(n) === want));
  if (same.length === 1) return { mbid: same[0].id };
  if (!same.length) return null;
  const fit = (a) => (a.tags ?? []).reduce((n, t) => n + (t.name.split(/[\s-]+/).some((w) => words.has(w)) ? t.count || 1 : 0), 0);
  const ranked = same.map((a) => [fit(a), a]).sort((x, y) => y[0] - x[0]);
  if (ranked[0][0] > 0 && ranked[0][0] > (ranked[1]?.[0] ?? 0)) return { mbid: ranked[0][1].id };
  return { ambiguous: true };
}

// → ['nu metal', 'alternative metal', …] – the artist's MusicBrainz genres (community votes), most voted first.
export async function mbGenres(mbid, fetchImpl) {
  const json = await getJson(`https://musicbrainz.org/ws/2/artist/${encodeURIComponent(mbid)}?inc=genres&fmt=json`, fetchImpl);
  return (json?.genres ?? []).filter((g) => g.count > 0).sort((a, b) => b.count - a.count).slice(0, 6).map((g) => g.name.toLowerCase());
}

// → Map mbid → number of ListenBrainz users who listened to the artist (how widely heard, for the bubble size).
export async function popularity(mbids, fetchImpl = fetch) {
  const out = new Map();
  for (let i = 0; i < mbids.length; i += 100) {
    const res = await fetchImpl('https://api.listenbrainz.org/1/popularity/artist', {
      method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ artist_mbids: mbids.slice(i, i + 100) }), signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`api.listenbrainz.org: HTTP ${res.status}`);
    for (const r of await res.json()) if (r.artist_mbid && Number.isFinite(r.total_user_count)) out.set(r.artist_mbid, r.total_user_count);
    await sleep(1000);
  }
  return out;
}

const norm = (v) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0));
function cosine(a, b) {
  let dot = 0;
  for (const [k, x] of a) if (b.has(k)) dot += x * b.get(k);
  return dot ? dot / (norm(a) * norm(b)) : 0;
}

// artists: [{ id, mbid, similar: [{mbid, score}] }] → links [[idA, idB, weight 0–1, direct]], strongest first.
// Direct: B is in A's list (or A in B's) – weight from the rank-normalised score. Shared: cosine of the two lists
// (a list counts the artist itself, so A↔B also share each other). Keeps links of at least MIN_WEIGHT.
export const MIN_WEIGHT = 0.08;
export function relate(artists) {
  const byMbid = new Map(artists.filter((a) => a.mbid).map((a) => [a.mbid, a.id]));
  const vec = new Map(artists.map((a) => {
    const top = a.similar?.[0]?.score || 1;
    const v = new Map((a.similar ?? []).map((s) => [s.mbid, s.score / top]));
    if (a.mbid) v.set(a.mbid, 1);
    return [a.id, v];
  }));
  const direct = new Map();
  for (const a of artists) {
    const top = a.similar?.[0]?.score || 1;
    for (const s of a.similar ?? []) {
      const b = byMbid.get(s.mbid);
      if (!b || b === a.id) continue;
      const key = [a.id, b].sort().join('\u0000');
      direct.set(key, Math.max(direct.get(key) ?? 0, s.score / top));
    }
  }
  const links = [];
  const list = artists.filter((a) => a.similar?.length);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const [x, y] = [list[i].id, list[j].id].sort();
      const d = direct.get(`${x}\u0000${y}`) ?? 0;
      const c = cosine(vec.get(x), vec.get(y));
      const w = Math.round(Math.min(1, Math.max(d, c)) * 1000) / 1000;
      if (w >= MIN_WEIGHT) links.push([x, y, w, d > 0]);
    }
  }
  // An artist only reachable from the other side (it has no list of its own) still gets its direct links.
  for (const [key, d] of direct) {
    const [x, y] = key.split('\u0000');
    if (!links.some((l) => l[0] === x && l[1] === y) && d >= MIN_WEIGHT) links.push([x, y, Math.round(d * 1000) / 1000, true]);
  }
  return links.sort((a, b) => b[2] - a[2]);
}

function readCache() {
  return existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : { mbids: {} };
}

export async function run({ only = null, fetchImpl = fetch, log = console.log } = {}) {
  const cache = readCache();
  const day = today();
  for (const festival of loadFestivals()) {
    if (festival.bandMap !== true || (only && festival.id !== only)) continue;
    const lineup = readLineup(festival);
    if (!lineup?.artists?.length) continue;
    const artists = [];
    const words = new Set(lineup.artists.flatMap((a) => (a.genres ?? []).flatMap((g) => g.split(/[\s-]+/)))
      .filter((w) => w.length > 3 && w !== 'music'));
    for (const a of lineup.artists) {
      let hit = cache.mbids[a.name];
      const stale = hit && !hit.mbid && (Date.parse(day) - Date.parse(hit.checked)) / 864e5 > RECHECK_DAYS;
      if (!hit || stale) {
        try {
          const m = await findMbid(a.name, words, fetchImpl);
          hit = { mbid: m?.mbid ?? null, checked: day, ...(m?.ambiguous ? { ambiguous: true } : {}) };
          cache.mbids[a.name] = hit;
        } catch (err) { log(`  ${a.name}: ${err.message}`); hit = { mbid: null }; }
        await sleep(1600); // MusicBrainz: at most one request a second
      }
      let similar = [];
      if (hit.mbid) {
        const kept = cache.similar?.[hit.mbid];
        if (kept && (Date.parse(day) - Date.parse(kept.checked)) / 864e5 <= RECHECK_DAYS) similar = kept.list;
        else {
          try {
            similar = await similarArtists(hit.mbid, fetchImpl);
            (cache.similar ??= {})[hit.mbid] = { checked: day, list: similar };
          } catch (err) { log(`  ${a.name}: ${err.message}`); }
          await sleep(1000);
        }
      }
      writeFileSync(CACHE, `${JSON.stringify(cache)}\n`); // kept as we go: a stopped run loses nothing
      // Genres for the cube's neighbourhoods: the lineup's own (Wikidata) first, then MusicBrainz (cached).
      let genres = [...(a.genres ?? [])];
      if (hit.mbid) {
        const keptG = cache.genres?.[hit.mbid];
        if (keptG && (Date.parse(day) - Date.parse(keptG.checked)) / 864e5 <= RECHECK_DAYS) genres.push(...keptG.list);
        else {
          try {
            const list = await mbGenres(hit.mbid, fetchImpl);
            (cache.genres ??= {})[hit.mbid] = { checked: day, list };
            genres.push(...list);
          } catch (err) { log(`  ${a.name} (genrer): ${err.message}`); }
          await sleep(1600);
        }
      }
      genres = [...new Set(genres.map((g) => g.replace(/ music$/, '')))].slice(0, 6);
      artists.push({ id: a.id, mbid: hit.mbid ?? null, similar, genres });
    }
    const links = relate(artists);
    let listeners = new Map();
    try { listeners = await popularity(artists.map((a) => a.mbid).filter(Boolean), fetchImpl); } catch (err) { log(`  lyttere: ${err.message}`); }
    const out = {
      festival: festival.id, year: festival.edition.year, checked: day,
      source: { label: 'ListenBrainz – lignende kunstnere (lyttedata)', url: 'https://listenbrainz.org/', algorithm: ALGORITHM },
      artists: Object.fromEntries(artists.map((a) => [a.id, {
        mbid: a.mbid, data: a.similar.length > 0, ...(listeners.has(a.mbid) ? { listeners: listeners.get(a.mbid) } : {}),
        ...(a.genres.length ? { genres: a.genres } : {}),
      }])),
      links,
    };
    const path = join(dirname(lineupPath(festival)), 'related.json');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(out)}\n`);
    const linked = new Set(links.flatMap((l) => [l[0], l[1]]));
    log(`${festival.id}: ${artists.filter((a) => a.mbid).length}/${artists.length} med MBID, ${artists.filter((a) => a.similar.length).length} med lyttedata, ${linked.size} forbundet, ${links.length} forbindelser`);
  }
  writeFileSync(CACHE, `${JSON.stringify(cache, null, 1)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--only');
  await run({ only: i > 0 ? process.argv[i + 1] : null });
}
