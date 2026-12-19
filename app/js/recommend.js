// AI recommender (spec 006, BYOK path FR-007): the visitor's own Groq key, stored only in this browser. No DOM here,
// so it can be tested in Node. Knows no festival by name (constitution I); the model may only pick artists from the
// lineup, by id, and anything else is dropped (constitution II, FR-003). Nothing personal goes into the prompt –
// only the bands, genres and artists the visitor chose (constitution IV).
export const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
export const MAX_RECS = 15;
export const MAX_OWN = 3;
export const keyStore = 'groq_api_key';
export const likesKey = (festivalId, year) => `likes:${festivalId}:${year}`;

const active = (lineup) => {
  const ids = new Set(lineup.performances.filter((p) => p.status !== 'cancelled').map((p) => p.artistId));
  return lineup.artists.filter((a) => ids.has(a.id));
};

// The festival's own genres: the most common ones among its artists (from the sources the pipeline names).
export function genreOptions(lineup, max = 14) {
  const counts = new Map();
  for (const a of active(lineup)) for (const g of new Set((a.genres ?? []).map((x) => x.toLowerCase().trim()))) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'da')).slice(0, max).map(([g]) => g);
}

export const ownFavorites = (text) => [...new Set(String(text ?? '').split(',').map((s) => s.trim().slice(0, 60)).filter(Boolean))].slice(0, MAX_OWN);

export function buildMessages({ festival, lineup, liked = [], genres = [], own = [] }) {
  const byId = new Map(active(lineup).map((a) => [a.id, a]));
  const likedNames = liked.map((id) => byId.get(id)?.name).filter(Boolean);
  const list = [...byId.values()].filter((a) => !liked.includes(a.id))
    .map((a) => `${a.id} | ${a.name}${a.genres?.length ? ` | ${a.genres.slice(0, 3).join(', ')}` : ''}`).join('\n');
  const wishes = [
    likedNames.length ? `Kan lide (på festivalen): ${likedNames.join(', ')}` : '',
    own.length ? `Yndlingskunstnere generelt (ikke nødvendigvis på festivalen): ${own.join(', ')}` : '',
    genres.length ? `Foretrukne genrer: ${genres.join(', ')}` : '',
  ].filter(Boolean).join('\n');
  return [
    { role: 'system', content: 'Du er koncertanbefaler på en festival. Du vælger KUN blandt kunstnerne på listen og bruger deres id præcist som skrevet. '
      + 'Begrundelsen er 1–2 sætninger på dansk om lyd og stil i forhold til brugerens ønsker. Opfind aldrig fakta (årstal, albums, priser); '
      + 'er du i tvivl om en kunstner, så lad den være. Svar kun med JSON: {"recommendations":[{"id":"…","reason":"…"}]} med 5–'
      + `${MAX_RECS} forslag, bedste først.` },
    { role: 'user', content: `${festival.name} ${lineup.year}.\n${wishes}\n\nKunstnere (id | navn | genrer):\n${list}` },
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
