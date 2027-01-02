// "Læg på hjemmeskærm": native install prompt where the browser offers one, instructions elsewhere.
import { el } from './core.js';

let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  document.dispatchEvent(new CustomEvent('installable'));
});

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function installCard(festival) {
  if (isStandalone()) return null;
  const note = el('p', { class: 'muted small' });
  const button = el('button', { class: 'btn', type: 'button' }, 'Læg på hjemmeskærm');
  const card = el('section', { class: 'card', 'aria-labelledby': 'install-h' },
    el('h2', { id: 'install-h' }, 'Genvej'),
    el('p', {}, `Få ${festival.shortName} som eget ikon på hjemmeskærmen – åbner direkte i festivalen.`),
    button, note);

  const showIOS = () => {
    note.textContent = 'På iPhone/iPad: tryk Del (firkant med pil) → »Føj til hjemmeskærm« → Tilføj.';
  };
  const refresh = () => {
    if (deferred) { button.hidden = false; note.textContent = ''; }
    else if (isIOS()) { button.hidden = true; showIOS(); }
    else { button.hidden = true; note.textContent = 'Brug browserens menu → »Installer app« eller »Føj til startskærm«.'; }
  };
  button.addEventListener('click', async () => {
    if (!deferred) return refresh();
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null;
    refresh();
  });
  document.addEventListener('installable', refresh);
  refresh();
  return card;
}

// Front page (owner's wish, 2/1 2027): a round »add to home screen« icon in the masthead – only when the app is not
// opened from the home screen. Native prompt where the browser offers one; otherwise a short how-to under the icon.
const SVG = 'http://www.w3.org/2000/svg';
function glyph() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'install-glyph');
  for (const d of ['M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M12 8v8M8 12h8']) {
    const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); svg.append(p);
  }
  return svg;
}
export function installIcon() {
  if (isStandalone()) return null;
  const how = el('p', { class: 'install-how', id: 'install-how', role: 'status', hidden: true });
  const button = el('button', { class: 'install-icon', type: 'button', 'aria-label': 'Føj til hjemmeskærm', title: 'Føj til hjemmeskærm', 'aria-controls': 'install-how', 'aria-expanded': 'false' }, glyph());
  const box = el('div', { class: 'install-corner' }, button, how);
  const toggleHow = () => {
    how.textContent = isIOS()
      ? 'Tryk på Del (firkanten med pilen) → »Føj til hjemmeskærm« → Tilføj.'
      : 'Åbn browserens menu → »Installer app« eller »Føj til startskærm«.';
    how.hidden = !how.hidden;
    button.setAttribute('aria-expanded', String(!how.hidden));
  };
  button.addEventListener('click', async () => {
    if (!deferred) return toggleHow();
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null;
  });
  window.addEventListener('appinstalled', () => box.remove());
  return box;
}
