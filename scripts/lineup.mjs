// Updates app/data/<id>/<year>/lineup.json for every festival with a lineup source (config: lineup).
// Keeps firstSeen (spec 001 FR-006), marks vanished names as cancelled and refuses to write when a run would remove
// more than 20 % of the known names (spec 002 FR-004).
// Usage: node scripts/lineup.mjs [--today YYYY-MM-DD] [--only <id>]
// Exit code 1 if any festival failed; the others are still written.
import { festivalDay } from './days.mjs';
import { slugify } from './convert_cached_lineup.mjs';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadFestivals, readJson } from './lib.mjs';
import * as links from './adapters/links.mjs';
import * as manual from './adapters/manual.mjs';
import * as embedded from './adapters/embedded.mjs';
import * as spotify from './adapters/spotify.mjs';
import * as json from './adapters/json.mjs';
import { parseManual } from './adapters/manual.mjs';
import { readFileSync } from 'node:fs';
import { normalize } from '../app/js/search.js';

const ADAPTERS = { links, manual, embedded, spotify, json };
export const MAX_REMOVED_SHARE = 0.2;

export const lineupPath = (festival) => join(ROOT, 'app', 'data', festival.id, String(festival.edition.year), 'lineup.json');

export function readLineup(festival) {
  const path = lineupPath(festival);
  return existsSync(path) ? readJson(path) : null;
}

