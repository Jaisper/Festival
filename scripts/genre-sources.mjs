// Band network (spec 022, v4, FR-031): one artist's genres from several sources, weighted by quality and specificity.
// Pure functions – the pipeline (related.mjs) fetches, this decides. Genre names go through the taxonomy's own
// dictionary (app/js/genre-taxonomy.js): unknown names – »queer«, »british«, »2010s«, »female vocals« – are not genres
// and are dropped, never guessed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { nodesOf, normalizeGenre, depth } from '../app/js/genre-taxonomy.js';
import { ROOT } from './lib.mjs';

// Genre names the app's dictionary cannot hold (they contain a festival id – constitution I) → their equivalent,
// kept as data (data/genre-aliases.json).
const PIPELINE_ALIASES = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(ROOT, 'data', 'genre-aliases.json'), 'utf8'))).filter(([k]) => !k.startsWith('$')));
export const canonical = (name) => { const n = normalizeGenre(name); return PIPELINE_ALIASES[n] ?? n; };
export const isGenre = (name) => nodesOf(canonical(name)).length > 0;

// A festival's own description (Danish) → the genres it names. An explicit word list: a term matches only as a whole
// word, or – marked `tail` / `head` – as the last / first part of a Danish compound (»stjernerapper«, »punkduoen«).
// `broad` terms (rock, pop, punk, elektronisk, DJ …) count only when the text names nothing more precise – they also
// hide in names (»Rock am Ring«, »Pinkpop«). »hardcore« in a festival's music text is hardcore punk (the electronic
// kind is written »hardcore techno« or »gabber«, neither of which occurs).
const TERMS = [
  ['dubbet techno', 'dub techno'], ['dub techno', 'dub techno'], ['minimal techno', 'minimal techno'], ['techno', 'techno'], ['house', 'house'],
  ['drum and bass', 'drum and bass'], ['dubstep', 'dubstep'], ['edm', 'edm'], ['hyperpop', 'hyperpop'],
  ['elektronisk', 'electronic', 'broad'], ['elektroniske', 'electronic', 'broad'], ['elektronika', 'electronica', 'broad'], ['dj', 'electronic', 'broad'],
  ['klubmusik', 'electronic dance music', 'head'], ['industrial', 'industrial'], ['ebm', 'ebm'],
  ['singeli', 'singeli'], ['afrobeats', 'afrobeats'], ['afrobeat', 'afrobeat'], ['cumbia', 'cumbia'], ['reggae', 'reggae'], ['dancehall', 'dancehall'],
  ['avant-jazz', 'avant-jazz'], ['jazz', 'jazz'], ['neo soul', 'neo soul'], ['soul', 'soul'], ['funk', 'funk'], ['r&b', 'r&b'],
  ['hiphop', 'hip hop', 'head'], ['hip-hop', 'hip hop'], ['hip hop', 'hip hop'], ['rap', 'hip hop'], ['rapper', 'hip hop', 'tail'], ['rappere', 'hip hop', 'tail'],
  ['trap', 'trap'], ['drill', 'drill'], ['grime', 'grime'],
  ['melodisk dødsmetal', 'melodic death metal'], ['melodic death metal', 'melodic death metal'], ['dødsmetal', 'death metal'], ['death metal', 'death metal'],
  ['black metal', 'black metal'], ['blackened', 'black metal'], ['grindcore', 'grindcore'], ['sludge', 'sludge metal'], ['doom metal', 'doom metal'], ['doom', 'doom metal'],
  ['post-metal', 'post-metal'], ['progressiv metal', 'progressive metal'], ['thrash metal', 'thrash metal'], ['thrash', 'thrash metal'],
  ['speed metal', 'speed metal'], ['heavy metal', 'heavy metal'], ['power metal', 'power metal'], ['folk metal', 'folk metal'],
  ['metalcore', 'metalcore'], ['deathcore', 'deathcore'], ['mathcore', 'mathcore'], ['nu metal', 'nu metal'], ['industrial metal', 'industrial metal'],
  ['groove metal', 'groove metal'], ['stoner rock', 'stoner rock'], ['stonerrock', 'stoner rock'],
  ['post-hardcore', 'post-hardcore'], ['melodisk hardcore', 'melodic hardcore'], ['pop-punk', 'pop-punk'], ['post-rock', 'post-rock'], ['hardcorepunk', 'hardcore punk'], ['hardcore punk', 'hardcore punk'], ['hardcore', 'hardcore punk'],
  ['beatdown', 'beatdown hardcore'], ['screamo', 'screamo'], ['emo', 'emo'], ['riot grrrl', 'riot grrrl'], ['punkrock', 'punk rock'],
  ['postpunk', 'post-punk'], ['post-punk', 'post-punk'], ['proto-punk', 'proto-punk'], ['punk', 'punk', 'head', 'broad'],
  ['shoegaze', 'shoegaze'], ['støjrock', 'noise rock'], ['noiserock', 'noise rock'], ['indierock', 'indie rock'], ['indie-rock', 'indie rock'],
  ['slacker-rock', 'indie rock'], ['alternativ rock', 'alternative rock'], ['garagerock', 'garage rock'], ['psykedelisk', 'psychedelic rock'],
  ['psykedeliske', 'psychedelic rock'], ['americana', 'americana'], ['alt-country', 'alternative country'], ['blues', 'blues'], ['folk', 'folk'],
  ['dream-pop', 'dream pop'], ['dreampop', 'dream pop'], ['indiepop', 'indie pop'], ['indie-pop', 'indie pop'], ['synthpop', 'synth-pop'],
  ['art-pop', 'art pop'], ['popmusik', 'pop', 'broad'], ['metal', 'metal', 'broad'], ['rock', 'rock', 'tail', 'broad'], ['pop', 'pop', 'broad'],
];
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TERM_RE = TERMS.map(([t, g, ...flags]) => ({
  re: new RegExp(`${flags.includes('tail') ? '' : '(^|[^\\p{L}])'}${esc(t)}${flags.includes('head') ? '' : '(?=$|[^\\p{L}])'}`, 'iu'), g, broad: flags.includes('broad'),
}));
export function genreTermsOf(text = '') {
  // Matched in list order (most specific first); a match blanks its words, so »post-hardcore« does not also count as
  // »hardcore«. Returned in the order the text names them – the first-named style is usually the main one.
  let t = String(text).replace(/[\u2010-\u2015\u2212]/g, '-');
  const hits = [];
  for (const term of TERM_RE) {
    const re = new RegExp(term.re.source, 'giu');
    const at = t.search(re);
    if (at < 0) continue;
    hits.push({ ...term, at });
    t = t.replace(re, (m) => ' '.repeat(m.length));
  }
  const precise = hits.filter((h) => !h.broad);
  return [...new Set((precise.length ? precise : hits).sort((x, y) => x.at - y.at).map((h) => h.g))];
}

