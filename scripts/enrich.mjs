// AI text about this week's new artists (spec 003, revision 3). The text is written by a language model (Groq)
// ONLY from a named, free source – the artist's Wikipedia article (found via Wikidata) or the festival's own artist
// page (scripts/artist-sources.mjs) – and stored with that source (constitution II).
// No source, a thin or ambiguous source, or an answer that fails validation → no text.
// Usage: node scripts/enrich.mjs [--today YYYY-MM-DD] [--limit 80] [--minutes 12]  (at most 10 of them older names)
// Needs GROQ_API_KEY; without it the step is skipped and the news still comes out.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadFestivals } from './lib.mjs';
import { readLineup, lineupPath } from './lineup.mjs';
import { readIndex, sinceFor } from './news.mjs';
import { artistSource, MIN_BIO } from './artist-sources.mjs';
import { normalize } from '../app/js/search.js';

// Fallback: the smaller model of the same family (llama-3.3-70b-versatile is gone from Groq – HTTP 404 on 2026-12-18).
export const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
export const sourceLabel = (source) => `AI-sammenfattet fra ${source.label}`;
const MAX_TEXT = 400;

export function prompt(name, source) {
  return [
    {
      role: 'system',
      content: [
        'Du skriver korte, neutrale præsentationer af musikere og bands til en dansk festival-app.',
        'Brug KUN fakta fra kilden, du får. Opfind intet: ingen årstal, albumtitler, priser, sange, medlemmer eller',
        'sammenligninger, der ikke står i kilden. Ingen superlativer, ingen links.',
        'Kilden kan være reklametekst fra festivalen: gengiv kun fakta (hvem, hvorfra, hvilken musik), ikke rosen.',
        'Hvis kilden ikke handler om en musiker/et band, eller den er for tynd til 2 sætninger, så svar med tom tekst.',
        `Svar KUN med JSON: {"text": "..."} – 2-3 sætninger på dansk, højst ${MAX_TEXT - 50} tegn.`,
      ].join(' '),
    },
    {
      role: 'user',
      content: `Kunstner: ${name}\nTags: ${source.tags.join(', ') || '(ingen)'}\nKilde (${source.label}):\n${source.bio.slice(0, 2000)}`,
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Seconds to wait after a 429: Groq's retry-after header, at most a minute.
export function retryAfter(res) {
  const s = Number(res.headers?.get?.('retry-after'));
  return Number.isFinite(s) && s > 0 ? Math.min(s, 60) : 20;
}

// Free-tier limits: on 429 wait as Groq asks and try the same model again (twice), then the next model.
export async function groqDescribe(name, source, { key, fetchImpl = fetch, models = MODELS, wait = sleep }) {
  const errors = [];
  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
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
        if (res.status === 429 && attempt < 2) {
          await wait(retryAfter(res) * 1000);
          continue;
        }
        if (!res.ok) {
          errors.push(`${model}: HTTP ${res.status}`);
          break; // model unavailable or still limited → next model
        }
        const content = (await res.json()).choices?.[0]?.message?.content;
        lastGroqError = null;
        return { text: validateText(JSON.parse(content).text, source), model };
      } catch (err) {
        errors.push(`${model}: ${err.message}`); // invalid JSON or network error → next model
        break;
      }
    }
  }
  lastGroqError = `Groq ${errors.join('; ')}`;
  return { text: '', model: null };
}

// Adds description/genres to this week's new artists (first seen after `since`, the baseline included), then to at
// most `older` earlier artists (FR-010). An artist that got no text is marked `descriptionChecked` and not retried.
// Brakes so a run never drags on (Groq's free tier can answer 429 for a long time): stop when no model answered
// for two artists in a row, or when the deadline (ms timestamp) has passed. Those artists stay open → next week.
export const GROQ_DOWN_LIMIT = 2;
export async function enrichLineup(lineup, { since, today, limit, older = 10, keys, fetchImpl = fetch, log = () => {}, pause = 1500, wait, deadline = Infinity, now = Date.now } = {}) {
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
  const pageUrl = new Map(lineup.performances.map((p) => [p.artistId, p.url]));
  let failures = 0;
  let groqDown = 0;
  let stopped = null;
  for (const artist of todo) {
    if (now() > deadline) {
      stopped = 'tidsloftet for AI-tekst er nået – resten får tekst næste uge';
      break;
    }
    let source;
    try {
      source = await artistSource(artist.name, { pageUrl: pageUrl.get(artist.id), fetchImpl, mbPause: pause ? 1500 : 0 });
      failures = 0;
    } catch (err) {
      log(`${artist.name}: ${err.message} – prøver igen næste uge`);
      if (++failures >= 3) {
        log('kilderne fejlede tre gange i træk – stopper for i dag');
        break;
      }
      continue;
    }
    // Names written in capitals on the program page get the artist's own spelling from the source (same name).
    if (artist.name === artist.name.toUpperCase() && source.name !== artist.name && /[a-zæøå]/.test(source.name)
      && normalize(source.name) === normalize(artist.name)) {
      log(`${artist.name}: navn skrevet som i kilden: ${source.name}`);
      artist.name = source.name;
      changed++;
    }
    if (source.wikipedias != null && artist.wikipedias == null) {
      artist.wikipedias = source.wikipedias;
      changed++;
    }
    if (source.tags.length && !artist.genres?.length) {
      artist.genres = source.tags;
      changed++;
    }
    if (source.bio.length < MIN_BIO) {
      giveUp(artist);
      log(`${artist.name}: ${source.ambiguous ? 'flere kunstnere med samme navn og ingen festivaltekst' : 'ingen brugbar kilde'} – ingen tekst`);
      continue;
    }
    const { text, model } = await groqDescribe(artist.name, source, { key: keys.groq, fetchImpl, ...(wait ? { wait } : {}) });
    if (!text) {
      if (model) giveUp(artist); // no model answered (rate limit, outage) → try again next week
      log(`${artist.name}: ${model ? 'svaret blev afvist eller var tomt' : `ingen model svarede (${groqError()})`} – ingen tekst`);
      if (!model && ++groqDown >= GROQ_DOWN_LIMIT) {
        stopped = 'Groq svarede ikke to gange i træk – resten får tekst næste uge';
        break;
      }
      continue;
    }
    groqDown = 0;
    artist.description = text;
    artist.descriptionSource = `${sourceLabel(source)} (${model})`;
    delete artist.descriptionChecked;
    if (source.url.startsWith('https://')) artist.descriptionUrl = source.url;
    changed++;
    log(`${artist.name}: tekst skrevet`);
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
  if (stopped) log(stopped);
  return { checked: todo.length, changed, stopped };
}

async function main(args) {
  const keys = { groq: process.env.GROQ_API_KEY };
  if (!keys.groq) {
    console.log('GROQ_API_KEY mangler – springer AI-tekst over');
    return;
  }
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const limit = Number(opt('--limit') ?? 80);
  const since = sinceFor(readIndex(), today);
  const deadline = Date.now() + Number(opt('--minutes') ?? 12) * 60000; // shared by all festivals
  for (const festival of loadFestivals()) {
    const lineup = readLineup(festival);
    if (!lineup) continue;
    const { checked, changed, stopped } = await enrichLineup(lineup, { since, today, limit, keys, deadline, log: (m) => console.log(`${festival.id}: ${m}`) });
    if (changed) writeFileSync(lineupPath(festival), JSON.stringify(lineup, null, 2) + '\n');
    console.log(`${festival.id}: ${checked} nye kunstnere tjekket, ${changed} ændret`);
    if (stopped) break; // Groq or the clock is the limit for every festival
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
