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
import { nodesOf, membership, genreSimilarity } from '../app/js/genre-taxonomy.js';
import { evidenceFor, verdict, chooseWithEvidence, splitShared } from './artist-identity.mjs';
import { weighGenres, genreTermsOf, genreQuality } from './genre-sources.mjs';
import { fromMusicBrainz, loadProfiles, saveProfiles, wikidataByMbid, wikidataForArticles, textMatches, PROFILES } from './artist-profiles.mjs';

export const ALGORITHM = 'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';
// Two time windows (FR-030/FR-033): ≈ 20 years (stable) and 5 years (recent taste); see plan.md for the measurements.
export const WINDOWS = { historic: ALGORITHM, recent: 'session_based_days_1825_session_300_contribution_3_threshold_10_limit_100_filter_True_skip_30' };
const WINDOW_CACHE = { historic: 'similar', recent: 'similarRecent' };
export const OVERRIDES = join(ROOT, 'data', 'identity-overrides.json');
export const IDENTITY_VERSION = 4;
const UA = 'festival-platform/0.1 (static festival app; band network)';
const CACHE = join(ROOT, 'cache', 'listenbrainz.json');
export const RECHECK_DAYS = 30;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
const age = (from, day) => (from ? (Date.parse(day) - Date.parse(from)) / 864e5 : Infinity);
const round = (x) => Math.round(x * 1000) / 1000;

async function getJson(url, fetchImpl = fetch, wait = sleep) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try { res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); } catch (err) {
      if (attempt < 2) { await wait(3000 * (attempt + 1)); continue; } // a dropped connection: try again, politely
      throw err;
    }
    if ((res.status === 429 || res.status === 503) && attempt < 3) { await wait(5000 * (attempt + 1)); continue; }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${new URL(url).hostname}: HTTP ${res.status}`);
    return res.json();
  }
}

// → [{ mbid, score }] – the artist's similar artists, strongest first ([] = fetched, none). Throws on failure.
export async function similarArtists(mbid, fetchImpl, wait, algorithm = ALGORITHM) {
  const url = new URL('https://labs.api.listenbrainz.org/similar-artists/json');
  url.search = new URLSearchParams({ artist_mbids: mbid, algorithm });
  const rows = (await getJson(url.href, fetchImpl, wait)) ?? [];
  if (!Array.isArray(rows)) throw new Error('listenbrainz: unexpected answer');
  return rows.filter((r) => r.artist_mbid && r.artist_mbid !== mbid).map((r) => ({ mbid: r.artist_mbid, score: r.score }));
}

const sameName = (name, a) => [a.name, a['sort-name'], ...(a.aliases ?? []).map((x) => x.name)].some((n) => n && normalize(n) === normalize(name));

// → candidates with exactly the name (or an alias): [{ mbid, name, disambiguation, country, tags: [{ name, count }] }].
export async function searchCandidates(name, fetchImpl, wait) {
  const url = new URL('https://musicbrainz.org/ws/2/artist/');
  url.search = new URLSearchParams({ query: `artist:"${name.replace(/"/g, '')}"`, limit: '15', fmt: 'json' });
  const found = (await getJson(url.href, fetchImpl, wait))?.artists ?? [];
  return found.filter((a) => a.score >= 85 && sameName(name, a))
    .map((a) => ({
      mbid: a.id, name: a.name, disambiguation: a.disambiguation ?? '', country: a.country ?? a.area?.['iso-3166-1-codes']?.[0] ?? null,
      tags: (a.tags ?? []).map((t) => ({ name: t.name, count: t.count || 1 })),
    }));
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

