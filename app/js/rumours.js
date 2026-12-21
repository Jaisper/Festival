// Rygtebørsen (spec 011, version 1): names that could turn up at a festival, reasoned only from the other
// festivals' own line-ups in this app – big names (Wikipedia in many languages, rev. 1) who play close by in time,
// and whether the style fits.
// Constitution II: nothing is invented. Every rumour carries its evidence (which festival, which date, which genre),
// is labelled as unconfirmed and never goes into the plan, the news or the search. No DOM here (tested in Node);
// knows no festival by name (constitution I).
import { normalize } from './search.js';

// Broad style families from the genre words in the line-ups (Wikidata/MusicBrainz genres from enrich.mjs).
const FAMILIES = [
  ['metal', 'metal', /metal|deathcore|grindcore|djent|metalcore/],
  ['punk', 'punk/hardcore', /punk|hardcore/],
  ['rock', 'rock', /rock|grunge|stoner|shoegaze/],
  ['hiphop', 'hiphop/rap', /hip.?hop|rap\b|drill|trap|grime/],
  ['electronic', 'elektronisk', /electro|techno|house|edm|dubstep|trance|dance|drum and bass|bass music|ambient/],
  ['pop', 'pop/R&B', /pop|r&b|soul|funk/],
  ['folk', 'folk/singer-songwriter', /folk|country|singer-songwriter|americana/],
  ['jazz', 'jazz/blues', /jazz|blues/],
  ['latin', 'latin/afro', /latin|reggaeton|cumbia|afro|dancehall|reggae/],
];
const LABEL = new Map(FAMILIES.map(([k, label]) => [k, label]));

export function families(genres = []) {
  const out = new Set();
  for (const g of genres) for (const [k, , re] of FAMILIES) if (re.test(String(g).toLowerCase())) out.add(k);
  return out;
}

const DAY = 864e5;
const t = (iso) => Date.parse(`${iso}T12:00:00Z`);

// Days between two festivals' editions (0 when they overlap).
export function gapDays(a, b) {
  if (t(a.end) < t(b.start)) return Math.round((t(b.start) - t(a.end)) / DAY);
  if (t(b.end) < t(a.start)) return Math.round((t(a.start) - t(b.end)) / DAY);
  return 0;
}

const active = (lineup) => (lineup?.performances ?? []).filter((p) => p.status !== 'cancelled' && !p.unconfirmed);

