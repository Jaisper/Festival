// Adapter "json": a line-up published by another project in this platform's own lineup format
// (schemas/lineup.schema.json) – fx a project that reads the festival's official program every day (spec 010).
// Only the documented format is read, never the other project's code (FR-002): festival, year, days[], stages[],
// artists[] and performances[]. The other project is master for the program; this adapter guesses nothing
// (constitution II): a day, stage or time is passed on only when the source has it.
// A conditional request (If-None-Match with the ETag from the last run) avoids fetching an unchanged file (FR-004).
// Cancelled performances in the source are left out, so scripts/lineup.mjs marks them cancelled (FR-007).
// Knows no festival by name (constitution I).

export const emptyIsOk = false;
const SLUG = /^[a-z0-9-]+$/;
const TIME = /^\d{2}:\d{2}$/;
const INFO = ['genres', 'country', 'description', 'descriptionSource', 'descriptionUrl'];

// The source's file → the adapter's list of acts ({ slug, name, url, day, stage, start, end, info }).
export function fromLineup(data, festival) {
  if (!data || typeof data !== 'object') throw new Error('kilden er ikke en lineup-fil');
  if (data.year !== festival.edition.year) throw new Error(`kilden gælder ${data.year}, ikke ${festival.edition.year}`);
  if (!Array.isArray(data.artists) || !Array.isArray(data.performances)) throw new Error('kilden mangler artists[] eller performances[]');
  const artists = new Map(data.artists.filter((a) => a && SLUG.test(a.id ?? '') && a.name?.trim()).map((a) => [a.id, a]));
  const dayDate = new Map((data.days ?? []).filter((d) => d?.key).map((d) => [d.key, d.date]));
  const stageName = new Map((data.stages ?? []).filter((s) => s?.id && s.name).map((s) => [s.id, s.name]));
  const out = new Map();
  for (const p of data.performances) {
    if (!p || p.status === 'cancelled') continue;
    const a = artists.get(p.artistId);
    if (!a || out.has(a.id)) continue;
    const url = [p.url, a.descriptionUrl].find((u) => typeof u === 'string' && u.startsWith('https://'));
    if (!url) continue;
    const info = Object.fromEntries(INFO.filter((k) => a[k] != null && a[k] !== '' && !(Array.isArray(a[k]) && !a[k].length)).map((k) => [k, a[k]]));
    if (info.descriptionUrl && !info.descriptionUrl.startsWith('https://')) delete info.descriptionUrl;
    out.set(a.id, {
      slug: a.id,
      name: a.name.trim(),
      url,
      ...(p.day ? { day: dayDate.get(p.day) ?? p.day } : {}),
      ...(p.stageId && stageName.has(p.stageId) ? { stage: stageName.get(p.stageId) } : {}),
      ...(TIME.test(p.start ?? '') ? { start: p.start } : {}),
      ...(TIME.test(p.end ?? '') ? { end: p.end } : {}),
      ...(Object.keys(info).length ? { info } : {}),
    });
  }
  return [...out.values()];
}

// { unchanged: true } when the source answers 304, else { found, etag }. With missingOk, a 404 is { missing: true }:
// a program file that is announced but not published yet (spec 012) – not an error.
export async function fetchLineup(cfg, { festival, prev = null, fetchImpl = fetch, missingOk = false }) {
  const headers = { Accept: 'application/json' };
  if (prev?.sourceEtag) headers['If-None-Match'] = prev.sourceEtag;
  const res = await fetchImpl(cfg.url, { headers, signal: AbortSignal.timeout(20000) });
  if (res.status === 304) return { unchanged: true, etag: prev?.sourceEtag ?? null };
  if (res.status === 404 && missingOk) return { missing: true, found: [] };
  if (!res.ok) throw new Error(`kilden svarede HTTP ${res.status}`);
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('kilden er ikke gyldig JSON');
  }
  return { found: fromLineup(data, festival), etag: res.headers.get('etag') };
}
