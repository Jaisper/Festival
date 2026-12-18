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
