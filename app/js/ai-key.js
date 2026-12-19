// The visitor's own Groq key (spec 006 FR-007/FR-016): one key for the whole site, kept only in this browser, set on
// the front page or under a festival's recommender. Without one the shared Worker is used, when the site has one.
import { el } from './core.js';
import { keyStore } from './recommend.js';

export function readKey() {
  try { return localStorage.getItem(keyStore) ?? ''; } catch { return ''; }
}

export const validKey = (k) => /^gsk_\w{20,}$/.test(k);

// The settings box. `shared`: whether the site has a shared key (Worker), so the text can say the own key is optional.
export function keySettings({ shared = false, onChange = () => {}, open = false } = {}) {
  // A text field shown as dots (CSS), not type=password: a password field makes browsers treat the page as a login
  // and offer saved passwords in the search field (owner's report).
  const input = el('input', {
    type: 'text', class: 'rec-key', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    'data-1p-ignore': '', 'data-lpignore': 'true', placeholder: 'gsk_…', 'aria-label': 'Groq API-nøgle',
  });
  const note = el('p', { class: 'small rec-key-note', role: 'status' });
  const state = () => {
    note.textContent = readKey() ? '✓ Din egen nøgle bruges på alle festivaler.'
      : shared ? 'Ingen egen nøgle – den fælles nøgle bruges.' : 'Ingen nøgle gemt endnu.';
  };
  function save() {
    const k = input.value.trim();
    if (!validKey(k)) {
      note.textContent = '✗ En Groq-nøgle starter med gsk_';
      return;
    }
    try { localStorage.setItem(keyStore, k); } catch { /* private mode */ }
    input.value = '';
    state();
    onChange();
  }
  function forget() {
    try { localStorage.removeItem(keyStore); } catch { /* ignore */ }
    state();
    onChange();
  }
  state();
  const box = el('details', { class: 'rec-settings' },
    el('summary', {}, shared ? '⚙ AI-indstillinger (valgfri egen nøgle)' : '⚙ AI-indstillinger (din Groq-nøgle)'),
    el('p', { class: 'small' }, shared
      ? 'AI-anbefalingerne bruger en fælles nøgle. Har du din egen gratis Groq-nøgle, kan du bruge den i stedet – så deler du ikke kø med andre.'
      : 'AI-anbefalingerne kræver en gratis Groq-nøgle: console.groq.com → API Keys → Create.',
    ' Nøglen gemmes kun i denne browser, gælder alle festivaler og sendes kun til Groq sammen med dine valg.'),
    el('div', { class: 'rec-key-row' }, input,
      el('button', { class: 'btn btn-small', type: 'button', onclick: save }, 'Gem'),
      el('button', { class: 'view-toggle', type: 'button', onclick: forget }, 'Glem')),
    note);
  box.open = open;
  return { box, input, note, focus: () => { box.open = true; input.focus(); } };
}
