// Band network (spec 022, v2) – the DOM-free part: layout of the festival's artists in the cube, label placement,
// discovery from the visitor's own choices, bubble size and projection. Pure functions, tested in Node.
export { readLinks, neighbours } from './related-links.js';

// Stable hash of a string (FNV-1a) and a seeded generator: the same artist starts at the same spot every time, and
// adding an artist does not move the others' starting points (FR-019).
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
// A point on the unit sphere from a string.
function direction(str) {
  const r = rng(hash(str));
  const z = r() * 2 - 1; const t = r() * Math.PI * 2; const q = Math.sqrt(1 - z * z);
  return [q * Math.cos(t), q * Math.sin(t), z];
}
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);

// One anchor per genre group on a sphere: start from the group key's hash, push apart, and pull siblings (groups
// with the same parent, e.g. two metal subgenres) together – so the tree shows in the space. → Map key → [x, y, z]
export function clusterAnchors(clusters, { radius = 0.62, iterations = 120 } = {}) {
  const keys = [...clusters].sort();
  const parent = (k) => k.split('/')[0];
  const p = keys.map((k) => direction(k));
  for (let it = 0; it < iterations; it++) {
    const move = p.map(() => [0, 0, 0]);
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        const d = sub(p[i], p[j]); const l = len(d) || 1e-3;
        const sibling = parent(keys[i]) === parent(keys[j]);
        const f = 0.04 / (l * l) - (sibling ? 0.05 * l : 0);
        for (let c = 0; c < 3; c++) { move[i][c] += (d[c] / l) * f; move[j][c] -= (d[c] / l) * f; }
      }
    }
    for (let i = 0; i < p.length; i++) {
      const q = p[i].map((v, c) => v + Math.max(-0.1, Math.min(0.1, move[i][c])));
      const l = len(q) || 1;
      p[i] = q.map((v) => v / l);
    }
  }
  return new Map(keys.map((k, i) => [k, p[i].map((v) => v * radius)]));
}

// An artist's genre target: the weighted mean of its groups' anchors (weighted multi-genre membership, FR-016) –
// a crossover between two groups sits between them. shares: Map group → share. → [x, y, z] | null
export function genreTarget(shares, anchors) {
  let t = 0; const out = [0, 0, 0];
  for (const [k, w] of shares ?? []) {
    const a = anchors.get(k);
    if (!a) continue;
    t += w; for (let c = 0; c < 3; c++) out[c] += a[c] * w;
  }
  return t ? out.map((v) => v / t) : null;
}

