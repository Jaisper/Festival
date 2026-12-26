// Band network (spec 022, v3): three genuinely different views of the same graph (FR-022…FR-025). DOM-free.
// Each view has its own layout, its own state and its own camera; they share only the model (net-model.js) and the
// drawing primitives. A scene is what the page draws: nodes with a position, edges and labels.
import { discover, hash } from './network.js';
import { genreSimilarity, label as groupLabel, UNKNOWN } from './genre-taxonomy.js';
import { neighbours } from './related-links.js';

export const MODES = ['genre', 'artist', 'mine'];
export const DEFAULT_CAMERA = Object.freeze({
  genre: Object.freeze({ yaw: 0.6, pitch: -0.35, zoom: 1 }),
  artist: Object.freeze({ yaw: 0.35, pitch: -0.3, zoom: 1.3 }),
  mine: Object.freeze({ yaw: 0, pitch: -0.45, zoom: 1.05 }),
});

const len = (a) => Math.hypot(...a);
const fib = (n) => Array.from({ length: n }, (_, i) => {
  const y = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - y * y); const t = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(t) * r, y, Math.sin(t) * r];
});
function jitter(id, k = 1) {
  let s = hash(id) || 1;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  return [r() * k, r() * k, r() * k];
}

// ---------- Genre map (FR-022) ----------
// Which genre families are musical neighbours (spec 022 T28): their clusters are drawn towards each other, all others
// push apart – so metal sits by punk but away from rock's indie side, and r&b by hip-hop and jazz, far from metal.
export const FAMILY_ORDER = ['metal', 'punk', 'rock', 'folk', 'world', 'jazz', 'rnb', 'hiphop', 'electronic', 'pop', 'experimental'];
export const RELATED_FAMILIES = [['metal', 'punk'], ['punk', 'rock'], ['rock', 'folk'], ['rock', 'pop'], ['pop', 'electronic'], ['electronic', 'hiphop'],
  ['hiphop', 'rnb'], ['rnb', 'jazz'], ['jazz', 'world'], ['folk', 'world'], ['experimental', 'electronic'], ['rnb', 'pop']];
const familyRank = (key) => { const i = FAMILY_ORDER.indexOf(key.split('/')[0]); return i < 0 ? FAMILY_ORDER.length : i; };
const related = (a, b) => { const x = a.split('/')[0]; const y = b.split('/')[0]; return x === y || RELATED_FAMILIES.some(([p, q]) => (p === x && q === y) || (p === y && q === x)); };

