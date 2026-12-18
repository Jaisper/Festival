// Festival selector (app/index.html).
import { loadFestivals, themeStyle, dateRange, countdown, el, registerServiceWorker } from './core.js';

const app = document.getElementById('app');

async function main() {
  try {
    const festivals = await loadFestivals();
    app.replaceChildren(
      el('header', { class: 'hero' },
        el('h1', {}, 'Festivalsommer 2027'),
        el('p', { class: 'muted' }, 'Vælg en festival. Læg den på hjemmeskærmen for hurtig adgang.')),
      el('ul', { class: 'festival-grid', role: 'list' },
        festivals.map((f) => el('li', {},
          el('a', { class: 'festival-card', href: f.path, style: themeStyle(f.theme) },
            el('span', { class: 'monogram', 'aria-hidden': 'true' }, f.monogram),
            el('span', { class: 'fc-body' },
              el('strong', { class: 'fc-name' }, f.name),
              el('span', { class: 'fc-meta' }, `${dateRange(f.edition)} · ${f.city}`)),
            el('span', { class: 'fc-count' }, countdown(f.edition)))))),
      el('footer', { class: 'muted small' },
        'Data hentes fra festivalernes egne sider. Uofficiel app – ikke tilknyttet festivalerne.'));
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
