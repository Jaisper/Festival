// Band network (spec 022, v3, FR-022…FR-026): the three views are genuinely different layouts with their own state,
// on the real Copenhell and Roskilde 2027 data (tests/fixtures/network/) and on small hand-made graphs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildModel } from '../app/js/net-model.js';
import { genreLayout, artistLayout, discoveryLayout, createState, update, buildScene, DEFAULT_CAMERA } from '../app/js/net-views.js';
import { placeLabels } from '../app/js/network.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const fixture = (id) => JSON.parse(readFileSync(`tests/fixtures/network/${id}-2027.json`, 'utf8'));
const models = Object.fromEntries(['copenhell', 'roskilde'].map((id) => { const fx = fixture(id); return [id, { fx, m: buildModel({ lineup: fx.lineup, related: fx.related }) }]; }));
const hubOf = (m) => [...m.linked].sort((a, b) => (m.listeners.get(b) ?? 0) - (m.listeners.get(a) ?? 0) || a.localeCompare(b))[0];
const snapshot = (scene) => JSON.stringify(scene.nodes.map((n) => [n.id, n.pos.map((v) => v.toFixed(6)), n.dim]));

test('state: each view keeps its own camera; a new centre resets only the artist camera; mode change keeps the centre', () => {
  const s = createState();
  update(s, { type: 'camera', camera: { yaw: 2 } });
  update(s, { type: 'open-artist', id: 'x' });
  assert.equal(s.mode, 'artist');
  assert.deepEqual(s.artist.camera, DEFAULT_CAMERA.artist);
  update(s, { type: 'camera', camera: { zoom: 2 } });
  update(s, { type: 'mode', mode: 'genre' });
  assert.equal(s.genre.camera.yaw, 2, 'genre camera remembered');
  update(s, { type: 'mode', mode: 'artist' });
  assert.equal(s.artist.camera.zoom, 2, 'artist camera remembered');
  assert.equal(s.artist.centre, 'x');
  update(s, { type: 'open-artist', id: 'x' });
  assert.equal(s.artist.camera.zoom, 2, 'same centre keeps the camera');
  update(s, { type: 'open-artist', id: 'y' });
  assert.equal(s.artist.camera.zoom, DEFAULT_CAMERA.artist.zoom);
  update(s, { type: 'reset-camera' });
  update(s, { type: 'mode', mode: 'nope' });
  assert.equal(s.mode, 'artist');
});

test('artist layout: strength-ordered radii, 5–15 neighbours, direct and inferred kept apart', () => {
  const links = Array.from({ length: 20 }, (_, i) => ({ a: 'c', b: `n${String(i).padStart(2, '0')}`, w: 1 - i * 0.045, kind: i % 3 ? 'direct' : 'inferred', conf: 1 }));
  const m = { links, pos: new Map([['c', [0, 0, 0]], ...links.map((l) => [l.b, [0, 0, 0]])]), group: new Map() };
  const a = artistLayout(m, 'c');
  assert.ok(a.neighbours.length >= 5 && a.neighbours.length <= 15, String(a.neighbours.length));
  assert.deepEqual(a.pos.get('c'), [0, 0, 0]);
  for (const n of a.neighbours) assert.ok(Math.abs(dist(a.pos.get(n.id), [0, 0, 0]) - n.radius) < 1e-9);
  const byW = [...a.neighbours].sort((x, y) => y.w - x.w);
  byW.slice(1).forEach((n, i) => assert.ok(n.radius >= byW[i].radius - 1e-9, 'stronger is closer'));
  assert.ok(a.neighbours.some((n) => n.kind === 'inferred') && a.neighbours.some((n) => n.kind === 'direct'));
  // Few neighbours: all of them, even if weak.
  const few = artistLayout({ links: links.slice(0, 3), pos: m.pos, group: new Map() }, 'c');
  assert.equal(few.neighbours.length, 3);
});

