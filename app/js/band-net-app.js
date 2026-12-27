// Band network (spec 022, v3): the festival's artists in a cube you turn and zoom. Three genuinely different views
// of one graph (FR-022…FR-025), each with its own layout, state and camera (net-views.js): Genrekort (separated,
// labelled genre clusters), Kunstner (one artist at the centre, its listening neighbours around it) and Min opdagelse
// (the visitor's own choices and suggestions with reasons). Listening data from ListenBrainz (fetched by the
// pipeline into related.json); drawn on a canvas with our own code (constitution V); everything also as buttons and
// lists for keyboard and screen readers. Nothing is sent anywhere.
import { BASE, loadFestivals, applyTheme, el, registerServiceWorker } from './core.js';
import { plainName, normalize } from './search.js';
import { planKey } from './schedule.js';
import { likesKey } from './recommend.js';
import { project, bubbleRadius, placeLabels, strengthTiers, CUBE_EDGES } from './network.js';
import { createState, update, buildScene } from './net-views.js';
import { label as groupLabel, UNKNOWN } from './genre-taxonomy.js';
import { buildModel, coverage, musicalFor } from './net-model.js';

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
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

  // ---------- State (FR-025): one object, a part per view; scenes are computed from it ----------
  const state = createState();
  const cache = {};
  let scene = null;
  let spin = !reduced();
  let w = 0; let h = 0;
  const cam = () => state[state.mode].camera;
  const seeds = () => [...new Set([...planned, ...liked])].filter((i) => m.pos.has(i));

  // ---------- Controls ----------
  const canvas = el('canvas', { class: 'net-canvas', tabindex: '0', role: 'img', 'aria-label': `Band-netværk med ${ids.length} navne. Piletaster drejer, plus og minus zoomer, Escape går tilbage til genrekortet. Listerne nedenfor viser det samme.` });
  const ctx = canvas.getContext('2d');
  const panel = el('div', { class: 'net-panel', 'aria-live': 'polite' });
  const MODE_NAMES = [['genre', 'Genrekort'], ['artist', 'Kunstner'], ['mine', 'Min opdagelse']];
  const modeBtns = MODE_NAMES.map(([k, t]) => el('button', { type: 'button', class: 'net-mode', 'aria-pressed': 'false', onclick: () => act({ type: 'mode', mode: k }) }, t));
  const sorted = [...ids].sort((a, b) => names.get(a).localeCompare(names.get(b), 'da'));
  const list = el('datalist', { id: 'net-names' }, sorted.map((i) => el('option', { value: names.get(i) })));
  const byName = new Map(ids.map((i) => [normalize(names.get(i)), i]));
  const search = el('input', { type: 'search', class: 'net-search', list: 'net-names', placeholder: 'Søg band …', 'aria-label': 'Søg band i netværket', autocomplete: 'off' });
  const pick = () => { const hit = byName.get(normalize(search.value)); if (hit) openArtist(hit); };
  search.addEventListener('change', pick);
  search.addEventListener('input', () => { if (byName.has(normalize(search.value))) pick(); });
  const chips = groupsShown.map((g) => el('button', {
    type: 'button', class: 'net-chip', 'aria-pressed': 'false', 'data-group': g, onclick: () => act({ type: 'filter', group: g }),
  }, el('i', { class: 'dot', style: `background:${m.colors.get(g)}` }), ` ${groupLabel(g)} `, el('span', { class: 'muted' }, String(groupCount.get(g)))));
  const allChip = el('button', { type: 'button', class: 'net-chip', 'aria-pressed': 'true', onclick: () => act({ type: 'clear-filter' }) }, 'Alle genrer');
  const linksBtn = el('button', { type: 'button', class: 'net-chip net-links', 'aria-pressed': 'true', onclick: () => act({ type: 'links', on: !state.genre.showLinks }) }, 'Skjul lytteforbindelser');
  const chipRow = el('div', { class: 'net-chips', role: 'group', 'aria-label': 'Filtrér på genre' }, allChip, chips, linksBtn);
  const stop = () => { spin = false; spinBtn.textContent = '▶'; spinBtn.setAttribute('aria-label', 'Drej kuben automatisk'); };
  const nudge = (dy, dp, dz = 1) => {
    stop(); const c = cam();
    act({ type: 'camera', camera: { yaw: c.yaw + dy, pitch: Math.max(-1.5, Math.min(1.5, c.pitch + dp)), zoom: Math.max(0.6, Math.min(4, c.zoom * dz)) } }, false);
  };
  const ctl = (text, labelText, fn) => el('button', { type: 'button', class: 'net-ctl', 'aria-label': labelText, title: labelText, onclick: fn }, text);
  const spinBtn = ctl(spin ? '⏸' : '▶', spin ? 'Stop drejningen' : 'Drej kuben automatisk', () => {
    if (spin) stop(); else { spin = true; spinBtn.textContent = '⏸'; spinBtn.setAttribute('aria-label', 'Stop drejningen'); requestAnimationFrame(turn); }
  });
  const controls = el('div', { class: 'net-controls', role: 'group', 'aria-label': 'Drej og zoom' },
    ctl('⟲', 'Drej til venstre', () => nudge(-0.3, 0)), ctl('⟳', 'Drej til højre', () => nudge(0.3, 0)),
    ctl('▲', 'Vip op', () => nudge(0, -0.25)), ctl('▼', 'Vip ned', () => nudge(0, 0.25)),
    ctl('−', 'Zoom ud', () => nudge(0, 0, 1 / 1.25)), ctl('+', 'Zoom ind', () => nudge(0, 0, 1.25)),
    spinBtn, ctl('Nulstil', 'Nulstil visningen', () => { stop(); act({ type: 'reset-camera' }, false); }));
  const picker = el('select', { class: 'net-picker', 'aria-label': 'Alle navne i kuben' },
    el('option', { value: '' }, `Alle navne (${ids.length}) …`), sorted.map((i) => el('option', { value: i }, names.get(i))));
  picker.addEventListener('change', () => { if (picker.value) openArtist(picker.value); });

  const intro = el('p', { class: 'program-note net-intro' });
  // The festival's background picture (theme.bgImage) shows through the genre map (see-through stage, app.css).
  const stage = el('div', { class: `net-stage${festival.theme.bgImage ? ' net-bg' : ''}` }, canvas, controls);
  app.append(
    back,
    el('h1', { class: 'net-title' }, 'Band-netværk'),
    intro,
    el('div', { class: 'net-modes', role: 'group', 'aria-label': 'Visning' }, modeBtns),
    el('div', { class: 'net-find' }, search, list),
    chipRow,
    stage,
    el('div', { class: 'net-legend small' },
      el('span', {}, el('i', { class: 'dot dot-plan' }), ' i din plan'), el('span', {}, el('i', { class: 'dot dot-like' }), ' ♥ kan lide'),
      el('span', {}, el('i', { class: 'line' }), ' direkte: fans lytter til begge'), el('span', {}, el('i', { class: 'line line-dash' }), ' afledt: fælles lignende kunstnere'),
      el('span', {}, el('i', { class: 'dot dot-genre' }), ' ingen lyttedata (placeret efter genre)'),
      el('span', {}, '● areal = antal lyttere'), el('span', {}, el('i', { class: 'dot dot-unknown' }), ' ukendt lyttertal')),
    panel,
    picker,
    el('details', { class: 'net-coverage small' }, el('summary', {}, 'Om data og dækning'),
      el('p', {}, `${cov.listening} af ${cov.total} navne har lyttedata, ${cov.genreOnly} kun en kendt genre`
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
      el('p', {}, 'Genrekortet samler navnene i genregrupper (MusicBrainz-stemmer og programmets genrer); inden for en gruppe ligger de mest genre-lige tættest. '
        + 'Kunstner-visningen bygger alene på lyttedata: det valgte band i midten og de 5–15 mest relevante naboer – jo stærkere forbindelse, jo tættere på midten. '
        + 'Direkte: de to optræder på hinandens ListenBrainz-lister over lignende kunstnere – de lyttes til i de samme sessioner. '
        + 'Afledt: ingen direkte måling, men de deler mange lignende kunstnere. Styrken (stærk/middel/svag) er relativ til festivalens egne forbindelser; '
        + 'den er ikke en procentdel af fælles lyttere og ikke en sandsynlighed.'),
      outside.length ? el('p', {}, `Ikke i kuben: ${outside.join(' · ')}`) : null),
    el('p', { class: 'small muted net-source' }, 'Kilde: ', el('a', { href: related.source.url, target: '_blank', rel: 'noopener' }, related.source.label), ` · hentet ${related.checked}`),
  );

  // Every change goes through act(): the state changes, the scene is rebuilt when its inputs changed, then we draw.
  function act(action, rebuild = true) {
    update(state, action);
    if (rebuild) { scene = buildScene(m, state, { seeds: seeds(), cache }); render(); } else draw();
  }
  function openArtist(i) {
    // Already the centre: nothing to do (the search field's change on blur would otherwise re-render the panel
    // under a click that is landing on it).
    if (!m.pos.has(i) || (state.mode === 'artist' && state.artist.centre === i)) return;
    stop(); search.value = names.get(i); picker.value = i;
    act({ type: 'open-artist', id: i });
  }

  function evidence(n, from) {
    const dir = n.ab > 0 && n.ba > 0 ? 'på begges lister' : n.ab > 0 || n.ba > 0 ? 'på den enes liste' : '';
    return n.kind === 'direct'
      ? `Direkte: fans af ${from} og ${names.get(n.id)} lytter til begge i de samme sessioner (${dir || 'ListenBrainz'})`
      : `Afledt: ingen direkte måling – de deler ${n.n ?? 'flere'} lignende kunstnere`;
  }
  const meter = (t) => el('span', { class: `net-tier net-tier-${t === 'stærk' ? 3 : t === 'middel' ? 2 : 1}`, 'aria-label': `${t} forbindelse` }, t);
  const artistBtn = (i) => el('button', { type: 'button', class: 'net-near-btn', onclick: () => openArtist(i) }, `${liked.has(i) ? '♥ ' : ''}${names.get(i)}`);

  function render() {
    const mode = state.mode;
    stage.dataset.mode = mode;
    modeBtns.forEach((b, n) => b.setAttribute('aria-pressed', String(MODE_NAMES[n][0] === mode)));
    chipRow.hidden = mode !== 'genre';
    chips.forEach((c) => c.setAttribute('aria-pressed', String(state.genre.filter.has(c.dataset.group))));
    allChip.setAttribute('aria-pressed', String(!state.genre.filter.size));
    linksBtn.setAttribute('aria-pressed', String(state.genre.showLinks));
    linksBtn.textContent = state.genre.showLinks ? 'Skjul lytteforbindelser' : 'Vis lytteforbindelser';
    intro.textContent = {
      genre: 'Festivalens navne samlet i genregrupper. Tryk på et band for at se dets lyttenetværk.',
      artist: 'Ét band i midten og dem, dets fans også lytter til – jo stærkere forbindelse, jo tættere på midten. Tryk på et andet band for at flytte midten.',
      mine: 'Dine valg (plan og ♥) i midten og forslag udenfor – nærmest de valg, der begrunder dem.',
    }[mode];
    if (mode === 'genre') {
      const f = state.genre.filter;
      panel.replaceChildren(el('p', { class: 'small muted' }, f.size
        ? `Viser ${[...f].map(groupLabel).join(', ')}. ${ids.filter((i) => f.has(m.group.get(i))).length} navne.`
        : `${scene.groups.length} genregrupper, ${ids.length} navne. ${state.genre.showLinks ? 'Stregerne er lytteforbindelser – skjul dem ovenfor, eller tryk på et band.' : 'Lytteforbindelserne er skjult – slå dem til ovenfor, eller tryk på et band.'}`));
    } else if (mode === 'artist') {
      // Musically related (genre, not listening data – FR-032): its own, plainly labelled list below the neighbours.
      const musicalList = (i, shown) => {
        const mus = musicalFor(related, i, { exclude: shown });
        return mus.length ? [el('p', { class: 'small muted net-musical' }, `Musikalsk beslægtet – samme genrer, ikke lyttedata:`),
          el('ul', { class: 'net-near net-near-musical' }, mus.map((x) => el('li', {}, artistBtn(x.id),
            el('span', { class: 'muted net-evidence' }, x.shared.length ? ` fælles genre: ${x.shared.join(', ')}` : ' beslægtede genrer'))))] : [];
      };
      const i = scene.centre;
      if (!i) { panel.replaceChildren(el('p', { class: 'small muted' }, 'Søg efter et band, eller vælg et i genrekortet.')); draw(); return; }
      const genres = (related.artists?.[i]?.genres ?? []).slice(0, 3).map((x) => (Array.isArray(x) ? x[0] : x));
      const near = scene.neighbours;
      panel.replaceChildren(
        el('h2', { class: 'net-band' }, names.get(i)),
        el('p', { class: 'small muted' }, [groupLabel(m.group.get(i)), genres.join(', '),
          m.listeners.has(i) ? `${fmt.format(m.listeners.get(i))} lyttere på ListenBrainz` : 'lyttertal ukendt'].filter(Boolean).join(' · ')),
        ...(near.length
          ? [el('p', { class: 'small muted' }, `Lytter man til ${names.get(i)}, lytter man også til (de ${near.length} mest relevante):`),
            el('ol', { class: 'net-near' }, near.map((n) => el('li', {}, artistBtn(n.id),
              el('span', { class: 'net-why small' }, meter(tier(n.w)), ` · ${n.kind === 'direct' ? 'direkte' : 'afledt'}`,
                el('span', { class: 'muted net-evidence' }, evidence(n, names.get(i)))))))]
          : [el('p', { class: 'small muted' }, `Ingen lytteforbindelser til festivalens andre navne – ${STATUS[m.status.get(i)] ?? STATUS.unknown}. I genrekortet står det under ${groupLabel(m.group.get(i))}.`)]),
        ...musicalList(i, near.map((n) => n.id)));
    } else {
      const s = scene.seeds;
      panel.replaceChildren(...(!s.length
        ? [el('p', { class: 'small muted' }, 'Sæt bands i din plan eller giv dem ♥ i programmet – så viser kuben dem her med forslag til, hvad du også kan lide.')]
        : [el('h2', { class: 'net-band' }, 'Min opdagelse'),
          el('p', { class: 'small muted' }, `Dine valg (${s.length}): `, ...s.flatMap((i, n) => [n ? ', ' : '', artistBtn(i)])),
          scene.recs.length
            ? el('ol', { class: 'net-near' }, scene.recs.map((r) => el('li', {}, artistBtn(r.id),
              el('span', { class: 'net-why small' }, meter(tier(Math.max(...r.via.map((v) => v.w)))),
                el('span', { class: 'muted net-evidence' }, `Fordi fans af ${r.via.slice(0, 3).map((v) => `${names.get(v.id)} (${v.kind === 'direct' ? 'direkte' : 'afledt'}, ${tier(v.w)})`).join(' og ')} også lytter til ${names.get(r.id)}.`
                  + (r.via.length > 3 ? ` Og ${r.via.length - 3} af dine andre valg.` : ''))))))
            : el('p', { class: 'small muted' }, 'Dine valg har ingen lytteforbindelser til andre navne på festivalen endnu.')]));
    }
    draw();
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  const FONT = (wt, s) => `${wt} ${s}px system-ui, -apple-system, sans-serif`;
  function draw() {
    if (!w || !scene) return;
    performance.mark('net-draw-start');
    const text = css('--text') || '#fff';
    const accent = css('--accent') || '#c33';
    const highlight = css('--highlight') || '#da4';
    const mode = scene.mode;
    ctx.clearRect(0, 0, w, h);
    const view = { ...cam(), w, h };
    ctx.lineWidth = 1; ctx.strokeStyle = text; ctx.globalAlpha = 0.14; ctx.setLineDash([]);
    for (const [a, b] of CUBE_EDGES) {
      const p = project(a, view); const q = project(b, view);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    const P = new Map(scene.nodes.map((n) => [n.id, project(n.pos, view)]));
    const scaleOf = (p) => (p.s / (Math.min(w, h) * 0.3)) * Math.max(0.6, Math.min(1, Math.min(w, h) / 600));
    const small = w < 520;
    // Genre map: a soft halo per cluster, so the groups read as separate places.
    const G = new Map(scene.groups.map((g) => [g.key, project(g.centre, view)]));
    for (const g of scene.groups) {
      const p = G.get(g.key); const r = Math.max(14, g.radius * p.s * 1.25);
      ctx.globalAlpha = 0.1; ctx.fillStyle = m.colors.get(g.key);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Lines: listening links in the genre map (on by default, can be hidden); the centre's neighbours in the artist view; choices→suggestions in mine.
    for (const l of scene.edges) {
      const p = P.get(l.a); const q = P.get(l.b);
      if (!p || !q) continue;
      const strong = mode !== 'genre';
      ctx.globalAlpha = strong ? 0.3 + l.w * 0.6 : 0.12 + l.w * 0.25;
      ctx.strokeStyle = strong ? highlight : text;
      ctx.lineWidth = strong ? 1 + l.w * 3 : 0.7 + l.w;
      ctx.setLineDash(l.kind === 'direct' ? [] : [5, 4]);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    ctx.setLineDash([]);
    const radius = (n, p) => (bubbleRadius(m.listeners.get(n.id), most) ?? 6) * scaleOf(p) * (n.role === 'centre' ? 1.4 : 1);
    const order = [...scene.nodes].sort((a, b) => P.get(a.id).z - P.get(b.id).z); // far first
    for (const n of order) {
      const i = n.id; const p = P.get(i);
      const depth = (p.z + 1.2) / 2.4;
      const r = radius(n, p);
      const color = m.colors.get(m.group.get(i));
      const noData = !m.linked.has(i);
      ctx.globalAlpha = n.dim ? 0.1 : 0.45 + depth * 0.55;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (noData) { ctx.fillStyle = color; ctx.globalAlpha *= 0.25; ctx.fill(); ctx.globalAlpha = n.dim ? 0.12 : 0.9; ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = color; ctx.fill(); }
      if (!m.listeners.has(i) && !n.dim) { ctx.setLineDash([2, 2]); ctx.strokeStyle = text; ctx.lineWidth = 1; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.5, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      ctx.globalAlpha = n.dim ? 0.15 : 1;
      if (planned.has(i)) { ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2); ctx.stroke(); }
      if (liked.has(i)) { ctx.strokeStyle = highlight; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, r + 4.5, 0, Math.PI * 2); ctx.stroke(); }
      if (n.role === 'centre') { ctx.strokeStyle = highlight; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2); ctx.stroke(); }
    }
    // Labels without overlap (FR-019). Genre map: the group names first (also on a phone), then the most heard;
    // artist view: the centre, then by strength; mine: the choices, then the suggestions.
    const weight = new Map((scene.neighbours ?? []).map((x) => [x.id, x.w]));
    const groupItems = scene.groups.map((g) => {
      const p = G.get(g.key);
      return { id: `g:${g.key}`, x: p.x, y: p.y - Math.max(14, g.radius * p.s * 1.25) - 2, r: 0, size: small ? 10 : 12, align: 'center', text: g.label.toUpperCase(), priority: 2000 + g.members.length, g: g.key };
    });
    const items = scene.nodes.filter((n) => !n.dim).map((n) => {
      const p = P.get(n.id); const depth = (p.z + 1.2) / 2.4;
      const priority = n.role === 'centre' ? 1500 : n.role === 'seed' ? 900 + depth : n.role === 'rec' ? 500 + depth
        : n.role === 'neighbour' ? 500 + (weight.get(n.id) ?? 0) * 100 : hubs.has(n.id) ? 200 + depth : cam().zoom > 1.5 ? depth * 100 : -1;
      const size = Math.round((small ? 10 : 11) + depth * 3 + (n.role === 'centre' ? 4 : 0));
      return { id: n.id, x: p.x, y: p.y, r: radius(n, p) + (liked.has(n.id) ? 4 : 0), size, text: `${liked.has(n.id) ? '♥ ' : ''}${names.get(n.id)}`, priority, role: n.role };
    }).filter((x) => x.priority >= 0);
    const measure = (t, s) => { ctx.font = FONT(600, s); return ctx.measureText(t).width; };
    const shown = placeLabels([...groupItems, ...items], { measure, w, h });
    ctx.textBaseline = 'middle';
    for (const it of groupItems) {
      const box = shown.get(it.id); if (!box) continue;
      ctx.globalAlpha = 0.95; ctx.fillStyle = m.colors.get(it.g); ctx.font = FONT(700, it.size);
      ctx.fillText(it.text, box.x, it.y);
    }
    for (const it of items) {
      const box = shown.get(it.id); if (!box) continue;
      const p = P.get(it.id);
      ctx.globalAlpha = it.role === 'centre' ? 1 : 0.6 + ((p.z + 1.2) / 2.4) * 0.4;
      ctx.fillStyle = text; ctx.font = FONT(it.role === 'centre' ? 700 : 500, it.size);
      ctx.fillText(it.text, box.x, it.y);
    }
    ctx.globalAlpha = 1;
    performance.measure('net-draw', 'net-draw-start');
  }

  // ---------- Turning, zooming, tapping (always the current view's own camera) ----------
  const pointers = new Map();
  let pinch = null; let moved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stop(); moved = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam().zoom }; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x; const dy = e.clientY - last.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    const c = cam();
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      c.zoom = Math.max(0.6, Math.min(4, pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
    } else if (pointers.size === 1) {
      c.yaw += dx * 0.008;
      c.pitch = Math.max(-1.5, Math.min(1.5, c.pitch + dy * 0.008));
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
    else if (e.key === 'Escape' && state.mode !== 'genre') act({ type: 'mode', mode: 'genre' });
  });

  // A tap on a bubble opens it in the artist view (from every view); in the artist view it moves the centre.
  function tap(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top;
    const view = { ...cam(), w, h };
    let best = null; let bestD = 26;
    for (const n of scene.nodes) {
      if (n.dim) continue;
      const p = project(n.pos, view);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = n.id; bestD = d; }
    }
    if (best && best !== scene.centre) openArtist(best);
  }

  // A slow turn of the current view until the first touch or choice (never again by itself).
  function turn() { if (spin) { cam().yaw += 0.003; draw(); requestAnimationFrame(turn); } }

  // Opened from a card's menu (?a=<artist>): that artist in the artist view.
  const start = new URLSearchParams(location.search).get('a');
  scene = buildScene(m, state, { seeds: seeds(), cache });
  if (start && m.pos.has(start)) openArtist(start);
  else {
    render();
    if (start && names.has(start)) {
      panel.replaceChildren(el('h2', { class: 'net-band' }, names.get(start)),
        el('p', { class: 'small muted' }, `Ikke i kuben: ${STATUS[m.status.get(start)] ?? STATUS.unknown}, og genren er ukendt. Vælg et andet band.`));
    }
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas); else window.addEventListener('resize', resize);
  resize();
  if (spin) requestAnimationFrame(turn);
}

main();
