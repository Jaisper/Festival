// Band network (spec 022) – the DOM-free part: a 3D layout of the festival's artists from related.json, the
// neighbours of one artist, and the projection onto the screen. Pure functions, tested in Node.

// A small seeded random generator, so the same data gives the same cube every time.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// Genre families: the cube's neighbourhoods. An artist belongs to the family of its first (most voted) genre that maps.
export const FAMILIES = [
  ['Metal', /metal|deathcore|djent|grind|doom|sludge|thrash|black ?gaze/],
  ['Punk/hardcore', /punk|hardcore|emo\b|screamo/],
  ['Hip-hop', /hip ?-?hop|\brap\b|trap|grime|drill/],
  ['Jazz', /jazz/],
  ['Folk/country', /folk|country|americana|bluegrass|singer-songwriter/],
  ['Elektronisk', /^(?!.*pop).*(electro|techno|house|edm|dubstep|drum and bass|ambient|trance|idm|breakbeat|bass music)/],
  ['Pop/R&B', /pop|r&b|rhythm and blues|soul|funk|disco/],
  ['Rock', /rock|grunge|shoegaze|indie|psychedel|stoner|garage|blues|alternative|new wave|post-punk/],
];
export function genreFamily(genres = []) {
  if (!genres.length) return 'Ukendt genre';
  for (const g of genres) {
    const hit = FAMILIES.find(([, re]) => re.test(g.toLowerCase()));
    if (hit) return hit[0];
  }
  return 'Andet';
}

// How alike two artists' genres are, 0–1: shared genres count fully, shared words (»death«, »metal«) half.
export function genreSimilarity(a = [], b = []) {
  if (!a.length || !b.length) return 0;
  const jac = (x, y) => { const s = new Set(x); const i = y.filter((v) => s.has(v)).length; return i / (new Set([...x, ...y]).size || 1); };
  const words = (g) => [...new Set(g.flatMap((x) => x.toLowerCase().split(/[\s-]+/)).filter((w) => w.length > 2))];
  return Math.min(1, jac(a, b) + 0.5 * jac(words(a), words(b)));
}

// Evenly spread points on a sphere (Fibonacci) – one anchor per genre family.
function anchors(n, r = 0.62) {
  return Array.from({ length: n }, (_, i) => {
    const y = n === 1 ? 0 : 1 - (2 * i) / (n - 1);
    const rad = Math.sqrt(1 - y * y);
    const t = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(t) * rad * r, y * r, Math.sin(t) * rad * r];
  });
}

