// Adapter "links": finds artists as links to artist pages on the festival's own program page.
// The festival config says where to look (lineup.url) and what an artist link looks like (lineup.artistPath,
// a regex on the absolute URL whose group 1 is the artist slug). No festival-specific code here (constitution I).

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘',
  aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø', aring: 'å', Aring: 'Å', auml: 'ä', Auml: 'Ä', ouml: 'ö',
  Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', aacute: 'á', eacute: 'é', Eacute: 'É', iacute: 'í', oacute: 'ó', uacute: 'ú',
  egrave: 'è', ntilde: 'ñ', ccedil: 'ç', szlig: 'ß',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m;
  });
}

function attr(attrs, name) {
  const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3]) : null;
}

const clean = (s) => decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Day, date and time labels that program pages put inside the artist link ("Ons", "Fredag", "24/6", "21:00").
// Generic (Danish and English weekdays) – never a festival name.
const LABEL = /^(?:(?:man|tir|ons|tor|fre|lør|søn)(?:dag)?|mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\.?$|^\d{1,2}[./]\s?\d{1,2}\.?$|^\d{1,2}[:.]\d{2}$/i;
// "Ons AMON AMARTH": a Danish weekday in front of a name in capitals (never "Sun Kil Moon").
const LEADING_LABEL = /^(?:Man|Tir|Ons|Tor|Fre|Lør|Søn)(?:dag)?\.?\s+(?=[^a-zæøå]+$)/;

// The artist name in a link: its text pieces without day/date/time labels.
export function linkName(inner) {
  const pieces = inner.split(/<[^>]*>/).map((p) => clean(p)).filter(Boolean);
  const kept = pieces.filter((p) => !LABEL.test(p));
  return (kept.length ? kept : pieces).join(' ').replace(LEADING_LABEL, '').trim();
}

const WEEKDAY = /^(?:(?:man|tir|ons|tor|fre|lør|søn)(?:dag)?|mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\.?$/i;
const TIME = /\b(\d{1,2})[:.](\d{2})\b/;

// A program card as a link: »Ons – Helvíti <h3>AMON AMARTH</h3>«, »Fri 17:30 …« or just »Ons AMON AMARTH«.
// The name is the heading when there is one; the day is a weekday label; the time hh:mm; the stage the one piece
// left besides those. Only what is there is returned – nothing is guessed (constitution II).
export function parseCard(inner) {
  const heading = inner.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i);
  const rest = heading ? inner.replace(heading[0], ' ') : inner;
  const parts = rest.split(/<[^>]*>/).map((p) => clean(p)).filter(Boolean)
    .flatMap((p) => p.split(/\s+[–—|-]\s+|\s*[–—|]\s*/)).map((p) => p.trim()).filter(Boolean);
  const card = {};
  let name = heading ? clean(heading[1]) : '';
  const others = [];
  for (const part of parts) {
    const words = part.split(/\s+/);
    // A weekday counts when it stands alone, before a time ("Fri 17:30"), or – without a heading – before a name in
    // capitals ("Ons AMON AMARTH"); never the first word of a name ("Tor Miller", "Sun Kil Moon").
    const t0 = part.match(TIME);
    const alone = words.length === 1 || (t0 && /^[\d:.\s–-]+$/.test(words.slice(1).join(' ')));
    if (!card.day && WEEKDAY.test(words[0]) && (alone || (!heading && LEADING_LABEL.test(part)))) {
      card.day = words[0].replace(/\.$/, '');
      if (t0 && !card.start) card.start = `${t0[1].padStart(2, '0')}:${t0[2]}`;
      continue;
    }
    const t = part.match(TIME);
    if (t && /^[\d:.\s–-]+$/.test(part)) {
      if (!card.start) card.start = `${t[1].padStart(2, '0')}:${t[2]}`;
      continue;
    }
    if (LABEL.test(part)) continue;
    others.push(part);
  }
  if (!name) name = linkName(inner);
  else if (others.length === 1) card.stage = others[0];
  return { name, ...card };
}

export function extractArtists(html, { url, artistPath }) {
  const pattern = new RegExp(artistPath, 'i');
  const bySlug = new Map();
  const body = html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '');
  for (const [, attrs, inner] of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(attrs, 'href');
    if (!href) continue;
    let abs;
    try {
      abs = new URL(href, url);
    } catch {
      continue;
    }
    abs.hash = '';
    abs.search = '';
    const m = abs.href.match(pattern);
    if (!m?.[1]) continue;
    const slug = m[1].toLowerCase();
    const { name: cardName, ...card } = parseCard(inner);
    const name = cardName || linkName(attr(attrs, 'aria-label') ?? '') || linkName(attr(attrs, 'title') ?? '');
    const known = bySlug.get(slug);
    if (!known) bySlug.set(slug, { slug, name, url: abs.href, ...card });
    else {
      if (!known.name && name) known.name = name;
      for (const [k, v] of Object.entries(card)) known[k] ??= v;
    }
  }
  return [...bySlug.values()].filter((a) => a.name);
}

export async function fetchLineup(source, { fetchImpl = fetch, userAgent } = {}) {
  const res = await fetchImpl(source.url, {
    headers: { 'User-Agent': userAgent ?? 'festival-platform-bot/0.2 (weekly lineup check)', Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fra ${source.url}`);
  return extractArtists(await res.text(), source);
}
