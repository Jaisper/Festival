// Band network (spec 022, v2): how closely the festival's own artists are related by what people actually listen to.
// Source: ListenBrainz »similar artists« (open data from real listening sessions, key-less), found by the artist's
// MusicBrainz ID. Writes app/data/<id>/<year>/related.json (schema 2) for festivals with `bandMap: true`.
// Knows no festival by name (constitution I); nothing is guessed (constitution II).
//
// Identity (FR-011): resolved per festival artist (key `<festival>/<artist id>`, not the bare name), from an explicit
// override in the festival's config (`bandMapIdentities`: name → MBID, or null = »not on MusicBrainz«), else a
// MusicBrainz search: an exact name/alias match; among namesakes the one whose tags fit the festival's genre families
// by a clear margin, else none (ambiguous). Every 30 days the MBID is looked up again: merged ids are followed, an id
// whose name/aliases no longer match is dropped. The same lookup gives the genres with their vote counts.
// Last known good (FR-012): a failed call keeps what was fetched before (marked stale); nothing is overwritten by
// emptiness. Status per artist (FR-013): ok · stale · no-relations · failed · no-mbid · ambiguous.
// Relations (FR-014): see relate().
// Usage: node scripts/related.mjs [--only <id>]   (one MusicBrainz request per 1.6 s; cache in cache/listenbrainz.json)
import { writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadFestivals, ROOT } from './lib.mjs';
import { readLineup, lineupPath } from './lineup.mjs';
import { normalize } from '../app/js/search.js';
import { nodesOf } from '../app/js/genre-taxonomy.js';

export const ALGORITHM = 'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';
const UA = 'festival-platform/0.1 (static festival app; band network)';
const CACHE = join(ROOT, 'cache', 'listenbrainz.json');
export const RECHECK_DAYS = 30;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
const age = (from, day) => (from ? (Date.parse(day) - Date.parse(from)) / 864e5 : Infinity);
const round = (x) => Math.round(x * 1000) / 1000;

async function getJson(url, fetchImpl = fetch, wait = sleep) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if ((res.status === 429 || res.status === 503) && attempt < 3) { await wait(5000 * (attempt + 1)); continue; }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${new URL(url).hostname}: HTTP ${res.status}`);
    return res.json();
  }
}

// → [{ mbid, score }] – the artist's similar artists, strongest first ([] = fetched, none). Throws on failure.
export async function similarArtists(mbid, fetchImpl, wait) {
  const url = new URL('https://labs.api.listenbrainz.org/similar-artists/json');
  url.search = new URLSearchParams({ artist_mbids: mbid, algorithm: ALGORITHM });
  const rows = (await getJson(url.href, fetchImpl, wait)) ?? [];
  if (!Array.isArray(rows)) throw new Error('listenbrainz: unexpected answer');
  return rows.filter((r) => r.artist_mbid && r.artist_mbid !== mbid).map((r) => ({ mbid: r.artist_mbid, score: r.score }));
}

const sameName = (name, a) => [a.name, a['sort-name'], ...(a.aliases ?? []).map((x) => x.name)].some((n) => n && normalize(n) === normalize(name));

// → candidates with exactly the name (or an alias): [{ mbid, name, disambiguation, tags: [{ name, count }] }].
export async function searchCandidates(name, fetchImpl, wait) {
  const url = new URL('https://musicbrainz.org/ws/2/artist/');
  url.search = new URLSearchParams({ query: `artist:"${name.replace(/"/g, '')}"`, limit: '15', fmt: 'json' });
  const found = (await getJson(url.href, fetchImpl, wait))?.artists ?? [];
  return found.filter((a) => a.score >= 85 && sameName(name, a))
    .map((a) => ({ mbid: a.id, name: a.name, disambiguation: a.disambiguation ?? '', tags: (a.tags ?? []).map((t) => ({ name: t.name, count: t.count || 1 })) }));
}

