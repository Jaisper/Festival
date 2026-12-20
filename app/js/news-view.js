// Shared rendering of a news issue (spec 003): used by the front page and the archive (app/nyheder/).
// The AI text is always shown with its source and a link to it (constitution II, FR-008).
import { BASE, themeStyle, el } from './core.js';
import { sectionsFor, newsCount, sourceParts } from './news.js';
import { spotifySearch, UNCONFIRMED } from './schedule.js';

export async function loadJson(path) {
  try {
    const res = await fetch(`${BASE}${path}`, { cache: 'no-cache' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function about(it) {
  if (!it.about) return null;
  const { lead, name } = sourceParts(it.aboutSource);
  return el('div', { class: 'news-about' },
    el('p', {}, it.about),
    el('p', { class: 'news-source' }, lead,
      it.aboutUrl ? el('a', { href: it.aboutUrl, target: '_blank', rel: 'noopener' }, name) : name));
}

function item(f, year, it) {
  const meta = [it.day, it.start, it.stage].filter(Boolean);
  return el('li', { class: 'news-item' },
    el('div', { class: 'news-head' },
      el('a', { class: 'news-name', href: `${BASE}${f.path}?year=${year}#${encodeURIComponent(it.performanceId)}` }, it.name,
        it.unconfirmed ? el('span', { class: 'unconfirmed', title: UNCONFIRMED }, ' ?', el('span', { class: 'sr-only' }, ` (${UNCONFIRMED})`)) : null),
      meta.length ? el('span', { class: 'news-meta' }, meta.join(' · ')) : null,
      el('a', { class: 'news-spotify', href: spotifySearch(it.name), target: '_blank', rel: 'noopener', 'aria-label': `Søg efter ${it.name} på Spotify`, title: 'Spotify' }, '♫')),
    it.genres?.length ? el('ul', { class: 'news-genres', role: 'list', 'aria-label': 'Genrer' }, it.genres.map((g) => el('li', {}, g))) : null,
    about(it));
}

export function issueSection({ festival: f, year, first, items }) {
  return el('section', { class: 'news-festival', style: themeStyle(f.theme) },
    el('h3', { class: 'news-band' }, first
      ? `${f.name} ${year} · ${items.length === 1 ? '1 navn' : `${items.length} navne`} annonceret indtil nu`
      : `${f.name} · ${newsCount(items.length)}`),
    el('ul', { class: 'news-items', role: 'list' }, items.map((it) => item(f, year, it))));
}

// The sections of one issue for the followed festivals (all when none are followed), as elements.
export function issueSections(issue, followed, byId) {
  const rank = new Map([...byId.keys()].map((id, i) => [id, i])); // festivals.json order (config: order)
  return sectionsFor(issue, followed)
    .filter((s) => byId.has(s.festival))
    .sort((a, b) => rank.get(a.festival) - rank.get(b.festival))
    .map((s) => issueSection({ ...s, festival: byId.get(s.festival) }));
}