// ids: artist ids; links: readLinks() objects. → Map id → [x, y, z] inside the cube (-1…1).
// targets (Map id → [x, y, z]): genre targets. genreNeighbours (Map id → [[id, similarity]]): for artists without
// listening links, the most genre-alike others.
// Layout edges (FR-019) are each artist's `perNode` strongest listening links, each pair once; genre-placed artists
// (no listening links) get springs to their two most genre-alike artists instead. The genre pull on an artist weakens
// with its strongest listening link (× (1 − 0.75·w)), so strong listening ties win. Scaled with one factor on all axes.
export function layout3d(ids, links, { iterations = 300, targets = null, genreNeighbours = null, perNode = 5, genrePull = 0.06, genreOnlyPull = 0.14, directFirst = false, inferredFactor = 1, damp = 0.75 } = {}) {
  const linked = new Set(links.flatMap((l) => [l.a, l.b]));
  const nodes = [...new Set(ids)].filter((id) => linked.has(id) || targets?.get(id)).sort();
  const index = new Map(nodes.map((id, i) => [id, i]));
  const n = nodes.length;
  const pairKey = (i, j) => (i < j ? `${i}:${j}` : `${j}:${i}`);
  const chosen = new Map();
  const byNode = new Map(nodes.map((id) => [id, []]));
  for (const l of links) if (index.has(l.a) && index.has(l.b)) { byNode.get(l.a).push(l); byNode.get(l.b).push(l); }
  const strongest = new Array(n).fill(0);
  for (const [id, list] of byNode) {
    const eff = (l) => (l.kind === 'direct' ? l.w : l.w * inferredFactor) + (directFirst && l.kind === 'direct' ? 1 : 0);
    list.sort((x, y) => eff(y) - eff(x) || (x.a + x.b).localeCompare(y.a + y.b)).slice(0, perNode).forEach((l) => {
      const i = index.get(l.a); const j = index.get(l.b);
      chosen.set(pairKey(i, j), [i, j, l.kind === 'direct' ? l.w : l.w * inferredFactor]);
    });
    strongest[index.get(id)] = list[0]?.w ?? 0;
  }
  const genreOnly = nodes.map((id) => !linked.has(id));
  if (genreNeighbours) {
    nodes.forEach((id, i) => {
      if (!genreOnly[i]) return;
      for (const [o, sim] of (genreNeighbours.get(id) ?? []).filter(([x]) => index.has(x)).slice(0, 2)) {
        const j = index.get(o); const key = pairKey(i, j);
        if (!chosen.has(key) && sim > 0) chosen.set(key, [i, j, 0.35 * sim]);
      }
    });
  }
  const edges = [...chosen.values()];
  const home = nodes.map((id) => targets?.get(id) ?? null);
  const pos = nodes.map((id, i) => {
    const r = rng(hash(id)); const j = () => (r() * 2 - 1) * 0.15;
    return home[i] ? home[i].map((v) => v + j()) : direction(id).map((v) => v * 0.7);
  });
  const k = 1.4 / Math.cbrt(Math.max(n, 1));
  for (let it = 0; it < iterations; it++) {
    const t = 0.12 * (1 - it / iterations) + 0.005;
    const move = pos.map(() => [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = sub(pos[i], pos[j]);
        const f = ((k * k) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-4)) * 0.16;
        for (let c = 0; c < 3; c++) { move[i][c] += d[c] * f; move[j][c] -= d[c] * f; }
      }
    }
    for (const [i, j, w] of edges) {
      const d = sub(pos[i], pos[j]); const dist = len(d) || 1e-4;
      const f = ((dist - k * (1.3 - w)) / dist) * 0.08 * (0.3 + w);
      for (let c = 0; c < 3; c++) { move[i][c] -= d[c] * f; move[j][c] += d[c] * f; }
    }
    for (let i = 0; i < n; i++) {
      if (!home[i]) continue;
      const g = genreOnly[i] ? genreOnlyPull : genrePull * Math.max(0, 1 - damp * strongest[i]);
      for (let c = 0; c < 3; c++) move[i][c] += (home[i][c] - pos[i][c]) * g;
    }
    for (let i = 0; i < n; i++) {
      const l = len(move[i]); const s = l > t ? t / l : 1;
      for (let c = 0; c < 3; c++) pos[i][c] = Math.max(-1.5, Math.min(1.5, pos[i][c] + move[i][c] * s));
    }
  }
  // Isotropic: centre, then one scale for all axes, so distances keep their proportions: the 90th percentile of the
  // largest coordinate → 0.85 (fills the cube; the few beyond are held at its walls).
  const mid = [0, 1, 2].map((c) => pos.reduce((s, p) => s + p[c], 0) / (n || 1));
  const radii = pos.map((p) => Math.max(...sub(p, mid).map(Math.abs))).sort((a, b) => a - b);
  const scale = 0.85 / Math.max(1e-6, radii[Math.floor((radii.length - 1) * 0.9)] ?? 1);
  return new Map(nodes.map((id, i) => [id, pos[i].map((v, c) => Math.max(-0.95, Math.min(0.95, (v - mid[c]) * scale)))]));
}