// ids: artist ids; links: [[a, b, weight 0–1, direct]] → Map id → [x, y, z] inside the cube (-1…1).
// genres (optional Map id → [genre]): artists of the same genre family are drawn to the same part of the cube, and
// artists with alike genres to each other – the listening links still decide who is closest.
// A force layout: every pair pushes apart, linked artists pull together (stronger links pull harder and closer),
// and everything is kept inside the cube. Unlinked artists are not placed (they have no position to show).
const STRONGEST = 4;
export function layout3d(ids, links, { iterations = 300, seed = 22, genres = null } = {}) {
  const linked = new Set(links.flatMap((l) => [l[0], l[1]]));
  // Artists without listening links are placed by their genres alone, when they have any.
  const nodes = ids.filter((id) => linked.has(id) || genres?.get(id)?.length);
  const index = new Map(nodes.map((id, i) => [id, i]));
  const rand = rng(seed);
  const pos = nodes.map(() => [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1]);
  // Only each artist's strongest few links pull (all links would knot everything into one ball).
  const top = new Set();
  for (const id of nodes) {
    links.filter((l) => l[0] === id || l[1] === id).sort((a, b) => b[2] - a[2]).slice(0, STRONGEST).forEach((l) => top.add(l));
  }
  const edges = [...top].filter((l) => index.has(l[0]) && index.has(l[1])).map((l) => [index.get(l[0]), index.get(l[1]), l[2]]);
  const n = nodes.length;
  // Genre neighbourhoods: an anchor per family (largest families first, so they are furthest apart) …
  let home = null;
  if (genres) {
    const fam = nodes.map((id) => genreFamily(genres.get(id)));
    const sizes = new Map();
    fam.forEach((f) => { if (f !== 'Ukendt genre') sizes.set(f, (sizes.get(f) ?? 0) + 1); });
    const order = [...sizes.keys()].sort((a, b) => sizes.get(b) - sizes.get(a));
    const at = new Map(order.map((f, i) => [f, anchors(order.length)[i]]));
    // No genre known → no neighbourhood: placed by its listening links alone.
    home = fam.map((f) => (sizes.size > 1 && f !== 'Ukendt genre' ? at.get(f) : null));
    // … and springs between the artists whose genres are most alike (each artist's 3 closest).
    for (let i = 0; i < n; i++) {
      const best = [];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const s = genreSimilarity(genres.get(nodes[i]), genres.get(nodes[j]));
        if (s >= 0.25) best.push([j, s]);
      }
      best.sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([j, s]) => edges.push([i, j, s * 0.9]));
    }
  }
  const k = 1.4 / Math.cbrt(Math.max(n, 1)); // ideal distance
  for (let it = 0; it < iterations; it++) {
    const t = 0.12 * (1 - it / iterations) + 0.005; // cooling
    const move = pos.map(() => [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = [0, 1, 2].map((c) => pos[i][c] - pos[j][c]);
        const dist2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-4;
        const f = (k * k) / dist2 * 0.16;
        for (let c = 0; c < 3; c++) { move[i][c] += d[c] * f; move[j][c] -= d[c] * f; }
      }
    }
    for (const [i, j, w] of edges) {
      const d = [0, 1, 2].map((c) => pos[i][c] - pos[j][c]);
      const dist = Math.hypot(...d) || 1e-4;
      const want = k * (1.3 - w); // close for strong links
      const f = ((dist - want) / dist) * 0.08 * (0.3 + w);
      for (let c = 0; c < 3; c++) { move[i][c] -= d[c] * f; move[j][c] += d[c] * f; }
    }
    if (home) {
      for (let i = 0; i < n; i++) {
        if (!home[i]) continue;
        const g = linked.has(nodes[i]) ? 0.07 : 0.16; // placed by genre alone → held firmly in its neighbourhood
        for (let c = 0; c < 3; c++) move[i][c] += (home[i][c] - pos[i][c]) * g;
      }
    }
    for (let i = 0; i < n; i++) {
      const len = Math.hypot(...move[i]);
      const s = len > t ? t / len : 1;
      for (let c = 0; c < 3; c++) pos[i][c] = Math.max(-0.95, Math.min(0.95, pos[i][c] + move[i][c] * s - pos[i][c] * 0.002));
    }
  }
  // Centre and scale to fill the cube – by the 85th percentile per axis, so one far-off artist does not squeeze the rest.
  const mid = [0, 1, 2].map((c) => pos.reduce((s, p) => s + p[c], 0) / (n || 1));
  const span = [0, 1, 2].map((c) => {
    const d = pos.map((p) => Math.abs(p[c] - mid[c])).sort((a, b) => a - b);
    return Math.max(1e-6, d[Math.floor((d.length - 1) * 0.85)] ?? 1);
  });
  return new Map(nodes.map((id, i) => [id, pos[i].map((v, c) => Math.max(-0.95, Math.min(0.95, ((v - mid[c]) / span[c]) * 0.8)))]));
}

// → [{ id, weight, direct }] – the artists linked to id, strongest first.
export function neighbours(id, links) {
  return links.filter((l) => l[0] === id || l[1] === id)
    .map((l) => ({ id: l[0] === id ? l[1] : l[0], weight: l[2], direct: Boolean(l[3]) }))
    .sort((a, b) => b.weight - a.weight);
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
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
    if (c[i].filter((v, k) => v !== c[j][k]).length === 1) e.push([c[i], c[j]]);
  }
  return e;
})();

// Bubble radius from the number of listeners, relative to the festival's most heard name: the area grows with the
// listeners (radius ∝ √), so a band with a quarter of the listeners is half as wide. No number → the smallest size.
export function bubbleRadius(listeners, max, { min = 2.5, span = 15.5 } = {}) {
  if (!listeners || !max) return min;
  return min + span * Math.sqrt(Math.min(1, listeners / max));
}

// One colour per genre family – light, distinct hues on the cube's dark stage.
export const FAMILY_COLORS = {
  Metal: '#ff6b6b', 'Punk/hardcore': '#ffd166', Rock: '#4cc9f0', 'Pop/R&B': '#f78fe0', 'Hip-hop': '#b8f35d',
  Elektronisk: '#a99bff', 'Folk/country': '#f4a261', Jazz: '#2ec4b6', Andet: '#d0d0d0', 'Ukendt genre': '#8a8a8a',
};