// The festival's genre families as shares (from the lineup's own genres): the context to tell namesakes apart.
export function genreContext(genreLists) {
  const out = new Map(); let t = 0;
  for (const list of genreLists) {
    for (const g of list) for (const [node, sh] of nodesOf(g)) { const f = node.split('/')[0]; out.set(f, (out.get(f) ?? 0) + sh); t += sh; }
  }
  for (const [k, v] of out) out.set(k, v / (t || 1));
  return out;
}

// One candidate → it; several → the one whose tags fit the festival's families at least 1.5× better than the next.
// → { mbid, method } | { mbid: null, status: 'no-mbid' | 'ambiguous', candidates }
export function chooseIdentity(candidates, context) {
  if (candidates.length === 1) return { mbid: candidates[0].mbid, method: 'unique' };
  if (!candidates.length) return { mbid: null, status: 'no-mbid' };
  const fit = (c) => c.tags.reduce((s, t) => s + nodesOf(t.name).reduce((x, [node, sh]) => x + t.count * sh * (context.get(node.split('/')[0]) ?? 0), 0), 0);
  const ranked = candidates.map((c) => ({ ...c, fit: round(fit(c)) })).sort((x, y) => y.fit - x.fit);
  if (ranked[0].fit > 0 && ranked[0].fit >= 1.5 * (ranked[1]?.fit ?? 0)) return { mbid: ranked[0].mbid, method: 'genre-context', fit: ranked[0].fit };
  return { mbid: null, status: 'ambiguous', candidates: ranked.slice(0, 5).map(({ mbid, name, disambiguation, fit: f }) => ({ mbid, name, disambiguation, fit: f })) };
}

// → { mbid (current – followed after a merge), name, aliases, genres: [{ name, count }] } | null (no such artist).
export async function lookupArtist(mbid, fetchImpl, wait) {
  const json = await getJson(`https://musicbrainz.org/ws/2/artist/${encodeURIComponent(mbid)}?inc=aliases+genres&fmt=json`, fetchImpl, wait);
  if (!json) return null;
  return {
    mbid: json.id, name: json.name, 'sort-name': json['sort-name'], aliases: (json.aliases ?? []).map((a) => ({ name: a.name })),
    genres: (json.genres ?? []).filter((g) => g.count > 0).sort((a, b) => b.count - a.count).slice(0, 8)
      .map((g) => ({ name: g.name.toLowerCase(), count: g.count })),
  };
}

// → Map mbid → number of ListenBrainz users who listened to the artist.
export async function popularity(mbids, fetchImpl = fetch, wait = sleep) {
  const out = new Map();
  for (let i = 0; i < mbids.length; i += 100) {
    const res = await fetchImpl('https://api.listenbrainz.org/1/popularity/artist', {
      method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ artist_mbids: mbids.slice(i, i + 100) }), signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`api.listenbrainz.org: HTTP ${res.status}`);
    for (const r of await res.json()) if (r.artist_mbid && Number.isFinite(r.total_user_count)) out.set(r.artist_mbid, r.total_user_count);
    await wait(1000);
  }
  return out;
}

// Genre weights for one artist: MusicBrainz votes (share of the artist's votes) and the lineup's own genres (equal
// shares); both → 70/30. → [['death metal', 0.41], …] strongest first.
export function genreWeights(lineupGenres = [], mbGenres = []) {
  const acc = new Map();
  const add = (list, f) => list.forEach(([g, w]) => { const k = g.toLowerCase().replace(/ music$/, ''); acc.set(k, (acc.get(k) ?? 0) + w * f); });
  const votes = mbGenres.reduce((s, g) => s + g.count, 0);
  const mb = mbGenres.map((g) => [g.name, g.count / (votes || 1)]);
  const own = lineupGenres.map((g) => [g, 1 / lineupGenres.length]);
  if (mb.length && own.length) { add(mb, 0.7); add(own, 0.3); } else { add(mb, 1); add(own, 1); }
  return [...acc].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g, w]) => [g, round(w)]);
}