// Anchors for the clusters: start evenly on a sphere, then relax – every pair pushes apart, related families (and
// sub-genres of one family) pull together – and stay on the sphere.
function familyAnchors(keys) {
  if (keys.length === 1) return new Map([[keys[0], [0, 0, 0]]]);
  const p = fib(keys.length);
  for (let it = 0; it < 300; it++) {
    const t = 0.05 * (1 - it / 300) + 0.002;
    const move = p.map(() => [0, 0, 0]);
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const d = p[i].map((v, c) => v - p[j][c]); const l = len(d) || 1e-3;
      const f = 0.06 / (l * l) - (related(keys[i], keys[j]) ? 0.25 * l : 0);
      for (let c = 0; c < 3; c++) { move[i][c] += (d[c] / l) * f; move[j][c] -= (d[c] / l) * f; }
    }
    for (let i = 0; i < p.length; i++) {
      const l = len(move[i]); const s2 = l > t ? t / l : 1;
      const q = p[i].map((v, c) => v + move[i][c] * s2); const ql = len(q) || 1;
      p[i] = q.map((v) => v / ql);
    }
  }
  return new Map(keys.map((k, i) => [k, p[i]]));
}
// Every artist that has a place (listening data or a known genre) in the cluster of its main group; artists with
// listening data but no known genre form their own grey cluster. Clusters are spheres around anchors that are pushed
// apart until no two overlap; inside a cluster the most genre-alike sit closest. Never depends on a selection.
export function genreLayout(model, { iterations = 160 } = {}) {
  const ids = model.ids.filter((i) => model.pos.has(i));
  const groups = new Map();
  for (const i of ids) { const g = model.group.get(i); (groups.get(g) ?? groups.set(g, []).get(g)).push(i); }
  const keys = [...groups.keys()].sort((x, y) => familyRank(x) - familyRank(y) || x.localeCompare(y));
  const radius = new Map(keys.map((k) => [k, 0.05 + 0.032 * Math.sqrt(groups.get(k).length)]));
  // Anchors from familyAnchors (related families side by side), then pushed apart until no two clusters come close.
  const dirs = familyAnchors(keys);
  const anchors = new Map(keys.map((k) => [k, dirs.get(k).map((v) => v * 0.8)]));
  for (let it = 0; it < 200; it++) {
    let moved = false;
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
      const A = anchors.get(keys[i]); const B = anchors.get(keys[j]);
      const d = A.map((v, c) => v - B[c]); const l = len(d) || 1e-3;
      const need = 1.8 * (radius.get(keys[i]) + radius.get(keys[j]));
      if (l < need) { const f = (need - l) / 2 / l; for (let c = 0; c < 3; c++) { A[c] += d[c] * f; B[c] -= d[c] * f; } moved = true; }
    }
    if (!moved) break;
  }
  const pos = new Map();
  for (const k of keys) {
    const mem = groups.get(k).sort();
    const p = mem.map((i) => jitter(i, 0.5));
    const sim = mem.map((a) => mem.map((b) => (a === b ? 0 : genreSimilarity(model.mass.get(a), model.mass.get(b)))));
    for (let it = 0; it < iterations; it++) {
      const t = 0.05 * (1 - it / iterations) + 0.002;
      const move = p.map(() => [0, 0, 0]);
      for (let i = 0; i < p.length; i++) {
        for (let j = i + 1; j < p.length; j++) {
          const d = p[i].map((v, c) => v - p[j][c]); const l = len(d) || 1e-3;
          const f = 0.02 / (l * l) - 0.12 * sim[i][j] * l; // push apart, pull the genre-alike together
          for (let c = 0; c < 3; c++) { move[i][c] += (d[c] / l) * f; move[j][c] -= (d[c] / l) * f; }
        }
        for (let c = 0; c < 3; c++) move[i][c] -= p[i][c] * 0.05; // keep the cluster round
      }
      for (let i = 0; i < p.length; i++) {
        const l = len(move[i]); const s = l > t ? t / l : 1;
        for (let c = 0; c < 3; c++) p[i][c] += move[i][c] * s;
      }
    }
    const mid = [0, 1, 2].map((c) => p.reduce((s, v) => s + v[c], 0) / p.length);
    const far = Math.max(1e-6, ...p.map((v) => len(v.map((x, c) => x - mid[c]))));
    const r = mem.length === 1 ? 0 : radius.get(k);
    mem.forEach((id, i) => pos.set(id, p[i].map((v, c) => anchors.get(k)[c] + ((v - mid[c]) / far) * r)));
  }
  // Fit into the cube with one scale (isotropic).
  const ext = Math.max(1e-6, ...[...pos.values()].flatMap((v) => v.map(Math.abs)));
  const s = 0.88 / ext;
  for (const [k, v] of pos) pos.set(k, v.map((x) => x * s));
  const clusters = keys.map((k) => ({
    key: k, label: groupLabel(k), members: groups.get(k), centre: anchors.get(k).map((x) => x * s), radius: (groups.get(k).length === 1 ? 0.04 : radius.get(k)) * s,
  }));
  return { pos, clusters };
}

// ---------- Artist map (FR-023) ----------
// The chosen artist at the centre and its most relevant listening neighbours around it: relevance = weight ×
// confidence (inferred × 0.8); the 5–15 best (more than 5 only while they are at least a quarter as relevant as the
// best). Distance from the centre falls with the weight; neighbours of the same genre group sit side by side.
export function artistLayout(model, centre, { min = 5, max = 15 } = {}) {
  const ranked = neighbours(centre, model.links)
    .map((n) => ({ ...n, relevance: n.w * (n.conf ?? 1) * (n.kind === 'direct' ? 1 : 0.8) }))
    .sort((a, b) => b.relevance - a.relevance || a.id.localeCompare(b.id));
  const best = ranked[0]?.relevance ?? 0;
  const near = ranked.filter((n, i) => i < min || n.relevance >= best / 4).slice(0, max);
  const wMax = Math.max(1e-6, ...near.map((n) => n.w));
  const order = [...near].sort((a, b) => (model.group.get(a.id) ?? '').localeCompare(model.group.get(b.id) ?? '') || b.w - a.w);
  const dirs = fib(order.length);
  const pos = new Map([[centre, [0, 0, 0]]]);
  const radiusOf = (w) => 0.22 + 0.68 * (1 - w / wMax);
  order.forEach((n, i) => pos.set(n.id, dirs[i].map((v) => v * radiusOf(n.w))));
  return { pos, centre, neighbours: near.map((n) => ({ ...n, radius: radiusOf(n.w) })) };
}

