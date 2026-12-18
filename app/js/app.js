// Front page (app/index.html): search across festivals (spec 009), festival cards and newsletter sign-up (spec 003).
import { BASE, loadFestivals, themeStyle, dateRange, countdown, el, registerServiceWorker } from './core.js';
import { buildIndex, search, searchYear, appearanceLabel, appearanceHref } from './search.js';
import { subscribeMail } from './subscribe.js';

const app = document.getElementById('app');

async function loadSite() {
  try {
    const res = await fetch(`${BASE}data/site.json`, { cache: 'no-cache' });
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
}

function festivalCard(f) {
  return el('li', { 'data-festival-card': f.id },
    el('a', { class: 'festival-card', href: f.path, style: themeStyle(f.theme) },
      el('span', { class: 'monogram', 'aria-hidden': 'true' }, f.monogram),
      el('span', { class: 'fc-body' },
        el('strong', { class: 'fc-name' }, f.name),
        el('span', { class: 'fc-meta' }, `${dateRange(f.edition)} · ${f.city}`)),
      el('span', { class: 'fc-count' }, countdown(f.edition))));
}

// Which festival cards to show for a search: matching festivals; none while artists match; all otherwise.
function showCards(grid, hit) {
  for (const li of grid.children) {
    const id = li.dataset.festivalCard;
    li.hidden = !hit ? false
      : hit.festivals.length ? !hit.festivals.some((f) => f.id === id)
        : hit.artists.length > 0;
  }
}

function searchBox(festivals, grid) {
  let index = null;
  let loading = null;
  const input = el('input', {
    id: 'search', type: 'search', class: 'search-input', autocomplete: 'off', spellcheck: 'false',
    placeholder: 'Søg kunstner, festival eller by', 'aria-describedby': 'search-status',
  });
  const status = el('p', { id: 'search-status', class: 'small muted search-status', role: 'status' });
  const results = el('ul', { class: 'search-results', role: 'list' });
  const searched = festivals.filter((f) => searchYear(f)).length;

  function ensureIndex() {
    loading ??= Promise.all(festivals.map(async (f) => {
      const year = searchYear(f);
      if (!year) return null;
      try {
        const res = await fetch(`${BASE}data/${f.id}/${year}/lineup.json`);
        return res.ok ? [f.id, await res.json()] : null;
      } catch {
        return null;
      }
    })).then((pairs) => (index = buildIndex(festivals, new Map(pairs.filter(Boolean)))));
    return loading;
  }

  async function update() {
    const query = input.value;
    if (!index) {
      status.textContent = 'Henter programmer …';
      await ensureIndex();
      if (input.value !== query) return;
    }
    const hit = search(index, query);
    showCards(grid, hit);
    if (!hit) {
      results.replaceChildren();
      status.textContent = '';
      return;
    }
    results.replaceChildren(...hit.artists.map((a) => el('li', { class: 'result' },
      el('strong', { class: 'result-name' }, a.name),
      el('span', { class: 'chips' },
        a.appearances.map((ap) => el('a', { class: 'chip', href: appearanceHref(ap), style: themeStyle(ap.festival.theme) }, appearanceLabel(ap)))))));
    const scope = `søgt i ${searched} af ${festivals.length} festivaler – de øvrige har ikke program endnu`;
    status.textContent = hit.artists.length
      ? `${hit.artists.length === 1 ? '1 kunstner' : `${hit.artists.length} kunstnere`} · ${scope}`
      : hit.festivals.length ? '' : `Ingen kunstnere fundet · ${scope}`;
  }

  input.addEventListener('focus', () => ensureIndex(), { once: true });
  input.addEventListener('input', update);
  return el('div', { class: 'search', role: 'search' },
    el('label', { for: 'search', class: 'sr-only' }, 'Søg kunstner, festival eller by'),
    input, status, results);
}

function newsletterCard(festivals, site) {
  const address = site.newsletter?.address;
  const preselect = new Set((new URLSearchParams(location.search).get('tilmeld') ?? '').split(',').filter(Boolean));
  const inputs = festivals.map((f) => el('input', { type: 'checkbox', value: f.id, checked: preselect.has(f.id) }));
  const boxes = festivals.map((f, n) => el('label', { class: 'check', style: themeStyle(f.theme) }, inputs[n], el('span', {}, f.name)));
  const hint = el('p', { class: 'small muted', role: 'status' });
  const button = el('a', { class: 'btn', role: 'button' }, 'Tilmeld via mail');

  function refresh() {
    const chosen = festivals.filter((_, n) => inputs[n].checked);
    const ready = address && chosen.length;
    button.toggleAttribute('aria-disabled', !ready);
    if (ready) button.setAttribute('href', subscribeMail(address, chosen));
    else button.removeAttribute('href');
    hint.textContent = !address ? 'Tilmelding åbner snart.'
      : !chosen.length ? 'Vælg mindst én festival.'
        : 'Din mailapp åbner med en færdig mail – tryk send. Skift eller afmeld ved at svare på en nyhedsmail.';
  }
  for (const i of inputs) i.addEventListener('change', refresh);
  refresh();

  return el('section', { class: 'card newsletter', id: 'nyheder', 'aria-labelledby': 'nyheder-h' },
    el('h2', { id: 'nyheder-h' }, 'Ugentlige nyheder'),
    el('p', {}, `Hver ${site.newsletter?.schedule ?? 'uge'}: nye navne fra de festivaler, du vælger. Ingen mail, hvis der ikke er nyt.`),
    el('fieldset', { class: 'checks' }, el('legend', { class: 'sr-only' }, 'Festivaler'), boxes),
    button, hint);
}

async function main() {
  try {
    const [festivals, site] = await Promise.all([loadFestivals(), loadSite()]);
    const grid = el('ul', { class: 'festival-grid', role: 'list' }, festivals.map(festivalCard));
    app.replaceChildren(
      el('header', { class: 'hero' },
        el('h1', {}, 'Festivalsommer 2027'),
        el('p', { class: 'muted' }, 'Vælg en festival. Læg den på hjemmeskærmen for hurtig adgang.')),
      searchBox(festivals, grid),
      grid,
      newsletterCard(festivals, site),
      el('footer', { class: 'muted small' },
        'Data hentes fra festivalernes egne sider. Uofficiel app – ikke tilknyttet festivalerne.'));
    if (location.hash === '#nyheder') document.getElementById('nyheder').scrollIntoView();
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
