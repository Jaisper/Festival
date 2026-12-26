// Band network (spec 022, v2): the graph behind the cube, built once from lineup.json + related.json and shared by the
// page's three views (genre map, artist explorer, my discovery), the tests and the metrics. DOM-free.
import { readLinks } from './related-links.js';
import { membership, chooseClusters, primary, genreSimilarity, UNKNOWN } from './genre-taxonomy.js';
import { layout3d, clusterAnchors, genreTarget, PALETTE, UNKNOWN_COLOR } from './network.js';

// Status per artist (FR-013). v1 files only say data true/false: unknown why.
export function statusOf(a) {
  if (!a) return 'unknown';
  if (a.status) return a.status;
  if (a.data) return 'ok';
  return a.mbid ? 'unknown' : 'no-mbid';
}

// → [['death metal', 0.4], …] or ['death metal', …] – what membership() takes.
const genresOf = (artist, entry) => (entry?.genres?.length ? entry.genres : artist.genres ?? []);

// Layout tuning, chosen by the metrics in specs/022-band-netvaerk/plan.md.
export const LAYOUT = { genrePull: 0.1, directFirst: true, perNode: 6 };

export function buildModel({ lineup, related, iterations = 300, ids: only = null, layout = {} }) {
  const artists = (lineup?.artists ?? []).filter((a) => !only || only.includes(a.id));
  const ids = artists.map((a) => a.id);
  const idSet = new Set(ids);
  const links = readLinks(related).filter((l) => idSet.has(l.a) && idSet.has(l.b));
  const entries = related?.artists ?? {};
  const mass = new Map(artists.map((a) => [a.id, membership(genresOf(a, entries[a.id])).mass]));
  const { clusters, of } = chooseClusters(mass);
  const shares = new Map(ids.map((id) => [id, of(mass.get(id))]));
  const group = new Map(ids.map((id) => [id, primary(shares.get(id))]));
  const anchors = clusterAnchors(clusters);
  const targets = new Map(ids.map((id) => [id, genreTarget(shares.get(id), anchors)]).filter(([, t]) => t));
  const linked = new Set(links.flatMap((l) => [l.a, l.b]));
  // Genre-placed artists (FR-018): springs to their most genre-alike artists.
  const genreNeighbours = new Map(ids.filter((id) => !linked.has(id) && mass.get(id).size).map((id) => [id,
    ids.filter((o) => o !== id && mass.get(o).size).map((o) => [o, genreSimilarity(mass.get(id), mass.get(o))])
      .filter(([, s]) => s >= 0.2).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, 3)]));
  const pos = layout3d(ids, links, { targets, genreNeighbours, iterations, ...LAYOUT, ...layout });
  const placement = new Map([...pos.keys()].map((id) => [id, linked.has(id) ? 'listening' : 'genre']));
  const listeners = new Map(ids.filter((id) => Number.isFinite(entries[id]?.listeners)).map((id) => [id, entries[id].listeners]));
  const status = new Map(ids.map((id) => [id, statusOf(entries[id])]));
  const colors = new Map(clusters.map((c, i) => [c, PALETTE[i % PALETTE.length]]));
  colors.set(UNKNOWN, UNKNOWN_COLOR);
  return { ids, links, mass, clusters, shares, group, anchors, targets, pos, placement, listeners, status, colors, linked };
}

// Data coverage (FR-020): counts the page explains.
export function coverage(model) {
  const count = (f) => model.ids.filter(f).length;
  return {
    total: model.ids.length,
    listening: count((id) => model.placement.get(id) === 'listening'),
    genreOnly: count((id) => model.placement.get(id) === 'genre'),
    outside: count((id) => !model.pos.has(id)),
    byStatus: Object.fromEntries(['ok', 'stale', 'no-relations', 'failed', 'no-mbid', 'ambiguous', 'unknown']
      .map((s) => [s, count((id) => model.status.get(id) === s)])),
    unknownListeners: count((id) => !model.listeners.has(id)),
    unknownGenre: count((id) => model.group.get(id) === UNKNOWN),
    direct: model.links.filter((l) => l.kind === 'direct').length,
    inferred: model.links.filter((l) => l.kind === 'inferred').length,
  };
}

// Musical similarity (FR-032, related.json schema 3): the artist's most genre-alike names, from documented genres only
// – kept apart from the listening relations and never shown as listening. → [{ id, m, shared, conf }], at most `k`.
export function musicalFor(related, id, { exclude = [], k = 5 } = {}) {
  const skip = new Set([id, ...exclude]);
  return (related?.musical ?? []).filter((p) => p.a === id || p.b === id).map((p) => ({ id: p.a === id ? p.b : p.a, m: p.m, shared: p.shared ?? [], conf: p.conf }))
    .filter((x) => !skip.has(x.id) && x.conf >= 0.5).sort((x, y) => y.m - x.m || x.id.localeCompare(y.id)).slice(0, k);
}