export function mergeLineup(prev, found, { festival, today }) {
  if (!found.length) throw new Error('ingen kunstnere fundet – kilden er ændret eller tom');
  const prevPerf = new Map((prev?.performances ?? []).map((p) => [p.artistId, p]));
  const foundBySlug = new Map(found.map((a) => [a.slug, a]));
  const active = [...prevPerf.values()].filter((p) => p.status !== 'cancelled');
  const removed = active.filter((p) => !foundBySlug.has(p.artistId));
  if (active.length && removed.length / active.length > MAX_REMOVED_SHARE) {
    throw new Error(`sikkerhedsnet: ${removed.length} af ${active.length} kendte navne ville forsvinde – intet skrevet`);
  }

  const prefix = `${festival.id}-${festival.edition.year}-`;
  const artists = new Map((prev?.artists ?? []).map((a) => [a.id, a]));
  const performances = new Map(prevPerf);
  const changes = { added: [], cancelled: [], returned: [], scheduled: 0 };
  const days = new Map((prev?.days ?? []).map((d) => [d.key, d]));
  const stages = new Map((prev?.stages ?? []).map((s) => [s.id, s]));

  // Day, stage and time from the program card – only what the page says; an earlier value is kept when it is silent.
  const schedule = (a) => {
    const out = {};
    const day = a.day && festivalDay(festival.edition, a.day);
    if (day) {
      if (!days.has(day.key)) days.set(day.key, day);
      out.day = day.key;
    }
    const stageId = a.stage && slugify(a.stage);
    if (stageId) {
      if (!stages.has(stageId)) stages.set(stageId, { id: stageId, name: a.stage, order: stages.size + 1 });
      out.stageId = stageId;
    }
    if (a.start && out.day) out.start = a.start;
    if (a.end && out.start) out.end = a.end;
    return out;
  };

  for (const a of found) {
    // Keep what we know about the artist (AI text, genres, spelling from the source) – only the name can change,
    // and the spelling from the source wins as long as it is the same name.
    const known = artists.get(a.slug);
    const name = known && normalize(known.name) === normalize(a.name) ? known.name : a.name;
    // Facts the source gives about the artist (spec 010: official description, genres) only fill gaps – what we
    // already have is kept (no user data or AI text is overwritten).
    artists.set(a.slug, { ...a.info, ...known, id: a.slug, name });
    const old = performances.get(a.slug);
    const when = schedule(a);
    if (a.unconfirmed) when.unconfirmed = true;
    if (when.day) changes.scheduled++;
    if (!old) {
      performances.set(a.slug, { id: prefix + a.slug, artistId: a.slug, status: when.start ? 'scheduled' : 'announced', firstSeen: today, url: a.url, ...when });
      changes.added.push(a.slug);
    } else {
      const status = old.status === 'cancelled' ? 'announced' : old.status;
      if (old.status === 'cancelled') changes.returned.push(a.slug);
      const { unconfirmed: _u, ...rest } = old;
      const next = { ...rest, status, url: a.url, ...when };
      if (next.start && next.status === 'announced') next.status = 'scheduled';
      performances.set(a.slug, next);
    }
  }
  for (const p of removed) {
    performances.set(p.artistId, { ...p, status: 'cancelled' });
    changes.cancelled.push(p.artistId);
  }

  const byId = (x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
  const lineup = {
    ...prev,
    festival: festival.id,
    year: festival.edition.year,
    source: festival.lineup.url,
    baseline: prev?.baseline ?? today,
    ...(days.size ? { days: [...days.values()].sort((x, y) => (x.date ?? '').localeCompare(y.date ?? '')) } : {}),
    ...(stages.size ? { stages: [...stages.values()] } : {}),
    artists: [...artists.values()].sort(byId),
    performances: [...performances.values()].sort(byId),
  };
  return { lineup, changes };
}

// Program file (lineup.program, spec 010 rev. 1): another project's lineup file in our format adds days, stages,
// times and official descriptions. The official playlist is the gold standard for *who* plays: a name only in the
// program file is kept as unconfirmed (shown with »?«), and the playlist's names are never cancelled by it.
// Matching is by our own id (slug of the name) – the other project's ids are not used; lineup.program.aliases maps
// a program name's slug to ours where the spelling differs (fx »Bicep (Live)« → bicep). With confirms (the festival's
// `lineup.program.confirms`, the owner's choice) the program file is also official: its extra names get no »?«.
export function withProgram(found, programActs, aliases = {}, { confirms = false } = {}) {
  const official = new Map(found.map((a) => [a.slug, a]));
  const out = new Map(found.map((a) => [a.slug, { ...a }]));
  for (const p of programActs) {
    const slug = aliases[slugify(p.name)] ?? slugify(p.name);
    if (!slug) continue;
    const { slug: _, name, url, ...facts } = p;
    if (official.has(slug)) out.set(slug, { ...out.get(slug), ...facts, url });
    else if (!out.has(slug)) out.set(slug, { ...facts, slug, name, url, ...(confirms ? {} : { unconfirmed: true }) });
  }
  return [...out.values()];
}

// Names kept by hand (lineup.file) next to any source – the source wins on spelling and link (spec 002 FR-009).
export function withHandList(found, festival) {
  const { file, adapter } = festival.lineup;
  if (!file || adapter === 'manual') return found;
  const path = join(ROOT, 'festivals', festival.id, file);
  if (!existsSync(path)) return found;
  const bySlug = new Map(found.map((a) => [a.slug, a]));
  for (const a of parseManual(readFileSync(path, 'utf8'), festival.lineup)) if (!bySlug.has(a.slug)) bySlug.set(a.slug, a);
  return [...bySlug.values()];
}

// A playlist as control (lineup.check): names on it that the lineup lacks are only reported, never added.
export async function checkAgainstPlaylist(festival, found, { env = process.env, fetchImpl = fetch } = {}) {
  const check = festival.lineup.check;
  if (!check || !env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return [];
  const bearer = await spotify.token({ id: env.SPOTIFY_CLIENT_ID, secret: env.SPOTIFY_CLIENT_SECRET, fetchImpl });
  const list = await spotify.playlistArtists(spotify.playlistId(check.url), bearer, { fetchImpl });
  const ours = new Set(found.map((a) => normalize(a.name)));
  return list.artists.map((a) => a.name).filter((n) => !ours.has(normalize(n)));
}

export function inWindow(festival, today) {
  return today <= festival.edition.end;
}

async function main(args) {
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const only = opt('--only');
  const onlyAdapter = opt('--adapter');
  const onlyProgram = args.includes('--with-program'); // the daily run: festivals with a program file (spec 010)
  let failed = 0;
  for (const festival of loadFestivals()) {
    if (only && festival.id !== only) continue;
    if (onlyAdapter && festival.lineup?.adapter !== onlyAdapter) continue;
    if (onlyProgram && !festival.lineup?.program) continue;
    if (!festival.lineup) {
      console.log(`${festival.id}: ingen lineup-kilde i config – springes over`);
      continue;
    }
    if (!inWindow(festival, today)) {
      console.log(`${festival.id}: uden for festivalvinduet (sluttede ${festival.edition.end}) – springes over`);
      continue;
    }
    try {
      const prev = readLineup(festival);
      const path = lineupPath(festival);
      const result = await ADAPTERS[festival.lineup.adapter].fetchLineup(festival.lineup, { festival, prev });
      // Adapters return the acts, or (json) { found, etag } / { unchanged } – the last successful check is kept (FR-005).
      if (result?.unchanged && prev) {
        writeFileSync(path, JSON.stringify({ ...prev, checked: today }, null, 2) + '\n');
        console.log(`${festival.id}: kilden er uændret siden sidst (ETag) – tjekket ${today}`);
        continue;
      }
      const etag = Array.isArray(result) ? null : result.etag;
      let found = withHandList(Array.isArray(result) ? result : result.found, festival);
      if (festival.lineup.program) {
        // Without the official list there is nothing to confirm against – write nothing (FR-006).
        if (!found.length) throw new Error('den officielle liste kunne ikke læses (Spotify-nøgler?) – programfilen bruges ikke alene; intet skrevet');
        const program = await json.fetchLineup(festival.lineup.program, { festival, missingOk: true });
        if (program.missing) {
          console.log(`${festival.id}: programfilen findes ikke endnu (HTTP 404) – kun den officielle liste`);
        } else {
          found = withProgram(found, program.found, festival.lineup.program.aliases, { confirms: festival.lineup.program.confirms === true });
          const extra = found.filter((a) => a.unconfirmed).map((a) => a.name);
          if (extra.length) console.log(`${festival.id}: ${extra.length} navne kun i programfilen (vises med ?): ${extra.join(', ')}`);
        }
      }
      try {
        const missing = await checkAgainstPlaylist(festival, found);
        if (missing.length) console.log(`::warning::${festival.id}: kontrol-playlisten har ${missing.length} navne, kilden ikke har: ${missing.join(', ')} – tjek dem, og læg de rigtige i festivals/${festival.id}/${festival.lineup.file ?? 'lineup.txt'}`);
      } catch (err) {
        console.log(`::warning::${festival.id}: kontrol-playlisten kunne ikke læses: ${err.message}`);
      }
      if (!found.length && (festival.lineup.adapter === 'manual' || ADAPTERS[festival.lineup.adapter].emptyIsOk)) {
        console.log(`${festival.id}: ingen navne endnu – springes over`);
        continue;
      }
      const merged = mergeLineup(prev, found, { festival, today });
      const { changes } = merged;
      const lineup = { ...merged.lineup, checked: today, ...(etag ? { sourceEtag: etag } : {}) };
      if (!etag) delete lineup.sourceEtag;
      mkdirSync(join(path, '..'), { recursive: true });
      writeFileSync(path, JSON.stringify(lineup, null, 2) + '\n');
      console.log(`${festival.id}: ${found.length} navne · nye ${changes.added.length} · aflyst ${changes.cancelled.length} · tilbage ${changes.returned.length} · med dag ${changes.scheduled}`);
    } catch (err) {
      failed++;
      console.error(`::error::${festival.id}: ${err.message}`);
    }
  }
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
