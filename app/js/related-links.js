// Reads the links of related.json (spec 022) in either format: v1 [a, b, weight, direct] or v2 objects
// { a, b, w, kind, d, s, n, conf, ab, ba }. DOM-free and small, so the AI Worker can use it without the layout code.
export function readLinks(related) {
  return (related?.links ?? []).map((l) => (Array.isArray(l)
    ? { a: l[0], b: l[1], w: l[2], kind: l[3] ? 'direct' : 'inferred', d: l[3] ? l[2] : 0, s: l[3] ? 0 : l[2], n: null, conf: null, ab: null, ba: null }
    : { ...l, kind: l.kind ?? (l.d > 0 ? 'direct' : 'inferred') }));
}

// → [{ id, w, kind, conf, … }] – the artists linked to id, strongest first.
export function neighbours(id, links) {
  return links.filter((l) => l.a === id || l.b === id)
    .map((l) => ({ ...l, id: l.a === id ? l.b : l.a, weight: l.w, direct: l.kind === 'direct' }))
    .sort((x, y) => y.w - x.w);
}
