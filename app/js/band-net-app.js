// Band network (spec 022): the festival's artists in a cube you turn and zoom – close together when the same people
// listen to them (ListenBrainz, fetched by the pipeline into related.json). Tap a band: who its listeners also hear.
// Drawn on a canvas with our own code (no library, constitution V); the same choice is a plain list for keyboard and
// screen readers. Nothing is sent anywhere.
import { BASE, loadFestivals, applyTheme, el, registerServiceWorker } from './core.js';
import { plainName } from './search.js';
import { planKey } from './schedule.js';
import { likesKey } from './recommend.js';
import { layout3d, neighbours, project, bubbleRadius, genreFamily, FAMILY_COLORS, CUBE_EDGES } from './network.js';

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();

async function main() {
  registerServiceWorker();
  const app = document.getElementById('app');
  const id = new URLSearchParams(location.search).get('f');
  const festival = (await loadFestivals()).find((f) => f.id === id);
  if (!festival) { app.append(el('p', {}, 'Ukendt festival.')); return; }
  document.body.dataset.festival = festival.id;
  if (festival.plainType === true) document.body.dataset.type = 'plain';
  applyTheme(festival.theme);
  document.title = `Band-netværk · ${festival.name}`;
  const year = festival.edition.year;
  const [lineup, related] = await Promise.all([`lineup`, `related`].map((f) => fetch(`${BASE}data/${festival.id}/${year}/${f}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  const back = el('a', { class: 'back', href: `${BASE}f/${festival.id}/` }, `← ${festival.name}`);
  if (!lineup || !related?.links?.length) {
    app.append(back, el('h1', { class: 'net-title' }, 'Band-netværk'), el('p', {}, 'Der er ingen lyttedata for festivalen endnu.'));
    return;
  }
  const names = new Map(lineup.artists.map((a) => [a.id, festival.plainType === true ? plainName(a.name) : a.name]));
  const links = related.links.filter((l) => names.has(l[0]) && names.has(l[1]));
  // Genres (pipeline: Wikidata + MusicBrainz) make the neighbourhoods; the lineup's own genres when the file has none.
  const genres = new Map(lineup.artists.map((a) => [a.id, related.artists?.[a.id]?.genres ?? a.genres ?? []]));
  const family = new Map([...genres].map(([k, g]) => [k, genreFamily(g)]));
  const pos = layout3d([...names.keys()], links, { genres });
  const ids = [...pos.keys()];
  const degree = new Map(ids.map((i) => [i, neighbours(i, links).length]));
  // Bubble size: how many listen to the artist (ListenBrainz users), relative to the festival's most heard name.
  const listeners = new Map(Object.entries(related.artists ?? {}).map(([k, v]) => [k, v.listeners ?? 0]));
  const maxListeners = Math.max(0, ...ids.map((i) => listeners.get(i) ?? 0));
  const fmt = new Intl.NumberFormat('da-DK');
  // Without a choice, only the best-connected names carry a label (more when zoomed in); tap or zoom for the rest.
  const hubs = new Set([...ids].sort((a, b) => (listeners.get(b) ?? 0) - (listeners.get(a) ?? 0) || degree.get(b) - degree.get(a)).slice(0, 10));
  const perfArtist = new Map((lineup.performances ?? []).map((p) => [p.id, p.artistId]));
  const planned = new Set(read(planKey(festival.id, year), []).map((p) => perfArtist.get(p)).filter(Boolean));
  const liked = new Set(read(likesKey(festival.id, year), []));
  const unlinked = [...names.keys()].filter((i) => !pos.has(i)).map((i) => names.get(i)).sort((a, b) => a.localeCompare(b, 'da'));

  const canvas = el('canvas', { class: 'net-canvas', role: 'img', 'aria-label': `Band-netværk med ${ids.length} navne – drej med en finger, zoom med to. Listen nedenfor viser det samme.` });
  const panel = el('div', { class: 'net-panel', 'aria-live': 'polite' });
  const picker = el('select', { class: 'net-picker', 'aria-label': 'Vælg et band' },
    el('option', { value: '' }, 'Vælg et band …'),
    [...ids].sort((a, b) => names.get(a).localeCompare(names.get(b), 'da')).map((i) => el('option', { value: i }, names.get(i))));
  picker.addEventListener('change', () => select(picker.value || null));

  app.append(
    back,
    el('h1', { class: 'net-title' }, 'Band-netværk'),
    el('p', { class: 'program-note' }, 'Samme genre bor i samme kvarter (farve), og jo tættere to bands er, jo flere lytter til begge. Drej kuben med en finger, zoom med to (eller rullehjulet), og tryk på et band.'),
    el('div', { class: 'net-stage' }, canvas),
    el('div', { class: 'net-legend small' },
      el('span', {}, el('i', { class: 'dot dot-plan' }), ' i din plan'), el('span', {}, el('i', { class: 'dot dot-like' }), ' ♥ kan lide'),
      el('span', {}, el('i', { class: 'line' }), ' fans lytter til begge'), el('span', {}, '● størrelse = antal lyttere')),
    el('div', { class: 'net-legend net-families small', 'aria-label': 'Farver efter genre' },
      [...new Set(ids.map((i) => family.get(i)))].sort((a, b) => ids.filter((i) => family.get(i) === b).length - ids.filter((i) => family.get(i) === a).length)
        .map((f) => el('span', {}, el('i', { class: 'dot', style: `background:${FAMILY_COLORS[f]}` }), ` ${f}`))),
    picker,
    panel,
    unlinked.length ? el('details', { class: 'net-unlinked small' }, el('summary', {}, `Uden lyttedata (${unlinked.length})`), el('p', {}, unlinked.join(' · '))) : null,
    el('p', { class: 'small muted net-source' }, 'Kilde: ', el('a', { href: related.source.url, target: '_blank', rel: 'noopener' }, related.source.label), ` · hentet ${related.checked}`),
  );

  // ---------- View state ----------
  let yaw = 0.6; let pitch = -0.35; let zoom = 1;
  let selected = null;
  let spin = !reduced();
  let w = 0; let h = 0;
  const ctx = canvas.getContext('2d');

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function select(i) {
    selected = i;
    picker.value = i ?? '';
    if (!i) { panel.replaceChildren(); draw(); return; }
    const near = neighbours(i, links);
    panel.replaceChildren(
      el('h2', { class: 'net-band' }, names.get(i)),
      el('p', { class: 'small muted' }, [family.get(i), genres.get(i)?.slice(0, 3).join(', '), listeners.get(i) ? `${fmt.format(listeners.get(i))} lyttere på ListenBrainz` : ''].filter(Boolean).join(' · ')),
      ...(near.length
        ? [el('p', { class: 'small muted' }, `Lytter man til ${names.get(i)}, lytter man også til:`),
          el('ol', { class: 'net-near' }, near.slice(0, 12).map((n) => el('li', {},
            el('button', { type: 'button', class: 'net-near-btn', onclick: () => select(n.id) }, names.get(n.id)),
            el('span', { class: 'net-bar', style: `--w:${Math.round(n.weight * 100)}%`, 'aria-label': `${Math.round(n.weight * 100)} %` }))))]
        : [el('p', { class: 'small muted' }, 'Ingen tætte forbindelser til festivalens andre navne.')]));
    draw();
  }

  function draw() {
    if (!w) return;
    const text = css('--text') || '#fff';
    const accent = css('--accent') || '#c33';
    const highlight = css('--highlight') || '#da4';
    ctx.clearRect(0, 0, w, h);
    const view = { yaw, pitch, zoom, w, h };
    ctx.lineWidth = 1;
    ctx.strokeStyle = text; ctx.globalAlpha = 0.14;
    for (const [a, b] of CUBE_EDGES) {
      const p = project(a, view); const q = project(b, view);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    const P = new Map(ids.map((i) => [i, project(pos.get(i), view)]));
    const near = selected ? new Set(neighbours(selected, links).map((n) => n.id)) : null;
    for (const [a, b, wt] of links) {
      const on = selected && (a === selected || b === selected);
      if (selected && !on) { ctx.globalAlpha = 0.04; } else ctx.globalAlpha = on ? 0.25 + wt * 0.75 : 0.06 + wt * 0.3;
      ctx.strokeStyle = on ? highlight : text;
      ctx.lineWidth = on ? 1 + wt * 3 : 0.5 + wt * 1.5;
      const p = P.get(a); const q = P.get(b);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    const order = [...ids].sort((a, b) => P.get(a).z - P.get(b).z); // far first
    ctx.textBaseline = 'middle';
    for (const i of order) {
      const p = P.get(i);
      const depth = (p.z + 1.2) / 2.4;
      const dim = selected && i !== selected && !near.has(i);
      const r = bubbleRadius(listeners.get(i), maxListeners) * (p.s / (Math.min(w, h) * 0.3));
      ctx.globalAlpha = dim ? 0.18 : 0.45 + depth * 0.55;
      ctx.fillStyle = FAMILY_COLORS[family.get(i)] ?? text;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      if (planned.has(i)) { ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.stroke(); }
      if (liked.has(i)) { ctx.strokeStyle = highlight; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2); ctx.stroke(); }
      if (i === selected) { ctx.strokeStyle = highlight; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r + 5, 0, Math.PI * 2); ctx.stroke(); }
      const label = i === selected || near?.has(i) || (!selected && (zoom > 1.8 || (hubs.has(i) && depth > 0.25) || (zoom > 1.3 && depth > 0.5)));
      if (label) {
        ctx.globalAlpha = dim ? 0.2 : i === selected ? 1 : 0.55 + depth * 0.45;
        ctx.fillStyle = text;
        ctx.font = `${i === selected ? 700 : 500} ${Math.round(11 + depth * 3 + (i === selected ? 3 : 0))}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(`${liked.has(i) ? '♥ ' : ''}${names.get(i)}`, p.x + r + 4, p.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Turning, zooming, tapping ----------
  const pointers = new Map();
  let pinch = null; let moved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    spin = false; moved = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom }; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x; const dy = e.clientY - last.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      zoom = Math.max(0.6, Math.min(4, pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
    } else if (pointers.size === 1) {
      yaw += dx * 0.008;
      pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.008));
    }
    draw();
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (e.type === 'pointerup' && moved < 8 && pointers.size === 0) tap(e);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); spin = false;
    zoom = Math.max(0.6, Math.min(4, zoom * Math.exp(-e.deltaY * 0.0015)));
    draw();
  }, { passive: false });

  function tap(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top;
    const view = { yaw, pitch, zoom, w, h };
    let best = null; let bestD = 26;
    for (const i of ids) {
      const p = project(pos.get(i), view);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = i; bestD = d; }
    }
    select(best === selected ? null : best);
  }

  // A slow turn until the first touch, so the cube reads as 3D.
  const turn = () => {
    if (spin) { yaw += 0.003; draw(); requestAnimationFrame(turn); }
  };
  // Opened from a card's menu (?a=<artist>): start on that artist.
  const start = new URLSearchParams(location.search).get('a');
  if (start && pos.has(start)) select(start);
  else if (start && names.has(start)) {
    panel.replaceChildren(el('h2', { class: 'net-band' }, names.get(start)),
      el('p', { class: 'small muted' }, 'Der er ingen lyttedata for dette navn endnu – det er ikke i kuben. Vælg et andet band.'));
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas); else window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(turn);
}

main();
