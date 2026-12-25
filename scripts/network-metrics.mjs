// Band network (spec 022, FR-021): measurements of a cube layout, used by the tests and for the before/after numbers in
// specs/022-band-netvaerk/plan.md. Pure functions; positions are Map id → [x, y, z].
//   node scripts/network-metrics.mjs <fixture.json> …   → a table for each fixture (new model)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { project } from '../app/js/network.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// The reference relation: direct listening strength (raw / √(topA·topB)) from the similar-artist lists themselves –
// independent of either model's fusion and thresholds. artists: [{ id, mbid, similar }] → Map id → [[id, d]] strongest first.
export function referenceNeighbours(artists) {
  const lists = new Map(artists.filter((a) => a.mbid && a.similar?.length).map((a) => [a.id, new Map(a.similar.map(([m, s]) => [m, s]))]));
  const top = new Map([...lists].map(([id, l]) => [id, Math.max(...l.values())]));
  const out = new Map();
  for (const A of artists) {
    for (const B of artists) {
      if (A === B || !A.mbid || !B.mbid) continue;
      const seen = [lists.get(A.id)?.get(B.mbid), lists.get(B.id)?.get(A.mbid)].filter((v) => v > 0);
      if (!seen.length) continue;
      const ta = top.get(A.id); const tb = top.get(B.id);
      const d = seen.reduce((s, v) => s + v, 0) / seen.length / (ta && tb ? Math.sqrt(ta * tb) : (ta || tb));
      (out.get(A.id) ?? out.set(A.id, []).get(A.id)).push([B.id, d]);
    }
  }
  for (const l of out.values()) l.sort((x, y) => y[1] - x[1]);
  return out;
}

// Neighbourhood preservation @k: for artists with ≥ k reference neighbours, the share of their k strongest that are also
// among their k nearest in the cube. 1 = the cube keeps every listening neighbourhood.
export function neighbourhoodPreservation(pos, ref, k = 5) {
  const scores = [];
  for (const [id, list] of ref) {
    if (!pos.has(id)) continue;
    const want = list.filter(([o]) => pos.has(o)).slice(0, k).map(([o]) => o);
    if (want.length < Math.min(k, 3)) continue;
    const near = [...pos.keys()].filter((o) => o !== id).sort((a, b) => dist(pos.get(id), pos.get(a)) - dist(pos.get(id), pos.get(b))).slice(0, want.length);
    scores.push(want.filter((o) => near.includes(o)).length / want.length);
  }
  return scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : null;
}

// Spearman correlation between reference strength and cube distance over all reference pairs (−1 = strong is near).
export function strengthDistanceCorrelation(pos, ref) {
  const pairs = [];
  for (const [a, list] of ref) for (const [b, d] of list) if (a < b && pos.has(a) && pos.has(b)) pairs.push([d, dist(pos.get(a), pos.get(b))]);
  const rank = (v) => { const o = v.map((x, i) => [x, i]).sort((x, y) => x[0] - y[0]); const r = new Array(v.length); o.forEach(([, i], n) => { r[i] = n; }); return r; };
  const ra = rank(pairs.map((p) => p[0])); const rb = rank(pairs.map((p) => p[1]));
  const n = pairs.length; if (n < 3) return null;
  const m = (n - 1) / 2; let num = 0; let da = 0; let db = 0;
  for (let i = 0; i < n; i++) { num += (ra[i] - m) * (rb[i] - m); da += (ra[i] - m) ** 2; db += (rb[i] - m) ** 2; }
  return num / Math.sqrt(da * db);
}

// Mean silhouette of the genre groups in the cube (−1…1; > 0 = artists are nearer their own group than the next).
export function silhouette(pos, groupOf) {
  const ids = [...pos.keys()].filter((i) => groupOf.get(i));
  const groups = new Map();
  for (const i of ids) (groups.get(groupOf.get(i)) ?? groups.set(groupOf.get(i), []).get(groupOf.get(i))).push(i);
  const s = [];
  for (const i of ids) {
    const own = groups.get(groupOf.get(i)).filter((j) => j !== i);
    if (!own.length) continue;
    const a = own.reduce((t, j) => t + dist(pos.get(i), pos.get(j)), 0) / own.length;
    let b = Infinity;
    for (const [g, mem] of groups) if (g !== groupOf.get(i)) b = Math.min(b, mem.reduce((t, j) => t + dist(pos.get(i), pos.get(j)), 0) / mem.length);
    if (Number.isFinite(b)) s.push((b - a) / Math.max(a, b));
  }
  return s.length ? s.reduce((t, x) => t + x, 0) / s.length : null;
}

