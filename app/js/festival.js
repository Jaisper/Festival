// Festival page (app/f/<id>/index.html). Theme comes from the page's inline CSS variables (generated)
// and is re-applied from data so a config change is reflected without a rebuild of cached pages.
import { BASE, loadFestivals, applyTheme, dateRange, el, registerServiceWorker } from './core.js';
import { installCard } from './install.js';
import { renderProgram } from './program.js';
import { createLikes, recommendSection } from './recommend-view.js';
import { loadJson } from './news-view.js';

const app = document.getElementById('app');
const id = document.body.dataset.festival;

// Which year to show: ?year=YYYY if we have it, else this year's edition, else the newest year we have.
export function pickYear(festival, requested) {
  const years = festival.lineupYears ?? [];
  if (years.includes(requested)) return requested;
  if (years.includes(festival.edition.year)) return festival.edition.year;
  return years.length ? Math.max(...years) : null;
}

// Program with ♥ on every card, and the AI recommender under it (spec 006).
// `endpoint`: the shared key's Worker from site.json (empty until it is deployed).
async function withRecommender(festival, lineup) {
  const likes = createLikes(festival.id, lineup.year);
  const program = renderProgram({ festival, lineup, likes });
  const endpoint = (await loadJson('data/site.json'))?.ai?.endpoint ?? '';
  return [program, recommendSection({ festival, lineup, likes, programRoot: program, endpoint })];
}

const checkedFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const checkedDate = (iso) => checkedFmt.format(new Date(`${iso}T12:00:00Z`));

async function programSection(festival) {
  const year = pickYear(festival, Number(new URLSearchParams(location.search).get('year')));
  const intro = (text) => el('section', { class: 'program-section', 'aria-labelledby': 'program-h' },
    el('h2', { id: 'program-h', class: 'section-label' }, 'Program'), el('p', { class: 'program-note' }, text));
  if (!year) return intro('Programmet annonceres løbende. Nye navne kommer her, så snart de er offentliggjort.');
  try {
    const res = await fetch(`${BASE}data/${festival.id}/${year}/lineup.json`);
    if (!res.ok) throw new Error(String(res.status));
    const lineup = await res.json();
    const older = year !== festival.edition.year;
    return el('section', { class: 'program-section', 'aria-labelledby': 'program-h' },
      // Kept short (owner's wish): the heading is for screen readers; the official program is the headline's link.
      el('h2', { id: 'program-h', class: 'sr-only' }, `Program ${year}`),
      older ? el('p', { class: 'program-note program-intro' }, `Programmet for ${festival.edition.year} er ikke annonceret endnu. Her er programmet fra ${year}.`) : null,
      // Last successful check of the source (spec 010 FR-005) – only when the pipeline wrote one.
      !older && lineup.checked ? el('p', { class: 'program-note program-checked' }, `Program tjekket ${checkedDate(lineup.checked)}`) : null,
      ...(await withRecommender(festival, lineup)));
  } catch {
    return intro('Programmet kunne ikke hentes. Prøv igen, når du har net.');
  }
}

// Arriving from a search result (spec 009): scroll to the artist's card and mark it briefly.
function focusFromHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  const card = id && document.getElementById(id);
  if (!card) return;
  card.scrollIntoView({ block: 'center', inline: 'center' });
  card.classList.add('found');
  card.querySelector('.band-name')?.focus({ preventScroll: true });
}

async function main() {
  try {
    const festival = (await loadFestivals()).find((f) => f.id === id);
    if (!festival) throw new Error(`Ukendt festival: ${id}`);
    applyTheme(festival.theme);
    const { edition } = festival;

    app.replaceChildren(
      el('nav', { class: 'topbar' },
        el('a', { href: BASE, class: 'back' }, '← Alle festivaler')),
      el('header', { class: 'fest-head' },
        // The name is the link to the festival's official program (owner's wish: no extra lines under the head).
        el('h1', { class: 'fest-logo' },
          el('a', { href: festival.programUrl, rel: 'noopener', target: '_blank', title: `Officielt program hos ${festival.shortName}` },
            festival.name, el('span', { class: 'fest-ext', 'aria-hidden': 'true' }, '↗'),
            el('span', { class: 'sr-only' }, ` – officielt program hos ${festival.shortName}, åbner festivalens side`))),
        el('p', { class: 'fest-sub' }, `${dateRange(edition)} · ${festival.city}`)),
      await programSection(festival),
      // null when the page already runs as an installed app – replaceChildren would print it as »null«.
      installCard(festival) ?? '');
    document.title = `${festival.name} ${edition.year}`;
    focusFromHash();
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
