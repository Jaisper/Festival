// Freezes a festival's band-network inputs as a regression fixture (spec 022, FR-021): the lineup (id, name, genres),
// related.json, and the similar-artist lists of both time windows (v4) from the cache, MBIDs shortened to numbers.
//   node scripts/network-fixture.mjs <festival id> <year> > tests/fixtures/network/<id>-<year>.json
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';
import { mergeLists } from './related.mjs';

const [id, year] = process.argv.slice(2);
const dir = join(ROOT, 'app', 'data', id, year);
const lineup = JSON.parse(readFileSync(join(dir, 'lineup.json'), 'utf8'));
const related = JSON.parse(readFileSync(join(dir, 'related.json'), 'utf8'));
const cache = JSON.parse(readFileSync(join(ROOT, 'cache', 'listenbrainz.json'), 'utf8'));
const short = new Map(); const key = (m) => (short.has(m) ? short.get(m) : short.set(m, String(short.size)).get(m));
const artists = lineup.artists.map((a) => {
  const mbid = related.artists[a.id]?.mbid ?? null;
  const members = related.artists[a.id]?.members ?? null;
  const ms = members ?? (mbid ? [mbid] : []);
  // A shared set's list is its members' lists merged as the pipeline does (scripts/related.mjs mergeLists).
  const listOf = (field) => {
    const ls = ms.map((m) => cache[field]?.[m]?.list ?? null);
    const l = ls.length === 1 ? ls[0] : mergeLists(ls);
    return l ? l.map((x) => [key(x.mbid), x.score]) : null;
  };
  return { id: a.id, mbid: mbid && key(mbid), ...(members ? { mbids: members.map(key) } : {}), similar: listOf('similar'), recent: listOf('similarRecent') };
});
const rel = { ...related, artists: Object.fromEntries(Object.entries(related.artists).map(([k, v]) => [k, { ...v, mbid: v.mbid && key(v.mbid), ...(v.members ? { members: v.members.map(key) } : {}) }])) };
process.stdout.write(`${JSON.stringify({ festival: id, year: Number(year), lineup: { year: lineup.year, artists: lineup.artists.map(({ id: i, name, genres }) => ({ id: i, name, ...(genres ? { genres } : {}) })) }, related: rel, artists })}\n`);
