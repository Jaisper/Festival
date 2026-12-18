// News archive (spec 003 FR-011): every issue ever, newest first, grouped by month. Each issue has its own link
// (nyheder/?dato=YYYY-MM-DD) and can be shown for the followed festivals or all. Knows no festival by name.
import { BASE, loadFestivals, el, registerServiceWorker } from './core.js';
import { readFollowed, countFor, issueTitle, newsCount, byMonth, pickIssue } from './news.js';
import { loadJson, issueSections } from './news-view.js';

const app = document.getElementById('app');
const MODE_KEY = 'news:archive-mode';

async function main() {
  try {
    const [festivals, index] = await Promise.all([loadFestivals(), loadJson('data/news/index.json')]);
    const issues = index?.issues ?? [];
    const byId = new Map(festivals.map((f) => [f.id, f]));
    const followed = readFollowed(localStorage);
    let mode = followed.size && localStorage.getItem(MODE_KEY) !== 'all' ? 'mine' : 'all';
    let date = pickIssue(index, new URLSearchParams(location.search).get('dato'));
    const cache = new Map();
    const view = el('div', { class: 'news-body', 'aria-live': 'polite' });
    const list = el('nav', { class: 'archive-list', 'aria-label': 'Alle udgaver' });

    const scope = () => (mode === 'mine' ? followed : new Set());
    const radios = ['mine', 'all'].map((m) => el('input', { type: 'radio', name: 'mode', value: m, disabled: m === 'mine' && !followed.size }));

    async function render() {
      radios.forEach((r) => (r.checked = r.value === mode));
      const shown = scope();
      list.replaceChildren(...byMonth(issues).map(({ month, entries }) => el('section', {},
        el('h3', { class: 'archive-month' }, month),
        el('ul', { role: 'list' }, entries.map((e) => {
          const n = countFor(e, shown);
          return el('li', {}, el('a', {
            href: `?dato=${e.date}`,
            'aria-current': e.date === date ? 'page' : null,
            class: n ? '' : 'muted',
            onclick: (ev) => {
              ev.preventDefault();
              date = e.date;
              history.replaceState(null, '', `?dato=${e.date}`);
              render().then(() => view.scrollIntoView({ block: 'start' }));
            },
          }, `${issueTitle(e.date)} · ${n ? newsCount(n) : 'intet fra dine festivaler'}`));
        })))));
      if (!date) {
        view.replaceChildren(el('p', {}, 'Ingen udgaver endnu.'));
        return;
      }
      if (!cache.has(date)) cache.set(date, await loadJson(`data/news/${date}.json`));
      const issue = cache.get(date);
      const entry = issues.find((e) => e.date === date);
      const sections = issue ? issueSections(issue, shown, byId) : [];
      view.replaceChildren(...[
        el('h2', { class: 'news-title' }, `${issueTitle(date)} ${date.slice(0, 4)} · ${newsCount(countFor(entry, shown))}`),
        !issue ? el('p', { class: 'error' }, 'Udgaven kunne ikke hentes – er du offline?')
          : sections.length ? sections
            : el('p', {}, 'Intet fra dine festivaler i denne udgave. Vælg »Alle festivaler« for at se hele udgaven.'),
      ].flat(Infinity));
    }

    for (const r of radios) {
      r.addEventListener('change', () => {
        mode = r.value;
        localStorage.setItem(MODE_KEY, mode);
        render();
      });
    }

    app.replaceChildren(
      el('header', { class: 'hero' },
        el('p', { class: 'small' }, el('a', { href: `${BASE}#nyheder` }, '← Forsiden')),
        el('h1', {}, 'Nyhedsarkiv'),
        el('p', { class: 'muted' }, `Alle ${issues.length === 1 ? 'udgaver (1)' : `${issues.length} udgaver`} af ugens nye navne. Teksterne om kunstnerne er AI-sammenfattet fra Wikipedia eller festivalens egen side – kilden står ved hver tekst.`)),
      el('fieldset', { class: 'card checks archive-mode' },
        el('legend', { class: 'sr-only' }, 'Vis'),
        el('label', { class: 'check' }, radios[0], el('span', {}, followed.size ? `Mine festivaler (${followed.size})` : 'Mine festivaler – følg nogen på forsiden')),
        el('label', { class: 'check' }, radios[1], el('span', {}, 'Alle festivaler'))),
      el('section', { class: 'card news' }, view),
      el('section', { class: 'card' }, el('h2', {}, 'Alle udgaver'), list));
    await render();
  } catch (err) {
    app.replaceChildren(el('p', { class: 'error' }, err.message));
  }
}

main();
registerServiceWorker();
