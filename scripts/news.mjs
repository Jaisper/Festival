// Weekly news in the app (spec 003, revision 2): collects the week's new names per festival and publishes them as
// static files – app/data/news/<date>.json plus app/data/news/index.json. No e-mail, no personal data.
// Usage: node scripts/news.mjs [--dry-run] [--force] [--today YYYY-MM-DD]
//   --dry-run prints what would be published and writes nothing.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadFestivals, readJson } from './lib.mjs';
import { readLineup } from './lineup.mjs';

export const NEWS_DIR = join(ROOT, 'app', 'data', 'news');
const INDEX_PATH = join(NEWS_DIR, 'index.json');

export function daysBefore(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

// New = first seen after the last issue. The first fetch of an edition (the baseline) counts too: the names a
// festival has announced so far are news to the users (shown as »annonceret indtil nu«). Cancelled are left out.
// Only the coming edition's lineup is read, so earlier years never come back as news.
export const isFirst = (lineup, since) => Boolean(lineup?.baseline && lineup.baseline > since);

export function newItems(lineup, since) {
  if (!lineup) return [];
  const after = since;
  const artists = new Map(lineup.artists.map((a) => [a.id, a]));
  const stages = new Map((lineup.stages ?? []).map((s) => [s.id, s.name]));
  const days = new Map((lineup.days ?? []).map((d) => [d.key, d.label]));
  return lineup.performances
    .filter((p) => p.status !== 'cancelled' && p.firstSeen > after)
    .map((p) => ({
      performanceId: p.id,
      name: artists.get(p.artistId)?.name ?? p.artistId,
      url: p.url,
      ...about(artists.get(p.artistId)),
      ...(p.day && days.has(p.day) ? { day: days.get(p.day) } : {}),
      ...(p.start ? { start: p.start } : {}),
      ...(p.stageId && stages.has(p.stageId) ? { stage: stages.get(p.stageId) } : {}),
      ...(p.unconfirmed ? { unconfirmed: true } : {}),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'da'));
}

// AI text (scripts/enrich.mjs) always travels with its source (constitution II, spec 003 FR-008).
function about(artist) {
  if (!artist) return {};
  return {
    ...(artist.genres?.length ? { genres: artist.genres.slice(0, 3) } : {}),
    ...(artist.description && artist.descriptionSource
      ? { about: artist.description, aboutSource: artist.descriptionSource, ...(artist.descriptionUrl ? { aboutUrl: artist.descriptionUrl } : {}) }
      : {}),
  };
}

// One issue for all festivals; null when nothing is new (FR-004).
export function buildIssue({ festivals, lineups, since, today }) {
  const sections = festivals
    .map((f) => {
      const lineup = lineups.get(f.id);
      return { festival: f.id, year: lineup?.year ?? f.edition.year, ...(isFirst(lineup, since) ? { first: true } : {}), items: newItems(lineup, since) };
    })
    .filter((s) => s.items.length);
  return sections.length ? { date: today, since, festivals: sections } : null;
}

export function readIndex() {
  return existsSync(INDEX_PATH) ? readJson(INDEX_PATH) : { lastRun: null, issues: [] };
}

// Two scheduled runs per Friday (summer/winter time): never two runs on the same day.
export function alreadyRan(index, today, { force = false } = {}) {
  return !force && index.lastRun === today;
}

// Since the last issue before today – a forced rerun on the same day rebuilds that day's issue with the same names.
export function sinceFor(index, today) {
  return index.issues.find((i) => i.date < today)?.date ?? daysBefore(today, 7);
}

export function updateIndex(index, issue, today) {
  const issues = issue
    ? [{ date: issue.date, counts: Object.fromEntries(issue.festivals.map((s) => [s.festival, s.items.length])) }, ...index.issues.filter((i) => i.date !== issue.date)]
    : index.issues;
  return { generated: 'scripts/news.mjs', lastRun: today, issues };
}

function main(args) {
  const dryRun = args.includes('--dry-run');
  const i = args.indexOf('--today');
  const today = i >= 0 ? args[i + 1] : new Date().toISOString().slice(0, 10);
  const index = readIndex();
  if (!dryRun && alreadyRan(index, today, { force: args.includes('--force') })) {
    console.log(`Allerede kørt ${today} – ingen ny udgave (brug --force for at gennemtvinge)`);
    return;
  }
  const festivals = loadFestivals();
  const lineups = new Map(festivals.map((f) => [f.id, readLineup(f)]).filter(([, l]) => l));
  const since = sinceFor(index, today);
  const issue = buildIssue({ festivals, lineups, since, today });
  for (const f of festivals) {
    const n = issue?.festivals.find((s) => s.festival === f.id)?.items.length ?? 0;
    console.log(`${f.id}: ${n} nye navne siden ${since}`);
  }
  if (dryRun) {
    console.log(issue ? `dry-run: ville udgive ${today} – intet skrevet` : 'dry-run: intet nyt – ingen udgave');
    return;
  }
  mkdirSync(NEWS_DIR, { recursive: true });
  if (issue) writeFileSync(join(NEWS_DIR, `${today}.json`), JSON.stringify(issue, null, 2) + '\n');
  writeFileSync(INDEX_PATH, JSON.stringify(updateIndex(index, issue, today), null, 2) + '\n');
  console.log(issue ? `Udgave ${today} udgivet` : 'Intet nyt – ingen udgave');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
