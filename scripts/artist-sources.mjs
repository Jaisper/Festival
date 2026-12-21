// Free, key-less sources for the AI text about an artist (spec 003 FR-008, revision 3b – replaces Last.fm):
//   1. Wikidata finds the artist – only if exactly one music artist carries the name (else: ambiguous, skipped);
//      its Wikipedia article (Danish if it says enough, else English) gives the text, its genres (P136) the genres.
//   2. MusicBrainz gives genres when Wikidata has none (via the MusicBrainz ID on Wikidata; max 1 request/s).
//   3. The festival's own artist page (the performance URL in lineup.json) when there is no usable article.
// Every source returns { label, name, url, bio, tags } – the text is never written without it (constitution II).
// Knows no festival by name (constitution I).
import { normalize } from '../app/js/search.js';

const UA = 'festival-platform-bot/0.3 (weekly news; https://www.mediawiki.org/wiki/API:Etiquette)';
export const MIN_BIO = 120;
const MAX_BIO = 2500;

// Classes for bands/ensembles, for entities without a music-database ID. A music-database ID alone also counts.
const MUSIC_IDS = ['P434', 'P1902', 'P1953', 'P2850']; // MusicBrainz, Spotify, Discogs, Apple Music artist
const BAND_CLASSES = new Set(['Q215380', 'Q5741069', 'Q2088357', 'Q56816954', 'Q9212979', 'Q281643']);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${new URL(url).hostname}: HTTP ${res.status}`);
  return res.json();
}

const claimValues = (entity, prop) => (entity.claims?.[prop] ?? [])
  .map((c) => c.mainsnak?.datavalue?.value)
  .filter((v) => v != null)
  .map((v) => (typeof v === 'object' ? v.id : v));

const isMusicArtist = (e) => MUSIC_IDS.some((p) => claimValues(e, p).length) || claimValues(e, 'P31').some((c) => BAND_CLASSES.has(c));

const names = (e) => [...Object.values(e.labels ?? {}), ...Object.values(e.aliases ?? {}).flat()].map((l) => l.value);

// How widely known an artist is: the number of language editions of Wikipedia with an article (Wikidata sitelinks).
// Projects that are not a language Wikipedia (Commons, Wikispecies …) do not count; Wikiquote etc. end differently.
const NOT_WIKIPEDIA = new Set(['commonswiki', 'specieswiki', 'metawiki', 'wikidatawiki', 'mediawikiwiki', 'sourceswiki', 'outreachwiki', 'incubatorwiki', 'wikifunctionswiki']);
export const wikipediaCount = (entity) => Object.keys(entity?.sitelinks ?? {}).filter((k) => /^[a-z_]+wiki$/.test(k) && !NOT_WIKIPEDIA.has(k)).length;

// → { entity } | { ambiguous: true } | null
export async function wikidataArtist(name, { fetchImpl = fetch } = {}) {
  const search = new URL('https://www.wikidata.org/w/api.php');
  search.search = new URLSearchParams({ action: 'wbsearchentities', search: name, language: 'en', uselang: 'en', type: 'item', limit: '10', format: 'json' });
  const found = await getJson(search.href, fetchImpl);
  const ids = (found?.search ?? []).map((r) => r.id);
  if (!ids.length) return null;
  const get = new URL('https://www.wikidata.org/w/api.php');
  get.search = new URLSearchParams({ action: 'wbgetentities', ids: ids.join('|'), props: 'labels|aliases|claims|sitelinks', languages: 'da|en', format: 'json' });
  const entities = Object.values((await getJson(get.href, fetchImpl))?.entities ?? {});
  const want = normalize(name);
  const matches = entities.filter((e) => names(e).some((n) => normalize(n) === want) && isMusicArtist(e));
  if (matches.length > 1) return { ambiguous: true };
  return matches.length ? { entity: matches[0] } : null;
}

// An entity's genres: Wikidata P136, else MusicBrainz (via its MusicBrainz ID). Genres are a bonus: MusicBrainz
// throttles with 503, and then the artist simply gets none from it. → ['rock music', …] (at most 3)
export async function entityGenres(entity, { fetchImpl = fetch, mbPause } = {}) {
  const tags = await genreLabels(claimValues(entity, 'P136'), fetchImpl);
  const mbid = claimValues(entity, 'P434')[0];
  if (!tags.length && mbid) return musicbrainzGenres(mbid, { fetchImpl, pause: mbPause }).catch(() => []);
  return tags;
}

async function genreLabels(ids, fetchImpl) {
  if (!ids.length) return [];
  const get = new URL('https://www.wikidata.org/w/api.php');
  get.search = new URLSearchParams({ action: 'wbgetentities', ids: ids.slice(0, 6).join('|'), props: 'labels', languages: 'en|da', format: 'json' });
  const entities = (await getJson(get.href, fetchImpl))?.entities ?? {};
  return ids.map((id) => entities[id]?.labels?.en?.value ?? entities[id]?.labels?.da?.value).filter(Boolean).map((g) => g.toLowerCase()).slice(0, 3);
}

export async function musicbrainzGenres(mbid, { fetchImpl = fetch, pause = 1500 } = {}) {
  if (pause) await wait(pause); // MusicBrainz: at most one request per second
  const json = await getJson(`https://musicbrainz.org/ws/2/artist/${encodeURIComponent(mbid)}?inc=genres&fmt=json`, fetchImpl);
  return (json?.genres ?? []).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).map((g) => g.name.toLowerCase()).slice(0, 3);
}

