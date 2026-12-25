// The platform's AI Worker (spec 006 FR-001/005, T010): POST a visitor's choices, get recommendations from the
// published lineup with the shared Groq key, which lives only in the Worker's secrets (GROQ_API_KEY). Knows no
// festival by name (constitution I): festival and lineup are read from the site's own data files.
// Guards: only the site's origin (CORS), a small JSON body, per-IP rate limit (binding LIMITER, IP not stored),
// identical requests answered from cache for 6 hours, and the same validation as the app (only lineup artists).
import { cleanRequest, buildMessages, parseRecommendations, askGroq } from '../app/js/recommend.js';

const MAX_BODY = 8_000;
const CACHE_SECONDS = 6 * 3600;

const allowed = (env, origin) => String(env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(origin);
const cors = (origin) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
});
const reply = (status, data, origin) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...(origin ? cors(origin) : {}) },
});

async function digest(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function siteJson(env, path, fetchImpl) {
  const res = await fetchImpl(new URL(path, env.SITE_URL), { cf: { cacheTtl: 3600, cacheEverything: true } });
  return res.ok ? res.json() : null;
}

export async function handle(request, env, ctx = {}, { fetchImpl = fetch, cache = globalThis.caches?.default, wait } = {}) {
  const origin = request.headers.get('Origin') ?? '';
  if (!allowed(env, origin)) return reply(403, { error: 'Ukendt afsender.' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (request.method !== 'POST') return reply(405, { error: 'Kun POST.' }, origin);
  if (!env.GROQ_API_KEY || !env.SITE_URL) return reply(503, { error: 'AI-tjenesten er ikke sat op endnu.' }, origin);

  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413, { error: 'For mange valg på én gang.' }, origin);
  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  const req = cleanRequest(body);
  if (!req) return reply(400, { error: 'Vælg mindst ét band, en genre eller en favorit.' }, origin);

  const cacheKey = new Request(`https://cache.invalid/recommend/${await digest(JSON.stringify(req))}`);
  const hit = await cache?.match(cacheKey);
  if (hit) return reply(200, { ...(await hit.json()), cached: true }, origin);

  if (env.LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const { success } = await env.LIMITER.limit({ key: ip });
    if (!success) return reply(429, { error: 'For mange forespørgsler – prøv igen om et minut.' }, origin);
  }

  const festival = (await siteJson(env, 'data/festivals.json', fetchImpl))?.festivals?.find((f) => f.id === req.festivalId);
  const lineup = festival && await siteJson(env, `data/${req.festivalId}/${req.year}/lineup.json`, fetchImpl);
  if (!lineup) return reply(404, { error: 'Programmet findes ikke.' }, origin);
  // Listening data (spec 022) when the pipeline has it – a bonus, never a reason to fail.
  const related = festival.bandMap === true
    ? await siteJson(env, `data/${req.festivalId}/${req.year}/related.json`, fetchImpl).catch(() => null)
    : null;

  let content;
  let model;
  try {
    ({ content, model } = await askGroq(buildMessages({ festival, lineup, liked: req.liked, genres: req.genres, own: req.own, related }),
      { key: env.GROQ_API_KEY, fetchImpl, ...(wait ? { wait } : {}) }));
  } catch (err) {
    const busy = /forespørgsler|429/.test(err.message);
    return reply(busy ? 429 : 502, { error: busy ? 'Den fælles AI-nøgle har travlt lige nu – prøv igen om lidt.' : 'AI-tjenesten svarede ikke – prøv igen om lidt.' }, origin);
  }
  const recommendations = parseRecommendations(content, lineup, req.liked);
  if (!recommendations.length) return reply(502, { error: 'AI’en gav ingen brugbare forslag fra programmet. Prøv igen eller vælg flere.' }, origin);

  const data = { recommendations, model };
  if (cache) {
    const put = cache.put(cacheKey, new Response(JSON.stringify(data), { headers: { 'Cache-Control': `max-age=${CACHE_SECONDS}` } }));
    if (ctx.waitUntil) ctx.waitUntil(put); else await put;
  }
  return reply(200, data, origin);
}

export default { fetch: (request, env, ctx) => handle(request, env, ctx) };
