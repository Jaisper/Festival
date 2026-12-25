// Festival page (app/f/<id>/index.html). Theme comes from the page's inline CSS variables (generated)
// and is re-applied from data so a config change is reflected without a rebuild of cached pages.
import { plainName } from './search.js';
import { BASE, loadFestivals, applyTheme, dateRange, el, registerServiceWorker } from './core.js';
import { installCard } from './install.js';
import { weatherChip } from './weather-chip.js';
import { renderProgram } from './program.js';
import { createLikes, recommendSection } from './recommend-view.js';
import { loadJson } from './news-view.js';
import { rumoursFor, BIG_NAME } from './rumours.js';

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
  const site = await loadJson('data/site.json');
  const program = renderProgram({ festival, lineup, likes, timeZone: site?.timeZone });
  const endpoint = site?.ai?.endpoint ?? '';
  return [program, recommendSection({ festival, lineup, likes, programRoot: program, endpoint })];
}

// Rygtebørsen (spec 011): folded, computed when opened from the other festivals' line-ups in the app.
const dayFmt = new Intl.DateTimeFormat('da-DK', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
function rumourSection(festival, festivals, lineup, site) {
  const box = el('div', { class: 'rumour-list' });
  const load = async (ev) => {
    if (!ev.target.open || box.dataset.done) return;
    box.dataset.done = '1';
    box.replaceChildren(el('p', { class: 'small muted' }, 'Henter de andre festivalers programmer …'));
    const lineups = new Map([[festival.id, lineup]]);
    await Promise.all(festivals
      .filter((f) => f.id !== festival.id && (f.lineupYears ?? []).includes(f.edition.year))
      .map(async (f) => {
        const l = await loadJson(`data/${f.id}/${f.edition.year}/lineup.json`);
        if (l) lineups.set(f.id, l);
      }));
    const feeds = await loadJson('data/rumours/feeds.json');
    const headlines = feeds?.festivals?.[festival.id] ?? [];
    const europe = (await loadJson('data/rumours/europe.json'))?.artists ?? [];
    const list = rumoursFor(festival, festivals, lineups, { headlines, europe });
    box.replaceChildren(list.length
      ? el('ul', { class: 'rumours-ul', role: 'list' }, list.map((r) => el('li', { class: 'rumour' },
        el('div', { class: 'rumour-head' },
          el('strong', { class: 'rumour-name' }, r.name),
          el('span', { class: 'rumour-strength', title: `Styrke ${r.strength} af 3`, 'aria-label': `styrke ${r.strength} af 3` },
            '●'.repeat(r.strength) + '○'.repeat(3 - r.strength))),
        el('p', { class: 'rumour-why small' }, 'Spiller ',
          r.appearances.map((a, i) => [i ? ', ' : '',
            el('a', a.external
              ? { href: a.festival.url, rel: 'noopener', target: '_blank', title: 'MusicBrainz' }
              : { href: `${BASE}${a.festival.path}?year=${a.festival.edition.year}#${encodeURIComponent(a.performanceId)}` },
              a.festival.shortName, a.external && a.festival.city ? ` (${a.festival.city})` : '',
              a.date ? ` ${dayFmt.format(new Date(`${a.date}T12:00:00Z`))}` : '')]),
          r.hole ? ' · hul i turnéen lige her' : '',
          r.fit.length ? ` · stil: ${r.fit.join(', ')}` : '',
          ` · Wikipedia på ${r.wikipedias} sprog`),
        r.mentions.length ? el('p', { class: 'rumour-why small' }, 'Nævnt af ',
          r.mentions.map((m, i) => [i ? ', ' : '', el('a', { href: m.url, rel: 'noopener', target: '_blank' }, m.source)])) : null)))
      : el('p', { class: 'small muted' }, 'Ingen rygter lige nu – hverken de andre festivalers programmer eller medierne giver et bud.'),
      headlineList(headlines));
  };
  return el('details', { class: 'card rumours', ontoggle: load },
    el('summary', {}, 'Rygtebørsen – ikke bekræftet'),
    el('p', { class: 'small muted' }, `Store navne (Wikipedia på mindst ${BIG_NAME} sprog), der spiller tæt på i tid – på de andre festivaler i appen eller andre europæiske festivaler (MusicBrainz) – og passer i festivalens stil ud fra genrerne i programmet (metal kun, hvor metal er en stærk stil). Et gæt, ikke annonceret af ${festival.shortName}.`),
    box,
    rumourLinks(festival, site));
}

// Quoted headlines about the festival from the media's own feeds (spec 011 v3, constitution II): the headline's own
// words, source, date and link – nothing rewritten.
function headlineList(headlines) {
  if (!headlines.length) return null;
  return el('div', { class: 'rumour-headlines' },
    el('h3', { class: 'rumour-sub' }, 'I medierne – rygter, ikke bekræftet'),
    el('ul', { class: 'rumours-ul', role: 'list' }, headlines.slice(0, 8).map((h) => el('li', { class: 'rumour' },
      el('a', { href: h.url, rel: 'noopener', target: '_blank' }, `»${h.title}«`),
      el('p', { class: 'rumour-why small' }, `${h.source}${h.date ? ` · ${dayFmt.format(new Date(`${h.date}T12:00:00Z`))}` : ''}`)))));
}

// Where people trade rumours (spec 011 v3): links only – nothing is fetched or quoted from them.
function rumourLinks(festival, site) {
  const q = encodeURIComponent(`${festival.shortName} ${festival.edition.year}`);
  const links = [
    ...(festival.rumourLinks ?? []),
    ...(site?.rumours?.search ?? []).map((l) => ({ label: l.label, url: l.url.replace('{q}', q) })),
    ...(site?.rumours?.links ?? []),
  ].filter((l) => /^https:\/\//.test(l.url));
  if (!links.length) return null;
  return el('p', { class: 'rumour-links small' }, 'Følg rygterne: ',
    links.map((l, i) => [i ? ' · ' : '', el('a', { href: l.url, rel: 'noopener', target: '_blank' }, l.label)]),
    el('span', { class: 'muted' }, ' – andres gæt, ikke bekræftet.'));
}

const checkedFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const checkedDate = (iso) => checkedFmt.format(new Date(`${iso}T12:00:00Z`));

async function programSection(festival, festivals = []) {
  const year = pickYear(festival, Number(new URLSearchParams(location.search).get('year')));
  const intro = (text) => el('section', { class: 'program-section', 'aria-labelledby': 'program-h' },
    el('h2', { id: 'program-h', class: 'section-label' }, 'Program'), el('p', { class: 'program-note' }, text));
  if (!year) return intro('Programmet annonceres løbende. Nye navne kommer her, så snart de er offentliggjort.');
  try {
    const res = await fetch(`${BASE}data/${festival.id}/${year}/lineup.json`);
    if (!res.ok) throw new Error(String(res.status));
    const lineup = await res.json();
    if (festival.plainType === true) lineup.artists?.forEach((a) => { a.name = plainName(a.name); }); // no all-capitals names
    const older = year !== festival.edition.year;
    return el('section', { class: 'program-section', 'aria-labelledby': 'program-h' },
      // Kept short (owner's wish): the heading is for screen readers; the official program is the headline's link.
      el('h2', { id: 'program-h', class: 'sr-only' }, `Program ${year}`),
      older ? el('p', { class: 'program-note program-intro' }, `Programmet for ${festival.edition.year} er ikke annonceret endnu. Her er programmet fra ${year}.`) : null,
      // Last successful check of the source (spec 010 FR-005) – only when the pipeline wrote one.
      !older && lineup.checked ? el('p', { class: 'program-note program-checked' }, `Program tjekket ${checkedDate(lineup.checked)}`) : null,
      ...(await withRecommender(festival, lineup)),
      !older && festivals.length > 1 ? rumourSection(festival, festivals, lineup, await loadJson('data/site.json')) : null);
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
    const festivals = await loadFestivals();
    const festival = festivals.find((f) => f.id === id);
    if (!festival) throw new Error(`Ukendt festival: ${id}`);
    applyTheme(festival.theme);
    if (festival.plainType === true) document.body.dataset.type = 'plain'; // ordinary type, not all capitals
    const { edition } = festival;

    app.replaceChildren(
      el('nav', { class: 'topbar' },
        el('a', { href: BASE, class: 'back' }, '← Alle festivaler')),
      el('header', { class: 'fest-head' },
        // The name is the link to the festival's official program (owner's wish: no extra lines under the head).
        el('h1', { class: `fest-logo${festival.emblem ? ' has-emblem' : ''}` },
          // Optional emblem on both sides of the name (config `emblem`, an image in app/icons/) – decoration only.
          festival.emblem ? el('img', { class: 'fest-emblem', src: `${BASE}icons/${festival.emblem}`, alt: '', 'aria-hidden': 'true' }) : null,
          el('a', { href: festival.programUrl, rel: 'noopener', target: '_blank', title: `Officielt program hos ${festival.shortName}` },
            festival.name,
            el('span', { class: 'sr-only' }, ` – officielt program hos ${festival.shortName}, åbner festivalens side`)),
          festival.emblem ? el('img', { class: 'fest-emblem flip', src: `${BASE}icons/${festival.emblem}`, alt: '', 'aria-hidden': 'true' }) : null),
        el('p', { class: 'fest-sub' }, `${dateRange(edition)} · ${festival.city}`),
        weatherChip(festival)),
      await programSection(festival, festivals),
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
