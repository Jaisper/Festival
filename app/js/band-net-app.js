// Band network (spec 022, v2): the festival's artists in a cube you turn and zoom. Three views of one graph
// (FR-020): Genrekort (groups by genre, few lines), Kunstner (one artist and the evidence for its relations) and
// Min opdagelse (suggestions from the visitor's own plan and ♥). Listening data from ListenBrainz (fetched by the
// pipeline into related.json); drawn on a canvas with our own code (constitution V); everything also as buttons and
// lists for keyboard and screen readers. Nothing is sent anywhere.
import { BASE, loadFestivals, applyTheme, el, registerServiceWorker } from './core.js';
import { plainName, normalize } from './search.js';
import { planKey } from './schedule.js';
import { likesKey } from './recommend.js';
import { neighbours, project, bubbleRadius, placeLabels, discover, strengthTiers, CUBE_EDGES } from './network.js';
import { label as groupLabel, UNKNOWN } from './genre-taxonomy.js';
import { buildModel, coverage } from './net-model.js';

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
const VIEW = { yaw: 0.6, pitch: -0.35, zoom: 1 };
const STATUS = {
  ok: 'lyttedata', stale: 'lyttedata fra en tidligere hentning (den seneste fejlede)', 'no-relations': 'ListenBrainz kender ingen lignende kunstnere',
  failed: 'hentningen af lyttedata fejlede', 'no-mbid': 'ikke fundet på MusicBrainz', ambiguous: 'flere kunstnere med samme navn – ikke afgjort',
  unknown: 'ingen lyttedata',
};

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
  const [lineup, related] = await Promise.all(['lineup', 'related'].map((f) => fetch(`${BASE}data/${festival.id}/${year}/${f}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  const back = el('a', { class: 'back', href: `${BASE}f/${festival.id}/` }, `← ${festival.name}`);
  if (!lineup || !related?.links?.length) {
    app.append(back, el('h1', { class: 'net-title' }, 'Band-netværk'), el('p', {}, 'Der er ingen lyttedata for festivalen endnu.'));
    return;
  }
  performance.mark('net-layout-start');
  const m = buildModel({ lineup, related });
  performance.measure('net-layout', 'net-layout-start');
  const names = new Map(lineup.artists.map((a) => [a.id, festival.plainType === true ? plainName(a.name) : a.name]));
  const ids = [...m.pos.keys()];
  const tier = strengthTiers(m.links);
  const most = Math.max(0, ...m.listeners.values());
  const cov = coverage(m);
  const fmt = new Intl.NumberFormat('da-DK');
  const hubs = new Set([...ids].sort((a, b) => (m.listeners.get(b) ?? -1) - (m.listeners.get(a) ?? -1)).slice(0, 12));
  const perfArtist = new Map((lineup.performances ?? []).map((p) => [p.id, p.artistId]));
  const planned = new Set(read(planKey(festival.id, year), []).map((p) => perfArtist.get(p)).filter(Boolean));
  const liked = new Set(read(likesKey(festival.id, year), []));
  const outside = [...names.keys()].filter((i) => !m.pos.has(i)).map((i) => names.get(i)).sort((a, b) => a.localeCompare(b, 'da'));
  const groupsAll = [...m.clusters, ...(ids.some((i) => m.group.get(i) === UNKNOWN) ? [UNKNOWN] : [])];
  const groupCount = new Map(groupsAll.map((g) => [g, ids.filter((i) => m.group.get(i) === g).length]));
  const groupsShown = groupsAll.filter((g) => groupCount.get(g) > 0); // a group nobody mainly belongs to gets no chip

  // ---------- State ----------
  let mode = 'genre'; // 'genre' | 'artist' | 'mine'
  let selected = null;
  const filter = new Set();
  let { yaw, pitch, zoom } = VIEW;
  let spin = !reduced();
  let w = 0; let h = 0;

  // ---------- Controls ----------
  const canvas = el('canvas', { class: 'net-canvas', tabindex: '0', role: 'img', 'aria-label': `Band-netværk med ${ids.length} navne. Piletaster drejer, plus og minus zoomer. Listerne nedenfor viser det samme.` });
  const ctx = canvas.getContext('2d');
  const panel = el('div', { class: 'net-panel', 'aria-live': 'polite' });
  const modeBtns = [['genre', 'Genrekort'], ['artist', 'Kunstner'], ['mine', 'Min opdagelse']].map(([k, t]) => el('button', {
    type: 'button', class: 'net-mode', 'aria-pressed': String(k === mode), onclick: () => setMode(k),
  }, t));
  const list = el('datalist', { id: 'net-names' }, [...ids].sort((a, b) => names.get(a).localeCompare(names.get(b), 'da')).map((i) => el('option', { value: names.get(i) })));
  const byName = new Map(ids.map((i) => [normalize(names.get(i)), i]));
  const search = el('input', { type: 'search', class: 'net-search', list: 'net-names', placeholder: 'Søg band …', 'aria-label': 'Søg band i netværket', autocomplete: 'off' });
  const pick = () => { const hit = byName.get(normalize(search.value)); if (hit) { select(hit); if (mode !== 'artist') setMode('artist'); } };
  search.addEventListener('change', pick);
  search.addEventListener('input', () => { if (byName.has(normalize(search.value))) pick(); });
  const chips = groupsShown.map((g) => el('button', {
    type: 'button', class: 'net-chip', 'aria-pressed': 'false', 'data-group': g,
    onclick: (e) => { if (filter.has(g)) filter.delete(g); else filter.add(g); e.currentTarget.setAttribute('aria-pressed', String(filter.has(g))); allChip.setAttribute('aria-pressed', String(!filter.size)); draw(); },
  }, el('i', { class: 'dot', style: `background:${m.colors.get(g)}` }), ` ${groupLabel(g)} `, el('span', { class: 'muted' }, String(groupCount.get(g)))));
  const allChip = el('button', {
    type: 'button', class: 'net-chip', 'aria-pressed': 'true',
    onclick: () => { filter.clear(); chips.forEach((c) => c.setAttribute('aria-pressed', 'false')); allChip.setAttribute('aria-pressed', 'true'); draw(); },
  }, 'Alle genrer');
  const stop = () => { spin = false; spinBtn.textContent = '▶'; spinBtn.setAttribute('aria-label', 'Drej kuben automatisk'); };
  const nudge = (dy, dp, dz = 1) => { stop(); yaw += dy; pitch = Math.max(-1.5, Math.min(1.5, pitch + dp)); zoom = Math.max(0.6, Math.min(4, zoom * dz)); draw(); };
  const ctl = (text, labelText, fn) => el('button', { type: 'button', class: 'net-ctl', 'aria-label': labelText, title: labelText, onclick: fn }, text);
  const spinBtn = ctl(spin ? '⏸' : '▶', spin ? 'Stop drejningen' : 'Drej kuben automatisk', () => {
    if (spin) stop(); else { spin = true; spinBtn.textContent = '⏸'; spinBtn.setAttribute('aria-label', 'Stop drejningen'); requestAnimationFrame(turn); }
  });
  const controls = el('div', { class: 'net-controls', role: 'group', 'aria-label': 'Drej og zoom' },
    ctl('⟲', 'Drej til venstre', () => nudge(-0.3, 0)), ctl('⟳', 'Drej til højre', () => nudge(0.3, 0)),
    ctl('▲', 'Vip op', () => nudge(0, -0.25)), ctl('▼', 'Vip ned', () => nudge(0, 0.25)),
    ctl('−', 'Zoom ud', () => nudge(0, 0, 1 / 1.25)), ctl('+', 'Zoom ind', () => nudge(0, 0, 1.25)),
    spinBtn, ctl('Nulstil', 'Nulstil visningen', () => { stop(); ({ yaw, pitch, zoom } = VIEW); draw(); }));
  const picker = el('select', { class: 'net-picker', 'aria-label': 'Alle navne i kuben' },
    el('option', { value: '' }, `Alle navne (${ids.length}) …`),
    [...ids].sort((a, b) => names.get(a).localeCompare(names.get(b), 'da')).map((i) => el('option', { value: i }, names.get(i))));
  picker.addEventListener('change', () => { select(picker.value || null); if (picker.value && mode !== 'artist') setMode('artist'); });

  const intro = el('p', { class: 'program-note net-intro' });
  app.append(
    back,
    el('h1', { class: 'net-title' }, 'Band-netværk'),
    intro,
    el('div', { class: 'net-modes', role: 'group', 'aria-label': 'Visning' }, modeBtns),
    el('div', { class: 'net-find' }, search, list),
    el('div', { class: 'net-chips', role: 'group', 'aria-label': 'Filtrér på genre' }, allChip, chips),
    el('div', { class: 'net-stage' }, canvas, controls),
    el('div', { class: 'net-legend small' },
      el('span', {}, el('i', { class: 'dot dot-plan' }), ' i din plan'), el('span', {}, el('i', { class: 'dot dot-like' }), ' ♥ kan lide'),
      el('span', {}, el('i', { class: 'line' }), ' direkte: fans lytter til begge'), el('span', {}, el('i', { class: 'line line-dash' }), ' afledt: fælles lignende kunstnere'),
      el('span', {}, el('i', { class: 'dot dot-genre' }), ' placeret efter genre (ingen lyttedata)'),
      el('span', {}, '● areal = antal lyttere'), el('span', {}, el('i', { class: 'dot dot-unknown' }), ' ukendt lyttertal')),
    panel,
    picker,
    el('details', { class: 'net-coverage small' }, el('summary', {}, 'Om data og dækning'),
      el('p', {}, `${cov.listening} af ${cov.total} navne er placeret efter lyttedata, ${cov.genreOnly} efter genre alene`
        + `${cov.outside ? `, og ${cov.outside} er ikke i kuben (hverken lyttedata eller kendt genre)` : ''}.`),
      el('ul', {}, [
        cov.byStatus.stale ? `${cov.byStatus.stale} med lyttedata fra en tidligere hentning (den seneste fejlede)` : '',
        cov.byStatus['no-relations'] ? `${cov.byStatus['no-relations']} hentet, men ListenBrainz kender ingen lignende kunstnere` : '',
        cov.byStatus.failed ? `${cov.byStatus.failed} kunne ikke hentes` : '',
        cov.byStatus['no-mbid'] ? `${cov.byStatus['no-mbid']} ikke fundet på MusicBrainz` : '',
        cov.byStatus.ambiguous ? `${cov.byStatus.ambiguous} med navnefæller, som ikke kunne skelnes` : '',
        cov.unknownListeners ? `${cov.unknownListeners} med ukendt lyttertal (stiplet kant – ikke det samme som nul)` : '',
        `${cov.direct} direkte og ${cov.inferred} afledte forbindelser`,
      ].filter(Boolean).map((t) => el('li', {}, t))),
      el('p', {}, 'Direkte: de to optræder på hinandens ListenBrainz-lister over lignende kunstnere – de lyttes til i de samme sessioner. '
        + 'Afledt: ingen direkte måling, men de deler mange lignende kunstnere. Styrken (stærk/middel/svag) er relativ til festivalens egne forbindelser; '
        + 'den er ikke en procentdel af fælles lyttere og ikke en sandsynlighed. Genregrupperne kommer fra MusicBrainz-stemmer og programmets genrer.'),
      outside.length ? el('p', {}, `Ikke i kuben: ${outside.join(' · ')}`) : null),
    el('p', { class: 'small muted net-source' }, 'Kilde: ', el('a', { href: related.source.url, target: '_blank', rel: 'noopener' }, related.source.label), ` · hentet ${related.checked}`),
  );

  const visible = (i) => !filter.size || filter.has(m.group.get(i));
  const seeds = () => [...new Set([...planned, ...liked])].filter((i) => m.pos.has(i));
  let recs = [];

  function setMode(k) {
    mode = k;
    modeBtns.forEach((b, n) => b.setAttribute('aria-pressed', String(['genre', 'artist', 'mine'][n] === k)));
    intro.textContent = {
      genre: 'Bands i samme genre bor i samme kvarter (farve). Tryk på et band for at se, hvem dets fans også lytter til.',
      artist: 'Vælg et band: dets direkte forbindelser (fuld linje) og afledte (stiplet) vises med forklaring.',
      mine: 'Forslag ud fra dine valg: bands, som fans af det, du har i din plan eller med ♥, også lytter til.',
    }[k];
    if (k === 'mine') recs = discover(seeds(), m.links, { limit: 10 });
    render();
  }

  function evidence(n, from) {
    const dir = n.ab > 0 && n.ba > 0 ? 'på begges lister' : n.ab > 0 || n.ba > 0 ? 'på den enes liste' : '';
    return n.kind === 'direct'
      ? `Direkte: fans af ${from} og ${names.get(n.id)} lytter til begge i de samme sessioner (${dir || 'ListenBrainz'})`
      : `Afledt: ingen direkte måling – de deler ${n.n ?? 'flere'} lignende kunstnere`;
  }
  const meter = (t) => el('span', { class: `net-tier net-tier-${t === 'stærk' ? 3 : t === 'middel' ? 2 : 1}`, 'aria-label': `${t} forbindelse` }, t);

  function render() {
    if (mode === 'mine') {
      const s = seeds();
      panel.replaceChildren(...(!s.length
        ? [el('p', { class: 'small muted' }, 'Sæt bands i din plan eller giv dem ♥ i programmet – så foreslår kuben, hvad du også kan lide.')]
        : [el('h2', { class: 'net-band' }, 'Min opdagelse'),
          el('p', { class: 'small muted' }, `Ud fra ${s.length} valgte: ${s.map((i) => names.get(i)).join(', ')}`),
          recs.length ? el('ol', { class: 'net-near' }, recs.map((r) => el('li', {},
            el('button', { type: 'button', class: 'net-near-btn', onclick: () => { select(r.id); setMode('artist'); } }, names.get(r.id)),
            el('span', { class: 'small muted' }, `fordi du valgte ${r.via.slice(0, 2).map((v) => `${names.get(v.id)} (${v.kind === 'direct' ? 'direkte' : 'afledt'})`).join(', ')}`))))
            : el('p', { class: 'small muted' }, 'Dine valg har ingen forbindelser til andre navne i kuben endnu.')]));
    } else if (!selected) {
      panel.replaceChildren(el('p', { class: 'small muted' }, mode === 'artist' ? 'Søg efter et band eller tryk på en boble.' : ''));
    } else {
      const i = selected;
      const near = neighbours(i, m.links);
      const g = m.group.get(i);
      const genres = (related.artists?.[i]?.genres ?? []).slice(0, 3).map((x) => (Array.isArray(x) ? x[0] : x));
      panel.replaceChildren(
        el('h2', { class: 'net-band' }, names.get(i)),
        el('p', { class: 'small muted' }, [groupLabel(g), genres.join(', '),
          m.listeners.has(i) ? `${fmt.format(m.listeners.get(i))} lyttere på ListenBrainz` : 'lyttertal ukendt'].filter(Boolean).join(' · ')),
        el('p', { class: 'small muted' }, m.placement.get(i) === 'listening'
          ? 'Placeret efter lyttedata (og genre).'
          : `Placeret efter genre alene – ${STATUS[m.status.get(i)] ?? STATUS.unknown}.`),
        ...(near.length
          ? [el('p', { class: 'small muted' }, `Lytter man til ${names.get(i)}, lytter man også til:`),
            el('ol', { class: 'net-near' }, near.slice(0, 12).map((n) => el('li', {},
              el('button', { type: 'button', class: 'net-near-btn', onclick: () => select(n.id) }, names.get(n.id)),
              el('span', { class: 'net-why small' }, meter(tier(n.w)), ` · ${n.kind === 'direct' ? 'direkte' : 'afledt'}`,
                el('span', { class: 'muted net-evidence' }, evidence(n, names.get(i)))))))]
          : [el('p', { class: 'small muted' }, 'Ingen forbindelser til festivalens andre navne i lyttedata.')]));
    }
    draw();
  }

  function select(i) {
    selected = i && m.pos.has(i) ? i : null;
    picker.value = selected ?? '';
    if (selected) { stop(); search.value = names.get(selected); }
    render();
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!w) return;
    performance.mark('net-draw-start');
    const text = css('--text') || '#fff';
    const accent = css('--accent') || '#c33';
    const highlight = css('--highlight') || '#da4';
    ctx.clearRect(0, 0, w, h);
    const view = { yaw, pitch, zoom, w, h };
    ctx.lineWidth = 1; ctx.strokeStyle = text; ctx.globalAlpha = 0.14; ctx.setLineDash([]);
    for (const [a, b] of CUBE_EDGES) {
      const p = project(a, view); const q = project(b, view);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    const P = new Map(ids.map((i) => [i, project(m.pos.get(i), view)]));
    // Which artists are in focus, and which lines are drawn (FR-020: few by default, all for the chosen).
    let focus = null; let lines = [];
    if (mode === 'mine') {
      const s = new Set(seeds()); const r = new Set(recs.map((x) => x.id));
      focus = new Set([...s, ...r]);
      lines = m.links.filter((l) => (s.has(l.a) && r.has(l.b)) || (s.has(l.b) && r.has(l.a)));
    } else if (selected) {
      const near = neighbours(selected, m.links);
      focus = new Set([selected, ...near.map((n) => n.id)]);
      lines = m.links.filter((l) => l.a === selected || l.b === selected);
    } else if (mode === 'genre') {
      const best = new Map();
      for (const l of m.links) {
        if (l.kind !== 'direct') continue;
        for (const x of [l.a, l.b]) if (!best.has(x) || best.get(x).w < l.w) best.set(x, l);
      }
      lines = [...new Set(best.values())].filter((l) => visible(l.a) && visible(l.b));
    }
    for (const l of lines) {
      const on = Boolean(focus);
      ctx.globalAlpha = on ? 0.3 + l.w * 0.7 : 0.05 + l.w * 0.2;
      ctx.strokeStyle = on ? highlight : text;
      ctx.lineWidth = on ? 1 + l.w * 3 : 0.6 + l.w;
      ctx.setLineDash(l.kind === 'direct' ? [] : [4, 4]);
      const p = P.get(l.a); const q = P.get(l.b);
      if (!p || !q) continue;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    ctx.setLineDash([]);
    const order = [...ids].sort((a, b) => P.get(a).z - P.get(b).z); // far first
    // Bubbles scale with the zoom and, on small screens, with the canvas (so a phone is not one big blob).
    const scaleOf = (p) => (p.s / (Math.min(w, h) * 0.3)) * Math.max(0.6, Math.min(1, Math.min(w, h) / 600));
    const radius = (i, p) => (bubbleRadius(m.listeners.get(i), most) ?? 6) * scaleOf(p);
    for (const i of order) {
      const p = P.get(i);
      const depth = (p.z + 1.2) / 2.4;
      const dim = !visible(i) || (focus && !focus.has(i));
      const r = radius(i, p);
      const color = m.colors.get(m.group.get(i));
      const byGenre = m.placement.get(i) === 'genre';
      ctx.globalAlpha = dim ? 0.12 : 0.45 + depth * 0.55;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (byGenre) { ctx.fillStyle = color; ctx.globalAlpha *= 0.25; ctx.fill(); ctx.globalAlpha = dim ? 0.15 : 0.9; ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = color; ctx.fill(); }
      if (!m.listeners.has(i) && !dim) { ctx.setLineDash([2, 2]); ctx.strokeStyle = text; ctx.lineWidth = 1; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.5, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      ctx.globalAlpha = dim ? 0.2 : 1;
      if (planned.has(i)) { ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2); ctx.stroke(); }
      if (liked.has(i)) { ctx.strokeStyle = highlight; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, r + 4.5, 0, Math.PI * 2); ctx.stroke(); }
      if (i === selected) { ctx.strokeStyle = highlight; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2); ctx.stroke(); }
    }
    // Labels without overlap (FR-019): the chosen first, then those in focus, the most heard, then by depth.
    const fontPx = (i, p) => Math.round(11 + ((p.z + 1.2) / 2.4) * 3 + (i === selected ? 3 : 0));
    const items = ids.filter((i) => visible(i) && (!focus || focus.has(i))).map((i) => {
      const p = P.get(i); const depth = (p.z + 1.2) / 2.4;
      const priority = i === selected ? 1000 : focus?.has(i) ? 500 + depth : hubs.has(i) ? 200 + depth : zoom > 1.5 ? depth * 100 : -1;
      return { id: i, x: p.x, y: p.y, r: radius(i, p) + (liked.has(i) ? 4 : 0), size: fontPx(i, p), text: `${liked.has(i) ? '♥ ' : ''}${names.get(i)}`, priority };
    }).filter((x) => x.priority >= 0);
    // Group names at the centre of their members in the genre map (placed first, so artist labels avoid them).
    const groupItems = mode === 'genre' && !selected && w >= 520 ? groupsShown.filter((g) => g !== UNKNOWN && visible(ids.find((i) => m.group.get(i) === g) ?? '')).map((g) => {
      const mem = ids.filter((i) => m.group.get(i) === g);
      if (mem.length < 2) return null;
      const x = mem.reduce((s, i) => s + P.get(i).x, 0) / mem.length; const y = mem.reduce((s, i) => s + P.get(i).y, 0) / mem.length;
      return { id: `g:${g}`, x: x - 40, y, r: 0, size: 12, text: groupLabel(g).toUpperCase(), priority: 2000, g };
    }).filter(Boolean) : [];
    const measure = (t, s) => { ctx.font = `600 ${s}px system-ui, -apple-system, sans-serif`; return ctx.measureText(t).width; };
    const shown = placeLabels([...groupItems, ...items], { measure, w, h });
    ctx.textBaseline = 'middle';
    for (const it of groupItems) {
      if (!shown.has(it.id)) continue;
      ctx.globalAlpha = 0.85; ctx.fillStyle = m.colors.get(it.g); ctx.font = `700 ${it.size}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(it.text, it.x + 4, it.y);
    }
    for (const it of items) {
      if (!shown.has(it.id)) continue;
      const p = P.get(it.id);
      ctx.globalAlpha = it.id === selected ? 1 : 0.6 + ((p.z + 1.2) / 2.4) * 0.4;
      ctx.fillStyle = text;
      ctx.font = `${it.id === selected ? 700 : 500} ${it.size}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(it.text, it.x + it.r + 4, it.y);
    }
    ctx.globalAlpha = 1;
    performance.measure('net-draw', 'net-draw-start');
  }

  // ---------- Turning, zooming, tapping ----------
  const pointers = new Map();
  let pinch = null; let moved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stop(); moved = 0;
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
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); nudge(0, 0, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
    if (k) { e.preventDefault(); nudge(k[0], k[1]); } else if (e.key === '+' || e.key === '=') nudge(0, 0, 1.15);
    else if (e.key === '-') nudge(0, 0, 1 / 1.15);
    else if (e.key === 'Escape') select(null);
  });

  function tap(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top;
    const view = { yaw, pitch, zoom, w, h };
    let best = null; let bestD = 26;
    for (const i of ids) {
      if (!visible(i)) continue;
      const p = project(m.pos.get(i), view);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = i; bestD = d; }
    }
    select(best === selected ? null : best);
  }

  // A slow turn until the first touch or choice (never again by itself), so the cube reads as 3D.
  function turn() { if (spin) { yaw += 0.003; draw(); requestAnimationFrame(turn); } }

  // Opened from a card's menu (?a=<artist>): that artist in the artist view.
  const start = new URLSearchParams(location.search).get('a');
  setMode(start && m.pos.has(start) ? 'artist' : 'genre');
  if (start && m.pos.has(start)) select(start);
  else if (start && names.has(start)) {
    panel.replaceChildren(el('h2', { class: 'net-band' }, names.get(start)),
      el('p', { class: 'small muted' }, `Ikke i kuben: ${STATUS[m.status.get(start)] ?? STATUS.unknown}, og genren er ukendt. Vælg et andet band.`));
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas); else window.addEventListener('resize', resize);
  resize();
  if (spin) requestAnimationFrame(turn);
}

main();