// ---------- My discovery (FR-024) ----------
// Only the visitor's own (♥ and plan) and the suggestions: the chosen on an inner ring, each suggestion outside,
// towards the chosen that explain it, closer the better it scores.
export function discoveryLayout(model, seeds, { limit = 10 } = {}) {
  const chosen = [...new Set(seeds)].filter((i) => model.pos.has(i)).sort();
  const recs = discover(chosen, model.links, { limit });
  const pos = new Map();
  chosen.forEach((id, k) => {
    if (chosen.length === 1) { pos.set(id, [0, 0, 0]); return; }
    const a = (2 * Math.PI * k) / chosen.length;
    pos.set(id, [Math.cos(a) * 0.32, (k % 2 ? 0.08 : -0.08), Math.sin(a) * 0.32]);
  });
  // Suggestions: each on its own direction (spread over a sphere), turned towards the choices that explain it.
  const top = Math.max(1e-6, ...recs.map((r) => r.score));
  const spread = fib(recs.length);
  recs.forEach((r, k) => {
    const toward = [0, 0, 0];
    for (const v of r.via) { const p = pos.get(v.id); if (!p) continue; for (let c = 0; c < 3; c++) toward[c] += p[c] * v.w; }
    const tl = len(toward);
    const dir = spread[k].map((x, c) => x + (tl > 1e-3 ? (toward[c] / tl) * 0.7 : 0));
    const l = len(dir) || 1;
    const rad = 0.55 + 0.35 * (1 - r.score / top);
    pos.set(r.id, dir.map((x) => (x / l) * rad));
  });
  return { pos, seeds: chosen, recs };
}

// ---------- State per view (FR-025) ----------
export function createState({ centre = null } = {}) {
  return {
    mode: 'genre',
    genre: { camera: { ...DEFAULT_CAMERA.genre }, filter: new Set(), showLinks: true },
    artist: { camera: { ...DEFAULT_CAMERA.artist }, centre },
    mine: { camera: { ...DEFAULT_CAMERA.mine } },
  };
}
// Actions: { type: 'mode', mode } · { type: 'open-artist', id } · { type: 'filter', group } · { type: 'clear-filter' }
// · { type: 'links', on } · { type: 'camera', camera } · { type: 'reset-camera' }. Returns the same object, changed.
export function update(state, action) {
  const view = state[state.mode];
  switch (action.type) {
    case 'mode': if (MODES.includes(action.mode)) state.mode = action.mode; break;
    case 'open-artist':
      state.mode = 'artist';
      if (state.artist.centre !== action.id) { state.artist.centre = action.id; state.artist.camera = { ...DEFAULT_CAMERA.artist }; }
      break;
    case 'filter': if (state.genre.filter.has(action.group)) state.genre.filter.delete(action.group); else state.genre.filter.add(action.group); break;
    case 'clear-filter': state.genre.filter.clear(); break;
    case 'links': state.genre.showLinks = Boolean(action.on); break;
    case 'camera': Object.assign(view.camera, action.camera); break;
    case 'reset-camera': view.camera = { ...DEFAULT_CAMERA[state.mode] }; break;
    default: break;
  }
  return state;
}

// ---------- Scenes ----------
// → { mode, nodes: [{ id, pos, role }], edges: [{ a, b, w, kind }], groups: [{ key, label, centre, radius, members }] }.
// cache: an object kept by the caller (layouts are computed once per model / centre).
export function buildScene(model, state, { seeds = [], cache = {} } = {}) {
  if (state.mode === 'genre') {
    cache.genre ??= genreLayout(model);
    const { pos, clusters } = cache.genre;
    const f = state.genre.filter;
    const nodes = [...pos].map(([id, p]) => ({ id, pos: p, role: 'node', dim: f.size > 0 && !f.has(model.group.get(id)) }));
    let edges = [];
    if (state.genre.showLinks) {
      const best = new Map();
      for (const l of model.links) for (const x of [l.a, l.b]) if (l.kind === 'direct' && (!best.has(x) || best.get(x).w < l.w)) best.set(x, l);
      edges = [...new Set(best.values())].filter((l) => pos.has(l.a) && pos.has(l.b));
    }
    return { mode: 'genre', nodes, edges, groups: clusters.filter((c) => !f.size || f.has(c.key)) };
  }
  if (state.mode === 'artist') {
    const centre = state.artist.centre;
    if (!centre || !model.pos.has(centre)) return { mode: 'artist', nodes: [], edges: [], groups: [], centre: null, neighbours: [] };
    const key = `artist:${centre}`;
    cache[key] ??= artistLayout(model, centre);
    const { pos, neighbours: near } = cache[key];
    return {
      mode: 'artist', centre, neighbours: near, groups: [],
      nodes: [...pos].map(([id, p]) => ({ id, pos: p, role: id === centre ? 'centre' : 'neighbour' })),
      edges: near.map((n) => ({ a: centre, b: n.id, w: n.w, kind: n.kind })),
    };
  }
  const key = `mine:${[...new Set(seeds)].sort().join(',')}`;
  cache[key] ??= discoveryLayout(model, seeds);
  const { pos, seeds: chosen, recs } = cache[key];
  const isSeed = new Set(chosen); const isRec = new Set(recs.map((r) => r.id));
  return {
    mode: 'mine', seeds: chosen, recs, groups: [],
    nodes: [...pos].map(([id, p]) => ({ id, pos: p, role: isSeed.has(id) ? 'seed' : 'rec' })),
    edges: model.links.filter((l) => (isSeed.has(l.a) && isRec.has(l.b)) || (isSeed.has(l.b) && isRec.has(l.a))),
  };
}

export { UNKNOWN };
