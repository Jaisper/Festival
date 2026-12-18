// AI text about this week's new artists (spec 003, revision 3). The text is written by a language model (Groq)
// ONLY from a named source – the artist's Last.fm page (bio and tags) – and stored with that source (constitution II).
// No source, a thin or ambiguous source, a name mismatch or an answer that fails validation → no text.
// Usage: node scripts/enrich.mjs [--today YYYY-MM-DD] [--limit 80]  (at most 10 of them older names)
// Needs GROQ_API_KEY and LASTFM_API_KEY; without them the step is skipped and the news still comes out.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadFestivals } from './lib.mjs';
import { readLineup, lineupPath } from './lineup.mjs';
import { readIndex, sinceFor } from './news.mjs';
import { normalize } from '../app/js/search.js';

export const MODELS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile']; // spec 006 FR-006
export const SOURCE_LABEL = 'AI-sammenfattet fra Last.fm';
const MAX_TEXT = 400;
const MIN_BIO = 120;
const JUNK_TAGS = new Set([
  'seen live', 'favorite', 'favorites', 'favourite', 'favourites', 'my favorite', 'love', 'awesome', 'beautiful',
  'spotify', 'albums i own', 'check out', 'all', 'male vocalists', 'female vocalists', 'under 2000 listeners', 'cool',
]);

const stripHtml = (s) => String(s ?? '').replace(/<a\b[^>]*>Read more on Last\.fm<\/a>\.?/gi, '').replace(/<[^>]*>/g, ' ')
  .replace(/User-contributed text is available under the Creative Commons[\s\S]*$/i, '').replace(/\s+/g, ' ').trim();

export function parseLastfm(json, name) {
  const a = json?.artist;
  if (!a || json.error) return null;
  if (normalize(a.name) !== normalize(name)) return null; // different artist – never borrow someone else's facts
  const bio = stripHtml(a.bio?.content || a.bio?.summary);
  const ambiguous = /^(there (are|is|were) (at least )?(\d+|two|three|four|five|several|multiple|many|more than one)\b|.{0,80}\bmultiple artists\b)/i.test(bio);
  const tags = (a.tags?.tag ?? []).map((t) => String(t.name).toLowerCase().trim())
    .filter((t) => t && !JUNK_TAGS.has(t) && !/^\d+s?$/.test(t)).slice(0, 3);
  return { name: a.name, url: String(a.url ?? '').replace(/^http:/, 'https:'), bio: ambiguous ? '' : bio, tags, ambiguous };
}

export async function lastfmInfo(name, { key, fetchImpl = fetch }) {
  const url = new URL('https://ws.audioscrobbler.com/2.0/');
  url.search = new URLSearchParams({ method: 'artist.getinfo', artist: name, api_key: key, format: 'json', autocorrect: '0', lang: 'en' });
  const res = await fetchImpl(url, { headers: { 'User-Agent': 'festival-platform-bot/0.3 (weekly news)' }, signal: AbortSignal.timeout(15000) });
  const json = await res.json().catch(() => null);
  if (json?.error === 6) return null; // unknown artist
  if (!res.ok || json?.error || !json) throw new Error(`Last.fm HTTP ${res.status}${json?.error ? ` (fejl ${json.error}: ${json.message})` : ''}`);
  return parseLastfm(json, name);
}

export function prompt(name, source) {
  return [
    {
      role: 'system',
      content: [
        'Du skriver korte, neutrale præsentationer af musikere og bands til en dansk festival-app.',
        'Brug KUN fakta fra kilden, du får. Opfind intet: ingen årstal, albumtitler, priser, sange, medlemmer eller',
        'sammenligninger, der ikke står i kilden. Ingen superlativer, ingen links.',
        'Hvis kilden ikke handler om en musiker/et band, eller den er for tynd til 2 sætninger, så svar med tom tekst.',
        `Svar KUN med JSON: {"text": "..."} – 2-3 sætninger på dansk, højst ${MAX_TEXT - 50} tegn.`,
      ].join(' '),
    },
    {
      role: 'user',
      content: `Kunstner: ${name}\nTags: ${source.tags.join(', ') || '(ingen)'}\nKilde (Last.fm-bio):\n${source.bio.slice(0, 2000)}`,
    },
  ];
}

// Returns the text, or '' when it must not be used.
export function validateText(text, source) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > MAX_TEXT) return '';
  if (/https?:|www\.|<|>/i.test(t)) return '';
  for (const year of t.match(/\b(1[89]|20)\d{2}\b/g) ?? []) if (!source.bio.includes(year)) return '';
  return t;
}

let lastGroqError = null;
export const groqError = () => lastGroqError;