// → the MusicBrainz part of a profile (artist-profiles.mjs: mbid – followed after a merge –, name, aliases, country,
// type, genres and tags with votes, external ids) | null (no such artist).
export async function lookupArtist(mbid, fetchImpl, wait) {
  const json = await getJson(`https://musicbrainz.org/ws/2/artist/${encodeURIComponent(mbid)}?inc=aliases+genres+tags+url-rels&fmt=json`, fetchImpl, wait);
  return json ? fromMusicBrainz(json) : null;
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
// A shared set (FR-028) has `mbids` (its members): another artist's list may name any of them.
export function relate(artists, { k = 6, minShared = 3 } = {}) {
  const ids = (a) => (a.mbids?.length ? a.mbids : [a.mbid]);
  const known = artists.filter((a) => a.mbid || a.mbids?.length);
  const on = (list, x) => Math.max(0, ...ids(x).map((m) => list.get(m) ?? 0));
  const lists = new Map(known.filter((a) => Array.isArray(a.similar)).map((a) => [a.id, new Map(a.similar.map((s) => [s.mbid, s.score]))]));
  const top = new Map([...lists].map(([id, m]) => [id, Math.max(0, ...m.values()) || null]));
  const pairs = [];
  for (let i = 0; i < known.length; i++) {
    for (let j = i + 1; j < known.length; j++) {
      let [A, B] = [known[i], known[j]];
      if (A.id > B.id) [A, B] = [B, A];
      const la = lists.get(A.id); const lb = lists.get(B.id);
      const ab = la ? on(la, B) : null;
      const ba = lb ? on(lb, A) : null;
      const self = new Set([...ids(A), ...ids(B)]);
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
          if (self.has(m)) continue;
          na += (v / ta) ** 2;
          if (lb.has(m)) { dot += (v / ta) * (lb.get(m) / tb); n++; }
        }
        for (const [m, v] of lb) if (!self.has(m)) nb += (v / tb) ** 2;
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

// The two time windows as one audience relation per pair (FR-030/FR-033): the strengths are averaged (a window where
// the pair is absent counts 0), so a pair seen in both counts fully and one seen only recently or only historically
// counts half. The windows correlate (top-20 overlap 0,78) and count as one source: confidence is the better window's,
// a little lower when only one window saw a direct pair. `win` keeps both strengths ({ h: historic, r: recent }).
export function mergeWindows(historic, recent) {
  const key = (l) => `${l.a}|${l.b}`;
  const H = new Map(historic.map((l) => [key(l), l])); const R = new Map(recent.map((l) => [key(l), l]));
  const out = [];
  for (const k of new Set([...H.keys(), ...R.keys()])) {
    const h = H.get(k); const r = R.get(k); const any = h ?? r;
    const d = ((h?.d ?? 0) + (r?.d ?? 0)) / 2; const sh = ((h?.s ?? 0) + (r?.s ?? 0)) / 2;
    const direct = (h?.kind === 'direct') || (r?.kind === 'direct');
    const both = h?.kind === 'direct' && r?.kind === 'direct';
    const conf = Math.max(h?.conf ?? 0, r?.conf ?? 0) * (direct && !both ? 0.85 : 1);
    out.push({
      a: any.a, b: any.b, w: round(1 - (1 - d) * (1 - 0.5 * sh)), kind: direct ? 'direct' : 'inferred', d: round(d), s: round(sh), n: Math.max(h?.n ?? 0, r?.n ?? 0),
      conf: round(conf), ab: h?.ab ?? r?.ab ?? null, ba: h?.ba ?? r?.ba ?? null, win: { h: h ? h.w : 0, r: r ? r.w : 0 }, src: 'lb',
    });
  }
  return out.sort((x, y) => y.w - x.w || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
}

// A shared set's list: the members' lists, each scaled to its own top (100), the stronger kept per artist.
export function mergeLists(lists) {
  const known = lists.filter(Array.isArray);
  if (!known.length) return null;
  const best = new Map();
  for (const l of known) {
    const top = Math.max(0, ...l.map((x) => x.score)) || 1;
    for (const x of l) best.set(x.mbid, Math.max(best.get(x.mbid) ?? 0, Math.round((x.score / top) * 100)));
  }
  return [...best].map(([mbid, score]) => ({ mbid, score })).sort((a, b) => b.score - a.score);
}

// Musical similarity (FR-032): from documented genres only (the taxonomy's depth-weighted overlap), kept apart from
// the audience relations. Each artist keeps its `k` most alike above `min`; the evidence is the shared genres.
// Confidence grows with how well both artists' genres are documented. Never a listening claim.
export function musical(artists, { k = 5, min = 0.35 } = {}) {
  const mem = new Map(artists.map((a) => [a.id, membership((a.genres ?? []).map(([g, w]) => [g, w])).mass]));
  const quality = new Map(artists.map((a) => [a.id, genreQuality(a.genres)]));
  const pairs = [];
  for (let i = 0; i < artists.length; i++) for (let j = i + 1; j < artists.length; j++) {
    let [A, B] = [artists[i], artists[j]];
    if (A.id > B.id) [A, B] = [B, A];
    const m = genreSimilarity(mem.get(A.id), mem.get(B.id));
    if (m < min) continue;
    const ga = new Set((A.genres ?? []).map(([g]) => g));
    const shared = (B.genres ?? []).map(([g]) => g).filter((g) => ga.has(g)).slice(0, 3);
    const q = [quality.get(A.id), quality.get(B.id)];
    const conf = q.every((x) => x === 'documented') ? 0.8 : q.includes('none') ? 0 : 0.5;
    if (!conf) continue;
    pairs.push({ a: A.id, b: B.id, m: round(m), shared, conf, src: 'genre' });
  }
  const keep = new Set();
  for (const a of artists) pairs.filter((p) => p.a === a.id || p.b === a.id).sort((x, y) => y.m - x.m || (x.a + x.b).localeCompare(y.a + y.b)).slice(0, k).forEach((p) => keep.add(p));
  return pairs.filter((p) => keep.has(p)).sort((x, y) => y.m - x.m || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
}

function readJson(path, fallback) {
  try { return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback; } catch { return fallback; }
}

// An override as given (FR-027): an MBID, null (»not on MusicBrainz«), or { mbid | members, evidence, confidence }.
const asOverride = (o) => (o === undefined ? undefined : o === null || typeof o === 'string' ? { mbid: o } : o);

// One artist's identity, as cached (FR-011, FR-027, FR-028). Mutates cache; → the identity entry, with `check`
// (verified · consistent · unverified · conflict) and `evidence`.
export async function resolveIdentity(opts) {
  const { key, artist, cache, day, context, fetchImpl, wait = sleep, log = () => {}, depth = 0 } = opts;
  const ev = opts.evidence ?? { countries: new Set(), genres: [] };
  const override = asOverride(opts.override);
  const ids = (cache.identities ??= {});
  let entry = ids[key];
  if (override?.members) {
    if (entry?.method !== 'composite' || String(entry.members) !== String(override.members)) entry = { name: artist.name, mbid: null, members: override.members, status: 'resolved', method: 'composite', checked: day };
  } else if (override !== undefined) {
    if (override.mbid === null) entry = { name: artist.name, mbid: null, status: 'no-mbid', method: 'override', checked: day };
    else if (entry?.mbid !== override.mbid || entry?.method !== 'override') entry = { name: artist.name, mbid: override.mbid, status: 'resolved', method: 'override', checked: day };
  } else if (!entry || entry.name !== artist.name || entry.method === 'legacy' || entry.method === 'override' || entry.method === 'composite'
    || entry.v !== IDENTITY_VERSION || (!entry.mbid && age(entry.checked, day) > RECHECK_DAYS)) {
    // Decided (again) with the artist's own evidence: v1 identities (bare name, word overlap), v2/v3 ones chosen by the
    // festival's overall genre mix, and former overrides that were taken away.
    try {
      const choice = chooseWithEvidence(await searchCandidates(artist.name, fetchImpl, wait), ev, (usable) => {
        const c = chooseIdentity(usable, context);
        return c.mbid ? c : null;
      });
      entry = choice.mbid
        ? { name: artist.name, mbid: choice.mbid, status: 'resolved', method: choice.method, checked: day, v: IDENTITY_VERSION }
        : { name: artist.name, mbid: null, status: choice.status, checked: day, v: IDENTITY_VERSION, ...(choice.candidates ? { candidates: choice.candidates } : {}) };
    } catch (err) {
      log(`  ${artist.name}: ${err.message}`);
      entry = entry && entry.name === artist.name ? entry : { name: artist.name, mbid: null, status: 'failed', checked: null };
    }
    await wait(1600);
  }
  if (entry.method === 'override' || entry.method === 'composite') entry.v = IDENTITY_VERSION; // a failed search keeps the old version: decided again next run
  ids[key] = entry;
  // Periodic validation (and the profile's MusicBrainz part, from the same lookup).
  const lookups = entry.members ?? (entry.mbid ? [entry.mbid] : []);
  for (const m of lookups) {
    if (age(cache.artists?.[m]?.checked, day) <= RECHECK_DAYS && (entry.members || age(entry.validated, day) <= RECHECK_DAYS)) continue;
    const again = () => resolveIdentity({ ...opts, depth: depth + 1 });
    try {
      const info = await lookupArtist(m, fetchImpl, wait);
      await wait(1600);
      if (!info) {
        log(`  ${artist.name}: MBID findes ikke længere`);
        if (entry.method === 'override' || entry.members || depth > 0) entry.status = 'invalid';
        else { ids[key] = { name: artist.name, mbid: null, status: 'no-mbid', checked: null, dropped: entry.mbid, v: IDENTITY_VERSION }; return again(); }
        continue;
      }
      if (!entry.members && info.mbid !== entry.mbid) { entry.mergedFrom = entry.mbid; entry.mbid = info.mbid; }
      if (!entry.members && entry.method !== 'override' && !sameName(artist.name, info)) {
        log(`  ${artist.name}: MBID-navnet »${info.name}« passer ikke – kasseret`);
        ids[key] = { name: artist.name, mbid: null, status: 'no-mbid', checked: depth > 0 ? day : null, dropped: entry.mbid, v: IDENTITY_VERSION };
        return depth > 0 ? ids[key] : again();
      }
      if (!entry.members) entry.validated = day;
      (cache.artists ??= {})[info.mbid] = { checked: day, ...info };
    } catch (err) { log(`  ${artist.name} (opslag): ${err.message}`); } // keep the identity and the profile we had
  }
  if (entry.members) entry.validated = day;
  if (entry.status === 'invalid') return { ...entry, mbid: null, status: 'no-mbid' };
  // The verdict (FR-027): only an evidenced identity counts as validated; a country conflict is not used.
  if (entry.mbid || entry.members) {
    const v = verdict({ method: entry.method, info: entry.mbid ? cache.artists?.[entry.mbid] : null, ev, override });
    entry.check = v.verdict; entry.evidence = v.evidence;
    if (v.verdict === 'conflict') {
      log(`  ${artist.name}: ${v.evidence.join('; ')} – bruges ikke`);
      return { ...entry, mbid: null, status: 'conflict', dropped: entry.mbid };
    }
  } else { delete entry.check; delete entry.evidence; }
  return entry;
}

// The similar-artist list of one MBID in one time window, with last known good (FR-012, FR-030).
// → { list: […] | null, status, checked }
export async function similarFor(mbid, { cache, day, fetchImpl, wait = sleep, log = () => {}, name = mbid, window = 'historic' }) {
  const field = WINDOW_CACHE[window];
  const kept = cache[field]?.[mbid];
  if (kept && age(kept.checked, day) <= RECHECK_DAYS) return { list: kept.list, status: kept.list.length ? 'ok' : 'no-relations', checked: kept.checked };
  try {
    const list = await similarArtists(mbid, fetchImpl, wait, WINDOWS[window]);
    (cache[field] ??= {})[mbid] = { checked: day, list };
    await wait(1000);
    return { list, status: list.length ? 'ok' : 'no-relations', checked: day };
  } catch (err) {
    log(`  ${name}${window === 'recent' ? ' (5 år)' : ''}: ${err.message}`);
    await wait(1000);
    return kept ? { list: kept.list, status: 'stale', checked: kept.checked } : { list: null, status: 'failed', checked: null };
  }
}

// Several lists (a shared set's members) → one result: ok if any has data, else the worst-informed status.
function combine(results) {
  if (results.length === 1) return results[0];
  const list = mergeLists(results.map((r) => r.list));
  const order = ['ok', 'stale', 'no-relations', 'failed'];
  const status = list?.length ? (results.some((r) => r.status === 'stale' && r.list?.length) ? 'stale' : 'ok') : results.map((r) => r.status).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] ?? 'failed';
  return { list, status, checked: results.map((r) => r.checked).filter(Boolean).sort()[0] ?? null };
}

export async function run({
  only = null, fetchImpl = fetch, wait = sleep, log = console.log, festivals = null, cachePath = CACHE, write = true, day = today(),
  overridesPath = OVERRIDES, profilesPath = PROFILES, wikidata = true,
} = {}) {
  const cache = readJson(cachePath, {});
  const shared = readJson(overridesPath, {});
  const results = {};
  let done = 0;
  for (const festival of festivals ?? loadFestivals()) {
    if (festival.bandMap !== true || (only && festival.id !== only)) continue;
    const lineup = festival.lineupData ?? readLineup(festival);
    if (!lineup?.artists?.length) continue;
    const path = festival.relatedPath ?? join(dirname(lineupPath(festival)), 'related.json');
    const previous = festival.previous ?? readJson(path, null);
    const overrides = { ...(shared[festival.id] ?? {}), ...(festival.bandMapIdentities ?? {}) };
    const context = genreContext(lineup.artists.map((a) => a.genres ?? []));
    // The festival's own texts: its website's host (and the lineup source's).
    const hosts = [festival.website, festival.lineup?.url].map((u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } }).filter(Boolean);
    const artists = [];
    for (const a of lineup.artists) {
      const ev = evidenceFor(a, { genreTermsOf, festivalHosts: hosts });
      let override = Object.hasOwn(overrides, a.name) ? overrides[a.name] : undefined;
      if (override === undefined && splitShared(a.name)) log(`  ${a.name}: ser ud som en fælles optræden – angiv medlemmerne i data/identity-overrides.json`);
      const id = await resolveIdentity({ key: `${festival.id}/${a.id}`, artist: a, override, evidence: ev, cache, day, context, fetchImpl, wait, log });
      const members = id.members ?? (id.mbid ? [id.mbid] : []);
      let sim = { list: null, status: ['ambiguous', 'failed', 'conflict'].includes(id.status) ? id.status : 'no-mbid', checked: null }; let recent = { list: null };
      if (members.length) {
        sim = combine(await Promise.all(members.map((m) => similarFor(m, { cache, day, fetchImpl, wait, log, name: a.name }))));
        recent = combine(await Promise.all(members.map((m) => similarFor(m, { cache, day, fetchImpl, wait, log, name: a.name, window: 'recent' }))));
      }
      if (write) writeFileSync(cachePath, `${JSON.stringify(cache)}\n`); // kept as we go: a stopped run loses nothing
      artists.push({ id: a.id, lineup: a, mbid: id.mbid, mbids: id.members ?? null, identity: id.method ?? null, check: id.check ?? null, ev,
        similar: sim.list, recent: recent.list, status: sim.status === 'no-mbid' && recent.list?.length ? 'ok' : sim.status, checked: sim.checked });
    }
    // Wikidata for the verified identities (genres, country, external ids) and the check of Wikipedia-based texts.
    const mbids = [...new Set(artists.flatMap((a) => a.mbids ?? (a.mbid ? [a.mbid] : [])))];
    let wd = new Map(); let articles = new Map();
    if (wikidata) {
      try { wd = await wikidataByMbid(mbids, { fetchImpl, wait }); (cache.wikidata ??= {}); for (const m of mbids) cache.wikidata[m] = { checked: day, ...(wd.get(m) ?? { none: true }) }; } catch (err) {
        log(`  Wikidata: ${err.message} – bruger sidst kendte`);
        for (const m of mbids) if (cache.wikidata?.[m] && !cache.wikidata[m].none) wd.set(m, cache.wikidata[m]);
      }
      try { articles = await wikidataForArticles(artists.map((a) => a.lineup.descriptionUrl).filter((u) => /wikipedia\.org/.test(u ?? '')), { fetchImpl, wait }); } catch (err) { log(`  Wikipedia-tjek: ${err.message}`); }
    }
    for (const a of artists) {
      const ms = a.mbids ?? (a.mbid ? [a.mbid] : []);
      a.text = textMatches(a.lineup, a.mbid, a.mbid ? wd.get(a.mbid)?.qid : null, articles);
      // The lineup's Wikipedia text and the MBID were found apart; when the article's Wikidata item names this very MBID
      // (or is its Wikidata item), they confirm each other (FR-027).
      if (a.text === 'same' && ['consistent', 'unverified'].includes(a.check)) { a.check = 'verified'; a.checkWhy = 'programmets Wikipedia-tekst hører til samme Wikidata-post som MBID\'et'; }
      const pick = (f) => ms.flatMap((m) => f(m) ?? []);
      a.genres = weighGenres({
        musicbrainz: pick((m) => cache.artists?.[m]?.genres), tags: pick((m) => cache.artists?.[m]?.tags), wikidata: pick((m) => wd.get(m)?.genres),
        festival: a.ev.genres, wikipedia: a.text === 'same' ? genreTermsOf(a.lineup.description) : [], lineup: a.text === 'other' ? [] : (a.lineup.genres ?? []),
      });
    }
    const links = mergeWindows(relate(artists), relate(artists.map((a) => ({ ...a, similar: a.recent }))));
    const mus = musical(artists);
    let listeners = new Map(); let listenersStale = false;
    try { listeners = await popularity(mbids, fetchImpl, wait); } catch (err) {
      log(`  lyttere: ${err.message}`); listenersStale = true;
      for (const v of Object.values(previous?.artists ?? {})) if (v.mbid && Number.isFinite(v.listeners)) listeners.set(v.mbid, v.listeners);
    }
    const heard = (a) => { const ns = (a.mbids ?? [a.mbid]).map((m) => listeners.get(m)).filter(Number.isFinite); return ns.length ? Math.max(...ns) : null; };
    const out = {
      schema: 3, festival: festival.id, year: festival.edition.year, checked: day,
      source: { label: 'ListenBrainz – lignende kunstnere (lyttedata)', url: 'https://listenbrainz.org/', algorithm: ALGORITHM, windows: WINDOWS },
      artists: Object.fromEntries(artists.map((a) => [a.id, {
        mbid: a.mbid, ...(a.mbids ? { members: a.mbids } : {}), status: a.status, ...(a.identity ? { identity: a.identity } : {}), ...(a.check ? { check: a.check } : {}),
        data: Boolean(a.similar?.length || a.recent?.length),
        ...(a.similar?.length ? { top: a.similar[0].score } : {}),
        ...(a.status === 'stale' ? { since: a.checked } : {}),
        ...(heard(a) !== null ? { listeners: heard(a) } : {}),
        ...(listenersStale && heard(a) !== null ? { listenersStale: true } : {}),
        ...(a.genres.length ? { genres: a.genres, genreQuality: genreQuality(a.genres) } : {}),
        ...(a.text === 'other' ? { textAboutOther: true } : {}),
      }])),
      links,
      musical: mus,
    };
    results[festival.id] = out; done++;
    if (write) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, `${JSON.stringify(out)}\n`); }
    // The canonical profiles (FR-029): one per MBID, whatever festival asked.
    if (write) {
      const profiles = loadProfiles(profilesPath);
      for (const m of mbids) {
        const mb = cache.artists?.[m]; if (!mb) continue;
        const w = wd.get(m);
        profiles[m] = {
          name: mb.name, ...(mb.disambiguation ? { disambiguation: mb.disambiguation } : {}), ...(mb.type ? { type: mb.type } : {}),
          ...(mb.country ? { country: mb.country } : {}), ...(mb.area ? { area: mb.area } : {}), ...(mb.begin ? { begin: mb.begin } : {}),
          aliases: (mb.aliases ?? []).map((x) => x.name).slice(0, 6),
          ids: { ...mb.ids, ...(w?.qid ? { wikidata: w.qid } : {}), ...(w?.discogs && !mb.ids?.discogs ? { discogs: w.discogs } : {}), ...(w?.spotify && !mb.ids?.spotify ? { spotify: w.spotify } : {}) },
          genres: { musicbrainz: (mb.genres ?? []).map((g) => [g.name, g.count]), tags: (mb.tags ?? []).map((g) => [g.name, g.count]), ...(w?.genres?.length ? { wikidata: w.genres } : {}) },
          checked: { musicbrainz: mb.checked, ...(cache.wikidata?.[m] ? { wikidata: cache.wikidata[m].checked } : {}) },
          festivals: [...new Set([...(profiles[m]?.festivals ?? []), `${festival.id}/${festival.edition.year}`])].sort(),
        };
      }
      saveProfiles(profiles, profilesPath);
    }
    const count = (st) => artists.filter((a) => a.status === st).length;
    const checks = (c) => artists.filter((a) => a.check === c).length;
    log(`${festival.id}: ${artists.filter((a) => a.mbid || a.mbids).length}/${artists.length} med identitet (verificeret ${checks('verified')}, konsistent ${checks('consistent')}, uverificeret ${checks('unverified')}) · `
      + `ok ${count('ok')} · forældet ${count('stale')} · ingen relationer ${count('no-relations')} · fejl ${count('failed')} · flertydige ${count('ambiguous')} · konflikt ${count('conflict')} · `
      + `${links.length} publikumsforbindelser (${links.filter((l) => l.kind === 'direct').length} direkte) · ${mus.length} musikalske`);
  }
  if (!only && done) { delete cache.mbids; delete cache.genres; } // v1: name-only identities and vote-less genres, now replaced
  if (write) writeFileSync(cachePath, `${JSON.stringify(cache, null, 1)}\n`);
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--only');
  await run({ only: i > 0 ? process.argv[i + 1] : null });
}
