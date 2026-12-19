// The shared-key Worker (spec 006 T010): origin, validation, rate limit, cache, and only lineup artists back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../worker/index.mjs';
import { cleanRequest, askWorker } from '../app/js/recommend.js';

const ORIGIN = 'https://site.example';
const env = { GROQ_API_KEY: 'gsk_test', SITE_URL: 'https://site.example/app/', ALLOWED_ORIGINS: ORIGIN };
const festivals = { festivals: [{ id: 'testfest', name: 'Testfest' }] };
const lineup = {
  year: 2027,
  artists: [{ id: 'a', name: 'Alpha', genres: ['metal'] }, { id: 'b', name: 'Beta', genres: ['metal'] }, { id: 'c', name: 'Gamma', genres: ['pop'] }],
  performances: [{ id: 'p1', artistId: 'a' }, { id: 'p2', artistId: 'b' }, { id: 'p3', artistId: 'c' }],
};

function fakeFetch(calls, groqContent = '{"recommendations":[{"id":"b","reason":"Tung lyd."},{"id":"zzz","reason":"Opfundet"},{"id":"a","reason":"Allerede valgt"}]}') {
  return async (url, init) => {
    const u = String(url);
    calls.push(u);
    if (u.endsWith('data/festivals.json')) return Response.json(festivals);
    if (u.endsWith('data/testfest/2027/lineup.json')) return Response.json(lineup);
    if (u.includes('api.groq.com')) {
      assert.equal(init.headers.Authorization, 'Bearer gsk_test');
      return Response.json({ choices: [{ message: { content: groqContent } }] });
    }
    return new Response('nope', { status: 404 });
  };
}

class MemoryCache {
  constructor() { this.map = new Map(); }
  async match(req) { const r = this.map.get(req.url); return r?.clone(); }
  async put(req, res) { this.map.set(req.url, res); }
}

const post = (body, origin = ORIGIN) => new Request('https://worker.example/', {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('worker: afviser fremmede afsendere og tomme valg', async () => {
  const calls = [];
  assert.equal((await handle(post({ festivalId: 'testfest', year: 2027, liked: ['a'] }, 'https://evil.example'), env, {}, { fetchImpl: fakeFetch(calls) })).status, 403);
  assert.equal((await handle(post({ festivalId: 'testfest', year: 2027 }), env, {}, { fetchImpl: fakeFetch(calls) })).status, 400);
  assert.equal((await handle(post({ festivalId: '../x', year: 2027, liked: ['a'] }), env, {}, { fetchImpl: fakeFetch(calls) })).status, 400);
  assert.equal((await handle(post({ festivalId: 'nope', year: 2027, liked: ['a'] }), env, {}, { fetchImpl: fakeFetch(calls), cache: null })).status, 404);
  assert.equal((await handle(post({ festivalId: 'testfest', year: 2027, liked: ['a'] }), { ...env, GROQ_API_KEY: '' }, {}, { fetchImpl: fakeFetch(calls) })).status, 503);
  const pre = await handle(new Request('https://worker.example/', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.ok(!calls.some((u) => u.includes('groq')), 'Groq kaldes ikke ved afviste kald');
});

test('worker: kun programmets kunstnere, ikke de valgte; svar caches', async () => {
  const calls = [];
  const cache = new MemoryCache();
  const res = await handle(post({ festivalId: 'testfest', year: 2027, liked: ['a'], genres: ['Metal'] }), env, {}, { fetchImpl: fakeFetch(calls), cache });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  const data = await res.json();
  assert.deepEqual(data.recommendations.map((r) => r.artistId), ['b']);
  const again = await (await handle(post({ festivalId: 'testfest', year: 2027, liked: ['a'], genres: ['metal'] }), env, {}, { fetchImpl: fakeFetch(calls), cache })).json();
  assert.equal(again.cached, true);
  assert.equal(calls.filter((u) => u.includes('groq')).length, 1, 'samme valg giver ét Groq-kald');
});

test('worker: rate limit pr. besøgende', async () => {
  const env2 = { ...env, LIMITER: { limit: async () => ({ success: false }) } };
  const res = await handle(post({ festivalId: 'testfest', year: 2027, liked: ['a'] }), env2, {}, { fetchImpl: fakeFetch([]), cache: null });
  assert.equal(res.status, 429);
});

test('cleanRequest: kun id-er og korte tekster', () => {
  assert.equal(cleanRequest({ festivalId: 'x', year: 2027 }), null);
  const r = cleanRequest({ festivalId: 'x', year: 2027, liked: ['b', 'a', 'a', 7], own: ['Metallica', 'Slayer', 'Pantera', 'Ekstra'], genres: ['Metal'], email: 'nej' });
  assert.deepEqual(r, { festivalId: 'x', year: 2027, liked: ['a', 'b'], genres: ['metal'], own: ['Metallica', 'Slayer', 'Pantera'] });
});

test('askWorker: validerer svaret igen mod programmet', async () => {
  const fetchImpl = async () => Response.json({ recommendations: [{ artistId: 'c', reason: 'Pop.' }, { artistId: 'zzz', reason: 'x' }], model: 'm' });
  const { recs } = await askWorker('https://w.example/', { liked: ['a'] }, lineup, { fetchImpl });
  assert.deepEqual(recs.map((r) => r.artistId), ['c']);
  await assert.rejects(askWorker('https://w.example/', { liked: [] }, lineup, { fetchImpl: async () => Response.json({}, { status: 429 }) }), /travlt/);
});
