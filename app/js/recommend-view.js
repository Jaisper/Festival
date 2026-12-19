// The recommender section under the program (spec 006, BYOK): ♥ bands in the program, pick genres from the festival's
// own lineup, add up to three favourite artists, and ask Groq with your own key (kept only in this browser).
import { el } from './core.js';
import { genreOptions, ownFavorites, buildMessages, parseRecommendations, askGroq, keyStore, likesKey, MAX_OWN } from './recommend.js';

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

export function recommendSection({ festival, lineup, likes, programRoot }) {
  const genres = genreOptions(lineup);
  const chosen = new Set();
  const counter = el('p', { class: 'rec-counter', role: 'status' });
  const own = el('input', { type: 'text', class: 'rec-own', maxlength: '200', autocomplete: 'off', placeholder: festival.favoriteExamples?.length ? `Fx ${festival.favoriteExamples.join(', ')}` : 'Kunstnere, du godt kan lide', 'aria-label': `Op til ${MAX_OWN} yndlingskunstnere, adskilt med komma` });
  const status = el('p', { class: 'rec-status', role: 'status' });
  const results = el('ol', { class: 'rec-results' });
  const button = el('button', { class: 'btn rec-go', type: 'button', onclick: run }, 'Find anbefalinger ud fra mine valg');

  const keyInput = el('input', { type: 'password', class: 'rec-key', autocomplete: 'off', placeholder: 'gsk_…', 'aria-label': 'Groq API-nøgle' });
  const keyNote = el('p', { class: 'small rec-key-note', role: 'status' });
  const readKey = () => { try { return localStorage.getItem(keyStore) ?? ''; } catch { return ''; } };
  const hasKey = () => Boolean(readKey());
  const settings = el('details', { class: 'rec-settings' },
    el('summary', {}, '⚙ AI-indstillinger (din Groq-nøgle)'),
    el('p', { class: 'small' }, 'Gratis nøgle på console.groq.com → API Keys → Create. Nøglen gemmes kun i denne browser og sendes kun til Groq sammen med dine valg – ingen andre data.'),
    el('div', { class: 'rec-key-row' }, keyInput,
      el('button', { class: 'btn btn-small', type: 'button', onclick: saveKey }, 'Gem'),
      el('button', { class: 'view-toggle', type: 'button', onclick: forgetKey }, 'Glem')),
    keyNote);

  function saveKey() {
    const k = keyInput.value.trim();
    if (!/^gsk_\w{20,}$/.test(k)) {
      keyNote.textContent = '✗ En Groq-nøgle starter med gsk_';
      return;
    }
    try { localStorage.setItem(keyStore, k); } catch { /* private mode */ }
    keyInput.value = '';
    keyNote.textContent = '✓ Nøgle gemt i denne browser';
    update();
  }
  function forgetKey() {
    try { localStorage.removeItem(keyStore); } catch { /* ignore */ }
    keyNote.textContent = 'Nøglen er glemt';
    update();
  }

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
      ownFavorites(own.value).length ? `${ownFavorites(own.value).length} egne` : '',
    ].filter(Boolean);
    counter.textContent = parts.length ? `Valgt: ${parts.join(' · ')}` : 'Tryk ♡ på navne, du kan lide, vælg genrer eller skriv egne favoritter.';
    button.disabled = !parts.length;
    if (!hasKey()) keyNote.textContent ||= 'Ingen nøgle gemt endnu.';
  }
  own.addEventListener('input', update);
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
    const key = readKey();
    if (!key) {
      settings.open = true;
      keyNote.textContent = '✗ Gem din Groq-nøgle først';
      keyInput.focus();
      return;
    }
    const liked = [...likes.set];
    button.disabled = true;
    status.textContent = 'AI’en lytter til dine valg …';
    results.replaceChildren();
    try {
      const messages = buildMessages({ festival, lineup, liked, genres: [...chosen], own: ownFavorites(own.value) });
      const { content } = await askGroq(messages, { key, onStatus: (m) => (status.textContent = m) });
      const recs = parseRecommendations(content, lineup, liked);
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
    own.value = '';
    for (const n of programRoot.querySelectorAll('.band.liked')) {
      n.classList.remove('liked');
      const b = n.querySelector('.band-like');
      b.setAttribute('aria-pressed', 'false');
      b.textContent = '♡';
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
    genres.length ? [el('h3', { class: 'rec-sub' }, 'Favoritgenrer', el('span', {}, ' (valgfrit)')), el('div', { class: 'genre-grid' }, chips)] : null,
    el('h3', { class: 'rec-sub' }, 'Egne favoritkunstnere', el('span', {}, ` (valgfrit – op til ${MAX_OWN}, adskilt med komma)`)),
    own,
    counter,
    el('div', { class: 'rec-actions' }, button,
      el('button', { class: 'view-toggle', type: 'button', onclick: reset }, 'Nulstil valg')),
    status,
    results,
    settings);
}