// A festival's style: families counted over its artists with genres. Narrow = one family holds half or more of a
// well-tagged line-up (fx a metal festival) – then a name must be shown to fit that family before it can be a
// rumour. Strong families: at least 15 % of the tagged names.
export function profile(lineup) {
  const artists = new Map((lineup?.artists ?? []).map((a) => [a.id, a]));
  const counts = new Map();
  let tagged = 0;
  for (const p of active(lineup)) {
    const fam = families(artists.get(p.artistId)?.genres);
    if (!fam.size) continue;
    tagged++;
    for (const k of fam) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const [top, n] = [...counts].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
  // Too few names with genres to say anything about the style: no strong families.
  const strong = new Set(tagged < 8 ? [] : [...counts].filter(([, c]) => c >= Math.max(2, 0.15 * tagged)).map(([k]) => k));
  return { tagged, counts, strong, narrow: tagged >= 15 && n / tagged >= 0.6 ? top : null };
}

const nearness = (gap) => (gap <= 3 ? 3 : gap <= 10 ? 2 : gap <= 45 ? 1 : 0);

// »Hole in the tour«: dated shows both just before (≤ 5 days) and just after the festival, and none during it.
export function tourHole(appearances, edition) {
  const dated = appearances.filter((a) => a.date);
  const before = dated.some((a) => a.date < edition.start && gapDays({ start: a.date, end: a.date }, edition) <= 5);
  const after = dated.some((a) => a.date > edition.end && gapDays({ start: a.date, end: a.date }, edition) <= 5);
  const during = dated.some((a) => a.date >= edition.start && a.date <= edition.end);
  return before && after && !during;
}

// Reach thresholds (Wikipedia language editions): a local name has a handful, an international touring name dozens.
export const BIG_NAME = 20;
const HUGE_NAME = 50;

// Rumours for `target` from the other festivals. lineups: Map festivalId → lineup.json of its edition year.
// → [{ name, score, strength: 1–3, appearances: [{ festival, performanceId, date }], fit: [labels], wikipedias }]
// headlines: quoted rumours about the target from the media feeds (spec 011 v3, scripts/rumour-feeds.mjs) – a big
// name in one counts as »Nævnt af <kilde>« and can make a rumour on its own.
// europe: big names on other European festivals (MusicBrainz, spec 011 v4, scripts/eu-festivals.mjs → europe.json).
export function rumoursFor(target, festivals, lineups, { max = 12, headlines = [], europe = [] } = {}) {
  const own = lineups.get(target.id);
  if (!own) return [];
  const taken = new Set((own.artists ?? []).map((a) => normalize(a.name)));
  const prof = profile(own);
  const byName = new Map();
  for (const f of festivals) {
    if (f.id === target.id) continue;
    const lineup = lineups.get(f.id);
    if (!lineup || lineup.year !== f.edition.year) continue;
    const artists = new Map(lineup.artists.map((a) => [a.id, a]));
    const days = new Map((lineup.days ?? []).map((d) => [d.key, d.date]));
    const gap = gapDays(f.edition, target.edition);
    if (!nearness(gap)) continue;
    for (const p of active(lineup)) {
      const a = artists.get(p.artistId);
      // Only big names (on tour, worth a rumour): known on BIG_NAME language editions of Wikipedia or more.
      // Unknown reach counts as small – small local names are not rumour material.
      if (!a?.name || !(a.wikipedias >= BIG_NAME)) continue;
      const key = normalize(a.name);
      if (!key || taken.has(key)) continue;
      const r = byName.get(key) ?? { name: a.name, genres: new Set(), appearances: [], score: 0, wikipedias: 0 };
      r.wikipedias = Math.max(r.wikipedias, a.wikipedias);
      for (const g of a.genres ?? []) r.genres.add(g);
      r.appearances.push({ festival: f, performanceId: p.id, date: days.get(p.day) ?? null, gap });
      r.score += nearness(gap);
      byName.set(key, r);
    }
  }
  // Other European festivals: a big name playing close to the target's dates – the evidence links to MusicBrainz.
  for (const a of europe) {
    const key = normalize(a.name);
    if (!key || taken.has(key) || !(a.wikipedias >= BIG_NAME)) continue;
    for (const s of a.shows ?? []) {
      const gap = gapDays({ start: s.date, end: s.date }, target.edition);
      if (!nearness(gap)) continue;
      const r = byName.get(key) ?? { name: a.name, genres: new Set(), appearances: [], score: 0, wikipedias: 0 };
      r.wikipedias = Math.max(r.wikipedias, a.wikipedias);
      for (const g of a.genres ?? []) r.genres.add(g);
      r.appearances.push({ festival: { shortName: s.festival, city: s.city, url: s.url }, performanceId: null, date: s.date, gap, external: true });
      r.score += nearness(gap);
      byName.set(key, r);
    }
  }
  // Mentions in the media: one per article; a name only mentioned (not nearby) still needs to be big.
  const bigNames = new Map();
  for (const l of lineups.values()) for (const a of l?.artists ?? []) if (a.wikipedias >= BIG_NAME) bigNames.set(normalize(a.name), a);
  for (const h of headlines) {
    for (const name of h.names ?? []) {
      const key = normalize(name);
      if (!key || taken.has(key)) continue;
      const a = bigNames.get(key);
      if (!byName.has(key) && !a) continue;
      const r = byName.get(key) ?? { name: a.name, genres: new Set(a.genres ?? []), appearances: [], score: 0, wikipedias: a.wikipedias };
      r.mentions = [...(r.mentions ?? []), { title: h.title, url: h.url, source: h.source, date: h.date }];
      byName.set(key, r);
    }
  }
  // Style (spec 011 v5): the festival's style is known when enough of its names have genres (profile().strong).
  //  · A name whose style is known must share a strong family – else it is not a rumour (no metal at a pop festival).
  //  · A metal name fits only where metal is a strong family (its »rock«/»punk« tags do not make it a rock act).
  //  · A name seen only at other European festivals needs a shown fit: without a known style there is no rumour.
  //  · A narrow festival needs a shown fit from everyone. A mention in the media overrules all of this.
  const known = prof.strong.size > 0;
  const out = [];
  for (const r of byName.values()) {
    const fam = families([...r.genres]);
    const mentioned = (r.mentions ?? []).length;
    const metalOut = fam.has('metal') && !prof.strong.has('metal');
    const shared = metalOut ? [] : prof.narrow ? [...fam].filter((k) => k === prof.narrow) : [...fam].filter((k) => prof.strong.has(k));
    const onlyEurope = r.appearances.length > 0 && r.appearances.every((a) => a.external);
    if (!mentioned && !shared.length && (metalOut || prof.narrow || onlyEurope || (known && fam.size))) continue;
    let score = r.score;
    if (mentioned) score += Math.min(4, 2 * mentioned) + (r.appearances.length ? 0 : 1);
    if (shared.length) score += 2;
    if (r.wikipedias >= HUGE_NAME) score += 1;
    const hole = tourHole(r.appearances, target.edition);
    if (hole) score += 2;
    if (score < 3) continue;
    out.push({
      name: r.name,
      score,
      strength: score >= 6 ? 3 : score >= 4 ? 2 : 1,
      appearances: r.appearances.sort((x, y) => x.gap - y.gap).map(({ festival, performanceId, date, external }) => ({ festival, performanceId, date, ...(external ? { external } : {}) })),
      fit: shared.map((k) => LABEL.get(k)),
      wikipedias: r.wikipedias,
      mentions: r.mentions ?? [],
      hole,
    });
  }
  return out.sort((x, y) => y.score - x.score || x.name.localeCompare(y.name, 'da')).slice(0, max);
}