// Source weights (FR-031): curated MusicBrainz genres with votes count most; Wikidata (of the verified identity) and
// the festival's own text are curated but unweighted; MusicBrainz tags are folksonomy. The lineup's
// genres come from a Wikidata search on the name alone and are used only when nothing better exists.
// A Wikipedia text counts (`wikipedia`) only once its Wikidata item is shown to be the identity's own (textMatches).
// When MusicBrainz has voted genres (≥ 3 votes), the other sources confirm rather than lead (CONFIRMING): a single
// Wikidata statement (»electronic music« for Thundercat) must not outweigh seven MusicBrainz votes for jazz fusion.
export const SOURCE_WEIGHT = { musicbrainz: 1, wikidata: 0.6, festival: 0.6, wikipedia: 0.45, tags: 0.35, lineup: 0.3 };
export const CONFIRMING = { wikidata: 0.25, festival: 0.4, wikipedia: 0.2 };
const SHORT = { musicbrainz: 'mb', wikidata: 'wd', festival: 'fest', wikipedia: 'wp', tags: 'mbtag', lineup: 'prog' };

// sources: { musicbrainz: [{name,count}], tags: [{name,count}], wikidata: [name], festival: [name], lineup: [name] }
// → [[genre, weight, 'mb+wd'], …] strongest first (≤ 8), weights summing to ~1. Broad names (a family alone: »rock«,
// »metal«, »electronic«) count a third when the same source set names a more precise genre in that family.
export function weighGenres(sources = {}) {
  const acc = new Map(); // genre → { w, src: Set }
  const add = (name, w, src) => {
    const g = canonical(name);
    if (!isGenre(g) || !(w > 0)) return;
    const e = acc.get(g) ?? { w: 0, src: new Set() };
    e.w += w; e.src.add(SHORT[src]); acc.set(g, e);
  };
  // Votes as shares of all the source's known votes; `skip` leaves some out without giving their share to the rest.
  const counted = (list = [], src, skip = new Set()) => {
    const known = list.filter((x) => isGenre(x.name) && (x.count ?? 1) > 0);
    const total = known.reduce((s, x) => s + (x.count ?? 1), 0);
    known.filter((x) => !skip.has(canonical(x.name))).forEach((x) => add(x.name, (SOURCE_WEIGHT[src] * (x.count ?? 1)) / (total || 1), src));
  };
  const mbVotes = (sources.musicbrainz ?? []).filter((x) => isGenre(x.name)).reduce((s, x) => s + (x.count ?? 1), 0);
  const weightOf = (src) => (mbVotes >= 3 && CONFIRMING[src] !== undefined ? CONFIRMING[src] : SOURCE_WEIGHT[src]);
  const equal = (list = [], src) => { // no order to go by (Wikidata's P136 statements are a set)
    const known = [...new Set(list.filter(isGenre).map(canonical))];
    known.forEach((g) => add(g, weightOf(src) / known.length, src));
  };
  const ranked = (list = [], src) => {
    const known = list.filter(isGenre);
    const total = known.reduce((s, _, i) => s + 1 / (i + 1), 0);
    known.forEach((g, i) => add(g, (weightOf(src) * (1 / (i + 1))) / (total || 1), src));
  };
  counted(sources.musicbrainz, 'musicbrainz');
  const mbNames = new Set((sources.musicbrainz ?? []).map((g) => canonical(g.name)));
  counted(sources.tags, 'tags', mbNames);
  equal(sources.wikidata, 'wikidata');
  ranked(sources.festival, 'festival');
  ranked(sources.wikipedia, 'wikipedia');
  if (!acc.size) ranked(sources.lineup, 'lineup');
  // Specificity: a family-only name is damped when a deeper genre of that family is present.
  const fam = (g) => nodesOf(g).map(([n]) => n.split('/')[0]);
  const deepFamilies = new Set([...acc.keys()].filter((g) => nodesOf(g).some(([n]) => depth(n) >= 2)).flatMap(fam));
  for (const [g, e] of acc) if (nodesOf(g).every(([n]) => depth(n) === 1) && fam(g).every((f) => deepFamilies.has(f))) e.w /= 3;
  const total = [...acc.values()].reduce((s, e) => s + e.w, 0) || 1;
  return [...acc].map(([g, e]) => [g, Math.round((e.w / total) * 1000) / 1000, [...e.src].sort().join('+')])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
}

// How well documented an artist's genre is (FR-035 »meaningful genre«): at least one curated source (MusicBrainz
// genres, Wikidata of the verified identity, the festival's own text, a Wikipedia text checked to be about it) or two independent folksonomy sources.
export function genreQuality(weighted = []) {
  const srcs = new Set(weighted.flatMap(([, , s]) => (s ? s.split('+') : [])));
  if (['mb', 'wd', 'fest', 'wp'].some((s) => srcs.has(s))) return 'documented';
  if (srcs.size >= 2) return 'documented';
  if (srcs.size === 1) return 'weak';
  return 'none';
}
