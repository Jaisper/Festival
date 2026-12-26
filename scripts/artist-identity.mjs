// Band network (spec 022, v4, FR-027/FR-028): is a MusicBrainz identity the artist the festival books?
// Evidence comes only from what the festival itself says (its own text and country) or from a curated override with a
// written reason; never from a name search alone (constitution II). Pure functions – no network.
import { nodesOf } from '../app/js/genre-taxonomy.js';

// Danish nationality adjectives and place names → ISO 3166-1 alpha-2. Whole words only.
const PLACES = {
  DK: ['dansk', 'danske', 'københavnsk', 'københavnske', 'københavn', 'aarhus', 'aarhusiansk', 'odense', 'aalborg', 'danmark', 'danmarks'],
  SE: ['svensk', 'svenske', 'stockholm', 'göteborg', 'malmø', 'sverige'],
  NO: ['norsk', 'norske', 'oslo', 'bergen', 'norge'],
  FI: ['finsk', 'finske', 'helsinki', 'finland'],
  IS: ['islandsk', 'islandske', 'reykjavik', 'island'],
  DE: ['tysk', 'tyske', 'berlin', 'hamborg', 'dortmund', 'tyskland'],
  GB: ['britisk', 'britiske', 'engelsk', 'engelske', 'skotsk', 'skotske', 'walisisk', 'london', 'manchester', 'brighton', 'glasgow', 'england', 'skotland'],
  IE: ['irsk', 'irske', 'dublin', 'irland'],
  US: ['amerikansk', 'amerikanske', 'new york', 'boston', 'baltimore', 'chicago', 'los angeles', 'brooklyn', 'philadelphia', 'seattle', 'portland',
    'texas', 'austin', 'florida', 'orlando', 'californien', 'californisk', 'californiske', 'santa cruz', 'pittsburgh', 'usa'],
  CA: ['canadisk', 'canadiske', 'montréal', 'montreal', 'toronto', 'vancouver', 'canada'],
  AU: ['australsk', 'australske', 'perth', 'melbourne', 'sydney', 'australien'],
  NZ: ['newzealandsk'],
  JP: ['japansk', 'japanske', 'tokyo', 'osaka', 'kyoto', 'japan'],
  KR: ['sydkoreansk', 'koreansk', 'seoul'],
  BE: ['belgisk', 'belgiske', 'bruxelles', 'antwerpen', 'belgien'],
  NL: ['hollandsk', 'hollandske', 'nederlandsk', 'nederlandske', 'amsterdam', 'rotterdam', 'holland'],
  FR: ['fransk', 'franske', 'paris', 'frankrig'],
  CH: ['schweizisk', 'schweiziske', 'zürich', 'schweiz'],
  IT: ['italiensk', 'italienske', 'milano', 'rom', 'italien'],
  ES: ['spansk', 'spanske', 'madrid', 'barcelona', 'zaragoza', 'spanien'],
  PL: ['polsk', 'polske', 'warszawa', 'polen'],
  SK: ['slovakisk', 'slovakiske', 'slovakiet'],
  CZ: ['tjekkisk', 'tjekkiske', 'prag'],
  MX: ['mexicansk', 'mexicanske', 'mexico'],
  CO: ['colombiansk', 'colombianske', 'colombia', 'bogotá'],
  PR: ['puertoricansk', 'puertoricanske', 'puerto rico'],
  TZ: ['tanzaniansk', 'tanzanianske', 'dar es salaam', 'tanzania'],
  NG: ['nigeriansk', 'nigerianske', 'lagos', 'nigeria'],
  GH: ['ghanesisk', 'ghanesiske', 'ghana'],
  ZA: ['sydafrikansk', 'sydafrikanske'],
  BR: ['brasiliansk', 'brasilianske', 'brasilien'],
};
const PLACE_RE = Object.entries(PLACES).map(([cc, words]) => [cc, new RegExp(`(^|[^\\p{L}])(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=$|[^\\p{L}])`, 'iu')]);

// Some festivals write UK; MusicBrainz and ISO say GB.
export const normCountry = (c) => (c ? (String(c).toUpperCase() === 'UK' ? 'GB' : String(c).toUpperCase()) : null);

// → Set of country codes named in a (Danish) text.
export function countriesInText(text = '') {
  const out = new Set();
  for (const [cc, re] of PLACE_RE) if (re.test(text)) out.add(cc);
  return out;
}

// Is the lineup's description the festival's own words (also when an AI condensed the festival's page)? Wikipedia
// texts are found by name and may be about someone else – they are evidence only after a Wikidata check.
export function officialText(artist, festivalHosts = []) {
  if (!artist?.description || !artist.descriptionUrl) return null;
  let host;
  try { host = new URL(artist.descriptionUrl).hostname.replace(/^www\./, ''); } catch { return null; }
  if (/wikipedia\.org$/.test(host)) return null;
  if (festivalHosts.length && !festivalHosts.some((h) => host === h || host.endsWith(`.${h}`))) return null;
  return artist.description;
}

