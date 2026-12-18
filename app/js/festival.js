// Festival page (app/f/<id>/index.html). Theme comes from the page's inline CSS variables (generated)
// and is re-applied from data so a config change is reflected without a rebuild of cached pages.
import { BASE, loadFestivals, applyTheme, dateRange, countdown, el, registerServiceWorker } from './core.js';
import { installCard } from './install.js';
import { renderProgram } from './program.js';
import { readFollowed, toggleFollow } from './news.js';

const app = document.getElementById('app');
const id = document.body.dataset.festival;

// Which year to show: ?year=YYYY if we have it, else this year's edition, else the newest year we have.
export function pickYear(festival, requested) {
  const years = festival.lineupYears ?? [];
  if (years.includes(requested)) return requested;
  if (years.includes(festival.edition.year)) return festival.edition.year;
  return years.length ? Math.max(...years) : null;
}

async function programSection(festival) {
  const officialLink = el('a', { class: 'link', href: festival.programUrl, rel: 'noopener', target: '_blank' }, `Se det officielle program hos ${festival.shortName} ↗`);
  const year = pickYear(festival, Number(new URLSearchParams(location.search).get('year')));
  const intro = (text) => el('section', { class: 'card', 'aria-labelledby': 'program-h' },
    el('h2', { id: 'program-h' }, 'Program'), el('p', {}, text), officialLink);
  if (!year) return intro('Programmet annonceres løbende. Nye navne kommer her, så snart de er offentliggjort.');
  try {
    const res = await fetch(`${BASE}data/${festival.id}/${year}/lineup.json`);
    if (!res.ok) throw new Error(String(res.status));
    const lineup = await res.json();
    const older = year !== festival.edition.year;
    return el('section', { class: 'program-section', 'aria-labelledby': 'program-h' },
      el('div', { class: 'card' },
        el('h2', { id: 'program-h' }, `Program ${year}`),
        older ? el('p', {}, `Programmet for ${festival.edition.year} er ikke annonceret endnu. Her er programmet fra ${year}.`) : null,
        officialLink),
      renderProgram({ festival, lineup }));
  } catch {
    return intro('Programmet kunne ikke hentes. Prøv igen, når du har net.');
  }
}

// Follow this festival's weekly news (stored only on this phone, spec 003 FR-001).
function followButton(festival) {
  const btn = el('button', { class: 'btn follow', type: 'button' });
  const show = (on) => {
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? `✓ Du følger ${festival.shortName}` : `Følg ${festival.shortName}`;
  };
  btn.addEventListener('click', () => show(toggleFollow(localStorage, festival.id)));
  show(readFollowed(localStorage).has(festival.id));
  return btn;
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
      el('header', { class: 'festival-hero' },
        el('p', { class: 'kicker' }, countdown(edition)),
        el('h1', {}, festival.name, ' ', el('span', { class: 'year' }, String(edition.year))),
        el('p', { class: 'meta' }, `${dateRange(edition)} · ${festival.city}`),
        edition.verify ? el('p', { class: 'small meta' }, 'Datoer afventer bekræftelse fra festivalen.') : null),
      await programSection(festival),
      el('section', { class: 'card', 'aria-labelledby': 'news-h' },
        el('h2', { id: 'news-h' }, 'Ugens nye navne'),
        el('p', {}, `Hver fredag kl. 17 samler forsiden ugens nye navne fra de festivaler, du følger.`),
        followButton(festival),
        el('a', { class: 'link small', href: `${BASE}#nyheder` }, 'Se nyhederne på forsiden')),
      installCard(festival));
    document.title = `${festival.name} ${edition.year}`;
    focusFromHash();
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
