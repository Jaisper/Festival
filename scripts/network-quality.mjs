// Band network (spec 022, v4, FR-033/FR-035): how good is the data behind the network? Measures the targets –
// representation, validated identity, meaningful genre, a documented recommendation – and popularity bias, per
// festival, from the published files. `node scripts/network-quality.mjs` prints a table; the test suite checks floors.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { loadFestivals, ROOT } from './lib.mjs';
import { lineupPath } from './lineup.mjs';

export const TARGETS = { represented: 1, validated: 0.95, genre: 0.95, recommended: 0.8 };

const spearman = (xs, ys) => {
  const rank = (v) => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = []; o.forEach(([, i], k) => { r[i] = k; }); return r; };
  const rx = rank(xs); const ry = rank(ys); const n = xs.length;
  if (n < 3) return null;
  const mx = (n - 1) / 2; let num = 0; let dx = 0; let dy = 0;
  for (let i = 0; i < n; i++) { num += (rx[i] - mx) * (ry[i] - mx); dx += (rx[i] - mx) ** 2; dy += (ry[i] - mx) ** 2; }
  return num / Math.sqrt(dx * dy);
};

// lineup + related.json (schema 2 or 3) → the measurements.
export function quality(lineup, related) {
  const ids = (lineup?.artists ?? []).map((a) => a.id);
  const A = related?.artists ?? {};
  const n = ids.length || 1;
  const share = (f) => ids.filter(f).length / n;
  const links = (related?.links ?? []).filter((l) => l.kind === 'direct' || l.w >= 0.25);
  const mus = related?.musical ?? [];
  const audience = new Map(ids.map((id) => [id, 0])); const musical = new Map(ids.map((id) => [id, 0]));
  for (const l of links) { audience.set(l.a, (audience.get(l.a) ?? 0) + 1); audience.set(l.b, (audience.get(l.b) ?? 0) + 1); }
  for (const l of mus) if (l.conf >= 0.5) { musical.set(l.a, (musical.get(l.a) ?? 0) + 1); musical.set(l.b, (musical.get(l.b) ?? 0) + 1); }
  const validated = (id) => ['verified', 'consistent'].includes(A[id]?.check) || (A[id]?.status === 'no-mbid' && A[id]?.identity === 'override');
  // Popularity bias: does degree follow listener count? And how much of all links touch the 10 % most listened?
  const withL = ids.filter((id) => Number.isFinite(A[id]?.listeners));
  const top = new Set([...withL].sort((a, b) => A[b].listeners - A[a].listeners).slice(0, Math.max(1, Math.round(withL.length / 10))));
  const allLinks = related?.links ?? [];
  return {
    total: ids.length,
    represented: share((id) => Boolean(A[id])),
    identified: share((id) => Boolean(A[id]?.mbid || A[id]?.members)),
    validated: share(validated),
    verified: share((id) => A[id]?.check === 'verified'),
    genre: share((id) => ['documented'].includes(A[id]?.genreQuality) || (A[id]?.genres?.length && !A[id]?.genreQuality)),
    genreWeak: share((id) => A[id]?.genreQuality === 'weak'),
    audience: share((id) => audience.get(id) > 0),
    recommended: share((id) => audience.get(id) > 0 || musical.get(id) > 0),
    textAboutOther: ids.filter((id) => A[id]?.textAboutOther),
    conflicts: ids.filter((id) => A[id]?.status === 'conflict'),
    unvalidated: ids.filter((id) => (A[id]?.mbid || A[id]?.members) && !validated(id)),
    noRecommendation: ids.filter((id) => !(audience.get(id) > 0 || musical.get(id) > 0)),
    bias: {
      degreeVsListeners: spearman(withL.map((id) => A[id].listeners), withL.map((id) => audience.get(id))),
      topShare: allLinks.length ? allLinks.filter((l) => top.has(l.a) || top.has(l.b)).length / allLinks.length : null,
    },
  };
}

export function qualityAll() {
  const out = {};
  for (const f of loadFestivals()) {
    if (f.bandMap !== true) continue;
    const lp = lineupPath(f); const rp = join(dirname(lp), 'related.json');
    if (!existsSync(lp) || !existsSync(rp)) continue;
    out[f.id] = quality(JSON.parse(readFileSync(lp, 'utf8')), JSON.parse(readFileSync(rp, 'utf8')));
  }
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const pct = (x) => (x === null || x === undefined ? '–' : `${Math.round(x * 100)} %`);
  for (const [id, q] of Object.entries(qualityAll())) {
    console.log(`${id} (${q.total} kunstnere)`);
    console.log(`  repræsenteret ${pct(q.represented)} · identitet ${pct(q.identified)} · valideret ${pct(q.validated)} (verificeret ${pct(q.verified)}) · meningsfuld genre ${pct(q.genre)} (svag ${pct(q.genreWeak)})`);
    console.log(`  publikumsrelation ${pct(q.audience)} · mindst én dokumenteret anbefaling ${pct(q.recommended)}`);
    console.log(`  bias: grad~lyttere ρ=${q.bias.degreeVsListeners?.toFixed(2) ?? '–'} · forbindelser med top-10 % ${pct(q.bias.topShare)}`);
    for (const k of ['conflicts', 'unvalidated', 'textAboutOther', 'noRecommendation']) if (q[k].length) console.log(`  ${k}: ${q[k].join(', ')}`);
  }
  void ROOT;
}
