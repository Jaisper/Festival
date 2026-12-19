// Front page (app/index.html): search across festivals (spec 009), festival cards, then weekly news (spec 003).
import { BASE, loadFestivals, themeStyle, dateRange, countdown, el, registerServiceWorker } from './core.js';
import { buildIndex, search, searchYear, appearanceLabel, appearanceHref } from './search.js';
import { readFollowed, toggleFollow, countFor, unread, issueTitle, newsCount, SEEN_KEY } from './news.js';
import { loadJson, issueSections } from './news-view.js';
import { keySettings } from './ai-key.js';

const app = document.getElementById('app');


// One line on the bill: date stamp, the name as big as it gets, countdown. The festival's own ink shows as a swatch
// and floods the line on hover/focus (its text-on-brand pair is AA-tested).
const shortMonth = new Intl.DateTimeFormat('da-DK', { month: 'short' });
function stamp({ start, end }) {
  const s = new Date(`${start}T12:00:00`);
  const e = new Date(`${end}T12:00:00`);
  const m = (d) => shortMonth.format(d).replace('.', '');
  return s.getMonth() === e.getMonth() ? `${s.getDate()}–${e.getDate()} ${m(e)}` : `${s.getDate()} ${m(s)}–${e.getDate()} ${m(e)}`;
}

function festivalCard(f) {
  const text = countdown(f.edition);
  const [, days, unit] = /^(\d+) (.+)$/.exec(text) ?? [];
  return el('li', { 'data-festival-card': f.id },
    el('a', { class: 'bill-row', href: f.path, style: themeStyle(f.theme), 'aria-label': `${f.name}, ${dateRange(f.edition)}, ${f.city}, ${text}` },
      el('span', { class: 'bill-date', 'aria-hidden': 'true' }, stamp(f.edition)),
      el('span', { class: 'bill-name', 'aria-hidden': 'true' }, f.name),
      el('span', { class: 'bill-city', 'aria-hidden': 'true' }, f.city),
      el('span', { class: 'bill-count', 'aria-hidden': 'true' }, days ? [el('b', {}, days), ` ${unit}`] : text)));
}

// The week's new names set as a line-up poster. Order: festivals interleaved as in the issue; the size follows the
// length of the name (short names big, so the lines fill) – typography, not billing, and the caption says so.
async function lineupPoster() {
  const index = await loadJson('data/news/index.json');
  const latest = index?.issues?.[0] && await loadJson(`data/news/${index.issues[0].date}.json`);
  const lists = (latest?.festivals ?? []).map((f) => f.items.map((i) => i.name));
  const names = [];
  for (let n = 0; names.length < 48 && lists.some((l) => n < l.length); n++) for (const l of lists) if (l[n]) names.push(l[n]);
  if (names.length < 6) return '';
  const size = (name) => (name.length <= 6 ? 'xl' : name.length <= 10 ? 'l' : name.length <= 15 ? 'm' : 's');
  return el('section', { class: 'poster', 'aria-labelledby': 'poster-h' },
    el('h2', { id: 'poster-h', class: 'poster-head' }, el('span', {}, 'Nye navne'), el('span', { class: 'poster-sub' }, issueTitle(index.issues[0].date))),
    el('ul', { class: 'poster-names' }, names.map((n, i) => el('li', { class: `pn-${size(n)} ink-${i % 3}` }, n))),
    el('p', { class: 'poster-note' }, 'Størrelsen er typografi, ikke rangorden. Alle navne og tekster i »Ugens nye navne« herunder.'));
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

// Weekly news (spec 003): follow festivals on this phone, read the latest issue, a few earlier weeks and the archive.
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

  const sections = (issue, followed) => issueSections(issue, followed, byId);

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
      earlier.slice(0, 4).map((e) => {
        const box = el('div', { class: 'news-earlier' });
        return el('details', {
          ontoggle: async (ev) => {
            if (ev.target.open && !box.childElementCount) box.replaceChildren(...sections(await loadIssue(e.date), followed));
          },
        }, el('summary', {}, `${issueTitle(e.date)} · ${newsCount(countFor(e, followed))}`), box);
      }),
      el('p', { class: 'news-archive-link' }, el('a', { href: 'nyheder/' }, `Arkiv – alle ${index.issues.length} udgaver →`))].flat(Infinity));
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

// The Groq key for the AI recommender on every festival page (spec 006 FR-016) – set once here.
function aiSection(site) {
  const shared = Boolean(site.ai?.endpoint);
  return el('section', { class: 'ai-home', 'aria-labelledby': 'ai-h' },
    el('h2', { id: 'ai-h' }, 'AI-anbefalinger'),
    el('p', { class: 'small muted' }, shared
      ? 'Tryk ♡ på bands under hver festival og få forslag til, hvem du også bør opleve. Det virker uden opsætning.'
      : 'Tryk ♡ på bands under hver festival og få forslag til, hvem du også bør opleve. Gem din Groq-nøgle her én gang – så virker det på alle festivaler.'),
    keySettings({ shared }).box);
}

async function main() {
  try {
    const [festivals, site] = await Promise.all([loadFestivals(), loadJson('data/site.json').then((x) => x ?? {})]);
    const grid = el('ul', { class: 'festival-grid', role: 'list' }, festivals.map(festivalCard));
    app.replaceChildren(
      el('header', { class: 'hero' },
        el('img', { class: 'hero-icon', src: 'icons/app-192.png', alt: '', width: 192, height: 192 }),
        el('h1', { class: 'hero-title', 'aria-label': 'Festivalsommer 2027' },
          el('span', { class: 'ht-1', 'aria-hidden': 'true' }, 'Festival'),
          el('span', { class: 'ht-2', 'aria-hidden': 'true' }, 'sommer')),
        el('p', { class: 'hero-lead' }, `2027 · ${festivals.length} festivaler · program · din plan · nye navne hver fredag`)),
      searchBox(festivals, grid),
      grid,
      await lineupPoster(),
      await newsSection(festivals, site),
      aiSection(site),
      el('footer', { class: 'muted small' },
        'Data hentes fra festivalernes egne sider. Uofficiel app – ikke tilknyttet festivalerne.'));
    if (location.hash === '#nyheder') document.getElementById('nyheder').scrollIntoView();
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