for (const [id, { fx, m }] of Object.entries(models)) {
  test(`${id} 2027: the three views are genuinely different layouts (FR-026)`, () => {
    const s = createState();
    const genre = buildScene(m, s, { cache: {} });
    update(s, { type: 'open-artist', id: hubOf(m) });
    const artist = buildScene(m, s, { cache: {} });
    const seeds = [...m.linked].sort().slice(0, 3);
    update(s, { type: 'mode', mode: 'mine' });
    const mine = buildScene(m, s, { seeds, cache: {} });
    const pos = (sc) => new Map(sc.nodes.map((n) => [n.id, n.pos]));
    for (const [x, y, name] of [[genre, artist, 'genre/artist'], [genre, mine, 'genre/mine'], [artist, mine, 'artist/mine']]) {
      const px = pos(x); const py = pos(y);
      const common = [...px.keys()].filter((k) => py.has(k));
      const same = common.filter((k) => dist(px.get(k), py.get(k)) < 0.05).length;
      assert.ok(same <= common.length * 0.2, `${name}: ${same}/${common.length} artists at the same place`);
    }
    // None of them is the shared listening layout of v2.
    for (const sc of [genre, artist, mine]) {
      const same = sc.nodes.filter((n) => dist(n.pos, m.pos.get(n.id)) < 0.05).length;
      assert.ok(same <= sc.nodes.length * 0.2, `${sc.mode} reuses model.pos (${same}/${sc.nodes.length})`);
    }
    assert.equal(genre.nodes.length, m.pos.size, 'genre map shows every placed artist');
    assert.ok(artist.nodes.length >= 2 && artist.nodes.length <= 16);
    assert.ok(mine.nodes.every((n) => seeds.includes(n.id) || mine.recs.some((r) => r.id === n.id)), 'mine shows only choices and suggestions');
  });

  test(`${id} 2027: selection never changes the genre map; links shown by default`, () => {
    const s = createState();
    const before = buildScene(m, s, { cache: {} });
    assert.ok(before.edges.length > 0, 'listening edges shown by default (owner 2026-12-26)');
    assert.ok(before.nodes.every((n) => !n.dim));
    const cache = {};
    for (const a of [...m.linked].sort().slice(0, 4)) { update(s, { type: 'open-artist', id: a }); buildScene(m, s, { cache }); }
    update(s, { type: 'mode', mode: 'genre' });
    const after = buildScene(m, s, { cache });
    assert.equal(snapshot(after), snapshot(before), 'genre map identical after selecting artists');
    update(s, { type: 'links', on: false });
    assert.equal(buildScene(m, s, { cache }).edges.length, 0, 'can be hidden');
    update(s, { type: 'links', on: true });
    assert.ok(buildScene(m, s, { cache }).edges.length > 0);
    update(s, { type: 'filter', group: m.group.get(hubOf(m)) });
    const filtered = buildScene(m, s, { cache });
    assert.ok(filtered.nodes.some((n) => n.dim) && filtered.groups.length === 1);
    assert.equal(snapshot({ nodes: filtered.nodes.map((n) => ({ ...n, dim: false })) }), snapshot(before), 'a filter dims, never moves');
  });

  test(`${id} 2027: genre clusters are separated and labelled; Copenhell is split by metal subgenre`, () => {
    const { pos, clusters } = genreLayout(m);
    assert.ok(clusters.length >= (id === 'copenhell' ? 8 : 5), clusters.map((c) => c.key).join());
    assert.ok(clusters.every((c) => c.label && c.label.length > 1));
    if (id === 'copenhell') assert.ok(clusters.filter((c) => c.key.startsWith('metal/')).length >= 5);
    // Between-cluster gaps beat within-cluster spread: every artist is nearer its own centre than any other.
    for (const c of clusters) for (const a of c.members) {
      const own = dist(pos.get(a), c.centre);
      for (const o of clusters) if (o !== c) assert.ok(dist(pos.get(a), o.centre) > own, `${a} nearer ${o.key} than ${c.key}`);
    }
    for (const p of pos.values()) assert.ok(p.every((v) => Math.abs(v) <= 0.9));
  });

  test(`${id} 2027: every linked artist gets a local network; a new centre recalculates it`, () => {
    const s = createState(); const cache = {};
    const seen = new Set();
    for (const a of [...m.linked].sort()) {
      update(s, { type: 'open-artist', id: a });
      const sc = buildScene(m, s, { cache });
      assert.equal(sc.centre, a);
      assert.deepEqual(sc.nodes.find((n) => n.role === 'centre').pos, [0, 0, 0]);
      const k = sc.neighbours.length;
      assert.ok(k >= 1 && k <= 15, `${a}: ${k}`);
      assert.ok(k >= Math.min(5, sc.edges.length));
      seen.add(snapshot(sc));
    }
    assert.ok(seen.size > m.linked.size * 0.9, 'different centres give different scenes');
  });

  test(`${id} 2027: discovery explains every suggestion and places it beyond the choices`, () => {
    const seeds = [...m.linked].sort().slice(0, 4);
    const d = discoveryLayout(m, seeds);
    assert.ok(d.recs.length > 0);
    for (const r of d.recs) {
      assert.ok(!seeds.includes(r.id) && r.via.length && r.via.every((v) => seeds.includes(v.id)));
      assert.ok(dist(d.pos.get(r.id), [0, 0, 0]) > Math.max(...seeds.map((x) => dist(d.pos.get(x), [0, 0, 0]))));
    }
    assert.equal(discoveryLayout(m, []).pos.size, 0);
  });
}

test('labels: centred group names stay inside the canvas and still avoid overlap', () => {
  const shown = placeLabels([
    { id: 'g', x: 2, y: 50, r: 0, size: 12, text: 'DEATH & BLACK METAL', priority: 9, align: 'center' },
    { id: 'a', x: 0, y: 50, r: 4, size: 12, text: 'Nile', priority: 1 },
  ], { w: 360, h: 300 });
  assert.ok(shown.get('g').x >= 0);
  assert.ok(!shown.has('a'));
});