// Relations (FR-014). artists: [{ id, mbid, similar: [{ mbid, score }] | null (unknown) }]. ListenBrainz' raw score
// counts listening sessions with both artists: symmetric, but cut to each artist's top 100, and it grows with
// popularity. Per pair, kept apart:
//   ab / ba  raw score in A's / B's list (0 = list known, B not on it; null = A's list unknown)
//   d        direct strength = raw / √(topA·topB) (symmetric, corrected for popularity; one top if only one is known)
//   s, n     shared neighbours: cosine of the two lists without A and B themselves, and how many they share
//   conf     confidence in the relation; kind 'direct' (d > 0) or 'inferred'
//   w        combined = 1 − (1 − d)(1 − ½s): evidence adds up; inferred counts half
// Kept: every direct pair; an inferred pair only among either artist's `k` strongest, with at least `minShared`.
export function relate(artists, { k = 6, minShared = 3 } = {}) {
  const known = artists.filter((a) => a.mbid);
  const lists = new Map(known.filter((a) => Array.isArray(a.similar)).map((a) => [a.id, new Map(a.similar.map((s) => [s.mbid, s.score]))]));
  const top = new Map([...lists].map(([id, m]) => [id, Math.max(0, ...m.values()) || null]));
  const pairs = [];
  for (let i = 0; i < known.length; i++) {
    for (let j = i + 1; j < known.length; j++) {
      let [A, B] = [known[i], known[j]];
      if (A.id > B.id) [A, B] = [B, A];
      const la = lists.get(A.id); const lb = lists.get(B.id);
      const ab = la ? (la.get(B.mbid) ?? 0) : null;
      const ba = lb ? (lb.get(A.mbid) ?? 0) : null;
      const seen = [ab, ba].filter((v) => v > 0);
      const ta = top.get(A.id); const tb = top.get(B.id);
      let d = 0;
      if (seen.length) {
        const denom = ta && tb ? Math.sqrt(ta * tb) : (ta || tb);
        d = Math.min(1, seen.reduce((s, v) => s + v, 0) / seen.length / denom);
      }
      let s = 0; let n = 0;
      if (la?.size && lb?.size) {
        let dot = 0; let na = 0; let nb = 0;
        for (const [m, v] of la) {
          if (m === A.mbid || m === B.mbid) continue;
          na += (v / ta) ** 2;
          if (lb.has(m)) { dot += (v / ta) * (lb.get(m) / tb); n++; }
        }
        for (const [m, v] of lb) if (m !== A.mbid && m !== B.mbid) nb += (v / tb) ** 2;
        s = dot ? dot / Math.sqrt(na * nb) : 0;
      }
      if (d === 0 && s === 0) continue;
      let conf;
      if (d > 0) conf = seen.length === 2 ? 1 : (ab === null || ba === null) ? 0.8 : 0.6;
      else conf = 0.7 * (1 - Math.exp(-n / 4));
      pairs.push({ a: A.id, b: B.id, w: round(1 - (1 - d) * (1 - 0.5 * s)), kind: d > 0 ? 'direct' : 'inferred', d: round(d), s: round(s), n, conf: round(conf), ab, ba });
    }
  }
  const best = new Map();
  for (const p of pairs.filter((x) => x.kind === 'inferred' && x.n >= minShared).sort((x, y) => y.s - x.s)) {
    for (const id of [p.a, p.b]) {
      const l = best.get(id) ?? [];
      if (l.length < k) { l.push(p); best.set(id, l); }
    }
  }
  const keep = new Set([...best.values()].flat());
  return pairs.filter((p) => p.kind === 'direct' || keep.has(p)).sort((x, y) => y.w - x.w || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
}

function readJson(path, fallback) {
  try { return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback; } catch { return fallback; }
}

// One artist's identity, as cached (FR-011). Mutates cache; → the identity entry.
export async function resolveIdentity(opts) {
  const { key, artist, override, cache, day, context, fetchImpl, wait = sleep, log = () => {}, depth = 0 } = opts;
  const ids = (cache.identities ??= {});
  let entry = ids[key];
  if (override !== undefined) {
    if (override === null) entry = { name: artist.name, mbid: null, status: 'no-mbid', method: 'override', checked: day };
    else if (entry?.mbid !== override || entry?.method !== 'override') entry = { name: artist.name, mbid: override, status: 'resolved', method: 'override', checked: day };
  } else if (!entry || entry.name !== artist.name || entry.method === 'legacy' || (!entry.mbid && age(entry.checked, day) > RECHECK_DAYS)) {
    // v1 identities were keyed by the bare name and chosen by word overlap: decided again here, never carried over.
    {
      try {
        const choice = chooseIdentity(await searchCandidates(artist.name, fetchImpl, wait), context);
        entry = choice.mbid
          ? { name: artist.name, mbid: choice.mbid, status: 'resolved', method: choice.method, checked: day }
          : { name: artist.name, mbid: null, status: choice.status, checked: day, ...(choice.candidates ? { candidates: choice.candidates } : {}) };
      } catch (err) {
        log(`  ${artist.name}: ${err.message}`);
        entry = entry && entry.name === artist.name ? entry : { name: artist.name, mbid: null, status: 'failed', checked: null };
      }
      await wait(1600);
    }
  }
  ids[key] = entry;
  // Periodic validation (and the genres with their votes, from the same lookup).
  if (entry.mbid && (age(entry.validated, day) > RECHECK_DAYS || !cache.artists?.[entry.mbid])) {
    const again = () => resolveIdentity({ ...opts, depth: depth + 1 });
    try {
      const info = await lookupArtist(entry.mbid, fetchImpl, wait);
      await wait(1600);
      if (!info) {
        log(`  ${artist.name}: MBID findes ikke længere`);
        if (entry.method === 'override' || depth > 0) entry.status = 'invalid';
        else { ids[key] = { name: artist.name, mbid: null, status: 'no-mbid', checked: null, dropped: entry.mbid }; return again(); }
      } else {
        if (info.mbid !== entry.mbid) { entry.mergedFrom = entry.mbid; entry.mbid = info.mbid; }
        if (entry.method !== 'override' && !sameName(artist.name, info)) {
          log(`  ${artist.name}: MBID-navnet »${info.name}« passer ikke – kasseret`);
          ids[key] = { name: artist.name, mbid: null, status: 'no-mbid', checked: depth > 0 ? day : null, dropped: entry.mbid };
          return depth > 0 ? ids[key] : again();
        }
        entry.validated = day;
        (cache.artists ??= {})[info.mbid] = { checked: day, name: info.name, genres: info.genres };
      }
    } catch (err) { log(`  ${artist.name} (opslag): ${err.message}`); } // keep the identity and the genres we had
  }
  if (entry.status === 'invalid') return { ...entry, mbid: null, status: 'no-mbid' };
  return entry;
}

// The similar-artist list of one MBID with last known good (FR-012). → { list: […] | null, status, checked }
export async function similarFor(mbid, { cache, day, fetchImpl, wait = sleep, log = () => {}, name = mbid }) {
  const kept = cache.similar?.[mbid];
  if (kept && age(kept.checked, day) <= RECHECK_DAYS) return { list: kept.list, status: kept.list.length ? 'ok' : 'no-relations', checked: kept.checked };
  try {
    const list = await similarArtists(mbid, fetchImpl, wait);
    (cache.similar ??= {})[mbid] = { checked: day, list };
    await wait(1000);
    return { list, status: list.length ? 'ok' : 'no-relations', checked: day };
  } catch (err) {
    log(`  ${name}: ${err.message}`);
    await wait(1000);
    return kept ? { list: kept.list, status: 'stale', checked: kept.checked } : { list: null, status: 'failed', checked: null };
  }
}

export async function run({ only = null, fetchImpl = fetch, wait = sleep, log = console.log, festivals = null, cachePath = CACHE, write = true, day = today() } = {}) {
  const cache = readJson(cachePath, {});
  const results = {};
  let done = 0;
  for (const festival of festivals ?? loadFestivals()) {
    if (festival.bandMap !== true || (only && festival.id !== only)) continue;
    const lineup = festival.lineupData ?? readLineup(festival);
    if (!lineup?.artists?.length) continue;
    const path = festival.relatedPath ?? join(dirname(lineupPath(festival)), 'related.json');
    const previous = festival.previous ?? readJson(path, null);
    const overrides = festival.bandMapIdentities ?? {};
    const context = genreContext(lineup.artists.map((a) => a.genres ?? []));
    const artists = [];
    for (const a of lineup.artists) {
      const override = Object.hasOwn(overrides, a.name) ? overrides[a.name] : undefined;
      const id = await resolveIdentity({ key: `${festival.id}/${a.id}`, artist: a, override, cache, day, context, fetchImpl, wait, log });
      let sim = { list: null, status: ['ambiguous', 'failed'].includes(id.status) ? id.status : 'no-mbid', checked: null };
      if (id.mbid) sim = await similarFor(id.mbid, { cache, day, fetchImpl, wait, log, name: a.name });
      if (write) writeFileSync(cachePath, `${JSON.stringify(cache)}\n`); // kept as we go: a stopped run loses nothing
      const genres = genreWeights(a.genres ?? [], (id.mbid && cache.artists?.[id.mbid]?.genres) || []);
      artists.push({ id: a.id, mbid: id.mbid, identity: id.method ?? null, similar: sim.list, status: sim.status, checked: sim.checked, genres });
    }
    const links = relate(artists);
    const mbids = artists.map((a) => a.mbid).filter(Boolean);
    let listeners = new Map(); let listenersStale = false;
    try { listeners = await popularity(mbids, fetchImpl, wait); } catch (err) {
      log(`  lyttere: ${err.message}`); listenersStale = true;
      for (const v of Object.values(previous?.artists ?? {})) if (v.mbid && Number.isFinite(v.listeners)) listeners.set(v.mbid, v.listeners);
    }
    const out = {
      schema: 2, festival: festival.id, year: festival.edition.year, checked: day,
      source: { label: 'ListenBrainz – lignende kunstnere (lyttedata)', url: 'https://listenbrainz.org/', algorithm: ALGORITHM },
      artists: Object.fromEntries(artists.map((a) => [a.id, {
        mbid: a.mbid, status: a.status, ...(a.identity ? { identity: a.identity } : {}), data: Boolean(a.similar?.length),
        ...(a.similar?.length ? { top: a.similar[0].score } : {}),
        ...(a.status === 'stale' ? { since: a.checked } : {}),
        ...(listeners.has(a.mbid) ? { listeners: listeners.get(a.mbid) } : {}),
        ...(listenersStale && listeners.has(a.mbid) ? { listenersStale: true } : {}),
        ...(a.genres.length ? { genres: a.genres } : {}),
      }])),
      links,
    };
    results[festival.id] = out; done++;
    if (write) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, `${JSON.stringify(out)}\n`); }
    const count = (st) => artists.filter((a) => a.status === st).length;
    log(`${festival.id}: ${mbids.length}/${artists.length} med MBID · ok ${count('ok')} · forældet ${count('stale')} · ingen relationer ${count('no-relations')} · `
      + `fejl ${count('failed')} · flertydige ${count('ambiguous')} · ${links.length} forbindelser (${links.filter((l) => l.kind === 'direct').length} direkte)`);
  }
  if (!only && done) { delete cache.mbids; delete cache.genres; } // v1: name-only identities and vote-less genres, now replaced
  if (write) writeFileSync(cachePath, `${JSON.stringify(cache, null, 1)}\n`);
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--only');
  await run({ only: i > 0 ? process.argv[i + 1] : null });
}