export async function wikipediaIntro(lang, title, { fetchImpl = fetch } = {}) {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  url.search = new URLSearchParams({ action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', redirects: '1', titles: title, format: 'json', formatversion: '2' });
  const page = (await getJson(url.href, fetchImpl))?.query?.pages?.[0];
  if (!page || page.missing || !page.extract) return null;
  return {
    bio: page.extract.replace(/\s+/g, ' ').trim().slice(0, MAX_BIO),
    url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
  };
}

// Text of the festival's own artist page: paragraphs that mention the artist, without menus, scripts or cookie text.
export function pageText(html, name) {
  const body = html.replace(/<(script|style|nav|header|footer|noscript|svg|form)\b[\s\S]*?<\/\1>/gi, ' ');
  const meta = html.match(/<meta\b[^>]*(?:property|name)=["'](?:og:)?description["'][^>]*content=["']([^"']*)["']/i)?.[1] ?? '';
  const paras = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => decode(m[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 40 && !/cookie|javascript|newsletter|nyhedsbrev|billet|ticket/i.test(p));
  const text = (paras.length ? paras.join(' ') : decode(meta)).slice(0, MAX_BIO);
  return normalize(text).includes(normalize(name)) ? text : '';
}

const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', aelig: 'æ', oslash: 'ø', aring: 'å', AElig: 'Æ', Oslash: 'Ø', Aring: 'Å' };
const decode = (s) => s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#'
  ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
  : ENT[e] ?? m));

export async function festivalPage(url, name, { fetchImpl = fetch } = {}) {
  if (!url?.startsWith('https://')) return null;
  const res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) throw new Error(`${new URL(url).hostname}: HTTP ${res.status}`);
  const bio = pageText(await res.text(), name);
  return bio ? { bio, url } : null;
}

// The best source for one artist. Throws only on outages (then the artist is tried again next week).
export async function artistSource(name, { pageUrl, fetchImpl = fetch, mbPause } = {}) {
  const wd = await wikidataArtist(name, { fetchImpl });
  const entity = wd?.entity;
  let tags = [];
  let canonical = null;
  let article = null;
  if (entity) {
    canonical = entity.labels?.en?.value ?? entity.labels?.da?.value ?? null;
    tags = await entityGenres(entity, { fetchImpl, mbPause });
    for (const lang of ['da', 'en']) {
      const title = entity.sitelinks?.[`${lang}wiki`]?.title;
      if (!title) continue;
      article = await wikipediaIntro(lang, title, { fetchImpl });
      if (article?.bio.length >= MIN_BIO) break;
    }
  }
  const wikipedias = entity ? wikipediaCount(entity) : undefined;
  if (article?.bio.length >= MIN_BIO) return { label: 'Wikipedia', name: canonical ?? name, url: article.url, bio: article.bio, tags, wikipedias };
  const page = await festivalPage(pageUrl, name, { fetchImpl });
  if (page?.bio.length >= MIN_BIO) return { label: 'festivalens side', name: canonical ?? name, url: page.url, bio: page.bio, tags, wikipedias };
  return { label: null, name: canonical ?? name, url: null, bio: '', tags, wikipedias, ambiguous: Boolean(wd?.ambiguous) };
}
