// The recommender section under the program (spec 006): ♥ bands in the program, pick genres from the festival's own
// lineup, add up to three favourite artists, and ask Groq – with your own key (kept only in this browser) if you have
// one, else through the platform's Worker with the shared key (`endpoint` from site.json), else ask for a key.
import { el, BASE } from './core.js';
import { loadJson } from './news-view.js';
import { genreOptions, ownFavorites, buildMessages, parseRecommendations, askGroq, askWorker, cleanRequest, likesKey, MAX_OWN } from './recommend.js';
import { readKey, keySettings } from './ai-key.js';

const store = {
  get: (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

export function createLikes(festivalId, year) {
  const key = likesKey(festivalId, year);
  const set = new Set(store.get(key, []));
  const likes = {
    set,
    onChange: () => {},
    has: (id) => set.has(id),
    toggle(id) {
      if (set.has(id)) set.delete(id);
      else set.add(id);
      store.set(key, [...set]);
      likes.onChange();
      return set.has(id);
    },
    clear() {
      set.clear();
      store.set(key, []);
      likes.onChange();
    },
  };
  return likes;
}

export function recommendSection({ festival, lineup, likes, programRoot, endpoint = '' }) {
  const genres = genreOptions(lineup, 14, festival.genres);
  const chosen = new Set();
  const counter = el('p', { class: 'rec-counter', role: 'status' });
  const ownInput = el('input', { type: 'text', class: 'rec-own', maxlength: '200', autocomplete: 'off', placeholder: festival.favoriteExamples?.length ? `Fx ${festival.favoriteExamples.join(', ')}` : 'Kunstnere, du godt kan lide', 'aria-label': `Op til ${MAX_OWN} yndlingskunstnere, adskilt med komma` });
  const status = el('p', { class: 'rec-status', role: 'status' });
  const results = el('ol', { class: 'rec-results' });
  const button = el('button', { class: 'btn rec-go', type: 'button', onclick: run }, 'Find anbefalinger ud fra mine valg');

  const key = keySettings({ shared: Boolean(endpoint), onChange: () => update() });
  const settings = key.box;

  const chips = genres.map((g) => el('button', {
    class: 'genre-chip', type: 'button', 'aria-pressed': 'false',
    onclick: (e) => {
      if (chosen.has(g)) chosen.delete(g);
      else chosen.add(g);
      e.currentTarget.setAttribute('aria-pressed', String(chosen.has(g)));
      update();
    },
  }, g));

  function update() {
    const parts = [
      likes.set.size ? `♥ ${likes.set.size}` : '',
      chosen.size ? `${chosen.size} ${chosen.size === 1 ? 'genre' : 'genrer'}` : '',
      ownFavorites(ownInput.value).length ? `${ownFavorites(ownInput.value).length} egne` : '',
    ].filter(Boolean);
    counter.textContent = parts.length ? `Valgt: ${parts.join(' · ')}` : 'Tryk ♡ på navne, du kan lide, vælg genrer eller skriv egne favoritter.';
    button.disabled = !parts.length;
  }
  ownInput.addEventListener('input', update);
  likes.onChange = update;

  function mark(recs) {
    for (const n of programRoot.querySelectorAll('.band.recommended')) {
      n.classList.remove('recommended', 'top');
      n.querySelector('.rec-badge')?.remove();
    }
    recs.forEach((r, i) => {
      for (const n of programRoot.querySelectorAll(`[data-artist="${CSS.escape(r.artistId)}"]`)) {
        n.classList.add('recommended');
        n.classList.toggle('top', i < 10);
        n.querySelector('.band-main').prepend(el('span', { class: 'rec-badge' }, `#${i + 1}`));
      }
    });
  }

  function where(artistId) {
    const perf = lineup.performances.find((p) => p.artistId === artistId && p.status !== 'cancelled');
    const day = lineup.days?.find((d) => d.key === perf?.day);
    const stage = lineup.stages?.find((s) => s.id === perf?.stageId);
    return { perf, text: [day?.label, stage?.name, perf?.start].filter(Boolean).join(' · ') };
  }

  async function run() {
    const ownKey = readKey();
    if (!ownKey && !endpoint) {
      key.focus();
      key.note.textContent = '✗ Gem din Groq-nøgle først';
      return;
    }
    const liked = [...likes.set];
    button.disabled = true;
    status.textContent = 'AI’en lytter til dine valg …';
    results.replaceChildren();
    try {
      const wishes = { liked, genres: [...chosen], own: ownFavorites(ownInput.value) };
      let recs;
      if (ownKey) {
        const related = festival.bandMap === true ? await loadJson(`data/${festival.id}/${lineup.year}/related.json`).catch(() => null) : null;
        const { content } = await askGroq(buildMessages({ festival, lineup, ...wishes, related }), { key: ownKey, onStatus: (m) => (status.textContent = m) });
        recs = parseRecommendations(content, lineup, liked);
      } else {
        const request = cleanRequest({ festivalId: festival.id, year: lineup.year, ...wishes });
        ({ recs } = await askWorker(endpoint, request, lineup));
      }
      if (!recs.length) throw new Error('AI’en gav ingen brugbare forslag fra programmet. Prøv igen eller vælg flere.');
      mark(recs);
      results.replaceChildren(...recs.map((r, i) => {
        const { perf, text } = where(r.artistId);
        return el('li', { class: `rec-item${i < 10 ? ' top' : ''}` },
          el('span', { class: 'rec-rank', 'aria-hidden': 'true' }, String(i + 1)),
          el('div', { class: 'rec-body' },
            el('a', { class: 'rec-name', href: perf ? `#${perf.id}` : '#program-h' }, r.name),
            text ? el('span', { class: 'rec-when' }, text) : null,
            r.reason ? el('p', { class: 'rec-reason' }, r.reason) : null));
      }));
      status.textContent = `${recs.length} forslag – AI-begrundelser kan tage fejl. Forslagene lyser op i programmet.`;
    } catch (err) {
      status.textContent = `✗ ${err.message}`;
    } finally {
      button.disabled = false;
      update();
    }
  }

  function reset() {
    likes.clear();
    chosen.clear();
    chips.forEach((c) => c.setAttribute('aria-pressed', 'false'));
    ownInput.value = '';
    for (const n of programRoot.querySelectorAll('.band.liked')) {
      n.classList.remove('liked');
      const b = n.querySelector('.band-like');
      b.setAttribute('aria-pressed', 'false');
      const icon = b.querySelector('.menu-icon');
      if (icon) { icon.textContent = '♡'; b.querySelector('.menu-text').textContent = 'Favorit'; } else b.textContent = '♡';
      const heart = n.querySelector('.band-heart');
      if (heart) heart.hidden = true;
    }
    mark([]);
    results.replaceChildren();
    status.textContent = '';
    update();
  }

  update();
  return el('section', { class: 'recommend', 'aria-labelledby': 'rec-h' },
    el('h2', { id: 'rec-h', class: 'section-label' }, 'AI-anbefalinger'),
    el('p', { class: 'program-note' }, 'Tryk ♡ på de navne, du kender og kan lide. Vælg genrer og egne favoritter – så foreslår AI’en, hvem du også bør opleve.'),
    festival.bandMap === true
      ? el('p', { class: 'program-note rec-net' }, el('a', { href: `${BASE}netvaerk/?f=${encodeURIComponent(festival.id)}` }, '🕸 Se band-netværket'), ' – hvem fans af dine ♥ også lytter til (AI’en får det med).')
      : null,
    genres.length ? [el('h3', { class: 'rec-sub' }, 'Favoritgenrer', el('span', {}, ' (valgfrit)')), el('div', { class: 'genre-grid' }, chips)] : null,
    el('h3', { class: 'rec-sub' }, 'Egne favoritkunstnere', el('span', {}, ` (valgfrit – op til ${MAX_OWN}, adskilt med komma)`)),
    ownInput,
    counter,
    el('div', { class: 'rec-actions' }, button,
      el('button', { class: 'view-toggle', type: 'button', onclick: reset }, 'Nulstil valg')),
    status,
    results,
    settings);
}