// Rigid alignment (rotation + translation + one scale, Horn's quaternion method) of q onto p; → RMS distance after
// alignment divided by the RMS radius of p (0 = the same shape).
export function alignedDisplacement(p, q) {
  const n = p.length; if (n < 3) return 0;
  const mean = (a) => [0, 1, 2].map((c) => a.reduce((s, v) => s + v[c], 0) / n);
  const mp = mean(p); const mq = mean(q);
  const P = p.map((v) => v.map((x, c) => x - mp[c])); const Q = q.map((v) => v.map((x, c) => x - mq[c]));
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a][b] += Q[i][a] * P[i][b];
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]];
  const shift = N.flat().reduce((s, v) => s + Math.abs(v), 0) + 1;
  let v = [1, 0.1, 0.1, 0.1];
  for (let it = 0; it < 500; it++) {
    const u = N.map((row, i) => row.reduce((s, x, j) => s + x * v[j], 0) + shift * v[i]);
    const l = Math.hypot(...u); v = u.map((x) => x / l);
  }
  const [w, x, y, z] = v;
  const R = [[w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z]];
  const RQ = Q.map((u) => R.map((row) => row[0] * u[0] + row[1] * u[1] + row[2] * u[2]));
  const scale = RQ.reduce((s, u, i) => s + u[0] * P[i][0] + u[1] * P[i][1] + u[2] * P[i][2], 0) / (RQ.reduce((s, u) => s + u[0] ** 2 + u[1] ** 2 + u[2] ** 2, 0) || 1);
  const rms = Math.sqrt(RQ.reduce((s, u, i) => s + (u[0] * scale - P[i][0]) ** 2 + (u[1] * scale - P[i][1]) ** 2 + (u[2] * scale - P[i][2]) ** 2, 0) / n);
  const radius = Math.sqrt(P.reduce((s, u) => s + u[0] ** 2 + u[1] ** 2 + u[2] ** 2, 0) / n);
  return rms / (radius || 1);
}

// Layout stability: lay out without 10 % of the artists (seeded, `trials` times) and compare the rest with the full
// layout after alignment. layoutFn(ids) → Map. → mean relative displacement (lower = more stable).
export function stability(ids, layoutFn, { trials = 5, drop = 0.1 } = {}) {
  const full = layoutFn(ids);
  const out = [];
  for (let t = 1; t <= trials; t++) {
    let s = t * 7919;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const keep = ids.filter(() => r() >= drop);
    const part = layoutFn(keep);
    const common = keep.filter((i) => full.has(i) && part.has(i));
    out.push(alignedDisplacement(common.map((i) => full.get(i)), common.map((i) => part.get(i))));
  }
  return out.reduce((a, b) => a + b, 0) / out.length;
}

// Overlapping label pairs among the labels a view shows. labels: [{ x, y, r, text, size }] (screen px).
export function labelOverlaps(labels, measure = (t, s) => t.length * s * 0.55) {
  const box = labels.map((l) => ({ x: l.x + l.r + 4, y: l.y - l.size / 2 - 1, w: measure(l.text, l.size), h: l.size + 2 }));
  let n = 0;
  for (let i = 0; i < box.length; i++) {
    for (let j = i + 1; j < box.length; j++) {
      const a = box[i]; const b = box[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) n++;
    }
  }
  return n;
}

// Screen items for a default view (the page's start view), for label measurements.
export function screenItems(pos, names, radiusOf, { w = 800, h = 700, yaw = 0.6, pitch = -0.35, zoom = 1 } = {}) {
  return [...pos].map(([id, p3]) => {
    const p = project(p3, { yaw, pitch, zoom, w, h });
    const depth = (p.z + 1.2) / 2.4;
    return { id, x: p.x, y: p.y, depth, r: radiusOf(id) * (p.s / (Math.min(w, h) * 0.3)), size: Math.round(11 + depth * 3), text: names.get(id) };
  });
}

// Pairs judged by ear (fixtures): how close in the cube, as the percentile of their distance among all pairs (0 = closest).
export function pairPercentiles(pos, pairs) {
  const ids = [...pos.keys()]; const all = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) all.push(dist(pos.get(ids[i]), pos.get(ids[j])));
  all.sort((a, b) => a - b);
  return pairs.map(([a, b]) => {
    if (!pos.has(a) || !pos.has(b)) return null;
    const d = dist(pos.get(a), pos.get(b));
    let lo = 0; let hi = all.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (all[mid] < d) lo = mid + 1; else hi = mid; }
    return lo / all.length;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { buildModel } = await import('../app/js/net-model.js');
  for (const file of process.argv.slice(2)) {
    const fx = JSON.parse(readFileSync(file, 'utf8'));
    const t0 = performance.now();
    const m = buildModel({ lineup: fx.lineup, related: fx.related });
    const ms = performance.now() - t0;
    const ref = referenceNeighbours(fx.artists);
    console.log(file, { placed: m.pos.size, clusters: m.clusters, np5: neighbourhoodPreservation(m.pos, ref), rho: strengthDistanceCorrelation(m.pos, ref), silhouette: silhouette(m.pos, m.group), layoutMs: Math.round(ms) });
  }
}

// Genre cohesion, local: the share of each artist's k nearest neighbours in the cube that are in its own group, divided
// by what random placement would give (Σ share²). 1 = no better than chance; higher = groups are neighbourhoods.
export function groupLift(pos, groupOf, k = 3) {
  const ids = [...pos.keys()].filter((i) => groupOf.get(i));
  const share = new Map(); ids.forEach((i) => share.set(groupOf.get(i), (share.get(groupOf.get(i)) ?? 0) + 1 / ids.length));
  const chance = [...share.values()].reduce((s, p) => s + p * p, 0);
  let hit = 0;
  for (const i of ids) {
    const near = ids.filter((j) => j !== i).sort((a, b) => dist(pos.get(i), pos.get(a)) - dist(pos.get(i), pos.get(b))).slice(0, k);
    hit += near.filter((j) => groupOf.get(j) === groupOf.get(i)).length / k;
  }
  return ids.length ? hit / ids.length / chance : null;
}