export async function groqDescribe(name, source, { key, fetchImpl = fetch, models = MODELS }) {
  for (const model of models) {
    try {
      const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: prompt(name, source),
          temperature: 0.2,
          max_completion_tokens: 600,
          response_format: { type: 'json_object' },
          ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        lastGroqError = `Groq ${model}: HTTP ${res.status}`;
        continue; // rate limit or model unavailable → next model
      }
      const content = (await res.json()).choices?.[0]?.message?.content;
      return { text: validateText(JSON.parse(content).text, source), model };
    } catch (err) {
      lastGroqError = `Groq ${model}: ${err.message}`; // invalid JSON or network error → next model
    }
  }
  return { text: '', model: null };
}

// Adds description/genres to this week's new artists (first seen after `since`, the baseline included), then to at
// most `older` earlier artists (FR-010). An artist that got no text is marked `descriptionChecked` and not retried.
export async function enrichLineup(lineup, { since, today, limit, older = 10, keys, fetchImpl = fetch, log = () => {}, pause = 1500 }) {
  const after = since; // incl. the baseline in its own week, like news.mjs
  const active = lineup.performances.filter((p) => p.status !== 'cancelled');
  const fresh = new Set(active.filter((p) => p.firstSeen > after).map((p) => p.artistId));
  const playing = new Set(active.map((p) => p.artistId));
  const open = (a) => !a.description && !a.descriptionChecked;
  const todo = [
    ...lineup.artists.filter((a) => fresh.has(a.id) && !a.description),
    ...lineup.artists.filter((a) => !fresh.has(a.id) && playing.has(a.id) && open(a)).slice(0, older),
  ].slice(0, limit);
  let changed = 0;
  const giveUp = (artist) => {
    if (today) {
      artist.descriptionChecked = today;
      changed++;
    }
  };
  let failures = 0;
  for (const artist of todo) {
    let source;
    try {
      source = await lastfmInfo(artist.name, { key: keys.lastfm, fetchImpl });
      failures = 0;
    } catch (err) {
      log(`${artist.name}: ${err.message} – prøver igen næste uge`);
      if (++failures >= 3) {
        log('Last.fm fejlede tre gange i træk – stopper for i dag');
        break;
      }
      continue;
    }
    if (!source) {
      giveUp(artist);
      log(`${artist.name}: ingen Last.fm-side med samme navn – ingen tekst`);
      continue;
    }
    // Names written in capitals on the program page get the artist's own spelling from the source (same name).
    if (artist.name === artist.name.toUpperCase() && source.name !== artist.name && /[a-z]/.test(source.name)) {
      log(`${artist.name}: navn skrevet som på Last.fm: ${source.name}`);
      artist.name = source.name;
      changed++;
    }
    if (source.tags.length && !artist.genres?.length) {
      artist.genres = source.tags;
      changed++;
    }
    if (source.bio.length < MIN_BIO) {
      giveUp(artist);
      log(`${artist.name}: ${source.ambiguous ? 'flere kunstnere med samme navn' : 'for tynd kilde'} – ingen tekst`);
      continue;
    }
    const { text, model } = await groqDescribe(artist.name, source, { key: keys.groq, fetchImpl });
    if (!text) {
      if (model) giveUp(artist); // no model answered (rate limit, outage) → try again next week
      log(`${artist.name}: ${model ? 'svaret blev afvist eller var tomt' : `ingen model svarede (${groqError()})`} – ingen tekst`);
      continue;
    }
    artist.description = text;
    artist.descriptionSource = `${SOURCE_LABEL} (${model})`;
    delete artist.descriptionChecked;
    if (source.url.startsWith('https://')) artist.descriptionUrl = source.url;
    changed++;
    log(`${artist.name}: tekst skrevet`);
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
  return { checked: todo.length, changed };
}

async function main(args) {
  const keys = { groq: process.env.GROQ_API_KEY, lastfm: process.env.LASTFM_API_KEY };
  if (!keys.groq || !keys.lastfm) {
    console.log('GROQ_API_KEY eller LASTFM_API_KEY mangler – springer AI-tekst over');
    return;
  }
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const limit = Number(opt('--limit') ?? 80);
  const since = sinceFor(readIndex(), today);
  for (const festival of loadFestivals()) {
    const lineup = readLineup(festival);
    if (!lineup) continue;
    const { checked, changed } = await enrichLineup(lineup, { since, today, limit, keys, log: (m) => console.log(`${festival.id}: ${m}`) });
    if (changed) writeFileSync(lineupPath(festival), JSON.stringify(lineup, null, 2) + '\n');
    console.log(`${festival.id}: ${checked} nye kunstnere tjekket, ${changed} ændret`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
