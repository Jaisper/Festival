// Converts the hardcoded CACHED_LINEUP from the old single-festival apps (one repo per festival)
// into app/data/<id>/<year>/lineup.json (spec 001 T006). Festival-specific settings (days, stages, artist URL)
// come from festivals/<id>/archive/<year>.json – no festival is named in this file (constitution I).
// Usage: node scripts/convert_cached_lineup.mjs <festival-id> <year> <old index.html> [--today YYYY-MM-DD]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, readJson, validate } from './lib.mjs';

// Reads the object literal `const CACHED_LINEUP = { "Name": { day:"..", stage:"..", time:"..", _slug:".." }, ... };`
// as data (JSON), never by executing the page's script.
export function parseCachedLineup(html) {
  const start = html.indexOf('CACHED_LINEUP');
  if (start < 0) throw new Error('CACHED_LINEUP ikke fundet');
  const open = html.indexOf('{', start);
  const close = html.indexOf('\n};', open);
  if (open < 0 || close < 0) throw new Error('CACHED_LINEUP: kunne ikke finde slutningen');
  const literal = html.slice(open, close + 2)
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":')
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(literal);
}

export function slugify(s) {
  return s.toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'aa')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function convert(cached, archive, { festival, today }) {
  const stages = archive.stages.map((s, i) => ({ id: slugify(s.name), name: s.name, order: i + 1, ...(s.defaultDuration ? { defaultDuration: s.defaultDuration } : {}) }));
  const stageByName = new Map(stages.map((s) => [s.name, s]));
  const dayKeys = new Set(archive.days.map((d) => d.key));
  const artists = new Map();
  const performances = [];
  const ids = new Set();

  for (const [name, info] of Object.entries(cached)) {
    let slug = (info._slug || slugify(name)).toLowerCase();
    if (archive.stripSlugSuffix && slug.endsWith(archive.stripSlugSuffix)) slug = slug.slice(0, -archive.stripSlugSuffix.length);
    const artistId = slugify(slug) || slugify(name);
    if (!artistId) throw new Error(`intet ID for ${JSON.stringify(name)}`);
    artists.set(artistId, { id: artistId, name });

    const stageName = (info.stage || '').trim();
    if (stageName && !stageByName.has(stageName)) {
      const extra = { id: slugify(stageName), name: stageName, order: stages.length + 1 };
      stages.push(extra);
      stageByName.set(stageName, extra);
    }
    const day = (info.day || '').trim();
    if (day && !dayKeys.has(day)) throw new Error(`${name}: ukendt dag ${day} – tilføj den i archive-filen`);
    const time = (info.time || '').trim();

    let id = `${festival}-${archive.year}-${artistId}`;
    for (let n = 2; ids.has(id); n++) id = `${festival}-${archive.year}-${artistId}-${n}`;
    ids.add(id);
    performances.push({
      id,
      artistId,
      ...(stageName ? { stageId: stageByName.get(stageName).id } : {}),
      ...(day ? { day } : {}),
      ...(/^\d{2}:\d{2}$/.test(time) ? { start: time } : {}),
      status: day ? 'scheduled' : 'announced',
      firstSeen: today,
      url: archive.urlOverrides?.[name] ?? archive.urlTemplate.replace('{slug}', slug),
    });
  }

  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return {
    festival,
    year: archive.year,
    source: archive.source,
    baseline: today,
    days: archive.days,
    stages,
    artists: [...artists.values()].sort(byId),
    performances: performances.sort(byId),
  };
}

async function main(args) {
  const [festival, year, htmlPath] = args;
  if (!festival || !year || !htmlPath) {
    console.error('Brug: node scripts/convert_cached_lineup.mjs <festival-id> <år> <gammel index.html> [--today YYYY-MM-DD]');
    process.exit(2);
  }
  const i = args.indexOf('--today');
  const today = i >= 0 ? args[i + 1] : new Date().toISOString().slice(0, 10);
  const archive = readJson(join(ROOT, 'festivals', festival, 'archive', `${year}.json`));
  const lineup = convert(parseCachedLineup(readFileSync(htmlPath, 'utf8')), archive, { festival, today });
  const errors = validate(readJson(join(ROOT, 'schemas', 'lineup.schema.json')), lineup);
  if (errors.length) throw new Error(errors.join('\n'));
  const out = join(ROOT, 'app', 'data', festival, String(year), 'lineup.json');
  mkdirSync(join(out, '..'), { recursive: true });
  writeFileSync(out, JSON.stringify(lineup, null, 2) + '\n');
  const timed = lineup.performances.filter((p) => p.start).length;
  console.log(`skrev ${out.replace(ROOT + '/', '')}: ${lineup.performances.length} optrædener, ${timed} med tid, ${lineup.stages.length} scener`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