// Evidence for one festival artist: countries (festival's country field + its own text) and its own genre words.
// genreTermsOf: (text) → ['noise rock', …] (scripts/genre-sources.mjs).
export function evidenceFor(artist, { festivalHosts = [], genreTermsOf = () => [] } = {}) {
  const text = officialText(artist, festivalHosts);
  const countries = new Set([normCountry(artist.country), ...countriesInText(text ?? '')].filter(Boolean));
  return { countries, genres: text ? genreTermsOf(text) : [], text: Boolean(text) };
}

// Genre families a list of names points to (for a coarse style check).
const families = (names) => new Set(names.flatMap((n) => nodesOf(n).map(([node]) => node.split('/')[0])));
const nodes = (names) => new Set(names.flatMap((n) => nodesOf(n).map(([node]) => node)));

// How well a candidate fits the artist's own evidence: + country match, − country conflict, + style overlap.
export function evidenceScore(cand, ev) {
  let score = 0; const why = [];
  const cc = normCountry(cand.country);
  if (ev.countries.size && cc) {
    if (ev.countries.has(cc)) { score += 3; why.push(`land ${cc} som festivalens beskrivelse`); } else { score -= 3; why.push(`land ${cc} – festivalen siger ${[...ev.countries].join('/')}`); }
  }
  const tags = (cand.tags ?? cand.genres ?? []).map((t) => t.name ?? t);
  if (ev.genres.length && tags.length) {
    const fe = families(ev.genres); const fc = families(tags);
    const ne = nodes(ev.genres); const nc = nodes(tags);
    const exact = [...ne].filter((n) => nc.has(n)).length;
    const fam = [...fe].filter((f) => fc.has(f)).length;
    if (exact) { score += 2; why.push('samme undergenre som festivalens beskrivelse'); } else if (fam) { score += 1; why.push('samme genrefamilie som festivalens beskrivelse'); } else { score -= 1; why.push('ingen genre fælles med festivalens beskrivelse'); }
  }
  return { score, why };
}

// Verdict for a chosen identity (FR-027).
//   override with a reason → verified (consistent if marked confidence »medium«) · evidence score ≥ 2 → verified · a country conflict → conflict
//   otherwise: the only candidate → consistent · chosen by the festival's overall genre mix or inherited → unverified
export function verdict({ method, info, ev, override = null }) {
  if (method === 'override' || method === 'composite') {
    if (!override?.evidence) return { verdict: 'consistent', evidence: ['override uden begrundelse'] };
    return { verdict: override.confidence === 'medium' ? 'consistent' : 'verified', evidence: [override.evidence] };
  }
  if (!info) return { verdict: 'unverified', evidence: [] };
  const { score, why } = evidenceScore(info, ev);
  if (why.some((w) => w.startsWith('land ') && w.includes('festivalen siger'))) return { verdict: 'conflict', evidence: why };
  if (score >= 2) return { verdict: 'verified', evidence: why };
  if (method === 'unique' || method === 'evidence') return { verdict: 'consistent', evidence: [...why, 'eneste kandidat med navnet'] };
  return { verdict: 'unverified', evidence: [...why, method === 'genre-context' ? 'valgt ud fra festivalens samlede genreprofil alene' : 'arvet uden ny kontrol'] };
}

// Among namesakes: the artist's own evidence first (≥ 2 points and 1.5 ahead); the festival's overall genre mix only
// as a last resort (it chose the German metal band over Angel Du$t at a metal festival) – and marked unverified.
export function chooseWithEvidence(candidates, ev, contextChoice) {
  if (!candidates.length) return { mbid: null, status: 'no-mbid' };
  const ranked = candidates.map((c) => ({ ...c, ...evidenceScore(c, ev) })).sort((a, b) => b.score - a.score);
  const usable = ranked.filter((c) => c.score > -3);
  if (!usable.length) return { mbid: null, status: 'conflict', candidates: ranked.slice(0, 5).map(({ mbid, name, disambiguation, country, why }) => ({ mbid, name, disambiguation, country, why })) };
  if (usable[0].score >= 2 && usable[0].score >= (usable[1]?.score ?? 0) + 1.5) return { mbid: usable[0].mbid, method: 'evidence', why: usable[0].why };
  if (usable.length === 1) return { mbid: usable[0].mbid, method: 'unique', why: usable[0].why };
  const c = contextChoice?.(usable);
  if (c?.mbid) return c;
  return { mbid: null, status: 'ambiguous', candidates: usable.slice(0, 5).map(({ mbid, name, disambiguation, country, why }) => ({ mbid, name, disambiguation, country, why })) };
}

// »G Jones B2B Eprom«, »A vs B«: the names of a shared set, or null. Only explicit separators – a band called
// »Florence + the Machine« is one artist, so »+«, »&«, »x« and »and« are not split; an override decides those.
export function splitShared(name) {
  const parts = String(name).split(/\s+(?:b2b|vs\.?)\s+/i);
  return parts.length > 1 ? parts.map((p) => p.trim()).filter(Boolean) : null;
}
