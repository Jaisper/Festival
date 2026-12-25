// AI recommender (spec 006): the visitor's own Groq key (BYOK, FR-007) or the shared key behind the platform's Worker
// (FR-001, worker/). No DOM here, so it is used by the app, the Worker and the tests in Node. Knows no festival by name (constitution I); the model may only pick artists from the
// lineup, by id, and anything else is dropped (constitution II, FR-003). Nothing personal goes into the prompt –
// only the bands, genres and artists the visitor chose (constitution IV).
import { readLinks } from './related-links.js';
export const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
export const MAX_RECS = 15;
export const MAX_OWN = 3;
export const keyStore = 'groq_api_key';
export const likesKey = (festivalId, year) => `likes:${festivalId}:${year}`;

const active = (lineup) => {
  const ids = new Set(lineup.performances.filter((p) => p.status !== 'cancelled').map((p) => p.artistId));
  return lineup.artists.filter((a) => ids.has(a.id));
};

// The genre chips: the festival's own list from config (`genres`, fx the old app's broad genres) when it has one,
// else the most common genres among its artists (from the sources the pipeline names).
export function genreOptions(lineup, max = 14, preset = []) {
  if (preset?.length) return [...new Set(preset)].slice(0, max);
  const counts = new Map();
  for (const a of active(lineup)) for (const g of new Set((a.genres ?? []).map((x) => x.toLowerCase().trim()))) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'da')).slice(0, max).map(([g]) => g);
}

export const ownFavorites = (text) => [...new Set(String(text ?? '').split(',').map((s) => s.trim().slice(0, 60)).filter(Boolean))].slice(0, MAX_OWN);

// Listening data (spec 022): for each liked artist, the festival's other names its fans also listen to (ListenBrainz,
// related.json from the pipeline), strongest first. → ['Fans af X lytter også til: Y, Z', …]
// Listening data for the prompt (spec 022, FR-015): per liked artist the festival names its fans also hear – direct
// evidence (both on each other's ListenBrainz lists) kept apart from inferred (they only share similar artists).
export function listeningHints(liked, related, byId, { per = 6, max = 8 } = {}) {
  const links = readLinks(related);
  if (!links.length) return [];
  const likedSet = new Set(liked);
  return liked.filter((id) => byId.has(id)).slice(0, max).map((id) => {
    const near = links.filter((l) => l.a === id || l.b === id)
      .map((l) => ({ o: l.a === id ? l.b : l.a, w: l.w, kind: l.kind }))
      .filter(({ o }) => byId.has(o) && !likedSet.has(o))
      .sort((a, b) => b.w - a.w).slice(0, per);
    const direct = near.filter((x) => x.kind === 'direct').map((x) => byId.get(x.o).name);
    const inferred = near.filter((x) => x.kind !== 'direct').map((x) => byId.get(x.o).name);
    const parts = [direct.length ? `direkte: ${direct.join(', ')}` : '', inferred.length ? `afledt (svagere): ${inferred.join(', ')}` : ''].filter(Boolean);
    return parts.length ? `Fans af ${byId.get(id).name} lytter også til – ${parts.join('; ')}` : '';
  }).filter(Boolean);
}

export function buildMessages({ festival, lineup, liked = [], genres = [], own = [], related = null }) {
  const byId = new Map(active(lineup).map((a) => [a.id, a]));
  const likedNames = liked.map((id) => byId.get(id)?.name).filter(Boolean);
  const list = [...byId.values()].filter((a) => !liked.includes(a.id))
    .map((a) => `${a.id} | ${a.name}${a.genres?.length ? ` | ${a.genres.slice(0, 3).join(', ')}` : ''}`).join('\n');
  const wishes = [
    likedNames.length ? `Kan lide (på festivalen): ${likedNames.join(', ')}` : '',
    own.length ? `Yndlingskunstnere generelt (ikke nødvendigvis på festivalen): ${own.join(', ')}` : '',
    genres.length ? `Foretrukne genrer (inkl. beslægtede subgenrer – brug din viden om kunstnerne): ${genres.join(', ')}` : '',
  ].filter(Boolean).join('\n');
  const hints = listeningHints(liked, related, byId);
  const heard = hints.length ? `\n\nLyttedata (ListenBrainz, stærkest først; »direkte« = de lyttes til i de samme sessioner, »afledt« = de deler blot lignende kunstnere – svagere evidens):\n${hints.join('\n')}` : '';
  return [
    { role: 'system', content: 'Du er koncertanbefaler på en festival. Du vælger KUN blandt kunstnerne på listen og bruger deres id præcist som skrevet. '
      + 'Begrundelsen er 1–2 sætninger på dansk om lyd og stil i forhold til brugerens ønsker. Opfind aldrig fakta (årstal, albums, priser); '
      + 'er du i tvivl om en kunstner, så lad den være. Får du lyttedata, så vægt de direkte højt (det, fans faktisk også hører) og de afledte lavere; styrken er ikke en procent eller sandsynlighed. Svar kun med JSON: {"recommendations":[{"id":"…","reason":"…"}]} med 5–'
      + `${MAX_RECS} forslag, bedste først.` },
    { role: 'user', content: `${festival.name} ${lineup.year}.\n${wishes}${heard}\n\nKunstnere (id | navn | genrer):\n${list}` },
  ];
}