// Labels without overlap (FR-019): items [{ id, x, y, r, text, size, priority, align? }] → Map id → box { x, y, w, h }
// for the labels that fit, highest priority first. measure(text, size) → width in px. Labels sit to the right of the
// bubble; align 'center' centres them on (x, y) – group names – and shifts them inside the canvas instead of dropping.
export function placeLabels(items, { measure = (t, s) => t.length * s * 0.55, w = Infinity, h = Infinity } = {}) {
  const placed = []; const shown = new Map();
  for (const it of [...items].sort((a, b) => b.priority - a.priority)) {
    const bw = measure(it.text, it.size);
    const box = it.align === 'center'
      ? { x: Math.max(2, Math.min(w - bw - 2, it.x - bw / 2)), y: it.y - it.size / 2 - 1, w: bw, h: it.size + 2 }
      : { x: it.x + it.r + 4, y: it.y - it.size / 2 - 1, w: bw, h: it.size + 2 };
    if (box.x + box.w > w + 40 || box.y < -4 || box.y + box.h > h + 4) continue;
    if (placed.some((b) => box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h)) continue;
    placed.push(box); shown.set(it.id, box);
  }
  return shown;
}

// My discovery (FR-020): artists not yet chosen, scored by their links to the chosen (direct evidence counts fully,
// inferred 0.6, × confidence). → [{ id, score, via: [{ id, w, kind }] }] best first.
export function discover(seeds, links, { limit = 10 } = {}) {
  const chosen = new Set(seeds); const acc = new Map();
  for (const l of links) {
    const inA = chosen.has(l.a); const inB = chosen.has(l.b);
    if (inA === inB) continue;
    const [seed, other] = inA ? [l.a, l.b] : [l.b, l.a];
    const e = acc.get(other) ?? { id: other, score: 0, via: [] };
    e.score += l.w * (l.kind === 'direct' ? 1 : 0.6) * (l.conf ?? 1);
    e.via.push({ id: seed, w: l.w, kind: l.kind });
    acc.set(other, e);
  }
  return [...acc.values()].map((e) => ({ ...e, via: e.via.sort((a, b) => b.w - a.w) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}

// Strength in words (FR-015) – never a percentage: tertiles of the festival's own link weights.
export function strengthTiers(links) {
  const ws = links.map((l) => l.w).sort((a, b) => a - b);
  const q = (p) => ws[Math.min(ws.length - 1, Math.floor(ws.length * p))] ?? 0;
  const [lo, hi] = [q(1 / 3), q(2 / 3)];
  return (w) => (w >= hi ? 'stærk' : w >= lo ? 'middel' : 'svag');
}

// Rotate a point by yaw (around y) and pitch (around x), then perspective onto a w×h canvas.
// → { x, y, z (depth, larger = nearer), s (scale) }
export function project([x, y, z], { yaw, pitch, zoom, w, h }) {
  const cy = Math.cos(yaw); const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy; const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch); const sp = Math.sin(pitch);
  const y2 = y * cp - z1 * sp; const z2 = y * sp + z1 * cp;
  const camera = 3.2;
  const s = (camera / (camera - z2)) * zoom * Math.min(w, h) * 0.3;
  return { x: w / 2 + x1 * s, y: h / 2 + y2 * s, z: z2, s };
}

// The cube's 12 edges as pairs of corners.
export const CUBE_EDGES = (() => {
  const c = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) c.push([x, y, z]);
  const e = [];
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (c[i].filter((v, k) => v !== c[j][k]).length === 1) e.push([c[i], c[j]]);
  return e;
})();

// Bubble radius from the number of ListenBrainz users (FR-020): the AREA grows linearly with the listeners, from a
// floor (min) to max for the festival's most heard name. Unknown (null/undefined) → null: the caller draws it as
// unknown, never as »0 listeners«.
export function bubbleRadius(listeners, most, { min = 3, max = 18 } = {}) {
  if (listeners == null || !Number.isFinite(listeners)) return null;
  const f = most > 0 ? Math.min(1, Math.max(0, listeners / most)) : 0;
  return Math.sqrt(min * min + (max * max - min * min) * f);
}

// Light, distinct colours for the genre groups on the cube's dark stage (by group size); unknown genre is grey.
export const PALETTE = ['#ff6b6b', '#4cc9f0', '#ffd166', '#b8f35d', '#f78fe0', '#a99bff', '#f4a261', '#2ec4b6', '#ffb3c1', '#9be7ff', '#e9edc9'];
export const UNKNOWN_COLOR = '#8a8a8a';
