// How widely known each artist is (spec 011 rev. 1): the number of language editions of Wikipedia with an article,
// from Wikidata (the same lookup as the AI text – only when exactly one music artist carries the name). Key-less.
// Used by Rygtebørsen to keep to big touring names. A name without a match gets `reachChecked` and is tried again
// after RECHECK_DAYS. The same lookup fills `genres` (Wikidata P136, else MusicBrainz) for names that have none, so
// Rygtebørsen can tell each festival's style (spec 011 v5); none found → `genresChecked`, tried again after RECHECK_DAYS.
// One name a second, and a pause on HTTP 429 (constitution VII). Usage: node scripts/reach.mjs [--today YYYY-MM-DD] [--limit 200]
// Knows no festival by name (constitution I).
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadFestivals } from './lib.mjs';
import { readLineup, lineupPath } from './lineup.mjs';
import { wikidataArtist, wikipediaCount, entityGenres } from './artist-sources.mjs';

export const RECHECK_DAYS = 30;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// → { checked, changed, failed }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Wikidata answers 429 when asked too fast: wait and try the same call again (twice), then count it as a failure.
async function retry(call, wait) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (err) {
      if (!/HTTP 429/.test(err.message) || attempt >= 2) throw err;
      await wait(30000 * (attempt + 1));
    }
  }
}

const due = (checked, today) => !checked || daysBetween(checked, today) >= RECHECK_DAYS;
const needsReach = (a, today) => a.wikipedias == null && due(a.reachChecked, today);
const needsGenres = (a, today) => a.wikipedias != null && !a.genres?.length && due(a.genresChecked, today);

export async function reachLineup(lineup, { today, limit = 200, fetchImpl = fetch, pause = 1000, mbPause = 1500, wait = sleep, log = () => {} } = {}) {
  const playing = new Set(lineup.performances.filter((p) => p.status !== 'cancelled').map((p) => p.artistId));
  const todo = lineup.artists
    .filter((a) => playing.has(a.id) && (needsReach(a, today) || needsGenres(a, today)))
    .slice(0, limit);
  let changed = 0;
  let failures = 0;
  for (const artist of todo) {
    let wd;
    try {
      wd = await retry(() => wikidataArtist(artist.name, { fetchImpl }), wait);
      failures = 0;
    } catch (err) {
      log(`${artist.name}: ${err.message}`);
      if (++failures >= 3) return { checked: todo.length, changed, failed: true };
      continue;
    }
    if (wd?.entity) {
      artist.wikipedias = wikipediaCount(wd.entity);
      delete artist.reachChecked;
      if (!artist.genres?.length) {
        if (pause) await sleep(pause); // a second Wikidata call for the same name
        let genres;
        try {
          genres = await retry(() => entityGenres(wd.entity, { fetchImpl, mbPause }), wait);
        } catch (err) {
          // The reach is kept; the genres are tried again on the next run (no genresChecked).
          log(`${artist.name} (genrer): ${err.message}`);
          changed++;
          if (++failures >= 3) return { checked: todo.length, changed, failed: true };
          continue;
        }
        if (genres.length) {
          artist.genres = genres;
          delete artist.genresChecked;
        } else artist.genresChecked = today;
      }
    } else if (artist.wikipedias == null) {
      artist.reachChecked = today;
    } else {
      artist.genresChecked = today; // known reach, but the name no longer finds one artist: try again later
    }
    changed++;
    if (pause) await sleep(pause);
  }
  return { checked: todo.length, changed, failed: false };
}

async function main(args) {
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const limit = Number(opt('--limit') ?? 200);
  let failed = false;
  for (const festival of loadFestivals()) {
    const lineup = readLineup(festival);
    if (!lineup) continue;
    const r = await reachLineup(lineup, { today, limit, log: (m) => console.log(`${festival.id}: ${m}`) });
    if (r.changed) writeFileSync(lineupPath(festival), JSON.stringify(lineup, null, 2) + '\n');
    console.log(`${festival.id}: ${r.checked} tjekket, ${r.changed} ændret`);
    if (r.failed) {
      failed = true;
      break; // Wikidata is down – the rest waits for tomorrow
    }
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