// Only ids on the lineup, each once, never one the visitor already likes; reasons without links or markup.
export function parseRecommendations(content, lineup, liked = []) {
  let data;
  try {
    data = JSON.parse(String(content).replace(/```(?:json)?/g, '').trim());
  } catch {
    return [];
  }
  const recs = Array.isArray(data) ? data : data?.recommendations;
  if (!Array.isArray(recs)) return [];
  const byId = new Map(active(lineup).map((a) => [a.id, a]));
  const byName = new Map([...byId.values()].map((a) => [a.name.toLowerCase(), a]));
  const seen = new Set(liked);
  const out = [];
  for (const r of recs) {
    const artist = byId.get(String(r?.id ?? '')) ?? byName.get(String(r?.id ?? r?.name ?? '').toLowerCase());
    if (!artist || seen.has(artist.id)) continue;
    seen.add(artist.id);
    const reason = String(r.reason ?? '').replace(/\s+/g, ' ').trim();
    out.push({ artistId: artist.id, name: artist.name, reason: /https?:|[<>]/.test(reason) ? '' : reason.slice(0, 300) });
    if (out.length >= MAX_RECS) break;
  }
  return out;
}

// What the app sends to the Worker – and all the Worker accepts: ids and short strings, nothing else (FR-005, IV).
export function cleanRequest(body) {
  const strings = (v, max, len) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string')
    .map((x) => x.trim().slice(0, len)).filter(Boolean).slice(0, max);
  const festivalId = String(body?.festivalId ?? '');
  const year = Number(body?.year);
  if (!/^[a-z0-9-]{1,40}$/.test(festivalId) || !Number.isInteger(year) || year < 2000 || year > 2100) return null;
  const req = {
    festivalId,
    year,
    liked: [...new Set(strings(body.liked, 200, 120))].sort(),
    genres: [...new Set(strings(body.genres, 14, 40).map((g) => g.toLowerCase()))].sort(),
    own: ownFavorites(strings(body.own, MAX_OWN, 60).join(',')),
  };
  return req.liked.length || req.genres.length || req.own.length ? req : null;
}

// The shared key: the Worker builds the prompt from the published lineup and returns validated recommendations.
// They are validated again here against the lineup the visitor sees.
export async function askWorker(endpoint, request, lineup, { fetchImpl = fetch } = {}) {
  let res;
  try {
    res = await fetchImpl(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) });
  } catch {
    throw new Error('Ingen forbindelse til AI-tjenesten – prøv igen, når du har net.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) throw new Error('Den fælles AI-nøgle har travlt lige nu – prøv igen om lidt, eller brug din egen nøgle.');
  if (!res.ok) throw new Error(data.error || `AI-tjenesten svarede ikke (HTTP ${res.status}).`);
  const recs = parseRecommendations(JSON.stringify({ recommendations: (data.recommendations ?? []).map((r) => ({ id: r.artistId, reason: r.reason })) }), lineup, request.liked);
  return { recs, model: data.model };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Groq with the visitor's key: on 429 wait as asked (max 20 s) once, then the smaller model. Errors in Danish.
export async function askGroq(messages, { key, fetchImpl = fetch, wait = sleep, onStatus = () => {} }) {
  let last = '';
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let res;
      try {
        res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages, temperature: 0.3, max_completion_tokens: 3000, response_format: { type: 'json_object' }, reasoning_effort: 'low' }),
        });
      } catch {
        throw new Error('Ingen forbindelse til Groq – prøv igen, når du har net.');
      }
      if (res.status === 401) throw new Error('Groq afviste nøglen – tjek den under AI-indstillinger.');
      if (res.status === 429 && attempt === 0) {
        const s = Math.min(Number(res.headers?.get?.('retry-after')) || 10, 20);
        onStatus(`Groq har travlt – venter ${s} sek …`);
        await wait(s * 1000);
        continue;
      }
      if (!res.ok) {
        last = `HTTP ${res.status}`;
        onStatus('Prøver en mindre model …');
        break;
      }
      const content = (await res.json()).choices?.[0]?.message?.content ?? '';
      return { content, model };
    }
  }
  throw new Error(`Groq svarede ikke (${last || 'for mange forespørgsler'}). Prøv igen om lidt.`);
}
