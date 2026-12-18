// Updates app/data/<id>/<year>/lineup.json for every festival with a lineup source (config: lineup).
// Keeps firstSeen (spec 001 FR-006), marks vanished names as cancelled and refuses to write when a run would remove
// more than 20 % of the known names (spec 002 FR-004).
// Usage: node scripts/lineup.mjs [--today YYYY-MM-DD] [--only <id>]
// Exit code 1 if any festival failed; the others are still written.
import { normalize } from '../app/js/search.js';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadFestivals, readJson } from './lib.mjs';
import * as links from './adapters/links.mjs';
import * as manual from './adapters/manual.mjs';

const ADAPTERS = { links, manual };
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
  const changes = { added: [], cancelled: [], returned: [] };

  for (const a of found) {
    // Keep what we know about the artist (AI text, genres, spelling from the source) – only the name can change,
    // and the spelling from the source wins as long as it is the same name.
    const known = artists.get(a.slug);
    const name = known && normalize(known.name) === normalize(a.name) ? known.name : a.name;
    artists.set(a.slug, { ...known, id: a.slug, name });
    const old = performances.get(a.slug);
    if (!old) {
      performances.set(a.slug, { id: prefix + a.slug, artistId: a.slug, status: 'announced', firstSeen: today, url: a.url });
      changes.added.push(a.slug);
    } else {
      const status = old.status === 'cancelled' ? 'announced' : old.status;
      if (old.status === 'cancelled') changes.returned.push(a.slug);
      performances.set(a.slug, { ...old, status, url: a.url });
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
    artists: [...artists.values()].sort(byId),
    performances: [...performances.values()].sort(byId),
  };
  return { lineup, changes };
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
  let failed = 0;
  for (const festival of loadFestivals()) {
    if (only && festival.id !== only) continue;
    if (!festival.lineup) {
      console.log(`${festival.id}: ingen lineup-kilde i config – springes over`);
      continue;
    }
    if (!inWindow(festival, today)) {
      console.log(`${festival.id}: uden for festivalvinduet (sluttede ${festival.edition.end}) – springes over`);
      continue;
    }
    try {
      const found = await ADAPTERS[festival.lineup.adapter].fetchLineup(festival.lineup, { festival });
      if (!found.length && festival.lineup.adapter === 'manual') {
        console.log(`${festival.id}: ingen navne i festivals/${festival.id}/${festival.lineup.file} endnu – springes over`);
        continue;
      }
      const { lineup, changes } = mergeLineup(readLineup(festival), found, { festival, today });
      const path = lineupPath(festival);
      mkdirSync(join(path, '..'), { recursive: true });
      writeFileSync(path, JSON.stringify(lineup, null, 2) + '\n');
      console.log(`${festival.id}: ${found.length} navne · nye ${changes.added.length} · aflyst ${changes.cancelled.length} · tilbage ${changes.returned.length}`);
    } catch (err) {
      failed++;
      console.error(`::error::${festival.id}: ${err.message}`);
    }
  }
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
