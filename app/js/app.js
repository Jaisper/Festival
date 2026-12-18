// Front page (app/index.html): search across festivals (spec 009), weekly news (spec 003) and festival cards.
import { BASE, loadFestivals, themeStyle, dateRange, countdown, el, registerServiceWorker } from './core.js';
import { buildIndex, search, searchYear, appearanceLabel, appearanceHref } from './search.js';
import { readFollowed, toggleFollow, sectionsFor, countFor, unread, issueTitle, newsCount, SEEN_KEY } from './news.js';
import { spotifySearch } from './schedule.js';

const app = document.getElementById('app');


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

async function loadJson(path) {
  try {
    const res = await fetch(`${BASE}${path}`, { cache: 'no-cache' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function issueSection({ festival: f, year, items }) {
  return el('section', { class: 'news-festival', style: themeStyle(f.theme) },
    el('h3', { class: 'news-band' }, `${f.name} · ${newsCount(items.length)}`),
    el('ul', { class: 'news-items', role: 'list' },
      items.map((it) => el('li', { class: 'news-item' },
        el('a', { class: 'news-name', href: `${f.path}?year=${year}#${encodeURIComponent(it.performanceId)}` }, it.name),
        [it.day, it.start, it.stage].some(Boolean) ? el('span', { class: 'news-meta' }, [it.day, it.start, it.stage].filter(Boolean).join(' · ')) : null,
        el('a', { class: 'news-spotify', href: spotifySearch(it.name), target: '_blank', rel: 'noopener', 'aria-label': `Søg efter ${it.name} på Spotify`, title: 'Spotify' }, '♫')))));
}

// Weekly news (spec 003, revision 2): follow festivals on this phone, read the latest issue and earlier weeks.
async function newsSection(festivals, site) {
  const byId = new Map(festivals.map((f) => [f.id, f]));
  const schedule = site.news?.schedule ?? 'fredag kl. 17';
  const index = (await loadJson('data/news/index.json')) ?? { issues: [] };
  const issues = new Map();
  const loadIssue = async (date) => {
    if (!issues.has(date)) issues.set(date, await loadJson(`data/news/${date}.json`));
    return issues.get(date);
  };
  const seenBefore = localStorage.getItem(SEEN_KEY);
  const body = el('div', { class: 'news-body', 'aria-live': 'polite' });
  const badge = el('span', { class: 'news-badge' });

  const inputs = festivals.map((f) => el('input', { type: 'checkbox', value: f.id }));
  const chips = festivals.map((f, n) => el('label', { class: 'check', style: themeStyle(f.theme) }, inputs[n], el('span', {}, f.shortName)));

  const sections = (issue, followed) => sectionsFor(issue, followed)
    .filter((s) => byId.has(s.festival))
    .map((s) => issueSection({ ...s, festival: byId.get(s.festival) }));

  async function render() {
    const followed = readFollowed(localStorage);
    inputs.forEach((i) => (i.checked = followed.has(i.value)));
    const fresh = unread(index, followed, seenBefore);
    badge.textContent = fresh.length ? 'Nyt' : '';
    badge.hidden = !fresh.length;
    const hint = followed.size ? null
      : el('p', { class: 'small muted' }, 'Du følger ingen festivaler endnu – her er nyt fra dem alle. Vælg dine ovenfor.');
    const mine = index.issues.filter((e) => countFor(e, followed) > 0);
    if (!mine.length) {
      body.replaceChildren(hint ?? '', el('p', {}, index.issues.length
        ? 'Intet nyt fra dine festivaler endnu.'
        : `Første udgave kommer ${schedule}, når festivalerne har annonceret nye navne.`));
      return;
    }
    const [latest, ...earlier] = mine;
    const issue = await loadIssue(latest.date);
    body.replaceChildren(...[
      hint ?? '',
      el('h3', { class: 'news-title' }, `${issueTitle(latest.date)} · ${newsCount(countFor(latest, followed))}`),
      sections(issue, followed),
      earlier.length ? el('h3', { class: 'news-title muted' }, 'Tidligere uger') : '',
      earlier.slice(0, 12).map((e) => {
        const box = el('div', { class: 'news-earlier' });
        return el('details', {
          ontoggle: async (ev) => {
            if (ev.target.open && !box.childElementCount) box.replaceChildren(...sections(await loadIssue(e.date), followed));
          },
        }, el('summary', {}, `${issueTitle(e.date)} · ${newsCount(countFor(e, followed))}`), box);
      })].flat(Infinity));
    if (index.issues[0]) localStorage.setItem(SEEN_KEY, index.issues[0].date);
  }

  for (const i of inputs) {
    i.addEventListener('change', () => {
      toggleFollow(localStorage, i.value);
      render();
    });
  }
  await render();

  return el('section', { class: 'card news', id: 'nyheder', 'aria-labelledby': 'nyheder-h' },
    el('h2', { id: 'nyheder-h' }, 'Ugens nye navne ', badge),
    el('p', { class: 'small muted' }, `Ny udgave hver ${schedule}, når der er nyt. Følg dine festivaler – valget gemmes kun på denne telefon.`),
    el('fieldset', { class: 'checks' }, el('legend', { class: 'sr-only' }, 'Festivaler du følger'), chips),
    body,
    el('p', { class: 'small muted' }, 'Push-besked, når ugens nyheder er klar, kommer snart.'));
}

async function main() {
  try {
    const [festivals, site] = await Promise.all([loadFestivals(), loadJson('data/site.json').then((x) => x ?? {})]);
    const grid = el('ul', { class: 'festival-grid', role: 'list' }, festivals.map(festivalCard));
    app.replaceChildren(
      el('header', { class: 'hero' },
        el('h1', {}, 'Festivalsommer 2027'),
        el('p', { class: 'muted' }, 'Vælg en festival. Læg den på hjemmeskærmen for hurtig adgang.')),
      searchBox(festivals, grid),
      await newsSection(festivals, site),
      grid,
      el('footer', { class: 'muted small' },
        'Data hentes fra festivalernes egne sider. Uofficiel app – ikke tilknyttet festivalerne.'));
    if (location.hash === '#nyheder') document.getElementById('nyheder').scrollIntoView();
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
