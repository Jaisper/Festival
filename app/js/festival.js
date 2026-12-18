// Festival page (app/f/<id>/index.html). Theme comes from the page's inline CSS variables (generated)
// and is re-applied from data so a config change is reflected without a rebuild of cached pages.
import { BASE, loadFestivals, applyTheme, dateRange, countdown, el, registerServiceWorker } from './core.js';
import { installCard } from './install.js';

const app = document.getElementById('app');
const id = document.body.dataset.festival;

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
      el('section', { class: 'card', 'aria-labelledby': 'program-h' },
        el('h2', { id: 'program-h' }, 'Program'),
        el('p', {}, 'Programmet annonceres løbende. Nye navne kommer her, så snart de er offentliggjort.'),
        el('a', { class: 'link', href: festival.programUrl, rel: 'noopener', target: '_blank' }, `Se det officielle program hos ${festival.shortName} ↗`)),
      el('section', { class: 'card', 'aria-labelledby': 'news-h' },
        el('h2', { id: 'news-h' }, 'Ugentlige nyheder'),
        el('p', {}, `Få en mail hver uge med nye navne til ${festival.shortName}.`),
        el('button', { class: 'btn', type: 'button', disabled: true }, 'Tilmeld (kommer snart)')),
      installCard(festival));
    document.title = `${festival.name} ${edition.year}`;
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
